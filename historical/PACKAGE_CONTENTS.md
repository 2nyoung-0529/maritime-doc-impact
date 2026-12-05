# 패키지 구성 — QC_Doc_Impact_Maritime_v0_1_source.zip

생성일: 2026-12-02
목적: 코덱스에서 소스 검토 + 남은 CSV 검증 이어가기용. 현재 상태 그대로 패키징(코드·확정 명세 미수정).

## 폴더 구조
```
QC_Doc_Impact_Maritime_v0_1.html     # 배포 단일 파일(빌드 산출)
doc_engine.js                        # 분석 엔진 (Node/브라우저 공용, 자립형)
doc_ui.js                            # 화면 로직
doc_ui.html                          # UI 템플릿
doc_build.py                         # 빌드: 엔진+입력+기대값+UI → 단일 HTML
sea_input.json                       # 기준 입력
sea_expected.json                    # 기대값(분석 입력과 분리)
sea_result_example.csv               # 참조 예시 CSV (파이썬 참조 스크립트 산출, 엔진 실행 아님)
DEMO_CARDS_DOC_v1_1.md               # 확정 카드 명세
DATA_CONTRACT_DOC_v1.md              # 데이터 계약
IMPLEMENTATION_REPORT_DOC_v1.md      # 구현 보고서
HANDOFF_TO_CODEX.md                  # 인계 노트(가드레일·고정 사실)
PACKAGE_CONTENTS.md                  # (이 파일)
tests/
  doc_tests.cjs                      # 실제 JS 엔진 검증 (25 PASS/0 FAIL)
browser_downloads/
  sea_final_list.csv                 # 브라우저에서 실제 내려받은 CSV (아래 설명)
```

## 브라우저 다운로드 CSV (참조 예시와 구분)
- `browser_downloads/sea_final_list.csv` = 2026-12-02 브라우저 라이브 검증 중 **실제로 내려받은** 최종 재검수 목록. SEA-01 1건(검토자 승인분만), `approval_status=APPROVED`, `basis_hash=40cf88b9`.
- `sea_result_example.csv`(루트) = **참조 파이썬 스크립트** 산출 예시. 엔진 실행 결과가 아니며 승인 전 전체 6행.
- **전체 결과 CSV(`sea_result.csv`)는 실제로 내려받은 파일이 없어 포함하지 않았다.** 새로 만들어 넣지 않았다.

## 의존성
- **외부 의존성 없음.** `doc_engine.js`는 자립형(자체 safeCell/toCSV 포함). `csv.inc.js`·이미지 QC `engine.js`에 의존하지 않는다.
- Node: 표준 모듈만 사용(`fs`,`path`), npm 패키지 불필요(`node tests/doc_tests.cjs`).
- 빌드: Python 3 표준 라이브러리만(`pathlib`,`json`).

## 이미지 QC 도구 (미포함)
- 문서 도구는 이미지 QC 파일에 의존하지 않으므로 **이미지 QC 파일은 포함하지 않았다**(engine.js, csv.inc.js, ui.html/js, build.py, sample*.json, maritime_*, llm_* 등). 두 도구를 분리 유지.

## 검토 시 참고 (미수정, 코덱스가 소스 검토에서 확인할 것)
- `DATA_CONTRACT_DOC_v1.md §6` 본문은 결과 CSV를 "17개 열"로 서술하나, 실제 `DOC.resultColumns`는 `basis_hash`를 포함해 **18개 열**이다(열 정의 리스트와 예시는 일치). 현재 상태 보존을 위해 수정하지 않았다 — 검토 후 문서 문구만 맞추면 됨.

## 제외
- 비밀키·인증정보·개인정보·캐시(.env/.key/.pem/__pycache__/.DS_Store/node_modules) 없음(스캔 확인).
- 참조 파이썬 스크립트(`ref_check.py`)는 스크래치 전용이라 미포함. 예시 CSV 산출물만 포함.
