#!/bin/bash
# usage: [PAGE=pll/demo.html] bash tools/check.sh <probe.js> [width=1440] [height=900] [hash]
# Copies the page to a temp folder, injects tools/harness.js and the probe, runs headless Chrome, prints the probe's report.
# A probe is an async script that ends with T.done([...lines]). Finishes in well under a minute; run several widths in parallel.
LAB="$(cd "$(dirname "$0")/.." && pwd)"; PROBE="$1"; W="${2:-1440}"; H="${3:-900}"; HASH="$4"
D="$(mktemp -d)"; cp -R "$LAB"/. "$D/site"; cp "$PROBE" "$D/site/__probe.js"
python3 - "$D/site" <<'P'
import sys
import os
d=sys.argv[1]; page=os.environ.get('PAGE','index.html'); pre='../'*page.count('/'); s=open(d+'/'+page).read()
tag='<script src="'+pre+'tools/harness.js"></script>'
s=(s.replace('<meta charset="utf-8">','<meta charset="utf-8">'+tag,1) if '<meta charset="utf-8">' in s else s.replace('<head>','<head>'+tag,1)).replace('</body>','<script src="'+pre+'__probe.js"></script></body>')
open(d+'/'+page.replace('.html','__t.html'),'w').write(s)
P
TP="${PAGE:-index.html}"; TP="${TP%.html}__t.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --no-first-run --disable-extensions --user-data-dir="$D/prof" --allow-file-access-from-files --window-size=$W,$H --virtual-time-budget=${BUDGET:-60000} --dump-dom "file://$D/site/$TP${HASH:+#$HASH}" > "$D/out.html" 2> "$D/err.txt" & P=$!
for k in $(seq 1 ${WAIT:-180}); do sleep 0.5; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
python3 - "$D/out.html" "$W" <<'P'
import re,html,sys
m=re.search(r'<pre id="rep">([\s\S]*?)</pre>',open(sys.argv[1]).read()); print('===== width',sys.argv[2]); print(html.unescape(m.group(1)) if m else 'NO REPORT (script error at load, probe never called T.done, or timeout)')
P
[ -s "$D/out.html" ] || tail -5 "$D/err.txt"; rm -rf "$D"
