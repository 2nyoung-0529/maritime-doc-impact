'use strict';
// 최소 DOM 대역으로 UI 이벤트와 내보내기를 검증한다. 실제 브라우저 실행이 아니다.
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),input=JSON.parse(fs.readFileSync(path.join(root,'sea_input.json'),'utf8'));
class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.textContent='';this.value='';this.disabled=false;this.checked=false;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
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
const api=vm.runInContext('({loadInput,analyze,buildResultRows,validApproval,reviewDraft, getResults:()=>results, mutateAnswer:fn=>fn(inputDoc.answers[0]), setReview:(id,v)=>review.set(id,v), getReview:id=>review.get(id), setDownloader:fn=>{download=fn;}})',context);
api.setDownloader((name,text)=>downloads.push({name,text}));
const clone=x=>JSON.parse(JSON.stringify(x));let count=0;
function test(name,fn){fn();count++;console.log('PASS '+name);}
function row(){return document.getElementById('rows').children[0];}
function controls(){return row().children[6].children[0].children;}
function approve(){const box=controls()[0].children[0];box.checked=true;box.listeners.change();}
test('시연 입력 6/1/1/4/0',()=>{document.getElementById('load-seed').click();assert.deepEqual(['total','c-cand','c-hold','c-none','c-appr'].map(k=>Number(document.getElementById(k).textContent)),[6,1,1,4,0]);});
test('미승인 최종 목록 비활성·빈 목록',()=>{assert.ok(document.getElementById('export-final').disabled);assert.equal(api.buildResultRows(true).length,0);});
test('외부 승인 상태 가져와도 전건 미승인',()=>{const x=clone(input);x.answers[0].approved=true;x.answers[0].approval_status='APPROVED';api.loadInput(x,'test');assert.equal(api.buildResultRows(true).length,0);});
test('체크박스 승인 후 SEA-01 한 건만 최종 목록',()=>{approve();const rows=api.buildResultRows(true);assert.equal(rows.length,1);assert.equal(rows[0].answer_id,'SEA-01');assert.equal(rows[0].approval_status,'APPROVED');assert.equal(rows[0].final_path,'개정 대응 검토');});
test('전체·최종 CSV 클릭은 서로 다른 범위 내보내기',()=>{document.getElementById('export-all').click();document.getElementById('export-final').click();assert.equal(downloads[0].name,'sea_result.csv');assert.equal(downloads[1].name,'sea_final_list.csv');assert.ok(downloads[0].text.includes('SEA-06'));assert.ok(!downloads[1].text.includes('SEA-02'));});
test('답변 원문 변경 뒤 재분석하면 승인 무효',()=>{api.mutateAnswer(a=>{a.answer_text+=' 변경';});api.analyze();assert.equal(api.buildResultRows(true).length,0);assert.equal(Number(document.getElementById('c-appr').textContent),0);});
test('의견 입력이 만료 승인을 되살리지 않음',()=>{const com=controls()[2];com.value='검토 중';com.listeners.input();assert.equal(api.buildResultRows(true).length,0);assert.equal(api.getReview('SEA-01').approved,false);});
test('만료 승인 상태에서 경로 편집도 승인 복구 금지',()=>{const r=api.getResults()[0];api.setReview(r.answer_id,{approved:true,basis_hash:'STALE',comment:''});api.analyze();const select=controls()[1];select.value='일반 품질 검토';select.listeners.change();assert.equal(api.buildResultRows(true).length,0);assert.equal(api.getReview('SEA-01').approved,false);});
test('재승인 뒤 위험 의견 CSV 방어·메모리 원형 유지',()=>{approve();const com=controls()[2];com.value='\t=1+1';com.listeners.input();document.getElementById('export-final').click();assert.ok(downloads.at(-1).text.includes("'\t=1+1"));assert.equal(api.getReview('SEA-01').comment,'\t=1+1');});
test('JSON 재로드가 승인과 의견 초기화',()=>{api.loadInput(clone(input),'reload');assert.equal(api.buildResultRows(true).length,0);assert.equal(api.getReview('SEA-01'),undefined);});
test('실제 코드 기준 전체 CSV·검증용 위험 셀 CSV 저장',()=>{fs.mkdirSync(path.join(root,'verification'),{recursive:true});fs.writeFileSync(path.join(root,'verification','sea_result_node.csv'),vm.runInContext('DOC.toCSV(buildResultRows(false),DOC.resultColumns)',context));const values=['=1+1','+1+1','-1+1','@SUM(1,1)','   =1+1','\t=1+1','\uFEFF=1+1','','정상 한글','쉼표,포함','따옴표 "포함"','첫 줄\n둘째 줄'];context.__cases=values;fs.writeFileSync(path.join(root,'verification','csv_serialization_node.csv'),vm.runInContext('DOC.toCSV(__cases.map((v,i)=>({case_id:i,reviewer_comment:v})),["case_id","reviewer_comment"])',context));});
console.log(`\nUI 소스 기반 검증: ${count} PASS / 0 FAIL (실제 브라우저 아님)`);
