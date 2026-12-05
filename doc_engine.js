'use strict';
/* 해양 문서 기반 LLM 답변 변경 영향 — 분석 엔진 (DATA_CONTRACT_DOC_v1 기준)
   - 개정 영향 / 품질 이슈 / 권장 경로 / 승인 상태를 분리한다.
   - answer_id나 기대값으로 판정을 고르지 않는다. 기대값 파일은 읽지 않는다.
   - 좌표는 좌표계와 유한 수치가 확인된 경우만 계산한다(빈값·잘못된 형을 0으로 쓰지 않는다).
   - 외부 입력의 approved/approval_status는 무시한다(승인은 UI에서만, 초기 미승인).
   - CSV 수식 인젝션 방어(safeCell)를 유지한다. */
const DOC=(()=>{
const C='재검토 후보',H='판단 보류',N='영향 없음';
const P_REV='개정 대응 검토',P_QUAL='일반 품질 검토',P_SRC='출처 확인',P_EXCL='이번 변경 재검수 제외',P_HOLD='보류 해소 필요';
const INPUT_SCHEMA='maritime-doc-impact-input-0.1';
const str=v=>String(v??'').trim();
const isFiniteNum=v=>typeof v==='number'&&Number.isFinite(v);

// 결과 CSV 열 순서 (고정)
const resultColumns=['answer_id','source_version','cited_clause_ids','base_version','target_version',
 'revision_impact','formula_old_result','formula_new_result','quality_issue','quality_source',
 'recommended_path','evidence_link_status','classification_origin','basis_hash',
 'approval_status','reviewer_comment','final_path','prior_review_decision'];

function djb2(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(16).padStart(8,'0');}

// 계산 근거와 사람이 검토하는 원문·메모를 포함한다. 바뀌면 이전 승인은 무효가 된다.
function basisHash(a,clauses,changeCompare,context={}){
 const cited=(Array.isArray(a.cited_clause_ids)?a.cited_clause_ids:[]).map(str);
 const links=(Array.isArray(a.evidence_links)?a.evidence_links:[]).map(l=>[str(l.clause_id),str(l.link_status)]);
 const clauseState=cited.map(cid=>[cid,clauses[cid]||'MISSING']);
 const s=a.structured||{};
 const basis={v:str(a.source_version),question:a.question,answer_text:a.answer_text,cited,links,clauseState,
  notes:a.preconfigured_review_notes||[],
  structured:{space:str(s.coordinate_space),lat:s.lat,lon:s.lon,claimed:str(s.claimed_result)},
  compare:changeCompare,documents:context.documents||[],change_set:context.change_set||[],
  coordinate_calc_spec:context.coordinate_calc_spec||null};
 return djb2(JSON.stringify(basis));
}

function validateInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('입력 JSON 형식이 아닙니다.');
 if(input.schema_version!==INPUT_SCHEMA)throw new Error('지원하는 입력 스키마가 아닙니다: '+INPUT_SCHEMA);
 for(const key of ['documents','clauses','answers'])if(!Array.isArray(input[key]))throw new Error('필수 배열 누락: '+key);
 if(!input.change_compare||typeof input.change_compare!=='object')throw new Error('change_compare 누락');
 if(input.answers.length>50000)throw new Error('초판은 50,000건까지 허용합니다.');
}

function coordState(s,spec){
 const space=str(s&&s.coordinate_space),supported=spec&&Array.isArray(spec.supported_space)?spec.supported_space:[];
 const compact=v=>str(v).replace(/\s/g,'');
 if(!spec||compact(spec.old_condition_literal)!=='(LAT>90)OR(LONG>180)'||compact(spec.new_condition)!=='(abs(LAT)>90)OR(abs(LONG)>180)')
  return {ok:false,reason:'지원하는 고정 수식 명세 미확인'};
 if(space!=='signed_decimal_degrees'||!supported.includes(space))return {ok:false,reason:'좌표계 미확인'};
 if(!isFiniteNum(s.lat)||!isFiniteNum(s.lon))return {ok:false,reason:'좌표값 누락 또는 비수치'};
 return {ok:true,lat:s.lat,lon:s.lon};
}

function analyze(input){
 validateInput(input);
 const clauses=Object.create(null);
 for(const c of input.clauses){if(c&&typeof c.clause_id==='string')clauses[str(c.clause_id)]=c;}
 const knownVersions=new Set(input.documents.map(d=>str(d&&d.version_id)).filter(Boolean));
 const cc=input.change_compare,spec=input.coordinate_calc_spec;
 const idCounts=new Map();
 for(const a of input.answers){const id=str(a&&a.answer_id);idCounts.set(id,(idCounts.get(id)||0)+1);}

 return input.answers.map(a=>{
  const sv=str(a.source_version);
  const cited=(Array.isArray(a.cited_clause_ids)?a.cited_clause_ids:[]).map(str);
  const links=new Map((Array.isArray(a.evidence_links)?a.evidence_links:[]).map(l=>[str(l.clause_id),str(l.link_status)]));
  const s=a.structured||{};
  const hash=basisHash(a,clauses,cc,input);
  const base={
   answer_id:str(a.answer_id),source_version:a.source_version==null?'':sv,
   cited_clause_ids:cited.join('|'),base_version:str(cc.base_version),target_version:str(cc.target_version),
   formula_old_result:'',formula_new_result:'',evidence_link_status:'',basis_hash:hash,
   approval_status:'UNAPPROVED',reviewer_comment:'',final_path:'',
   prior_review_decision:a.prior_review&&typeof a.prior_review==='object'?str(a.prior_review.decision):'' };
  const quality=[],qsrc=new Set();
  // 사전 구성 사람 메모 (규칙 산출과 구분)
  const preNotes=Array.isArray(a.preconfigured_review_notes)?a.preconfigured_review_notes:[];
  const addPre=()=>{for(const n of preNotes){const t=str(n&&n.text);if(t){quality.push(t);qsrc.add('preconfigured');}}};
  const finish=(impact,reason,reasonCode,path,{withPre=true}={})=>{
   if(withPre)addPre();
   const quality_source=qsrc.size>1?'mixed':(qsrc.size?[...qsrc][0]:'none');
   const origin=qsrc.has('preconfigured')?'rule+preconfigured':'rule';
   return {...base,revision_impact:impact,reason,reason_code:reasonCode,recommended_path:path,
    quality_issue:quality.join('|'),quality_source,classification_origin:origin};
  };

  // 0. ID 유효성
  if(!base.answer_id||idCounts.get(base.answer_id)>1)
   return finish(H,'답변 ID 누락 또는 중복','INVALID_ID',P_HOLD);
  if(!cited.length)
   return finish(H,'인용 근거 조항이 없음','NO_CLAUSE',P_HOLD);

  // 1. 출처 버전 (좌표 계산 이전에 차단)
  if(!sv||!knownVersions.has(sv)){
   quality.push('출처 버전 누락');qsrc.add('auto');
   return finish(H,'출처 버전 불명 — 내용 일치만으로 버전을 추정·확정하지 않음','UNKNOWN_VERSION',P_SRC);
  }
  if(cc.base_version!=='v2.0'||cc.target_version!=='v2.1'||!knownVersions.has(cc.base_version)||!knownVersions.has(cc.target_version))
   return finish(H,'초판에서 지원하는 비교 버전(v2.0 → v2.1)이 아님','COMPARE_UNSUPPORTED',P_HOLD);

  // 2. 조항 연결 해석 — 미등록·미대조·연결 불완전은 보류
  base.evidence_link_status=cited.map(cid=>links.get(cid)||'unlinked').join('|');
  for(const cid of cited){
   const cl=clauses[cid];
   if(!cl){quality.push('근거 연결 불완전');qsrc.add('auto');return finish(H,'미등록 조항 참조: '+cid,'CLAUSE_MISSING',P_HOLD);}
   if(!['변경됨','동일함'].includes(str(cl.compare_status))){quality.push('근거 연결 불완전');qsrc.add('auto');return finish(H,'조항 미대조: '+cid,'CLAUSE_UNCOMPARED',P_HOLD);}
   if(links.get(cid)!=='confirmed'){quality.push('근거 연결 불완전');qsrc.add('auto');return finish(H,'근거 연결 미확인: '+cid,'LINK_INCOMPLETE',P_HOLD);}
   const texts=cl.text_by_version||{},oldText=texts[cc.base_version],newText=texts[cc.target_version];
   if(typeof oldText!=='string'||!oldText.trim()||typeof newText!=='string'||!newText.trim())
    return finish(H,'비교할 조항 원문 누락: '+cid,'CLAUSE_TEXT_MISSING',P_HOLD);
   if(cl.compare_status==='동일함'&&oldText!==newText)
    return finish(H,'동일함 표시와 등록된 원문이 다름: '+cid,'CLAUSE_COMPARE_CONFLICT',P_HOLD);
   if(cl.compare_status==='변경됨'){
    const changes=Array.isArray(input.change_set)?input.change_set:[];
    const change=changes.find(c=>c.clause_id===cid&&c.base_version===cc.base_version&&c.target_version===cc.target_version);
    if(!change||change.old_text!==oldText||change.new_text!==newText)
     return finish(H,'변경 세트와 조항 원문 연결 미확인: '+cid,'CHANGE_LINK_INCOMPLETE',P_HOLD);
    if(cl.is_formula){
     const compact=v=>str(v).replace(/\s/g,'');
     if(change.calc_scope!=='signed_decimal_degrees_fail_condition'||compact(oldText)!=='LAT>|90|orLONG>|180|'||compact(newText)!=='|LAT|>90or|LONG|>180')
      return finish(H,'초판이 지원하는 수식 정정 범위를 벗어남: '+cid,'FORMULA_UNSUPPORTED',P_HOLD);
    }
   }
  }

  // 3. 개정 영향 분류 (answer_id가 아니라 구조화 입력으로만)
  const changed=cited.filter(cid=>str(clauses[cid].compare_status)==='변경됨');
  const cs=coordState(s,spec);
  let impact=null,reason='',reasonCode='';
  if(changed.length){
   let holdReason=null;
   for(const cid of changed){
    const cl=clauses[cid];
    if(cl.is_formula){
     if(cs.ok){
      const oldCond=(cs.lat>90)||(cs.lon>180);
      const newCond=(Math.abs(cs.lat)>90)||(Math.abs(cs.lon)>180);
      base.formula_old_result=oldCond?'Fail':'not-fail';
      base.formula_new_result=newCond?'Fail':'not-fail';
      // 자동 품질: 주장 PASS인데 두 표기 모두 Fail(버전 불변) → 기존 오류 의심
      if(str(s.claimed_result)==='PASS'&&oldCond===true&&newCond===true){quality.push('기존 오류 의심');qsrc.add('auto');}
      if(oldCond!==newCond){impact=C;reason='정정 전후로 해당 Fail 조건식 계산 결과가 달라짐';reasonCode='FORMULA_FLIP';}
      else if(impact!==C){impact=N;reason='해당 Fail 조건식이 두 표기에서 동일한 결과';reasonCode='FORMULA_SAME';}
     }else{holdReason=cs.reason;}
    }else{impact=C;reason='변경된 비수식 조항에 의존 — 보수적 재검토';reasonCode='CHANGED_NONFORMULA';}
   }
   if(impact===null){
    quality.push('근거 연결 불완전');qsrc.add('auto');
    return finish(H,'변경된 수식 조항 의존이나 좌표 계산 입력 부족('+(holdReason||'사유 미상')+')','CALC_INPUT_MISSING',P_HOLD);
   }
  }else{
   impact=N;reason='인용 조항이 모두 동일함(변경 세트 밖) + 연결 확인';reasonCode='SAME_CLAUSE';
  }

  // 4. 권장 경로
  let path;
  if(impact===C)path=P_REV;
  else path=quality.length||preNotes.length?P_QUAL:P_EXCL;
  return finish(impact,reason,reasonCode,path);
 });
}

// 검증 전용: 기대값 파일과 대조. analyze는 이 함수를 호출하지 않으며, 기대값을 분석 입력으로 쓰지 않는다.
function compareToExpected(results,expectedDoc){
 const exp=new Map((expectedDoc&&Array.isArray(expectedDoc.expected)?expectedDoc.expected:[]).map(e=>[str(e.answer_id),e]));
 return results.map(r=>{
  const e=exp.get(r.answer_id);
  const qsMatch=e?str(e.quality_source)===str(r.quality_source):false;
  const ok=!!e&&str(e.revision_impact)===str(r.revision_impact)&&str(e.recommended_path)===str(r.recommended_path)&&qsMatch;
  return {answer_id:r.answer_id,ok,got:{impact:r.revision_impact,path:r.recommended_path,quality_source:r.quality_source},
   expected:e?{impact:str(e.revision_impact),path:str(e.recommended_path),quality_source:str(e.quality_source)}:null};
 });
}

// CSV (내보내기 전용) — 수식 인젝션 방어 유지. 메모리 값은 변경하지 않는다.
function safeCell(v){const s=String(v??'');return /^[\s﻿]*[=+@-]/.test(s)?"'"+s:s;}
function toCSV(rows,headers){
 const cell=v=>'"'+safeCell(v).replace(/"/g,'""')+'"';
 return '﻿'+[headers,...rows.map(r=>headers.map(k=>r[k]??''))].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}

return {analyze,validateInput,compareToExpected,basisHash,toCSV,safeCell,resultColumns,
 statuses:[C,H,N],paths:{P_REV,P_QUAL,P_SRC,P_EXCL,P_HOLD},INPUT_SCHEMA};
})();
if(typeof module!=='undefined')module.exports=DOC;
