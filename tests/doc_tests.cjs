'use strict';
/* 실제 JS 엔진(doc_engine.js)으로 7개 검증을 수행한다. 참조 파이썬 스크립트가 아니라 배포 엔진을 대상으로 한다. */
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const DOC=require(path.join(root,'doc_engine.js'));
const input=JSON.parse(fs.readFileSync(path.join(root,'sea_input.json'),'utf8'));
const expected=JSON.parse(fs.readFileSync(path.join(root,'sea_expected.json'),'utf8'));
const clone=o=>JSON.parse(JSON.stringify(o));
let pass=0,fail=0;const log=[];
function ok(name,cond,detail=''){(cond?pass++:fail++);log.push((cond?'  PASS ':'* FAIL ')+name+(detail?'  — '+detail:''));}

// 1. 실제 JS 출력으로 카드 6개 기대값 항목별 대조
(()=>{
 const res=DOC.analyze(clone(input));
 const cmp=DOC.compareToExpected(res,expected);
 for(const c of cmp)ok('1. 기대값 대조 '+c.answer_id,c.ok,c.ok?'':JSON.stringify({got:c.got,exp:c.expected}));
})();

// 2. answer_id 변경 + 순서 섞기 → 내용 기반 판정 유지
(()=>{
 const mutated=clone(input);
 // 매핑: 원래 id → 새 id, 순서 역전
 const remap={'SEA-01':'ZZ-9','SEA-02':'ZZ-8','SEA-03':'ZZ-7','SEA-04':'ZZ-6','SEA-05':'ZZ-5','SEA-06':'ZZ-4'};
 for(const a of mutated.answers)a.answer_id=remap[a.answer_id];
 mutated.answers.reverse();
 const baseline={};for(const r of DOC.analyze(clone(input)))baseline[r.answer_id]=r;
 const after={};for(const r of DOC.analyze(mutated))after[r.answer_id]=r;
 const inv={};for(const k in remap)inv[remap[k]]=k;
 let allSame=true,bad='';
 for(const newId in after){const orig=inv[newId],b=baseline[orig],x=after[newId];
  if(b.revision_impact!==x.revision_impact||b.recommended_path!==x.recommended_path||b.quality_source!==x.quality_source){allSame=false;bad=newId+'('+orig+')';}}
 ok('2. ID 변경·순서 섞기에도 내용 판정 유지',allSame,bad);
})();

// 3. 버전 누락 / 미대조 조항 / 연결 불완전 → 보류
(()=>{
 const base=clone(input);
 // 3a 버전 누락: SEA-03의 source_version 제거
 const a=clone(base);a.answers=[Object.assign(clone(base.answers[2]),{source_version:null})];
 ok('3a. 버전 누락 → 보류',DOC.analyze(a)[0].revision_impact==='판단 보류');
 // 3b 미대조 조항: 인용 조항의 compare_status 제거
 const b=clone(base);b.clauses.find(c=>c.clause_id==='LOC-EXCEPTION').compare_status='';
 const rb=DOC.analyze(b).find(r=>r.answer_id==='SEA-03');
 ok('3b. 미대조 조항 → 보류',rb.revision_impact==='판단 보류',rb.reason_code);
 // 3c 연결 불완전: evidence_link_status != confirmed
 const c=clone(base);c.answers.find(x=>x.answer_id==='SEA-04').evidence_links[0].link_status='incomplete';
 const rc=DOC.analyze(c).find(r=>r.answer_id==='SEA-04');
 ok('3c. 연결 불완전 → 보류',rc.revision_impact==='판단 보류',rc.reason_code);
})();

// 4. 좌표 누락·빈 문자열·잘못된 자료형을 0으로 계산하지 않음
(()=>{
 const mk=val=>{const m=clone(input);const a=m.answers.find(x=>x.answer_id==='SEA-01');a.structured.lat=val;m.answers=[a];return DOC.analyze(m)[0];};
 for(const [label,val] of [['빈 문자열','' ],['null',null],['문자열 숫자','-91'],['미정의 키',undefined]]){
  const r=mk(val);
  const held=r.revision_impact==='판단 보류'&&r.formula_old_result===''&&r.formula_new_result==='';
  ok('4. 좌표 '+label+' → 0 계산 안 함(보류, 계산값 공란)',held,r.revision_impact+'/old='+r.formula_old_result);
 }
 // 정상 수치는 계산되어야 함(대조군)
 const good=(()=>{const m=clone(input);const a=m.answers.find(x=>x.answer_id==='SEA-01');m.answers=[a];return DOC.analyze(m)[0];})();
 ok('4. (대조군) 정상 좌표는 계산됨',good.formula_old_result==='not-fail'&&good.formula_new_result==='Fail');
})();

// 5. 위도 −91°, 경도 +181° → 구·신 Fail 조건 모두 참(Fail)
(()=>{
 const m=clone(input);const a=m.answers.find(x=>x.answer_id==='SEA-01');
 a.structured.lat=-91;a.structured.lon=181;m.answers=[a];
 const r=DOC.analyze(m)[0];
 ok('5. (−91,181) old=Fail',r.formula_old_result==='Fail',r.formula_old_result);
 ok('5. (−91,181) new=Fail',r.formula_new_result==='Fail',r.formula_new_result);
 ok('5. (−91,181) 두 표기 동일 → 영향 없음',r.revision_impact==='영향 없음',r.revision_impact);
})();

// 6. 가져온 approved:true로 승인 우회 금지
(()=>{
 const m=clone(input);const a=m.answers.find(x=>x.answer_id==='SEA-01');
 a.approved=true;a.approval_status='APPROVED';a.preconfigured_review_notes=[];m.answers=[a];
 const r=DOC.analyze(m)[0];
 ok('6. 외부 approved:true 무시(초기 미승인)',r.approval_status==='UNAPPROVED',r.approval_status);
 // basis_hash가 approved를 포함하지 않는지(승인 추가 전후 동일)
 const m2=clone(input);const a2=m2.answers.find(x=>x.answer_id==='SEA-01');a2.preconfigured_review_notes=[];m2.answers=[a2];
 ok('6. basis_hash는 approved에 영향받지 않음',DOC.analyze(m2)[0].basis_hash===r.basis_hash);
})();

// 7. CSV 수식 방어 — 실제 위험 문자열
(()=>{
 const rows=[{answer_id:'=HYPERLINK("http://x")',reviewer_comment:'+1+2',final_path:'@cmd',x:'-2+3',safe:'정상'}];
 const csv=DOC.toCSV(rows,['answer_id','reviewer_comment','final_path','x','safe']);
 ok('7. = 셀 앞 작은따옴표',csv.includes('"\'=HYPERLINK'));
 ok('7. + 셀 방어',csv.includes('"\'+1+2"'));
 ok('7. @ 셀 방어',csv.includes('"\'@cmd"'));
 ok('7. - 셀 방어',csv.includes('"\'-2+3"'));
 ok('7. 정상 셀은 미변경',csv.includes('"정상"')&&!csv.includes("'정상"));
})();

console.log(log.join('\n'));
console.log(`\n== doc_engine 검증: ${pass} PASS / ${fail} FAIL ==`);
process.exit(fail?1:0);
