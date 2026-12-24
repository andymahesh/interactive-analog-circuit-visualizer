#!/bin/bash
# usage: [PAGE=fx/demo.html] [PROBE=fx/probe_demo.js] [GPU=0] [DPR=2] bash fx/bench.sh [width=1440] [height=900] [hash]
# Runs a probe the way tools/check.sh does (same harness, same T.done report), but on the REAL clock and, unless GPU=0,
# on this machine's real graphics card. tools/check.sh runs on virtual time, where performance.now() stands still inside a
# frame, so frame cost can only be measured here. Chrome is driven over its local debugging pipe port and is closed at the end.
LAB="$(cd "$(dirname "$0")/.." && pwd)"; W="${1:-1440}"; H="${2:-900}"; HASH="$3"; PG="${PAGE:-fx/demo.html}"; PROBE="${PROBE:-$LAB/fx/probe_demo.js}"
D="$(mktemp -d)"; cp -R "$LAB"/. "$D/site"; cp "$PROBE" "$D/site/__probe.js"
python3 - "$D/site" "$PG" <<'P'
import sys
d, page = sys.argv[1], sys.argv[2]; pre = '../' * page.count('/'); s = open(d + '/' + page).read()
tag = '<script src="' + pre + 'tools/harness.js"></script>'
s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + tag, 1).replace('</body>', '<script src="' + pre + '__probe.js"></script></body>')
open(d + '/' + page.replace('.html', '__t.html'), 'w').write(s)
P
TP="${PG%.html}__t.html"; GL="--use-angle=metal --enable-gpu --ignore-gpu-blocklist"; [ "$GPU" = "0" ] && GL="--use-angle=swiftshader --enable-unsafe-swiftshader"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new $GL --no-first-run --disable-extensions --user-data-dir="$D/prof" --allow-file-access-from-files \
  --window-size=$W,$H --force-device-scale-factor=${DPR:-2} --enable-precise-memory-info --js-flags=--expose-gc --remote-debugging-port=0 about:blank > /dev/null 2> "$D/err.txt" & P=$!
node - "$D/prof/DevToolsActivePort" "file://$D/site/$TP${HASH:+#$HASH}" "$W" <<'JS'
const fs = require('fs'), [portFile, url, width] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let port = 0; for (let i = 0; i < 100 && !port; i++) { try { port = +fs.readFileSync(portFile, 'utf8').split('\n')[0]; } catch (e) { await sleep(100); } }
  if (!port) { console.log('NO REPORT (Chrome did not start)'); return; }
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(), tab = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), wait = {}; let id = 0;
  const send = (method, params) => new Promise(res => { wait[++id] = res; ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) { wait[d.id](d.result); delete wait[d.id]; } };
  await new Promise(r => { ws.onopen = r; });
  await send('Page.navigate', { url });
  let rep = null; for (let i = 0; i < 240 && !rep; i++) { await sleep(250); const r = await send('Runtime.evaluate', { expression: "(document.getElementById('rep') || {}).textContent || ''", returnByValue: true }); rep = r && r.result && r.result.value; }
  console.log('===== width ' + width + ' (real clock)'); console.log(rep || 'NO REPORT (script error at load, probe never called T.done, or timeout)');
  ws.close();
})().catch(e => console.log('NO REPORT ' + e.message));
JS
kill $P 2>/dev/null; wait $P 2>/dev/null; rm -rf "$D"
