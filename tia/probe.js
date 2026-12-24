/* tia/probe.js: checks for the "Inside the TIA" view, run on the whole page at #tia.
   measure:  for w in 1440 720 500; do bash tools/check.sh tia/probe.js $w 900 tia & done; wait
   Each line is PASS or FAIL with the numbers behind it. A run is good with 0 FAIL, ERRORS [], BAD_TEXT [], OVERFLOW_X <= 0. */
(async () => {
  const out = [], fails = [];
  const ok = (name, cond, note) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (note !== undefined && note !== '' ? '  [' + note + ']' : '')); if (!cond) fails.push(name); };
  try {
    await T.wait(900);
    const v = __views.tia, sc = v.scene, stg = sc.stage, C = TIAContent, M = TIAModel, root = document.getElementById('v-tia'), stageEl = root.querySelector('.pv-stage');
    const $$ = s => [...root.querySelectorAll(s)], bad = () => T.overlaps('#v-tia .fx-labels > button', stageEl).bad, byText = (sel, t) => $$(sel).find(b => b.textContent === t);
    const lit = s => (s.match(/[^ \n]/g) || []).length, wide = [];
    const width = where => { const d = document.documentElement.scrollWidth - innerWidth; if (d > 0) wide.push(where + ' +' + d); if (T.badText()) wide.push(where + ' ' + T.badText()); };
    stg.setBloom(false); v.setPlaying(true); v.resetAll(); stg.settle();

    /* 1. the picture: the chain is there and it moves; only short names on the 3D view */
    stg.render(0.05); const a1 = T.ascii(v.gl, 110, 36, v.renderNow, 'hue'); for (let i = 0; i < 8; i++) stg.render(0.05); const a2 = T.ascii(v.gl, 110, 36, v.renderNow, 'hue');
    let diff = 0; for (let i = 0; i < a1.length; i++) if (a1[i] !== a2[i]) diff++;
    out.push(a2); ok('picture has the model', lit(a2) > 80, 'lit cells ' + lit(a2)); ok('signals move between frames', diff > 6, 'changed cells ' + diff);
    const known = new Set(); C.order.forEach(id => { const b = C.blocks[id]; known.add(b.short); known.add(b.name); b.devices.forEach(d => known.add(d.name)); b.nets.forEach(n => known.add(n.name)); }); C.parts.forEach(p => known.add(p.name)); C.nets.forEach(n => known.add(n.name));
    const names = () => { const odd = $$('.fx-labels > button').map(b => b.textContent).filter(t => !known.has(t)), long = $$('.fx-labels > .fx-tag').map(b => b.textContent).filter(t => t.split(' ').length > 2); return odd.concat(long); };
    ok('3D view carries only short names', !names().length && [...stageEl.children].every(e => e.tagName === 'CANVAS' || e.classList.contains('fx-labels') || e.classList.contains('fx-cam') || e.hidden), names().join(',') || 'tags ' + $$('.fx-tag').length);
    ok('the tour is offered first', root.querySelector('.pv-side > header + .pv-tour .pv-main') && root.querySelector('.pv-tour .pv-main').textContent === C.tours.shunt.name);

    /* 2. both topologies show, the switch is eased, and every block is where a click finds it */
    const hit = id => { const b = sc.blocks[id], p = new THREE.Vector3(); b.group.getWorldPosition(p); p.y += b.h; const s = stg.project(p, {}), r = stg.canvas.getBoundingClientRect(); return String(stg.pick.at(r.left + s.x, r.top + s.y)).split(/[#~]/)[0]; };
    const see = t => { const miss = C.topologies[t].blocks.filter(id => hit(id) !== id), g = sc.groups; return { miss, vis: g[t].visible && g[t].scale.y === 1 && !g[t === 'shunt' ? 'open' : 'shunt'].visible }; };
    let s = see('shunt'); ok('shunt feedback: its five blocks are on the chip and clickable', s.vis && !s.miss.length && !bad().length, s.miss.join() + bad().join(';'));
    byText('.pv-seg button', C.topologies.open.name).click(); stg.render(0.22); stg.render(0.22); const mid = sc.groups.shunt.scale.y; stg.render(0.3);
    ok('the switch is an eased move, not a cut', mid > 0.02 && mid < 0.98, 'old chain at ' + mid.toFixed(2) + ' of its height after 0.44 s'); stg.settle(); stg.render(0.05);
    s = see('open'); ok('open loop: its seven blocks are on the chip and clickable', s.vis && !s.miss.length && !bad().length && v.sim.p.topology === 'openloop', s.miss.join() + bad().join(';')); width('open');
    ok('nav lists this design only', $$('.pv-chips[aria-label=Blocks] button').map(b => b.dataset.id).join() === ['tia'].concat(C.topologies.open.blocks).join());

    /* 3. the signal grows stage by stage, read from the model */
    v.run(40); const amp = []; for (let k = 1; k <= 6; k++) { let m = 0; for (let t = 0; t < 30; t += 0.1) m = Math.max(m, Math.abs(v.sim.at('s' + k, v.sim.t - t))); amp.push(m); }
    const tp = sc.traces.pos, hgt = []; for (let k = 1; k <= 6; k++) { let m = 0; for (let i = 0; i < tp.n; i++) { const x = tp.P[i * 3]; if (x >= sc.stageX(k) && x < sc.stageX(k) + 1.5) m = Math.max(m, Math.abs(tp.y[i] - tp.y[0])); } hgt.push(m); }
    for (let j = 0; j < 30; j++) { stg.render(0.05); for (let k = 1; k <= 6; k++) { for (let i = 0; i < tp.n; i++) { const x = tp.P[i * 3]; if (x >= sc.stageX(k) && x < sc.stageX(k) + 1.5) hgt[k - 1] = Math.max(hgt[k - 1], Math.abs(tp.y[i] - tp.y[0])); } } }
    ok('six stages: each output is larger than the one before, in the model and in the traces', amp.every((x, i) => !i || x > amp[i - 1]) && hgt.every((x, i) => !i || x > hgt[i - 1]), 'mV ' + amp.map(x => Math.round(x * 1e3)).join(' ') + ' | height ' + hgt.map(x => x.toFixed(2)).join(' '));

    /* 4. the read-outs are the model's numbers, and each control moves them the way the model says */
    const num = t => { const m = /^(-?[\d.]+) ?([GMkmµnpf]?)/.exec(t); return m ? +m[1] * ({ G: 1e9, M: 1e6, k: 1e3, m: 1e-3, 'µ': 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 }[m[2]] || 1) : NaN; };
    const shown = () => $$('.tv-ro b').slice(0, 4).map(e => num(e.textContent)), model = p => { const a = M.analyze(p); return [a.z, a.bw, a.noise.inRms, a.power]; }, near = (x, y) => Math.abs(x - y) <= 0.012 * Math.abs(y) + 1e-18;
    const key = t => t === 'open' ? 'open' : 'shunt', moved = [];
    let cbad = [];
    for (const t of ['shunt', 'open']) {
      v.topology(t, false); v.resetAll(); v.more(); stg.settle();
      const base = shown(), m0 = model(v.params[t]); if (!base.every((x, i) => near(x, m0[i]))) cbad.push(t + ' default ' + base.join('/'));
      for (const d of C.controls.filter(d => d.topology === t || d.topology === 'both')) {
        const r = M.RANGES[d.param], lo = d.param === 'N' ? 3 : d.param === 'CF' ? 0 : r[0] * Math.pow(r[1] / r[0], 0.3), hi = d.param === 'N' ? 8 : d.param === 'CF' ? 8e-15 : r[0] * Math.pow(r[1] / r[0], 0.7), got = [], want = [];
        for (const x of [lo, hi]) { v.control(d.id, x); got.push(shown()); want.push(model(Object.assign({}, v.params[t]))); if (Math.abs(v.sim.p[d.param] - x) > 1e-9 * Math.abs(x) + 1e-30 && d.param !== 'N') cbad.push(d.id + ' not set in the running model'); }
        const dir = (q, i) => Math.sign(Math.round((q[1][i] - q[0][i]) / (Math.abs(q[0][i]) * 0.02 + 1e-30)));     // up, down or the same (within 2 %)
        const big = i => Math.abs(want[1][i] - want[0][i]) > 0.05 * Math.abs(want[0][i]);   // the page shows three digits: only judge the direction of a change it can show
        const same = [0, 1, 2, 3].every(i => near(got[0][i], want[0][i]) && near(got[1][i], want[1][i]) && (!big(i) || Math.sign(got[1][i] - got[0][i]) === Math.sign(want[1][i] - want[0][i]))), any = [0, 1, 2, 3].some(i => dir(want, i) !== 0) || d.param === 'Ipp';
        const sl = root.querySelector('[data-ctl="' + d.id + '"]'), o = sl && sl.parentNode.querySelector('output');
        if (!same || !any || !sl || !o || !/\d/.test(o.textContent)) cbad.push(t + ' ' + d.id + ' ' + got[1].join('/') + ' want ' + want[1].join('/'));
        moved.push(d.id + ':' + [0, 1, 2, 3].map(i => '-=+'[dir(want, i) + 1]).join('')); v.control(d.id, M.preset(MTOPO(t), 'target')[d.param]);
      }
    }
    function MTOPO(t) { return t === 'open' ? 'openloop' : 'shunt'; }
    ok('read-outs equal the model, and all 10 controls move them as the model says (gain, bandwidth, noise, power)', !cbad.length && moved.length === 12, cbad.join(' | ') || moved.join(' '));
    { v.topology('shunt', false); v.resetAll(); const boxes = $$('.tv-ro > div'), m = M.meets(M.analyze(v.params.shunt), M.TARGET).met; ok('shunt feedback meets the example target by default', Object.values(m).every(Boolean) && boxes.slice(0, 4).every(b => b.dataset.ok === '1'), $$('.tv-ro b').map(e => e.textContent).join(' '));
      v.control('rf', 184e3); ok('all of the gain in R_F: the missed bandwidth is shown openly', boxes[1].dataset.ok === '0' && boxes[1].textContent.includes(C.ui.missed), boxes[1].textContent); v.resetAll(); }
    // polarity on the schematics, sampled at the end of a long run of equal bits: +1 is up for a 1
    { const pol = []; for (const [t, id, want] of [['shunt', 'sf', { u: 1, out: -1 }], ['shunt', 'sfb', { g: -1, out: 1 }], ['open', 'cg', { u: -1 }], ['open', 'dp', { u: -1, out: 1 }], ['open', 'fol', { g: -1, out: -1 }]]) {
        v.topology(t, false); v.sim.noiseScale = 0; v.sim.pattern = Array.from({ length: 60 }, (_, i) => +(i < 30)); v.sim.step(60); v.select(id); v.setLevel('transistor'); stg.settle(); const sum = {}; let n = 0;
        for (let i = 0; i < 60; i++) { v.run(1.37); stg.render(0.01); const L = sc.handle().live, s = v.sim, b = s.iin(s.t) / s.p.Ipp; if (Math.abs(s.iin(s.t - 23) / s.p.Ipp - b) > 0.01) continue; n++; for (const k in want) sum[k] = (sum[k] || 0) + (b > 0.5 ? 1 : -1) * Math.sign(L[k]); }
        for (const k in want) if (!(n > 5 && sum[k] * want[k] > 0.7 * n)) pol.push(id + '.' + k + ' ' + sum[k] + '/' + n); v.setLevel('system'); stg.settle(); }
      v.sim.pattern = null; v.resetAll(); v.topology('shunt', false); v.resetAll(); stg.settle(); ok('schematics: a 1 raises the input, the inverter falls, the buffer turns it up; in the open loop output_CG falls, Vo+ rises, Vo6+ and Vo7+ fall', !pol.length, pol.join(' ')); }
    { const sl = root.querySelector('[data-ctl=rf]'), z0 = shown()[0]; sl.value = 200; sl.dispatchEvent(new Event('input')); const z1 = shown()[0]; ok('dragging a slider works (smaller R_F, less gain)', z1 < z0 * 0.8 && near(z1, M.analyze(v.params.shunt).z), eng(z0) + ' > ' + eng(z1)); v.resetAll(); }
    function eng(x) { return Math.round(x / 1e3) + ' kΩ'; }
    { v.setNoise(true); const on = v.sim.noiseScale; v.setNoise(false); ok('noise is true size unless asked, and the button says how much larger', on > 1 && v.sim.noiseScale === 1 && /true size/.test(root.querySelector('.pv-row + .pv-small').textContent)); }
    { await T.wait(300); const px = c => { const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }; const cs = $$('.pv-traces canvas'); ok('the eye and the pulse are drawn in the panel', cs.length === 2 && cs.every(c => px(c) > 150), cs.map(px).join(' ')); }
    { const rows = $$('.tv-cmp .tv-row'), live = $$('.tv-live td').map(e => e.textContent), cmp = root.querySelector('.tv-compare'); ok('comparison: 8 rows, live numbers for both, both why-not questions, closed until asked', rows.length === 8 && live.length === 10 && live.every(t => /\d/.test(t)) && !cmp.open && ['Why not shunt feedback?', 'Why not a common-gate input?'].every(q => $$('.tv-compare summary').some(e => e.textContent === q)), live.join(' ')); cmp.open = true; width('compare'); cmp.open = false; }

    /* 5. every block opens to its schematic, its parts explain themselves, and it closes */
    const opened = [], obad = [];
    for (const t of ['shunt', 'open']) {
      v.topology(t, false); stg.settle();
      for (const id of C.topologies[t].blocks) {
        v.select(id); const open = byText('.pv-text button', C.ui.openBlock); if (!open) { obad.push(id + ' no open button'); continue; } open.click(); await T.wait(120); stg.settle(); stg.render(0.05);
        const host = sc.hostOf(id), inf = sc.info(id), need = C.blocks[id].devices.filter(d => !d.optional ).map(d => d.id), hd = sc.handle();
        if (sc.opened !== host || sc.blocks[host].progress !== 1 || inf.coming) obad.push(id + ' did not open'); if (bad().length) obad.push(id + ' ' + bad().join(';'));
        const missing = need.filter(d => inf.devices.indexOf(d) < 0); if (missing.length) obad.push(id + ' lacks ' + missing.join());
        for (const d of need) { v.select(d); stg.render(0.05); const card = root.querySelector('.pv-dev'); if (!card || !card.textContent.includes(C.find(d).item.name) || bad().length) obad.push(d + ' card'); }
        if (hd && hd.live) { const b0 = JSON.stringify(hd.live); for (let i = 0; i < 12 && JSON.stringify(hd.live) === b0; i++) { v.run(1.3); stg.render(0.05); } if (JSON.stringify(hd.live) === b0) obad.push(id + ' schematic is not live'); }   // a run of equal bits can hold a node still: wait for the next edge
        if (inf.inner) { v.inner(true); stg.settle(); stg.render(0.05); if (!sc.inner || bad().length || sc.info(id).devices.length < 3) obad.push(id + ' inner'); v.inner(false); stg.settle(); }
        width(id); const close = byText('.pv-text button', C.ui.closeBlock); if (close) close.click(); stg.settle(); if (sc.opened) obad.push(id + ' did not close'); opened.push(id + ':' + need.length);
      }
    }
    ok('every block opens to its schematic with all its parts, and closes', !obad.length && opened.length === 12, obad.join(' | ') || opened.join(' '));
    { v.topology('open', false); v.select('cas'); v.setLevel('transistor'); stg.settle(); byText('.pv-text button', C.ui.openStage).click(); stg.settle(); const one = sc.opened === 'dp'; byText('.pv-text button', C.ui.closeInner).click(); stg.settle(); ok('six stages: one schematic, reached from the cascade and back', one && sc.opened === 'cas' && /same circuit|stages/.test(root.querySelector('.pv-text').textContent)); v.setLevel('system'); stg.settle(); }

    /* 6. the tour runs in both designs */
    const tbad = [];
    for (const t of ['shunt', 'open']) {
      v.topology(t, false); stg.settle(); const stops = C.tours[t].stops; root.querySelector('.pv-tour .pv-main').click();
      for (let k = 0; k < stops.length; k++) { stg.settle(); stg.render(0.05); const e = root.querySelector('.pv-stop'); if (!e || e.textContent !== C.plain(stops[k].text) || bad().length) tbad.push(t + ' ' + k + ' ' + bad().join(';')); width('tour ' + k); if (k < stops.length - 1) byText('.pv-tour button', C.ui.tourNext).click(); }
      byText('.pv-tour button', C.ui.tourStop).click(); if (v.state.tour !== null) tbad.push(t + ' did not end');
    }
    ok('the tour runs end to end in both designs', !tbad.length, tbad.join(' | ') || C.tours.shunt.stops.length + ' and ' + C.tours.open.stops.length + ' stops');
    { const small = []; $$(':is(aside, .fx-cam) :is(button, summary)').forEach(e => { const r = e.getBoundingClientRect(); if (r.height && r.height < 43.5) small.push(e.textContent.slice(0, 16)); }); ok('touch targets are 44 px', !small.length, small.join()); }
    ok('no sideways scroll or bad text in any state', !wide.length, wide.join(', '));
    v.topology('shunt', false); stg.settle();
  } catch (e) { ok('probe ran to the end', false, e.stack); }
  out.push(fails.length ? 'FAILED ' + fails.length : 'ALL PASS'); T.done(out);
})();
