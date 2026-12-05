'use strict';
const inputSeed=JSON.parse(document.getElementById('input-data').textContent);
const expectedSeed=JSON.parse(document.getElementById('expected-data').textContent); // 검증에만 사용. analyze는 읽지 않음.
const $=id=>document.getElementById(id);
let inputDoc=null,results=[],review=new Map(),busy=false;
const msg=(t,err=false)=>{const m=$('message');m.textContent=t;m.className=err?'error':'';};
function download(name,text,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function qualityTag(src){return src==='auto'?'규칙 산출':src==='preconfigured'?'사전 구성 메모':src==='mixed'?'규칙+사전 메모':'';}
// 승인 유효성: 저장된 basis_hash가 현재 결과의 basis_hash와 같을 때만 유효
function validApproval(r){const s=review.get(r.answer_id);return !!(s&&s.approved&&s.basis_hash===r.basis_hash);}
function staleApproval(r){const s=review.get(r.answer_id);return !!(s&&s.approved&&s.basis_hash!==r.basis_hash);}
// 의견·경로 편집은 새 승인 행위가 아니다. 근거가 달라진 승인을 되살리지 않는다.
function reviewDraft(r){return {...(review.get(r.answer_id)||{}),approved:validApproval(r),basis_hash:r.basis_hash};}

function analyze(){
 if(!inputDoc){results=[];render();return;}
 try{results=DOC.analyze(inputDoc);}catch(e){results=[];msg('분석 실패: '+e.message,true);render();return;}
 render();
 msg(`${results.length}건 분석 완료 · 규칙 산출(개정 영향·경로)과 사전 구성/사람 메모를 구분 표시 · 과거 PASS 이력은 승인과 별개`);
}
function loadInput(doc,label){inputDoc=doc;review=new Map();$('source').textContent=label;analyze();}

function render(){
 const counts={'재검토 후보':0,'판단 보류':0,'영향 없음':0};
 for(const r of results)counts[r.revision_impact]=(counts[r.revision_impact]||0)+1;
 $('total').textContent=results.length;$('c-cand').textContent=counts['재검토 후보'];$('c-hold').textContent=counts['판단 보류'];$('c-none').textContent=counts['영향 없음'];
 const approved=results.filter(validApproval).length;$('c-appr').textContent=approved;
 $('export-all').disabled=busy||!results.length;$('export-final').disabled=busy||!approved;$('verify').disabled=busy||!results.length;
 const ansById=Object.create(null);if(inputDoc)for(const a of inputDoc.answers)ansById[String(a.answer_id).trim()]=a;
 const body=$('rows');body.replaceChildren();
 const cell=(tr,node)=>{const td=document.createElement('td');if(node==null)td.textContent='';else if(typeof node==='string')td.textContent=node;else td.append(node);tr.append(td);return td;};
 for(const r of results){
  const a=ansById[r.answer_id]||{},s=a.structured||{};
  const tr=document.createElement('tr');
  cell(tr,r.answer_id);
  cell(tr,r.source_version||'(미기재)');
  const badge=document.createElement('span');badge.className='badge '+(r.revision_impact==='재검토 후보'?'candidate':r.revision_impact==='판단 보류'?'hold':'none');badge.textContent=r.revision_impact;cell(tr,badge);
  const q=document.createElement('div');q.textContent=r.quality_issue||'—';if(r.quality_source&&r.quality_source!=='none'){const tag=document.createElement('span');tag.className='src';tag.textContent=qualityTag(r.quality_source);q.append(' ',tag);}cell(tr,q);
  cell(tr,r.recommended_path);
  // 근거/검토 details
  const d=document.createElement('details'),sm=document.createElement('summary'),dl=document.createElement('dl');sm.textContent='근거·계산·메모';d.append(sm,dl);
  const put=(k,v)=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=String(v==null||v===''?'(비어 있음)':v);dl.append(dt,dd);};
  put('질문',a.question);put('기존 답변',a.answer_text);
  put('[사전 구성] 인용 조항 / 연결', r.cited_clause_ids+'  ·  '+r.evidence_link_status);
  for(const cid of a.cited_clause_ids||[]){
   const clause=(inputDoc.clauses||[]).find(c=>c.clause_id===cid);
   const texts=clause&&clause.text_by_version||{};
   put('[등록된 원문] '+cid,`${r.base_version}: ${texts[r.base_version]??'(미등록)'}\n${r.target_version}: ${texts[r.target_version]??'(미등록)'}`);
  }
  put('[사전 구성] 좌표', s.coordinate_space?`${s.coordinate_space} lat=${s.lat} lon=${s.lon} claimed=${s.claimed_result??''}`:'(없음)');
  put('[규칙 산출] 조건식 old→new', (r.formula_old_result||'(계산 생략)')+' → '+(r.formula_new_result||'(계산 생략)'));
  put('[규칙 산출] 판정 이유', r.reason+'  ['+r.reason_code+']');
  put('[규칙 산출] 분류 출처', r.classification_origin);
  const pre=(a.preconfigured_review_notes||[]).map(n=>n.text).join(' / ');put('[사람 메모] 사전 검토', pre||'(없음)');
  put('[이력] 과거 가상 판정', r.prior_review_decision+'  (이번 승인과 별개, 덮어쓰지 않음)');
  cell(tr,d);
  // 승인 영역
  const box=document.createElement('div');box.className='appr';
  const st=review.get(r.answer_id)||{};
  const cb=document.createElement('input');cb.type='checkbox';cb.checked=validApproval(r);cb.disabled=busy;
  cb.setAttribute('aria-label',r.answer_id+' 검토자 승인');
  cb.addEventListener('change',()=>{const prev=review.get(r.answer_id)||{comment:'',final_path:''};review.set(r.answer_id,{...prev,approved:cb.checked,basis_hash:r.basis_hash});render();});
  const lab=document.createElement('label');lab.append(cb,document.createTextNode(' 검토자 승인'));box.append(lab);
  const path=document.createElement('select');for(const p of ['',r.recommended_path,'개정 대응 검토','일반 품질 검토','출처 확인','이번 변경 재검수 제외','보류 해소 필요'].filter((v,i,arr)=>arr.indexOf(v)===i)){const o=document.createElement('option');o.value=p;o.textContent=p||'최종 경로 선택';path.append(o);}
  path.value=st.final_path||'';path.disabled=busy;path.setAttribute('aria-label',r.answer_id+' 최종 경로');
  path.addEventListener('change',()=>{review.set(r.answer_id,{...reviewDraft(r),final_path:path.value});});
  const com=document.createElement('input');com.type='text';com.placeholder='검토 의견';com.value=st.comment||'';com.disabled=busy;com.setAttribute('aria-label',r.answer_id+' 검토 의견');
  com.addEventListener('input',()=>{review.set(r.answer_id,{...reviewDraft(r),comment:com.value});});
  box.append(path,com);
  if(staleApproval(r)){const w=document.createElement('p');w.className='stale';w.textContent='입력/근거 변경으로 이전 승인 무효 — 재확인 필요';box.append(w);}
  cell(tr,box);
  body.append(tr);
 }
 if(!results.length){const tr=document.createElement('tr'),td=cell(tr,'불러온 분석 결과가 없습니다.');td.colSpan=7;}
 $('verify-out').textContent='';
}

function buildResultRows(onlyApproved){
 return results.filter(r=>!onlyApproved||validApproval(r)).map(r=>{
  const st=review.get(r.answer_id)||{};const valid=validApproval(r);
  return {...r,
   approval_status:valid?'APPROVED':'UNAPPROVED',
   reviewer_comment:valid?(st.comment||''):'',
   final_path:valid?(st.final_path||r.recommended_path):''};
 });
}
$('export-all').addEventListener('click',()=>{
 download('sea_result.csv',DOC.toCSV(buildResultRows(false),DOC.resultColumns),'text/csv;charset=utf-8');
 msg('전체 결과 CSV를 내려받았습니다. 승인 열은 현재 검토자 승인 상태를 반영합니다.');});
$('export-final').addEventListener('click',()=>{
 const rows=buildResultRows(true);
 if(!rows.length){msg('승인된 항목이 없습니다. 검토자 승인 후에만 최종 목록에 등록됩니다.',true);return;}
 download('sea_final_list.csv',DOC.toCSV(rows,DOC.resultColumns),'text/csv;charset=utf-8');
 msg(`최종 재검수 목록 CSV(${rows.length}건·승인분만)를 내려받았습니다.`);});

// 검증 모드: 기대값 파일과 대조. 분석기는 이 데이터를 쓰지 않는다.
$('verify').addEventListener('click',()=>{
 const cmp=DOC.compareToExpected(results,expectedSeed);
 const okN=cmp.filter(c=>c.ok).length;
 const lines=cmp.map(c=>`${c.ok?'일치':'불일치'} ${c.answer_id}: got[${c.got.impact}/${c.got.path}/${c.got.quality_source}]`+(c.ok?'':` exp[${c.expected?c.expected.impact+'/'+c.expected.path+'/'+c.expected.quality_source:'없음'}]`));
 $('verify-out').textContent=`기대값 대조 ${okN}/${cmp.length} 일치 (기대값 파일은 검증에만 사용)\n`+lines.join('\n');});

$('load-seed').addEventListener('click',()=>loadInput(JSON.parse(JSON.stringify(inputSeed)),'시연 입력 sea_input.json · 답변 6건'));
$('input-file').addEventListener('change',async()=>{const f=$('input-file').files[0];if(!f)return;busy=true;try{if(f.size>10*1024*1024)throw Error('10 MiB 초과');const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));DOC.validateInput(doc);loadInput(doc,f.name);}catch(e){msg('입력 JSON 오류: '+e.message,true);}finally{busy=false;render();}});
render();
