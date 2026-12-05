# 패키지 구성 — UI v0.3

2026-12-03. 원본 QC_Doc_Impact_Maritime_v0_1_source.zip을 검토·보완한 새 패키지다. GitHub 업로드는 하지 않았다. 문서 도구는 이미지 QC와 분리되어 있고 외부 npm 의존성이 없다.

- 루트: 최신 배포본 QC_Doc_Impact_Maritime_v0_3.html, doc_engine.js, doc_ui.js, doc_ui.html, doc_build.py, sea_input.json, sea_expected.json, sea_result_example.csv, 기준 명세·계약·보고서·README·시연 대본·인계.
- tests/: 기존 테스트 25개, 후속 엔진·CSV 30개, 최소 DOM 대역 UI 31개.
- browser_downloads/: 원래 다운로드 CSV를 바이트 그대로 보존. 새 브라우저 결과 아님.
- reference_examples/: 원래 Python 참조 17열 예시 보존.
- historical/: 원래 계약·보고서·패키지 목록·인계 보존. 이전 UI·배포본·빌드·UI 테스트도 historical/ui_v0_1/에 보존했다. 현재 상태는 루트 문서를 따른다.
- verification/: Node 생성 전체 결과·특수 셀 CSV 및 바이트 검증 JSON. 브라우저 다운로드와 구분.

현재 결과 CSV 열 수는 18개이며 basis_hash를 포함한다. 루트의 예시는 현재 JS 엔진 산출물이다. 입력·기대값·카드 명세는 원본과 동일하다.

승인 지문 범위와 만료 승인 복구 방지 등을 보완했으므로 수정본 HTML을 새로 사용한다. 실제 브라우저 최종 확인은 남아 있으며 상세는 VERIFICATION_STATUS_DOC_IMPACT.md를 참고한다.

UI_LAYOUT_CHANGELOG.md는 v0.2 배치 기록, UI_REVIEW_V0_3.md는 이번 리뷰 반영 기록이다. verification/ui_layout_validation.json은 정적 삽입·ID·원본 해시 검증 결과다. SHA256SUMS.txt에 패키지 파일 지문을 기록한다. 최신 루트 실행 파일은 v0.3 하나다.

- historical/ui_v0_2/: 이전 UI·배포본·테스트·빌드·README·시연 안내·정적 검증 기록 보존.
- verification/v0_3_validation.json: 엔진/입력/기대값 불변, 새 HTML 정적 삽입, CSS 선언과 CSV 보류 유지 검증.
- verification/sea_reviewed_actions_node.csv: SEA-05를 승인한 UI 소스 생성 예시. 실제 브라우저 다운로드 아님.
- browser_downloads/sea_final_list.csv는 이전 버전의 실제 다운로드 원본이며 이름과 바이트를 보존했다. 최신 다운로드명은 sea_reviewed_actions.csv다.
