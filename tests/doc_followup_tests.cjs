'use strict';
// 후속 검증: 승인 지문 누락과 CSV 바이트·직렬화. 브라우저 테스트가 아니다.
const assert=require('assert/strict'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),DOC=require(path.join(root,'doc_engine.js'));
const input=JSON.parse(fs.readFileSync(path.join(root,'sea_input.json'),'utf8'));
const clone=x=>JSON.parse(JSON.stringify(x));
let count=0;
function test(name,fn){fn();count++;console.log('PASS '+name);}
const initial=DOC.analyze(input),hash=initial[0].basis_hash;
for(const [name,mutate] of [
 ['답변 원문',x=>x.answers[0].answer_text+=' 변경'],
 ['질문',x=>x.answers[0].question+=' 변경'],
 ['조항 원문',x=>x.clauses[0].text_by_version['v2.1']+=' 변경'],
 ['사람 메모',x=>x.answers[0].preconfigured_review_notes[0].text+=' 변경'],
 ['문서 출처',x=>x.documents[0].source_url+='&changed=1'],
 ['변경 세트',x=>x.change_set[0].intent+=' 변경'],
 ['좌표 계산 명세',x=>x.coordinate_calc_spec.note+=' 변경']
])test(name+' 변경 시 승인 지문 변경',()=>{const x=clone(input);mutate(x);assert.notEqual(DOC.analyze(x)[0].basis_hash,hash);});
test('외부 승인 필드는 지문·초기 승인에 영향 없음',()=>{const x=clone(input);x.answers[0].approved=true;x.answers[0].approval_status='APPROVED';const r=DOC.analyze(x)[0];assert.equal(r.basis_hash,hash);assert.equal(r.approval_status,'UNAPPROVED');});
for(const [name,mutate] of [
 ['원문 누락',x=>delete x.clauses[0].text_by_version],
 ['계산 명세 누락',x=>delete x.coordinate_calc_spec],
 ['변경 세트 누락',x=>delete x.change_set],
 ['미지원 좌표계',x=>{x.coordinate_calc_spec.supported_space=['custom'];x.answers[0].structured.coordinate_space='custom';}],
 ['미지원 비교 버전',x=>x.change_compare.target_version='v9'],
 ['다른 수식',x=>{x.clauses[0].text_by_version['v2.1']='|LAT| > 80';x.change_set[0].new_text='|LAT| > 80';}]
])test(name+'은 기존 수식으로 조용히 계산하지 않고 보류',()=>{const x=clone(input);mutate(x);assert.equal(DOC.analyze(x)[0].revision_impact,'판단 보류');});
test('동일함 표시와 다른 원문이면 보류',()=>{const x=clone(input);x.clauses[2].text_by_version['v2.1']='changed';assert.equal(DOC.analyze(x)[2].revision_impact,'판단 보류');});
test('분석과 CSV 생성 후 원본 비변경',()=>{const before=JSON.stringify(input);DOC.toCSV(DOC.analyze(input),DOC.resultColumns);assert.equal(JSON.stringify(input),before);});
test('CSV BOM·CRLF·18열 헤더',()=>{const csv=DOC.toCSV(initial,DOC.resultColumns);assert.ok(csv.startsWith('\uFEFF'));assert.equal(DOC.resultColumns.length,18);assert.ok(csv.endsWith('\r\n'));assert.ok(!csv.replace(/\r\n/g,'').includes('\n'));});
for(const s of ['=1+1','+1+1','-1+1','@SUM(1,1)','   =1+1','\t=1+1','\uFEFF=1+1'])test('수식 방어 '+JSON.stringify(s),()=>assert.equal(DOC.safeCell(s),"'"+s));
for(const s of ['', '정상 한글','쉼표,포함','따옴표 "포함"','첫 줄\n다음 줄'])test('일반·빈·특수 문자 원형 '+JSON.stringify(s),()=>assert.equal(DOC.safeCell(s),s));
test('CSV 따옴표·쉼표·줄바꿈 이스케이프',()=>{assert.equal(DOC.toCSV([{v:'쉼표, "따옴표"\n둘째줄'}],['v']),'\uFEFF"v"\r\n"쉼표, ""따옴표""\n둘째줄"\r\n');});
console.log(`\n후속 엔진·CSV 검증: ${count} PASS / 0 FAIL`);
