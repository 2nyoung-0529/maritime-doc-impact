# 후속 인계 — 문서 변경 영향 도구

2026-12-02 검토판. 이전 인계 원문은 historical/에 보존했다.

- 사용자 목표: 소스·배포본 검토, 남은 CSV 확인, 포트폴리오 README·3분 대본·사실/가정/한계 정리. GitHub 업로드는 아직 하지 않는다.
- 기존 이미지 QC는 분리 유지. 원본 업로드 ZIP·원래 browser_downloads CSV·카드·입력·기대값은 보존.
- 수정: 승인 지문 누락 보완, 의견·경로 편집으로 만료 승인 복구 차단, 원문·변경 연결·계산 명세 보류, 상세 원문 표시, 18열 정합화, 실제 빌드 바이트 출력.
- 검증: 기존 25 / 후속 엔진·CSV 30 / UI 소스 11 전부 통과. UI 소스는 실제 브라우저가 아니다.
- 제공 실제 다운로드라고 기록된 CSV의 바이트 검증 완료: 675 bytes, 18열, SEA-01 승인 1행, 구 지문 40cf88b9. 수정 후 지문과 달라도 정상이다.
- 원본의 17열 예시는 reference_examples/에 보존. 루트 예시는 현재 JS 산출 18열.
- 실제 브라우저 후속 확인은 접근 제한으로 미완료. 로컬 PC에서 새 HTML 열기·입력·승인·다운로드가 마지막 확인 항목이다.
- 32비트 지문은 변경 감지용이며 보안 서명이 아니다. 새로고침·재로드 시 승인 상태 사라짐. 범용 JSON Schema·다문서·자동 PDF·실시간 LLM 없음.
- 검증 기록: VERIFICATION_STATUS_DOC_IMPACT.md, verification/csv_validation.json.
- 실행: node tests/doc_tests.cjs / node tests/doc_followup_tests.cjs / node tests/doc_ui_tests.cjs / python3 doc_build.py.

외부 승인 불신, 기대값 분석기 미사용, ID 기반 판정 금지, 유한 좌표 확인, 근거 부족 보류, 네 필드 분리, 원본 비파괴, CSV 방어, 영향 없음의 제한 의미를 유지한다.

## 현재 UI v0.2

사용자 요청으로 왼쪽 목록/오른쪽 상세 구조로 변경했다. 배포본 `QC_Doc_Impact_Maritime_v0_3.html`. 엔진·입력·기대값·카드 명세 불변. UI 소스 테스트 총 31개. 이전 UI·빌드·배포본·UI 테스트는 historical/ui_v0_1/에 보존했다. GitHub 미업로드, 실제 브라우저 최종 확인 미완료를 유지한다.

## 2026-12-03 UI v0.3 리뷰 반영

엔진과 canApprove 조건은 불변이다. 승인 CSV를 ‘승인된 검토·조치 목록’(sea_reviewed_actions.csv)으로 명명하고 승인 의미를 분류·처리 경로 확인으로 명시했다. 보류 승인은 보류 해소가 아니며 보류·경로 필드는 유지된다. 영향 없음 공통 고지, 데스크톱 집계·작업창·라벨 글자 크기를 보완했다. UI 회귀 검증은 31개다. 검증 출처와 남은 실제 화면 확인은 UI_REVIEW_V0_3.md를 따른다.
