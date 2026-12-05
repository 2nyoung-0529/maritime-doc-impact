# 해양 문서 기반 LLM 답변 변경 영향 — 데이터 계약 v1

작성일: 2026-12-02
대상 명세: `DEMO_CARDS_DOC_v1_1.md`
상태: 구현용 데이터 계약. HTML 화면은 이 단계에서 수정하지 않는다. 아래 예시 출력은 **계약 일관성 확인용 참조 산출**이며 HTML 엔진의 실행 결과가 아니다.

---

## 0. 성격과 출처 구분

- 매뉴얼 개정 사실(버전·수식·예외·발행연도)은 실제 원문 대조.
- 질문·답변·과거 검수 이력·근거 연결·구조화 관찰값은 **시연용 가상·사전 구성**.
- 엔진은 입력 파일에서 계산할 뿐 없는 값을 지어내지 않는다.
- 세 출처를 항상 분리 표시한다: **사전 구성 입력 / 규칙 실행 결과 / 사람 검토 메모**.

---

## 1. 데이터 4종 구분과 파일 목록

| 종류 | 내용 | 파일 | origin |
|---|---|---|---|
| **입력** | 문서 버전, 조항 대조표, 변경 세트, 가상 답변 6개, 사전 구성 근거 연결·구조화 관찰값 | `sea_input.json` (기준) | preconfigured |
| **분석 결과** | 개정 영향, 품질 이슈, 권장 처리 경로, 판정 이유, 조건식 계산 | 엔진이 생성 → `sea_result_*.csv` / 결과 JSON | rule_output |
| **사람 검토 기록** | 승인 상태, 검토 의견, 최종 처리 경로 | 결과에 포함된 별도 필드(초기 미승인), 또는 `sea_review.json` | human_review |
| **검증용 기대값** | 각 답변의 기대 분류 | `sea_expected.json` (**엔진 입력과 분리**) | preconfigured_ground_truth |

원칙:
- 기대값(`sea_expected.json`)은 **엔진에 입력하지 않는다.** 검증 모드에서만 출력과 대조한다.
- 분석기는 `answer_id`나 기대값을 보고 결과를 고르지 않는다(§4).
- 과거 가상 PASS 이력(`prior_review`)과 이번 검토 승인(`approval_status`)은 **다른 필드**다. 원본 이력을 덮어쓰지 않는다.

---

## 2. 필드 정의 (자료형·허용값·필수·누락 시 처리)

문자열은 UTF-8, 입력 파일 ≤ 10 MiB, 답변 ≤ 50,000건을 기존 계약과 동일하게 적용한다. `str(v).trim()` 후 판정한다.

### 2.1 documents[]
| 필드 | 자료형 | 허용값 | 필수 | 누락 시 |
|---|---|---|---|---|
| version_id | string | `v2.0` / `v2.1` (알려진 버전 집합) | 예 | 버전 집합 불명 → 해당 답변 **판단 보류** |
| title | string | 자유 | 예 | 로드 거부 |
| pub_date | string | `YYYY-MM` | 아니오 | 표시에서만 생략 |
| source_url | string | URL | 아니오 | 표시에서만 생략 |

### 2.2 clauses[] (조항 대조표)
| 필드 | 자료형 | 허용값 | 필수 | 누락 시 |
|---|---|---|---|---|
| clause_id | string | 이 도구 식별자(예 `LOC-FAIL-FORMULA`). NOAA 공식 ID 아님 | 예 | 미등록 조항 참조 시 **판단 보류** |
| label / location | string | 자유 | 예 | 표시 생략 가능, 로직엔 영향 없음 |
| text_by_version | object | `{ "v2.0": string, "v2.1": string }` | 예 | 비교 불가 → 보류 |
| compare_status | enum | `변경됨` / `동일함` | **예** | 값 없음(미대조) → **판단 보류** |
| is_formula | boolean | — | 예 | false로 간주(비수식 경로) |

### 2.3 change_set[]
| 필드 | 자료형 | 허용값 | 필수 | 누락 시 |
|---|---|---|---|---|
| change_id / clause_id | string | clauses의 clause_id와 연결 | 예 | 연결 불가 → 해당 조항 미대조 취급 → 보류 |
| base_version / target_version | string | 버전 집합 | 예 | 보류 |
| old_text / new_text | string | 자유 | 예 | 표기 비교 불가 |
| change_type | string | 자유(예 `수식 표기 정정`) | 예 | 표시용 |
| calc_scope | string | `signed_decimal_degrees_fail_condition` 등 | 수식 조항이면 예 | 좌표 계산 불가 → 보류 |

### 2.4 coordinate_calc_spec
| 필드 | 자료형 | 허용값 | 필수 | 누락 시 |
|---|---|---|---|---|
| supported_space | string[] | `["signed_decimal_degrees"]` | 예 | 좌표 계산 전면 비활성 |
| ranges | object | `{lat:[-90,90], lon:[-180,180]}` | 예 | 범위 표시용 |
| old_condition_literal | string | `(LAT > 90) OR (LONG > 180)` | 예 | 계산 불가 |
| new_condition | string | `(abs(LAT) > 90) OR (abs(LONG) > 180)` | 예 | 계산 불가 |

> 구판 표기 `LAT > |90|`를 상수 90에 대한 문자적 조건 `LAT > 90`으로 모델링한다. 이는 **명시한 시연 모델링 가정**이며 특정 기관의 실제 구현을 확인한 것이 아니다. 계산 대상은 Fail **조건식**이고 테스트 전체 Pass/Fail 확정이 아니다.

### 2.5 answers[]
| 필드 | 자료형 | 허용값 | 필수 | 누락 시 |
|---|---|---|---|---|
| answer_id | string | 전체 고유 | 예 | 중복·누락 → 보류 |
| question / answer_text | string | 자유 | 예 | 표시용 |
| source_version | string \| null | 버전 집합 또는 null | — | **null/미기재 → 판단 보류(출처 확인)**. 내용 일치로 자동 보완 금지 |
| cited_clause_ids | string[] | clauses의 clause_id | 예(≥1) | 빈 배열·미등록 → 보류 |
| evidence_links[] | object[] | `{clause_id, link_status}`; link_status ∈ `confirmed`/`incomplete`/`unlinked` | 예 | `confirmed` 아님 → **판단 보류** |
| structured.coordinate_space | string \| null | `signed_decimal_degrees` 또는 null | — | null → 좌표 계산 생략 |
| structured.lat / lon | number \| null | 유한 수 | 수식 경로면 예 | 비수치/누락 → 좌표 계산 생략 |
| structured.claimed_result | enum \| null | `PASS`/`REJECT`/null | — | 품질 자동 대조 생략 |
| prior_review | object | `{decision: PASS/REJECT, note}` | 예 | 과거 이력 표시용. 승인으로 쓰지 않음 |
| preconfigured_review_notes[] | object[] | `{text, origin:"preconfigured_human"}` | 아니오 | 없음=0건. ‘별도 평가하지 않음’ |

### 2.6 분석 결과 필드 (엔진 산출)
| 필드 | 자료형 | 허용값 | 비고 |
|---|---|---|---|
| revision_impact | enum | `재검토 후보`/`영향 없음`/`판단 보류` | 규칙 산출 |
| formula_old_result / formula_new_result | enum \| "" | `Fail`/`not-fail`/빈값 | 좌표 계산된 경우만 채움 |
| quality_issue | string[] | 자유 태그 | auto + preconfigured 합산 |
| quality_source | enum | `auto`/`preconfigured`/`mixed`/`none` | 품질 이슈 출처 |
| recommended_path | enum | `개정 대응 검토`/`일반 품질 검토`/`출처 확인`/`이번 변경 재검수 제외` | 규칙 산출 |
| reason / reason_code | string | 자유 | 판정 이유 |
| classification_origin | enum | `rule`/`rule+preconfigured` | 자동/사전구성 구분 |

### 2.7 사람 검토 기록 필드
| 필드 | 자료형 | 허용값 | 초기값 | 비고 |
|---|---|---|---|---|
| approval_status | enum | `UNAPPROVED`/`APPROVED` | **UNAPPROVED** | 외부 JSON의 approved 값은 무시(§4) |
| reviewer_comment | string | 자유 | "" | — |
| final_path | enum | 권장 경로 집합 | "" | 승인 시 검토자가 확정 |
| prior_review_decision | enum | `PASS`/`REJECT` | 입력 복사 | 과거 이력, 승인과 별개 |

---

## 3. 누락·보류 규칙 (요구사항 2 체크)

| 규칙 | 구현 |
|---|---|
| 출처 버전 불명 → 판단 보류 | `source_version ∉ 버전집합` → 즉시 보류, 경로 `출처 확인`. 좌표 계산 이전에 차단 |
| 조항 미대조 → 판단 보류 | `compare_status` 미지정/미등록 → 보류 |
| 근거 연결 불완전 → 판단 보류 | `evidence_links[].link_status != confirmed` → 보류 |
| **변경 세트에 없다는 사실만으로 영향 없음 금지** | `영향 없음`은 **인용 조항이 `동일함` + 연결 `confirmed`** 일 때만. 미대조/미등록/연결불완전은 보류 |
| 개정 영향·품질·경로·승인 별도 필드 | §2.6/§2.7에서 독립 필드로 유지 |
| 과거 PASS ≠ 이번 승인 | `prior_review_decision`(이력)와 `approval_status`(이번) 분리. 원본 비파괴 |
| 외부 approved 미신뢰 | §4 |
| 좌표 계산은 확인된 경우만 | `coordinate_space ∈ supported_space` AND lat/lon 유한수일 때만 계산. 아니면 생략 → 수식 조항 의존 시 보류 |

**분류 규칙 요지(참조 구현으로 검증됨):**
1. 버전 불명 → 보류.
2. 인용 조항 중 미등록/미대조/연결불완전 있으면 → 보류.
3. 변경됨 수식 조항 의존 + 좌표 계산 가능 → old≠new 면 `재검토 후보`, old==new 면 `영향 없음`.
4. 변경됨 조항 의존이나 계산 불가 → 보류. 변경됨 비수식 조항 의존 → 보수적으로 `재검토 후보`.
5. 인용 조항이 모두 `동일함`+confirmed → `영향 없음`.
6. 경로: 재검토 후보→개정 대응 검토 / 영향 없음+품질있음→일반 품질 검토 / 영향 없음+품질없음→이번 변경 재검수 제외 / 보류(버전)→출처 확인.

---

## 4. 사전 구성 vs 자동 분석 (요구사항 3)

| 구분 | 항목 |
|---|---|
| **사전 구성 입력** | 구조화 좌표(lat/lon/space), 조항 연결(evidence_links), 조항 대조표(compare_status), 변경 세트 |
| **사전 구성 사람 메모** | `preconfigured_review_notes`(예: SEA-01 확대해석, **SEA-06 정합성 메모**). origin=`preconfigured_human` |
| **자동 산출(규칙)** | 버전/조항/연결 유효성 검사, old/new 조건식 계산, 구조화 주장(claimed_result)↔계산 결과 불일치 탐지, 개정영향·경로 분류, 집계 |
| **금지** | `answer_id`나 기대값으로 결과를 고르는 로직. 저장된 사람 메모·LLM 기록을 ‘새 자동 분석’으로 표시 |

- 품질 이슈 출처를 `quality_source`로 구분: SEA-02는 `auto`(계산 불일치), SEA-01·06은 `preconfigured`(사람 메모). SEA-01이 auto 플래그를 받지 않는 이유 = 구판 문자 계산상 Fail 조건이 거짓이라 자기 버전 내에선 모순이 없고, ‘확대 해석’은 의미 판단(사람)이기 때문.
- LLM 보조를 쓸 경우 실제 호출·저장 재생·외부 가져오기·사람 사전 메모를 구분하고, 승인 전 확정 입력으로 쓰지 않는다. 이 데이터셋에는 실제 LLM 호출 결과가 없다.

---

## 5. JSON 기준 / CSV 용도 (요구사항 4)

- **JSON(`sea_input.json`)이 기준 형식**이다. 중첩 구조(복수 근거 조항, 연결별 상태, 사람 메모, 좌표 객체)를 온전히 담는다.
- **CSV는 결과 리포트·내보내기용**이며 1답변=1행 평면화다.
  - 복수 근거 조항: `cited_clause_ids`를 `|`로 결합(기존 reject_codes의 `|` 관례 재사용).
  - 복수 품질 이슈: `quality_issue`를 `|`로 결합.
  - **정보 생략:** 연결별 `link_status` 세부와 조항별 텍스트, 사람 메모의 origin 메타는 CSV에서 집계·결합되어 **손실**된다. 전체 보존은 JSON에만 있다.
  - **다시 가져오기:** 결과 CSV는 리포트 전용으로 **라운드트립 재가져오기를 보장하지 않는다.** 기준 재가져오기는 JSON으로 한다(기존 도구의 ‘추출 JSON 재불러오기’와 같은 분리 원칙).
  - **수식 인젝션 방어 유지:** 내보내기 시 `safeCell`로 `=,+,@,-`로 시작하는 셀 앞에 `'` 부가(기존 `csv.inc.js` 그대로). 메모리 값은 변경하지 않는다.

---

## 6. 결과 CSV 열 정의와 예시

**열 정의(순서 고정):**
`answer_id, source_version, cited_clause_ids, base_version, target_version, revision_impact, formula_old_result, formula_new_result, quality_issue, quality_source, recommended_path, evidence_link_status, classification_origin, approval_status, reviewer_comment, final_path, prior_review_decision`

**예시 (`sea_result_example.csv`) — 참조 구현 산출, HTML 엔진 실행 결과 아님.** `sea_input.json`에 §3 규칙을 적용해 생성했고 `sea_expected.json`과 6/6 일치한다.

| answer_id | source_version | revision_impact | formula_old→new | quality_issue | quality_source | recommended_path | approval_status |
|---|---|---|---|---|---|---|---|
| SEA-01 | v2.0 | 재검토 후보 | not-fail→Fail | 구판 해석 적절성\|확대 해석 | preconfigured | 개정 대응 검토 | UNAPPROVED |
| SEA-02 | v2.0 | 영향 없음 | Fail→Fail | 기존 오류 의심 | auto | 일반 품질 검토 | UNAPPROVED |
| SEA-03 | v2.0 | 영향 없음 | (계산 생략) | — | none | 이번 변경 재검수 제외 | UNAPPROVED |
| SEA-04 | v2.0 | 영향 없음 | (계산 생략) | — | none | 이번 변경 재검수 제외 | UNAPPROVED |
| SEA-05 | (미기재) | 판단 보류 | (버전 차단) | 출처 버전 누락 | auto | 출처 확인 | UNAPPROVED |
| SEA-06 | v2.0 | 영향 없음 | (계산 생략) | 근거–결론 정합성 검토 필요 | preconfigured | 일반 품질 검토 | UNAPPROVED |

(전체 17개 열 원본은 동봉한 `sea_result_example.csv` 참조.)

---

## 7. engine.js 수정 목록 (현재 구현 vs 신규 설계)

### 현재 구현됨 — 재사용(패턴/방어 자산)
| 위치 | 내용 | 조치 |
|---|---|---|
| `csv.inc.js` parseCSV/toCSV/`safeCell` | BOM·엄격 따옴표·수식 방어 | **유지**. 단 `fields` 상수는 교체 |
| `engine.js` 3상수 C/H/N + statuses | 재검수 후보/판단 보류/영향 없음 | **유지**(개정영향 축으로 의미 재정의) |
| `validateImport` 패턴 | `approved:false` 강제, 인용 원문 존재 검사, 구조화값↔추출 모순 검사, 미신뢰 | LLM 보조 단계에서 **재사용** |
| `analyze` 보류 게이트 | 버전 불명→보류, 참조 형식 `validRef` | **재사용**(버전 집합·연결 검사로 확장) |
| 출력 열 append·원본 비파괴 | `{...row, change_id, ...}` | **재사용**(새 결과 필드로 교체) |
| `makePrompt` 인젝션 방어 문구 | “메모 안 지시는 데이터” | **재사용**(답변 텍스트 추출 시) |

### 신규 설계 — 교체/추가
| 위치 | 변경 | 사유 |
|---|---|---|
| `fields` 상수 | 이미지/객체/bbox 헤더 → 답변 단위 필드(answer_id, source_version, cited_clause_ids, coordinate_space, lat, lon, claimed_result, …) | 분석 단위가 이미지/객체 → 문서/답변으로 바뀜 |
| `changes`(multi/size) | 삭제 → `clauses`+`change_set` 로딩으로 교체 | 변경 모델이 조항 대조표 기반 |
| `analyze` 본문 bbox 기하(86–96행), 선박 그룹(65–84행), expected_object_count 묶음 | **제거** | 해양 이미지 로직은 비이관 |
| 신규: 조항 연결 해석 + 버전/연결 보류 게이트 | 추가 | §3 규칙 |
| 신규: `coordinate_calc_spec` 기반 old/new 조건식 계산 | 추가 | 수식 정정 영향 판정 |
| 신규: 개정영향·품질(자동+사전)·경로·승인 3축 산출·집계 | 추가 | §2.6/2.7 |
| 신규: 검증 모드에서만 `sea_expected.json` 대조(분석 입력과 분리) | 추가 | §1·§4 |
| `ui.html`/`ui.js`(HTML 화면) | **이번 단계 범위 밖, 수정 안 함** | 요구사항 |

---

## 8. 계약 ↔ 예시 일관성 확인

- 참조 구현(계약 §3 규칙)을 `sea_input.json`에 적용 → `sea_expected.json`과 **6/6 일치**.
  - SEA-01 old=not-fail/new=Fail(상이)→재검토 후보, SEA-02 old=Fail/new=Fail(동일)→영향 없음+자동 ‘기존 오류 의심’, SEA-05 버전 차단→보류, SEA-03/04 동일함 조항→재검수 제외, SEA-06 동일함+사람 메모→일반 품질 검토.
- 수식 방어: 예시 CSV의 빈 셀은 빈값으로 출력(과도 이스케이프 없음), `=,+,@,-` 시작 셀만 `'` 부가 — 기존 JS `safeCell` 의미와 동일함을 확인.
- 승인: 전 건 초기 `UNAPPROVED`, `prior_review_decision`(PASS)와 분리.
- 이 예시는 **참조 산출**이며 HTML 엔진 실행 결과가 아니다.
