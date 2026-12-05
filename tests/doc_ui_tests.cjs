'use strict';
// 최소 DOM 대역으로 UI 이벤트와 내보내기를 검증한다. 실제 브라우저 실행이 아니다.
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),input=JSON.parse(fs.readFileSync(path.join(root,'sea_input.json'),'utf8'));
class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.textContent='';this.value='';this.disabled=false;this.checked=false;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
 getAttribute(k){return this.attributes[k]??null;}
 focus(){this.focused=true;}
 addEventListener(k,fn){this.listeners[k]=fn;}
 click(){if(this.listeners.click)this.listeners.click();}
}
const nodes=new Map(),downloads=[];
const document={getElementById(id){if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);},createElement:t=>new Element(t),createTextNode:text=>({textContent:text})};
document.getElementById('input-data').textContent=JSON.stringify(input);
document.getElementById('expected-data').textContent=fs.readFileSync(path.join(root,'sea_expected.json'),'utf8');
const context=vm.createContext({document,console,Blob,TextDecoder,URL:{createObjectURL:()=>'',revokeObjectURL:()=>{}},setTimeout:()=>{}});
vm.runInContext(fs.readFileSync(path.join(root,'doc_engine.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'doc_ui.js'),'utf8'),context);
const api=vm.runInContext('({loadInput,analyze,buildResultRows,validApproval,reviewDraft,selectAnswer,visibleResults, getSelected:()=>selectedId,getResults:()=>results, mutateAnswer:fn=>fn(inputDoc.answers[0]), setReview:(id,v)=>review.set(id,v), getReview:id=>review.get(id), setDownloader:fn=>{download=fn;}})',context);
api.setDownloader((name,text)=>downloads.push({name,text}));
const clone=x=>JSON.parse(JSON.stringify(x));let count=0;
function test(name,fn){fn();count++;console.log('PASS '+name);}
function find(node,predicate){if(predicate(node))return node;for(const child of node.children||[]){const match=find(child,predicate);if(match)return match;}return null;}
function named(label){return [...nodes.values()].map(n=>find(n,x=>x.attributes&&x.attributes['aria-label']===label)).find(Boolean);}
function controls(){const id=api.getSelected();return [named(id+' 검토자 승인'),named(id+' 최종 경로'),named(id+' 검토 의견')];}
function approve(){const box=controls()[0];box.checked=true;box.listeners.change();}
test('시연 입력 6/1/1/4/0',()=>{document.getElementById('load-seed').click();assert.deepEqual(['total','c-cand','c-hold','c-none','c-appr'].map(k=>Number(document.getElementById(k).textContent)),[6,1,1,4,0]);});
test('미승인 최종 목록 비활성·빈 목록',()=>{assert.ok(document.getElementById('export-final').disabled);assert.equal(api.buildResultRows(true).length,0);});
test('외부 승인 상태 가져와도 전건 미승인',()=>{const x=clone(input);x.answers[0].approved=true;x.answers[0].approval_status='APPROVED';api.loadInput(x,'test');assert.equal(api.buildResultRows(true).length,0);});
test('체크박스 승인 후 SEA-01 한 건만 최종 목록',()=>{approve();const rows=api.buildResultRows(true);assert.equal(rows.length,1);assert.equal(rows[0].answer_id,'SEA-01');assert.equal(rows[0].approval_status,'APPROVED');assert.equal(rows[0].final_path,'개정 대응 검토');});
test('전체·최종 CSV 클릭은 서로 다른 범위 내보내기',()=>{document.getElementById('export-all').click();document.getElementById('export-final').click();assert.equal(downloads[0].name,'sea_result.csv');assert.equal(downloads[1].name,'sea_reviewed_actions.csv');assert.ok(downloads[0].text.includes('SEA-06'));assert.ok(!downloads[1].text.includes('SEA-02'));});
test('답변 원문 변경 뒤 재분석하면 승인 무효',()=>{api.mutateAnswer(a=>{a.answer_text+=' 변경';});api.analyze();assert.equal(api.buildResultRows(true).length,0);assert.equal(Number(document.getElementById('c-appr').textContent),0);});
test('의견 입력이 만료 승인을 되살리지 않음',()=>{const com=controls()[2];com.value='검토 중';com.listeners.input();assert.equal(api.buildResultRows(true).length,0);assert.equal(api.getReview('SEA-01').approved,false);});
test('만료 승인 상태에서 경로 편집도 승인 복구 금지',()=>{const r=api.getResults()[0];api.setReview(r.answer_id,{approved:true,basis_hash:'STALE',comment:''});api.analyze();const select=controls()[1];select.value='일반 품질 검토';select.listeners.change();assert.equal(api.buildResultRows(true).length,0);assert.equal(api.getReview('SEA-01').approved,false);});
test('재승인 뒤 위험 의견 CSV 방어·메모리 원형 유지',()=>{approve();const com=controls()[2];com.value='\t=1+1';com.listeners.input();document.getElementById('export-final').click();assert.ok(downloads.at(-1).text.includes("'\t=1+1"));assert.equal(api.getReview('SEA-01').comment,'\t=1+1');});
test('JSON 재로드가 승인과 의견 초기화',()=>{api.loadInput(clone(input),'reload');assert.equal(api.buildResultRows(true).length,0);assert.equal(api.getReview('SEA-01'),undefined);});
test('실제 코드 기준 전체 CSV·검증용 위험 셀 CSV 저장',()=>{fs.mkdirSync(path.join(root,'verification'),{recursive:true});fs.writeFileSync(path.join(root,'verification','sea_result_node.csv'),vm.runInContext('DOC.toCSV(buildResultRows(false),DOC.resultColumns)',context));const values=['=1+1','+1+1','-1+1','@SUM(1,1)','   =1+1','\t=1+1','\uFEFF=1+1','','정상 한글','쉼표,포함','따옴표 "포함"','첫 줄\n둘째 줄'];context.__cases=values;fs.writeFileSync(path.join(root,'verification','csv_serialization_node.csv'),vm.runInContext('DOC.toCSV(__cases.map((v,i)=>({case_id:i,reviewer_comment:v})),["case_id","reviewer_comment"])',context));});
const textOf=node=>String(node.textContent||'')+(node.children||[]).map(textOf).join(' ');
const fresh=()=>api.loadInput(clone(input),'test');
const setFilter=(id,value,event='change')=>{const n=document.getElementById(id);n.value=value;n.listeners[event]();};
test('목록 선택은 상세만 전환하고 승인하지 않음',()=>{fresh();named('SEA-02 상세 검토').click();assert.equal(api.getSelected(),'SEA-02');assert.equal(api.buildResultRows(true).length,0);assert.equal(document.getElementById('detail-heading').textContent,'SEA-02');});
test('구·신 원문을 별도 카드로 보존',()=>{api.selectAnswer('SEA-01');const body=document.getElementById('detail-body');const old=find(body,n=>n.className==='version-card old'),next=find(body,n=>n.className==='version-card new');assert.ok(textOf(old).includes('LAT > |90|'));assert.ok(textOf(next).includes('|LAT| > 90'));assert.ok(textOf(body).includes('Fail 조건 미충족'));});
test('기술 정보 기본 접힘·판정 코드 유지',()=>{const t=find(document.getElementById('detail-body'),n=>n.tagName==='details');assert.equal(t.open,false);assert.ok(textOf(t).includes('FORMULA_FLIP'));assert.ok(textOf(t).includes('confirmed'));});
test('이전·다음 이동은 승인 상태를 바꾸지 않음',()=>{document.getElementById('next-item').click();assert.equal(api.getSelected(),'SEA-02');document.getElementById('prev-item').click();assert.equal(api.getSelected(),'SEA-01');assert.equal(api.buildResultRows(true).length,0);});
test('다른 답변을 봐도 의견·경로 초안 보존',()=>{const [,path,comment]=controls();path.value='일반 품질 검토';path.listeners.change();comment.value='근거 추가 확인';comment.listeners.input();api.selectAnswer('SEA-02');api.selectAnswer('SEA-01');assert.equal(controls()[1].value,'일반 품질 검토');assert.equal(controls()[2].value,'근거 추가 확인');assert.equal(api.buildResultRows(true).length,0);});
test('검색은 답변 본문도 찾고 전체 집계를 유지',()=>{setFilter('search-input','Test Exception','input');assert.equal(api.visibleResults().length,1);assert.equal(api.getSelected(),'SEA-03');assert.equal(Number(document.getElementById('total').textContent),6);});
test('검색 결과 없음은 상세·승인 영역 비움',()=>{setFilter('search-input','NO_MATCH_987654','input');assert.equal(api.getSelected(),null);assert.equal(document.getElementById('review-footer').hidden,true);assert.ok(document.getElementById('approve-next').disabled);});
test('권장 경로 필터는 품질 검토 2건만 표시',()=>{fresh();setFilter('path-filter','일반 품질 검토');assert.deepEqual(Array.from(api.visibleResults(),r=>r.answer_id),['SEA-02','SEA-06']);});
test('승인하고 다음은 현재 한 건만 승인',()=>{fresh();document.getElementById('approve-next').click();assert.equal(api.getSelected(),'SEA-02');assert.equal(api.buildResultRows(true).length,1);assert.equal(api.buildResultRows(true)[0].answer_id,'SEA-01');assert.equal(controls()[0].checked,false);});
test('필터 안 마지막 승인 뒤 다른 건을 자동 승인하지 않음',()=>{fresh();setFilter('impact-filter','재검토 후보');setFilter('review-filter','unapproved');document.getElementById('approve-next').click();assert.equal(api.visibleResults().length,0);assert.equal(api.getSelected(),null);assert.equal(api.buildResultRows(true).length,1);assert.equal(Number(document.getElementById('c-appr').textContent),1);});
test('필터는 전체·승인분 내보내기 범위를 바꾸지 않음',()=>{document.getElementById('export-all').click();assert.ok(downloads.at(-1).text.includes('SEA-06'));document.getElementById('export-final').click();assert.ok(downloads.at(-1).text.includes('SEA-01'));assert.ok(!downloads.at(-1).text.includes('SEA-06'));});
test('좁은 화면의 목록·상세 전환 상태는 검토 데이터와 독립',()=>{fresh();assert.equal(document.getElementById('workspace').getAttribute('data-mobile-view'),'list');api.selectAnswer('SEA-04');assert.equal(document.getElementById('workspace').getAttribute('data-mobile-view'),'detail');document.getElementById('back-to-list').click();assert.equal(document.getElementById('workspace').getAttribute('data-mobile-view'),'list');assert.equal(api.getSelected(),'SEA-04');assert.equal(api.buildResultRows(true).length,0);});
test('잘못된 입력의 가져오기 실패가 기존 승인을 삭제하지 않음',()=>{fresh();approve();assert.throws(()=>api.loadInput({},'bad'));assert.equal(api.buildResultRows(true).length,1);assert.equal(api.getResults().length,6);});
test('빈 입력도 상세·내보내기 없이 정상 렌더',()=>{const x=clone(input);x.answers=[];api.loadInput(x,'empty');assert.equal(api.getResults().length,0);assert.equal(document.getElementById('review-footer').hidden,true);assert.ok(document.getElementById('export-all').disabled);});
test('사용자 원문은 HTML로 실행하지 않고 텍스트로 렌더',()=>{const x=clone(input);x.answers[0].question='<img src=x onerror=alert(1)>';x.answers[0].answer_text='<script>alert(1)</script>';api.loadInput(x,'untrusted');assert.ok(textOf(document.getElementById('detail-body')).includes('<script>alert(1)</script>'));assert.equal(find(document.getElementById('detail-body'),n=>['script','img'].includes(n.tagName)),null);});
test('재로드하면 필터·의견·승인·선택을 초기화',()=>{setFilter('search-input','SEA-02','input');fresh();assert.equal(document.getElementById('search-input').value,'');assert.equal(api.getSelected(),'SEA-01');assert.equal(api.buildResultRows(true).length,0);});
test('ID 중복 보류 건은 잘못된 일괄 승인 방지',()=>{const x=clone(input);x.answers[1].answer_id='SEA-01';api.loadInput(x,'duplicate');assert.equal(controls()[0].disabled,true);assert.ok(document.getElementById('approve-next').disabled);document.getElementById('approve-next').click();assert.equal(api.buildResultRows(true).length,0);});
test('승인 해제와 승인 필터가 현재 상태를 반영',()=>{fresh();approve();setFilter('review-filter','approved');assert.equal(api.visibleResults().length,1);const box=controls()[0];box.checked=false;box.listeners.change();assert.equal(api.visibleResults().length,0);assert.equal(api.buildResultRows(true).length,0);});
test('영향 없음 4건 모두 판정 근거 안에 정확성 비보증 고지·품질평가 안내 분리',()=>{
 fresh();
 for(const id of ['SEA-02','SEA-03','SEA-04','SEA-06']){
  api.selectAnswer(id);const body=document.getElementById('detail-body'),reason=find(body,n=>n.className==='reason-card'),note=find(reason,n=>n.className==='reason-scope-note');
  assert.ok(note,id+' reason-card 고지');assert.equal(note.textContent,'이번 개정(수식 정정)의 영향만 판단한 결과입니다. 답변의 정확성을 보증하지 않습니다.');
  assert.equal(textOf(body).split('답변의 정확성을 보증하지 않습니다.').length-1,1,id+' 고지 중복 없음');
  assert.equal(textOf(body).includes('별도 품질 평가는 수행하지 않았습니다.'),['SEA-03','SEA-04'].includes(id));
 }
 for(const id of ['SEA-01','SEA-05']){api.selectAnswer(id);assert.equal(find(document.getElementById('detail-body'),n=>n.className==='reason-scope-note'),null);}
});
test('보류 승인·조치 목록 내보내기에도 보류·출처 확인 유지',()=>{
 fresh();api.selectAnswer('SEA-05');assert.equal(controls()[0].disabled,false);const notice=document.getElementById('hold-approval-note');assert.equal(notice.hidden,false);assert.ok(notice.textContent.includes('출처 확인'));assert.ok(notice.textContent.includes('보류 해소를 뜻하지 않습니다.'));
 approve();const rows=api.buildResultRows(true);assert.equal(rows.length,1);const r=rows[0];assert.equal(r.answer_id,'SEA-05');assert.equal(r.revision_impact,'판단 보류');assert.equal(r.recommended_path,'출처 확인');assert.equal(r.final_path,'출처 확인');assert.equal(r.approval_status,'APPROVED');
 assert.deepEqual(['total','c-cand','c-hold','c-none','c-appr'].map(k=>Number(document.getElementById(k).textContent)),[6,1,1,4,1]);
 document.getElementById('export-final').click();assert.equal(downloads.at(-1).name,'sea_reviewed_actions.csv');assert.ok(document.getElementById('message').textContent.includes('보류 해소를 뜻하지 않습니다.'));
 fs.writeFileSync(path.join(root,'verification','sea_reviewed_actions_node.csv'),downloads.at(-1).text);api.selectAnswer('SEA-02');assert.equal(document.getElementById('hold-approval-note').hidden,true);
});
console.log(`\nUI 소스 기반 검증: ${count} PASS / 0 FAIL (실제 브라우저 아님)`);
