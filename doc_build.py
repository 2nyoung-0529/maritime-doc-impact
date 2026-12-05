from pathlib import Path
import json
r = Path(__file__).resolve().parent
engine = (r/'doc_engine.js').read_text()
html = (r/'doc_ui.html').read_text().replace('/* ENGINE_PLACEHOLDER */', engine)
for key, file in [('INPUT_PLACEHOLDER', 'sea_input.json'), ('EXPECTED_PLACEHOLDER', 'sea_expected.json')]:
    data = json.dumps(json.loads((r/file).read_text()), ensure_ascii=False).replace('<', '\\u003c')
    html = html.replace(key, data)
html = html.replace('/* UI_PLACEHOLDER */', (r/'doc_ui.js').read_text())
(r/'QC_Doc_Impact_Maritime_v0_3.html').write_text(html)
print('Standalone doc-impact HTML built:', (r/'QC_Doc_Impact_Maritime_v0_3.html').stat().st_size, 'bytes')
