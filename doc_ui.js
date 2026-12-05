'use strict';
const inputSeed=JSON.parse(document.getElementById('input-data').textContent);
const expectedSeed=JSON.parse(document.getElementById('expected-data').textContent); // 검증 전용. 분석 입력에 쓰지 않는다.
const $=id=>document.getElementById(id);
let inputDoc=null,results=[],review=new Map(),busy=false,selectedId=null,mobileView='list',answerIndex=new Map();
const technicalOpen=new Map();
const str=v=>String(v??'').trim();
const el=(tag,className='',text)=>{const n=document.createElement(tag);n.className=className;if(text!==undefined)n.textContent=String(text);return n;};
const msg=(t,err=false)=>{const n=$('message');n.textContent=t;n.className='message'+(err?' error':'');};
function download(name,text,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function qualityTag(src){return src==='auto'?'규칙 산출':src==='preconfigured'?'사전 구성 메모':src==='mixed'?'규칙 + 사람 메모':'별도 평가 없음';}
function validApproval(r){const s=review.get(r.answer_id);return !!(s&&s.approved&&s.basis_hash===r.basis_hash);}
function staleApproval(r){const s=review.get(r.answer_id);return !!(s&&s.approved&&s.basis_hash!==r.basis_hash);}
function reviewDraft(r){return {...(review.get(r.answer_id)||{}),approved:validApproval(r),basis_hash:r.basis_hash};}
function canApprove(r){return !!r&&r.reason_code!=='INVALID_ID';}
function indexAnswers(){answerIndex=new Map();for(const a of inputDoc&&inputDoc.answers||[]){if(a&&!answerIndex.has(str(a.answer_id)))answerIndex.set(str(a.answer_id),a);}}
function answerFor(r){return answerIndex.get(r.answer_id)||{};}
function selectedResult(){return results.find(r=>r.answer_id===selectedId)||null;}
function impactBadge(r){return el('span','badge '+(r.revision_impact==='재검토 후보'?'candidate':r.revision_impact==='판단 보류'?'hold':'none'),r.revision_impact);}
function visibleResults(){
 const query=str($('search-input').value).toLocaleLowerCase(),impact=$('impact-filter').value,state=$('review-filter').value,path=$('path-filter').value;
 return results.filter(r=>{
  if(impact&&r.revision_impact!==impact)return false;
  if(path&&r.recommended_path!==path)return false;
  if(state==='approved'&&!validApproval(r))return false;
  if(state==='unapproved'&&validApproval(r))return false;
  const a=answerFor(r);
  return !query||[r.answer_id,r.source_version,a.question,a.answer_text,r.quality_issue].some(v=>String(v??'').toLocaleLowerCase().includes(query));
 });
}
function analyze(){
 if(!inputDoc){results=[];render();return;}
 try{results=DOC.analyze(inputDoc);indexAnswers();render();msg(`${results.length}건 분석 완료 · 목록에서 답변을 선택해 근거를 확인하세요.`);}
 catch(e){results=[];render();msg('분석 실패: '+e.message,true);}
}
function loadInput(doc,label){
 const next=DOC.analyze(doc); // 실패한 가져오기로 기존 검토 상태를 덮어쓰지 않는다.
 inputDoc=doc;results=next;indexAnswers();review=new Map();selectedId=null;mobileView='list';technicalOpen.clear();
 for(const id of ['search-input','impact-filter','review-filter','path-filter'])$(id).value='';
 $('source').textContent=label+' · 사전 구성 입력 · 새로고침·재로드 시 승인 초기화';
 $('verify-out').textContent='';render();msg(`${results.length}건 분석 완료 · 답변 선택은 승인이 아닙니다. 근거를 확인한 뒤 승인하세요.`);
}
function updateCounts(){
 const counts={'재검토 후보':0,'판단 보류':0,'영향 없음':0};
 for(const r of results)counts[r.revision_impact]=(counts[r.revision_impact]||0)+1;
 $('total').textContent=results.length;$('c-cand').textContent=counts['재검토 후보'];$('c-hold').textContent=counts['판단 보류'];$('c-none').textContent=counts['영향 없음'];
 const approved=results.filter(validApproval).length;$('c-appr').textContent=approved;
 $('export-all').disabled=busy||!results.length;$('export-final').disabled=busy||!approved;$('verify').disabled=busy||!results.length;
 $('load-seed').disabled=busy;$('input-file').disabled=busy;
}
function renderList(){
 const body=$('rows'),scroll=body.scrollTop||0,visible=visibleResults();body.replaceChildren();
 $('visible-count').textContent=`${visible.length} / ${results.length}건`;
 if(!visible.length){const empty=el('li','empty');empty.append(el('strong','',results.length?'조건에 맞는 답변이 없습니다':'아직 불러온 답변이 없습니다'),el('span','',results.length?'검색어나 필터를 변경해보세요.':'상단에서 시연 입력 또는 JSON을 불러오세요.'));body.append(empty);}
 for(const r of visible){
  const a=answerFor(r),li=el('li','answer-row'),button=el('button','answer-item'+(r.answer_id===selectedId?' selected':''));
  button.type='button';button.disabled=busy;button.setAttribute('aria-label',r.answer_id+' 상세 검토');button.setAttribute('aria-current',r.answer_id===selectedId?'true':'false');
  const meta=el('div','item-meta');meta.append(el('span','answer-id',r.answer_id||'ID 없음'),el('span','',r.source_version||'버전 미기재'));
  const bottom=el('div','item-bottom'),state=el('span','review-state'+(validApproval(r)?' done':staleApproval(r)?' stale':''),validApproval(r)?'승인됨':staleApproval(r)?'재확인 필요':'미승인');
  bottom.append(impactBadge(r),state);
  button.append(meta,el('p','item-question',a.question||'질문이 등록되지 않았습니다.'),bottom);
  if(r.quality_source!=='none')button.append(el('p','item-quality',r.quality_source==='auto'?'추가 품질 이슈 · 규칙 산출':r.quality_source==='mixed'?'추가 품질 이슈 · 규칙 + 사람 메모':'사전 검토 메모 있음'));
  button.addEventListener('click',()=>selectAnswer(r.answer_id));li.append(button);body.append(li);
 }
 body.scrollTop=scroll;
}
function section(title,origin='',human=false){const box=el('section','review-section'),head=el('div','section-heading');head.append(el('h3','',title));if(origin)head.append(el('span','origin'+(human?' human':''),origin));box.append(head);return box;}
function renderDetail(){
 const r=selectedResult(),body=$('detail-body'),oldId=body.getAttribute('data-answer-id'),scroll=oldId===selectedId?(body.scrollTop||0):0;
 body.replaceChildren();$('detail-badge').replaceChildren();$('review-fields').replaceChildren();$('approval-control').replaceChildren();
 $('review-footer').hidden=!r;$('prev-item').disabled=true;$('next-item').disabled=true;$('approve-next').disabled=true;
 if(!r){$('detail-heading').textContent='상세 검토';$('detail-source').textContent=results.length?'검색·필터 조건에 맞는 답변을 선택하세요.':'왼쪽 목록에서 답변을 선택하세요.';const empty=el('div','empty');empty.append(el('strong','','검토할 답변을 선택하세요'),el('span','','선택한 답변의 변경 근거·계산·메모가 여기에 표시됩니다.'));body.append(empty);return;}
 const a=answerFor(r),s=a.structured||{},st=review.get(r.answer_id)||{},visible=visibleResults(),index=visible.findIndex(x=>x.answer_id===r.answer_id);
 body.setAttribute('data-answer-id',r.answer_id);$('detail-heading').textContent=r.answer_id;$('detail-badge').append(impactBadge(r));$('detail-source').textContent=`출처 ${r.source_version||'버전 미기재'} · ${r.base_version} → ${r.target_version} 비교`;
 const reason=el('div','reason-card'+(r.revision_impact==='판단 보류'?' is-hold':'')),reasonTop=el('div','reason-top');reasonTop.append(el('h3','','판정 근거'),el('span','origin','규칙 산출'));reason.append(reasonTop,el('p','reason-text',r.reason));
 if(r.revision_impact==='영향 없음')reason.append(el('p','reason-scope-note','이번 개정(수식 정정)의 영향만 판단한 결과입니다. 답변의 정확성을 보증하지 않습니다.'));
 const recommended=el('p','recommended');recommended.append(document.createTextNode('권장 처리  '),el('b','',r.recommended_path));reason.append(recommended);body.append(reason);
 const answer=section('검토할 답변');answer.append(el('div','field-caption','질문'),el('p','question-text',a.question||'(미등록)'),el('div','field-caption','기존 답변'),el('div','answer-text',a.answer_text||'(미등록)'));body.append(answer);
 const comparison=section('매뉴얼 개정 전후','등록된 원문'),cited=Array.isArray(a.cited_clause_ids)?a.cited_clause_ids:[];
 for(const cid of cited){
  const clause=(inputDoc.clauses||[]).find(c=>c&&c.clause_id===cid),texts=clause&&clause.text_by_version||{},block=el('div','clause'),heading=el('div','clause-heading');
  heading.append(el('span','',clause&&clause.label||'근거 조항'),el('span','clause-status',clause&&clause.compare_status||'미대조'));block.append(heading);const grid=el('div','compare-grid');
  for(const [version,label,kind] of [[r.base_version,'개정 전','old'],[r.target_version,'개정 후','new']]){
   const card=el('div','version-card '+kind),head=el('div','version-label');head.append(el('b','',version),el('span','',label));card.append(head,el(clause&&clause.is_formula?'pre':'p',clause&&clause.is_formula?'clause-formula':'clause-text',texts[version]||'원문 미등록'));
   const doc=(inputDoc.documents||[]).find(d=>d&&d.version_id===version),url=doc&&doc.source_url;
   if(typeof url==='string'&&/^https?:\/\//i.test(url)){const link=el('a','source-link','매뉴얼 원문 열기 ↗');link.setAttribute('href',url);link.setAttribute('target','_blank');link.setAttribute('rel','noopener noreferrer');card.append(link);}grid.append(card);
  }
  block.append(grid);comparison.append(block);
 }
 if(!cited.length)comparison.append(el('p','no-calculation','근거 조항이 등록되지 않았습니다.'));body.append(comparison);
 const calc=section('조건식 계산','규칙 산출');
 if(r.formula_old_result&&r.formula_new_result){
  const chips=el('div','coordinate-chips');chips.append(el('span','coordinate-chip',`위도 ${s.lat}°`),el('span','coordinate-chip',`경도 ${s.lon}°`));calc.append(chips);
  const grid=el('div','calc-grid');for(const [version,value] of [[r.base_version,r.formula_old_result],[r.target_version,r.formula_new_result]]){const card=el('div','calc-card');card.append(el('p','calc-label',version+' 표기 기준'),el('p','calc-result'+(value==='Fail'?' fail':''),value==='Fail'?'Fail 조건 충족':'Fail 조건 미충족'));grid.append(card);}calc.append(grid,el('p','calc-note','해당 Fail 조건식의 계산 결과입니다. 테스트 전체의 통과·반려를 확정하지 않습니다.'));
 }else calc.append(el('p','no-calculation','이 항목은 조건식 계산을 수행하지 않았습니다. 판정 근거와 등록된 조항을 확인하세요.'));body.append(calc);
 const preNotes=(Array.isArray(a.preconfigured_review_notes)?a.preconfigured_review_notes:[]).map(n=>str(n&&n.text)).filter(Boolean);
 if(r.quality_source==='auto'||r.quality_source==='mixed'){const quality=section('추가 품질 이슈','규칙 산출'),list=el('ul','memo-list');for(const text of String(r.quality_issue||'').split('|').filter(t=>t&&!preNotes.includes(t)))list.append(el('li','',text));quality.append(list);body.append(quality);}
 if(preNotes.length){const memo=section('검토자가 확인할 점','사전 작성 사람 메모',true);memo.className+=' human-card';const list=el('ul','memo-list');for(const text of preNotes)list.append(el('li','',text));memo.append(list);body.append(memo);}
 if(r.quality_source==='none')body.append(el('p','calc-note','별도 품질 평가는 수행하지 않았습니다.'));
 const technical=el('details','tech-details'),summary=el('summary','','데이터·판정 기록 보기'),dl=el('dl','technical');technical.open=technicalOpen.get(r.answer_id)||false;technical.addEventListener('toggle',()=>technicalOpen.set(r.answer_id,technical.open));
 const put=(k,v)=>dl.append(el('dt','',k),el('dd','',v==null||v===''?'(비어 있음)':v));
 put('인용 조항',r.cited_clause_ids);put('연결 상태',r.evidence_link_status);put('입력 좌표계',s.coordinate_space);put('입력 좌표',`lat=${s.lat??''}, lon=${s.lon??''}`);put('기존 답변 주장',s.claimed_result);put('조건식 old → new',(r.formula_old_result||'(생략)')+' → '+(r.formula_new_result||'(생략)'));put('판정 코드',r.reason_code);put('분류 출처',r.classification_origin);put('품질 이슈 출처',r.quality_source);put('과거 가상 판정',r.prior_review_decision);put('과거 이력 메모',a.prior_review&&a.prior_review.note);put('승인 기준 지문',r.basis_hash);put('저장된 승인 지문',st.basis_hash);technical.append(summary,dl);body.append(technical);
 const pathLabel=el('label','','최종 처리 경로'),path=el('select');for(const p of ['',r.recommended_path,...Object.values(DOC.paths)].filter((v,i,arr)=>arr.indexOf(v)===i)){const option=el('option','',p||'권장 경로 사용: '+r.recommended_path);option.value=p;path.append(option);}path.value=st.final_path||'';path.disabled=busy;path.setAttribute('aria-label',r.answer_id+' 최종 경로');path.addEventListener('change',()=>review.set(r.answer_id,{...reviewDraft(r),final_path:path.value}));pathLabel.append(path);
 const commentLabel=el('label','','검토 의견'),comment=el('textarea');comment.value=st.comment||'';comment.placeholder='확인한 내용이나 처리 이유를 기록하세요.';comment.disabled=busy;comment.setAttribute('aria-label',r.answer_id+' 검토 의견');comment.addEventListener('input',()=>review.set(r.answer_id,{...reviewDraft(r),comment:comment.value}));commentLabel.append(comment);$('review-fields').append(pathLabel,commentLabel);
 $('hold-approval-note').hidden=r.revision_impact!=='판단 보류';
 $('hold-approval-note').textContent=r.revision_impact==='판단 보류'?`이 항목은 판단 보류입니다. 승인은 ‘${r.recommended_path}’ 처리 경로와 분류를 확인하는 의미이며, 보류 해소를 뜻하지 않습니다.`:'';
 const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=validApproval(r);checkbox.disabled=busy||!canApprove(r);checkbox.setAttribute('aria-label',r.answer_id+' 검토자 승인');checkbox.addEventListener('change',()=>{if(!canApprove(r))return;review.set(r.answer_id,{...(review.get(r.answer_id)||{}),approved:checkbox.checked,basis_hash:r.basis_hash});render();});const label=el('label','approval-check');label.append(checkbox,document.createTextNode(' 검토자 승인'));$('approval-control').append(label);
 $('stale-warning').hidden=!staleApproval(r);$('prev-item').disabled=busy||index<=0;$('next-item').disabled=busy||index<0||index>=visible.length-1;$('approve-next').disabled=busy||!canApprove(r);$('item-position').textContent=index>=0?`${index+1} / ${visible.length}`:'';body.scrollTop=scroll;
}
function render(){const visible=visibleResults();if(!visible.some(r=>r.answer_id===selectedId))selectedId=visible.length?visible[0].answer_id:null;$('workspace').setAttribute('data-mobile-view',mobileView);updateCounts();renderList();renderDetail();}
function selectAnswer(id){if(!visibleResults().some(r=>r.answer_id===id))return;selectedId=id;mobileView='detail';render();if(typeof $('detail-heading').focus==='function')$('detail-heading').focus({preventScroll:true});}
function moveSelection(delta){const visible=visibleResults(),index=visible.findIndex(r=>r.answer_id===selectedId),next=visible[index+delta];if(next)selectAnswer(next.answer_id);}
function approveAndNext(){
 const r=selectedResult();if(!canApprove(r)||busy)return;const before=visibleResults(),index=before.findIndex(x=>x.answer_id===r.answer_id);
 review.set(r.answer_id,{...(review.get(r.answer_id)||{}),approved:true,basis_hash:r.basis_hash});
 const after=visibleResults(),afterIds=new Set(after.map(x=>x.answer_id));
 const next=before.slice(index+1).find(x=>afterIds.has(x.answer_id)&&!validApproval(x))||after.find(x=>x.answer_id!==r.answer_id&&!validApproval(x));
 if(next)selectedId=next.answer_id;render();msg(next?`${r.answer_id} 승인 완료 · 다음 미승인 답변 ${next.answer_id}을 확인하세요.`:`${r.answer_id} 승인 완료 · 현재 필터에서 남은 미승인 답변이 없습니다.`);
}
function buildResultRows(onlyApproved){return results.filter(r=>!onlyApproved||validApproval(r)).map(r=>{const st=review.get(r.answer_id)||{},valid=validApproval(r);return {...r,approval_status:valid?'APPROVED':'UNAPPROVED',reviewer_comment:valid?(st.comment||''):'',final_path:valid?(st.final_path||r.recommended_path):''};});}
$('export-all').addEventListener('click',()=>{download('sea_result.csv',DOC.toCSV(buildResultRows(false),DOC.resultColumns),'text/csv;charset=utf-8');msg('전체 결과 CSV를 내려받았습니다. 현재 승인 상태를 반영합니다.');});
$('export-final').addEventListener('click',()=>{const rows=buildResultRows(true);if(!rows.length){msg('승인된 항목이 없습니다. 분류·처리 경로를 확인하고 검토자 승인 후 내보내세요.',true);return;}download('sea_reviewed_actions.csv',DOC.toCSV(rows,DOC.resultColumns),'text/csv;charset=utf-8');msg(`승인된 검토·조치 목록 CSV ${rows.length}건을 내려받았습니다. ‘승인’은 분류·처리 경로를 검토자가 확인했다는 의미이며, 보류 해소를 뜻하지 않습니다.`);});
$('verify').addEventListener('click',()=>{const cmp=DOC.compareToExpected(results,expectedSeed),ok=cmp.filter(c=>c.ok).length;$('verify-out').textContent=`기대값 대조 ${ok}/${cmp.length} 일치 (검증 전용)\n`+cmp.map(c=>`${c.ok?'일치':'불일치'} ${c.answer_id}: ${c.got.impact} / ${c.got.path} / ${c.got.quality_source}`).join('\n');});
$('load-seed').addEventListener('click',()=>loadInput(JSON.parse(JSON.stringify(inputSeed)),'시연 입력 sea_input.json · 답변 6건'));
$('input-file').addEventListener('change',async()=>{const f=$('input-file').files[0];if(!f)return;busy=true;render();try{if(f.size>10*1024*1024)throw Error('10 MiB 초과');const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));DOC.validateInput(doc);loadInput(doc,f.name);}catch(e){msg('입력 JSON 오류: '+e.message,true);}finally{busy=false;render();}});
for(const id of ['search-input','impact-filter','review-filter','path-filter'])$(id).addEventListener(id==='search-input'?'input':'change',()=>render());
$('prev-item').addEventListener('click',()=>moveSelection(-1));$('next-item').addEventListener('click',()=>moveSelection(1));$('approve-next').addEventListener('click',approveAndNext);$('back-to-list').addEventListener('click',()=>{mobileView='list';$('workspace').setAttribute('data-mobile-view','list');});
render();
