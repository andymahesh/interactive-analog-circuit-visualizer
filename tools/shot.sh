#!/bin/bash
# usage: bash tools/shot.sh <out.png> [width=1440] [height=900] [hash] [setup.js]
# Takes a picture of the page in headless Chrome so you can LOOK at it (then open the PNG with your image-reading tool).
# setup.js (optional) runs in the page before the picture, to put it in a state: e.g.  __lab.go(4)  or  location.hash='#pll'.
# The picture is taken after SETTLE ms of page time (default 6000), long enough for camera moves to finish.
LAB="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$1"; W="${2:-1440}"; H="${3:-900}"; HASH="$4"; SETUP="$5"
D="$(mktemp -d)"; cp -R "$LAB"/. "$D/site"; : > "$D/site/__setup.js"; [ -n "$SETUP" ] && cp "$SETUP" "$D/site/__setup.js"
python3 - "$D/site" "${PAGE:-index.html}" <<'P'
import sys
d,page=sys.argv[1],sys.argv[2]; s=open(d+'/'+page).read()
pre='../'*page.count('/')
s=s.replace('</body>','<script>addEventListener("load",()=>setTimeout(()=>{const s=document.createElement("script");s.src="'+pre+'__setup.js";document.body.append(s)},400))</script></body>')
open(d+'/'+page.replace('.html','__shot.html'),'w').write(s)
P
P2="${PAGE:-index.html}"; P2="${P2%.html}__shot.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --no-first-run --disable-extensions --hide-scrollbars --user-data-dir="$D/prof" --allow-file-access-from-files --window-size=$W,$H --force-device-scale-factor=1 --virtual-time-budget=${SETTLE:-6000} --screenshot="$OUT" "file://$D/site/$P2${HASH:+#$HASH}" > /dev/null 2> "$D/err.txt" & P=$!
for k in $(seq 1 160); do sleep 0.5; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
[ -s "$OUT" ] && echo "wrote $OUT ($(wc -c < "$OUT" | tr -d ' ') bytes, ${W}x${H})" || { echo "NO PICTURE"; tail -5 "$D/err.txt"; }
rm -rf "$D"
