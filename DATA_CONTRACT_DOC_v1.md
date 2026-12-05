# 해양 문서 기반 LLM 답변 변경 영향 — 데이터 계약 v1 후속 정합판

갱신일: 2026-12-02. 기준 카드: `DEMO_CARDS_DOC_v1_1.md`. 원래 계약은 `historical/DATA_CONTRACT_DOC_v1.md`에 보존했다. 카드와 기대값 파일은 변경하지 않았다.

## 1. 적용 범위와 출처

이 초판은 QARTOD v2.0→v2.1 Test 3의 지정된 수식 정정 한 건을 대상으로 한다. 임의 수식을 해석·실행하는 엔진이 아니다. 구판 표기를 문자 그대로 계산하는 것은 시연 가정이고, 계산 대상은 해당 Fail 조건식이다. 질문·답변·과거 이력·조항 연결·구조화 관찰값은 가상·사전 구성이다.

| 종류 | 기준 또는 산출 | 사용 |
| --- | --- | --- |
| 입력 | `sea_input.json` | 기준 JSON. 문서·조항·변경 세트·답변 포함 |
| 분석 결과 | `DOC.analyze(input)`의 JS 객체 배열 | 규칙 산출. CSV로 내보냄 |
| 사람 검토 | UI 메모리의 검토 상태와 결과 CSV의 승인·의견·최종 경로 | 새로고침·입력 재로드 시 사라짐 |
| 기대값 | `sea_expected.json` | 검증 전용. 분석기는 읽지 않음 |

결과 JSON·`sea_review.json`의 내보내기/가져오기 기능은 현재 UI에 없다. 입력 JSON 재가져오기는 입력을 다시 읽는 것이며 승인 이력 복원을 뜻하지 않는다.

## 2. 입력 구조와 검증 경계

`schema_version`은 `maritime-doc-impact-input-0.1`이다. `documents`, `clauses`, `answers`는 배열이고 `change_compare`는 객체여야 한다. 답변 최대 50,000건은 입력 상한이며 성능 보증이 아니다. 파일 가져오기 UI는 10 MiB 상한과 UTF-8 엄격 디코딩을 적용한다.

상위 구조는 `validateInput`에서 검사하고, 답변별 버전·조항·좌표는 분석 중 검사한다. 전체 JSON Schema 검증기를 구현한 것은 아니다. 제목·라벨·설명·provenance 같은 메타데이터 전체의 진위를 엔진이 검증하지 않는다.

| 입력 | 자료형·허용값 | 누락·불일치 처리 |
| --- | --- | --- |
| documents[].version_id | string. 초판 비교 버전은 v2.0/v2.1 | 알려진 버전 집합과 비교. 출처 불명은 보류 |
| documents[].title/pub_date/source_url | 표시·추적 메타데이터 | 제목 누락만으로 가져오기를 거부하지 않음 |
| change_compare.base_version/target_version | v2.0/v2.1 | 이 순서의 두 버전과 문서 등록이 확인되지 않으면 보류 |
| clauses[].clause_id | string. 도구에서 부여한 ID | 참조 조항 미등록 시 보류 |
| clauses[].label/location | 설명 메타데이터 | 로직의 필수 검증값 아님 |
| clauses[].text_by_version | 두 비교 버전의 비어 있지 않은 문자열 | 인용 조항 원문 누락 시 보류 |
| clauses[].compare_status | 변경됨/동일함 | 미대조 값은 보류. 동일함인데 등록 원문이 다르면 보류 |
| clauses[].is_formula | boolean | 누락 시 비수식 경로. 표준 입력은 명시적으로 제공 |
| change_set[] | clause_id, 비교 버전, old_text/new_text | 변경된 인용 조항과 버전·원문이 연결되지 않으면 보류 |
| change_set[].calc_scope | 수식은 signed_decimal_degrees_fail_condition | 지정 수식 범위와 다르면 보류 |
| coordinate_calc_spec.supported_space | signed_decimal_degrees를 포함한 배열 | 생략·미지원 좌표계에서 수식 계산하지 않음 |
| coordinate_calc_spec.old_condition_literal/new_condition | 지정된 구·신 조건식 문자열 | 미등록·다른 조건식이면 보류. 문자열을 eval하지 않음 |
| coordinate_calc_spec.ranges | 표시·설명 메타데이터 | 실제 경계값은 지정된 엔진 수식 90/180. 임의 범위 변경을 실행하지 않음 |
| answers[].answer_id | 고유한 비어 있지 않은 식별자 | 중복·누락 시 해당 행 보류. 판정 선택에 사용하지 않음 |
| answers[].question/answer_text | 질문·답변 원문 | 표시·사람 검토용. 의미적 정확성을 규칙이 자동 판정하지 않음 |
| answers[].source_version | 등록된 버전 또는 null | 누락·불명은 보류, 출처 확인 경로 |
| answers[].cited_clause_ids | string[] | 비어 있으면 보류 |
| answers[].evidence_links | clause_id/link_status 객체 배열 | 각 인용 조항의 confirmed 연결이 없으면 보류 |
| answers[].structured.coordinate_space | signed_decimal_degrees | 수식 경로에서 미확인 시 보류 |
| answers[].structured.lat/lon | 유한한 number | 수식 경로에서 null·문자열·빈값·누락은 보류. 0으로 강제 변환하지 않음 |
| answers[].structured.claimed_result | PASS/REJECT/null | 값이 없으면 자동 품질 비교 생략 |
| answers[].prior_review | 과거 decision/note | 과거 가상 이력. 이번 승인으로 사용하지 않음 |
| answers[].preconfigured_review_notes | text/origin 배열 | 의미 검토 메모. 사전 구성 출처로 표시 |

수식은 `LAT > |90| or LONG > |180|` → `|LAT| > 90 or |LONG| > 180`만 지원한다. 다른 수식이나 계산 명세를 제공하면 기존 90/180 계산을 임의 적용하지 않고 보류한다.

## 3. 분류와 처리

1. ID·인용 근거·버전을 확인한다. 버전 불명은 출처 확인, 기타 정보 부족은 보류 해소 필요 경로다.
2. 인용 조항의 등록·대조·confirmed 연결·원문을 확인한다. 변경 세트에 없다는 이유만으로 영향 없음 처리하지 않는다.
3. 변경된 수식 조항은 지정된 명세와 유한 좌표가 있을 때만 해당 Fail 조건을 계산한다. old≠new면 재검토 후보, old=new면 이번 수식 정정의 영향 없음이다.
4. 동일함으로 확인한 조항만 인용하면 이번 변경 영향 없음이다. 변경된 비수식 조항은 보수적 재검토 대상으로 처리하나 이 데모의 확장 성능을 입증하지 않는다.
5. 구조화 주장 PASS인데 두 조건식이 모두 Fail이면 기존 오류 의심을 규칙 산출로 기록한다. 사람 메모는 별도 출처로 합산한다.

| 결과 필드 | 자료형·허용값 |
| --- | --- |
| revision_impact | 재검토 후보/판단 보류/영향 없음 |
| formula_old_result/formula_new_result | Fail/not-fail/빈 문자열 |
| quality_issue | 엔진 결과에서는 string. 복수 메모를 `|`로 결합. 입력·기대값 배열과 구분 |
| quality_source | auto/preconfigured/mixed/none |
| recommended_path | 개정 대응 검토/일반 품질 검토/출처 확인/이번 변경 재검수 제외/보류 해소 필요 |
| reason/reason_code | 설명·규칙 코드. 결과 객체에 존재하지만 고정 CSV에는 미포함 |
| classification_origin | rule/rule+preconfigured |
| basis_hash | 입력·근거 변경을 확인하는 8자리 16진 지문. 보안 서명 아님 |
| approval_status | UNAPPROVED/APPROVED |
| reviewer_comment/final_path | 이번 사람 검토의 의견·처리 경로 |
| prior_review_decision | 과거 가상 판정. 이번 승인과 별개 |

경로는 재검토 후보→개정 대응 검토, 영향 없음+품질 이슈→일반 품질 검토, 영향 없음+품질 메모 없음→이번 변경 재검수 제외를 권고한다. 검토자가 최종 경로를 선택하지 않으면 승인 시 권장 경로를 사용한다.

## 4. 승인과 변경 지문

외부 JSON의 approved/approval_status를 승인으로 신뢰하지 않는다. 새 분석 결과의 초기 상태는 전부 UNAPPROVED이고, 검토 상태는 UI의 별도 Map에 둔다. 유효 승인은 저장 지문과 현재 결과 지문이 같을 때만 인정한다.

지문에는 질문·답변 원문, 버전, 인용·연결, 참조 조항의 원문·대조 상태, 구조화 관찰값, 사람 메모, 비교 버전, 문서 메타데이터, 변경 세트, 계산 명세를 포함한다. 외부 승인 필드는 제외한다. 일부 메타데이터 변경에도 보수적으로 승인이 만료될 수 있다.

의견이나 경로를 편집하는 것은 새 승인이 아니며 만료된 승인을 되살리지 않는다. 다시 체크박스로 검토 승인해야 한다. 입력 파일을 다시 불러오면 검토 상태는 전부 초기화한다. 32비트 지문은 충돌 가능성이 있어 인증·감사·악의적 변조 방지를 보장하지 않는다.

## 5. CSV 계약 — 18열

CSV는 1답변=1행의 리포트 내보내기용이다. UTF-8 BOM, CRLF, 모든 셀의 CSV 따옴표 처리와 `safeCell` 방어를 사용한다. 선행 공백·탭·BOM 뒤의 `= + @ -` 시작 값에도 작은따옴표를 덧붙인다. 원래 메모리 값은 변경하지 않는다.

고정 열 순서:

```text
answer_id,source_version,cited_clause_ids,base_version,target_version,revision_impact,formula_old_result,formula_new_result,quality_issue,quality_source,recommended_path,evidence_link_status,classification_origin,basis_hash,approval_status,reviewer_comment,final_path,prior_review_decision
```

복수 조항·연결 상태·품질 메모는 `|`로 결합한다. 조항 원문, 연결 객체의 전체 구조, 메모 origin, 판정 이유 등은 CSV만으로 완전 보존하지 못한다. CSV 라운드트립 재가져오기를 보장하지 않는다.

- `sea_result_example.csv`: **현재 JS 엔진으로 생성한 18열·6행 예시**, 미승인. 브라우저 다운로드 파일이 아니다.
- `reference_examples/sea_result_example_legacy_17cols.csv`: 최초 제공된 Python 참조 산출 17열 예시, 원본 보존.
- `browser_downloads/sea_final_list.csv`: 최초 제공된 실제 브라우저 다운로드라고 기록된 파일. 이번에 바이트 확인. 구 엔진의 지문과 승인 1건을 보존.
- `verification/sea_result_node.csv`: 이번 UI 소스 기반 Node 테스트에서 생성한 전체 결과. 실제 브라우저 다운로드와 구분.

## 6. 검증 경계

기존 기대값 대조 함수는 개정 영향·권장 경로·quality_source 세 항목을 비교한다. quality_issue의 의미·문구 전체를 자동 검증하거나 의미 오류를 발견한 것처럼 주장하지 않는다. 입력과 기대값은 수정하지 않았다.

기존 25개 테스트, 후속 엔진·CSV 30개, 최소 DOM 대역을 쓴 UI 소스 테스트 31개를 실행했다. 실제 브라우저 재실행은 이번 환경의 접근 제한으로 완료하지 못했다. CSV와 보고서의 출처를 구분한다.

## 2026-12-03 UI v0.3 리뷰 반영

엔진과 canApprove 조건은 불변이다. 승인 CSV를 ‘승인된 검토·조치 목록’(sea_reviewed_actions.csv)으로 명명하고 승인 의미를 분류·처리 경로 확인으로 명시했다. 보류 승인은 보류 해소가 아니며 보류·경로 필드는 유지된다. 영향 없음 공통 고지, 데스크톱 집계·작업창·라벨 글자 크기를 보완했다. UI 회귀 검증은 31개다. 검증 출처와 남은 실제 화면 확인은 UI_REVIEW_V0_3.md를 따른다.
