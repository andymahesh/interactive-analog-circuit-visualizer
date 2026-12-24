# Files the page needs at run time

Upload exactly these, keeping the folders. Everything else here (tools, tests, probes, demo pages, notes) is for building only.

```
index.html
style.css
shell.js
model.js
steps.js
scene.js
app.js
fx/kit.css
fx/kit.js
pll/pll.css
pll/sim.js
pll/content.js
pll/scene.js
pll/app.js
pll/circuits/cp.js
pll/circuits/pfd.js
pll/circuits/filter.js
pll/circuits/vco.js
pll/circuits/divider.js
pll/circuits/buffer.js
tia/tia.css
tia/model.js
tia/content.js
tia/scene.js
tia/app.js
tia/circuits/pd.js
tia/circuits/sf.js
tia/circuits/cg.js
tia/circuits/bias.js
tia/circuits/dp.js
tia/circuits/fol.js
scale/scale.css
scale/data.js
scale/scale.js
```

Loaded from other hosts: three.js r128 (cdnjs.cloudflare.com), six bloom scripts of three 0.128.0 (cdn.jsdelivr.net/npm, requested by
`fx/kit.js`), and the Overpass font (Google Fonts). Without three.js the two 3D views show a sentence and their panels still run;
without the bloom scripts the picture loses its glow and the panel says so; without the font a system font is used.
