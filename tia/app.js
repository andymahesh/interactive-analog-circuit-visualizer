/* tia/app.js: the "Inside the TIA" view. Builds the page parts (3D stage and side panel), owns the clock, and connects
   panel, scene (tia/scene.js), model (tia/model.js) and words (tia/content.js). Same shape as pll/app.js.
   TIAView.mount(section) once, then show() / hide(). Probe hooks: window.__views.tia.
   Each topology keeps its own parameter set, so switching back finds the sliders where the reader left them. */
(function () {
  'use strict';
  const C = window.TIAContent, M = window.TIAModel, UI = C.ui, SEC = UI.sections;
  const MT = { shunt: 'shunt', open: 'openloop' };                       // the content's topology names -> the model's
  const RATE = 2.4, NOISE_X = 4;                                         // bits per second of wall time; how much the "show the noise" button enlarges noise
  const st = { topo: 'open', sel: 'tia', level: 'system', dev: null, playing: true, slow: false, noise: false, tour: null, tourDone: false, shown: 3, frame: 0, mounted: false };
  const P = {}; let sim, scene, root, a = null, el = {};
  const presets = () => { P.shunt = M.preset('shunt', 'target'); P.open = M.preset('openloop', 'target'); };

  /* tiny DOM helper: h('p', { class: 'x', html: '...' }, child, ...) */
  function h(tag, at) {
    const e = document.createElement(tag);
    for (const k in at || {}) { let v = at[k]; if (k.slice(0, 5) === 'aria-' && typeof v === 'boolean') v = String(v); if (v === undefined || v === null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
    for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; if (c !== null && c !== undefined && c !== false) e.append(c); }
    return e;
  }
  const btn = (text, on, at) => h('button', Object.assign({ type: 'button', text, onclick: on }, at));
  const fold = (title, body, open, cls) => h('details', { open: !!open, class: cls }, h('summary', { html: title }), body);
  const list = (tag, items) => { const l = h(tag); items.forEach(s => l.append(h('li', { html: s }))); return l; };
  const hexOf = id => (C.colours.find(c => c.id === id) || {}).hex || '#9fc6cd';
  /* numbers in words an engineer would say: 152 kΩ, 224 MHz, 14.7 nA, 0.19 mW */
  function eng(v, unit) {
    const s = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']], x = Math.abs(v);
    if (!(x > 0)) return '0 ' + unit;
    const k = s.find(q => x >= q[0] * 0.9995) || s[s.length - 1], n = v / k[0];
    return (Math.abs(n) >= 100 ? n.toFixed(0) : Math.abs(n) >= 10 ? n.toFixed(1) : n.toFixed(2)) + ' ' + k[1] + unit;
  }
  const UNIT = { Cin: 'F', CF: 'F', Ipp: 'A', RF: 'Ω', RL: 'Ω', RS: 'Ω', gm: 'S', gm1: 'S' };
  const show = (param, v) => param === 'N' ? 'N = ' + v : param === 'A' ? 'A = ' + Math.round(v) : eng(v, UNIT[param] || '');
  const inTopo = id => id === 'tia' || !C.blocks[id] || C.topologies[st.topo].blocks.indexOf(id) >= 0;
  const noteOf = id => { const p = C.parts.find(q => q.id === id); if (p) return p; const f = C.find(id); return f && !C.blocks[id] ? { name: f.item.name, text: f.item.one || f.item.role || '' } : null; };

  /* ---------- selection and level ---------- */
  function select(id, pickId, keepView) {
    if (id === null || id === undefined) { if (st.dev) { st.dev = null; scene && scene.select(scene.opened); render(); } return; }
    if (!C.blocks[id]) {
      if (!noteOf(id)) return;
      if (scene && scene.opened) { st.dev = id; scene.select(id, pickId); render(); return; }     // a device, group or net inside an open schematic
      st.sel = id; st.dev = null; st.level = 'system'; if (scene) scene.select(id, pickId); render(); return;   // a wire, the light, the load, the chip
    }
    if (!inTopo(id)) return;
    if (st.sel !== id) { st.level = 'system'; if (scene && scene.opened) scene.close(!keepView); }
    st.sel = id; st.dev = null; if (scene) scene.select(id, pickId); render();
  }
  function setLevel(lv) {
    st.level = lv; st.dev = null;
    if (scene) {
      if (lv === 'transistor' && scene.canOpen(st.sel)) { leaveTour(true); scene.open(st.sel); st.dev = scene.partOf(st.sel); scene.select(st.dev || st.sel); }   // R_F and C_F live on the amplifier's drawing: point at them there
      else { if (scene.opened) scene.close(); scene.select(st.sel); }
    }
    render();
  }
  function inner(on) { if (!scene) return; if (on) scene.openInner(); else scene.closeInner(); st.dev = null; render(); }
  const openBlock = id => { select(id, null, true); setLevel('transistor'); };

  /* ---------- the text for whatever is selected ---------- */
  function qa(items) { const d = h('div'); items.forEach(q => d.append(fold(q.q, h('p', { html: q.a }), false, 'pv-qa'))); return d; }
  function devCard(id) {
    const f = C.find(id), it = f ? f.item : noteOf(id), card = h('div', { class: 'pv-dev' }, h('h3', { text: it.name }));
    if (it.role) card.append(h('p', { html: '<b>' + SEC.role + '</b> ' + it.role }), h('p', { html: '<b>' + SEC.bigger + '</b> ' + it.bigger }));
    if (it.op) card.append(h('p', { html: '<b>' + SEC.op + '</b> ' + it.op }));
    else card.append(h('p', { html: it.one || it.text || '' }));
    return card;
  }
  function render() {
    const box = el.text, b = C.blocks[st.sel]; box.textContent = '';
    [...el.nav.children].forEach(n => n.setAttribute('aria-pressed', n.dataset.id === st.sel));
    if (!b) {                                                            // a wire, the light, the load, the chip: one short note
      const p = noteOf(st.sel); if (!p) return;
      box.append(h('p', { class: 'pv-tag', text: UI.levelTag.system }), h('h2', { text: p.name }), h('p', { class: 'pv-one', html: p.text }), h('p', { class: 'pv-hint', text: UI.selectHint }));
      return;
    }
    const tr = st.level === 'transistor', can = !!scene && scene.canOpen(b.id), info = can ? scene.info(b.id) : null, open = can && scene.opened === scene.hostOf(b.id);
    if (can) box.append(h('div', { class: 'pv-seg', role: 'group', 'aria-label': 'Level' },
      btn(UI.levelTag.system, () => setLevel('system'), { 'aria-pressed': !tr }), btn(UI.levelTag.transistor, () => setLevel('transistor'), { 'aria-pressed': tr })));
    box.append(h('h2', { text: b.name }), h('p', { class: 'pv-one', html: b.one }));
    if (!tr) {
      box.append(h('p', { class: 'pv-like', html: '<b>' + SEC.like + '</b> ' + b.like }));
      if (can) box.append(btn(UI.openBlock, () => setLevel('transistor'), { class: 'pv-main' }));
      box.append(fold(SEC.system, list('ol', b.system), true),
        fold(SEC.key, h('div', { class: 'pv-key' }, h('p', { class: 'pv-formula', html: b.key.formula }), h('p', { html: b.key.reading }))),
        fold(SEC.watch, list('ul', b.watch)), fold(SEC.wrong, list('ul', b.wrong)));
      const q = b.qa.filter(x => x.level !== 'transistor' || !can); if (q.length) box.append(fold(SEC.qa + ' (' + q.length + ')', qa(q)));
      if (!can && b.deeper && b.deeper.length) box.append(fold(SEC.deeper + ' (' + b.deeper.length + ')', qa(b.deeper)));
      if (b.typical && b.typical.length) box.append(fold(SEC.typical, list('ul', b.typical.map(t => '<b>' + t[0] + ':</b> ' + t[1]))));
    } else {
      const row = h('div', { class: 'pv-row' });
      if (open) row.append(btn(UI.closeBlock, () => setLevel('system'), { class: 'pv-main' }));
      if (open && info.inner) row.append(scene.inner ? btn(info.inner.back || UI.closeInner, () => inner(false)) : btn(info.inner.label || UI.openStage, () => inner(true)));
      if (b.id === 'cas') row.append(btn(UI.openStage, () => openBlock('dp'))); else if (b.id === 'dp') row.append(btn(UI.closeInner, () => openBlock('cas')));   // the six stages are one circuit, drawn once
      box.append(row);
      el.facts = null; const hd = open && scene.handle(); if (hd && hd.facts) box.append(el.facts = h('p', { class: 'pv-small', 'aria-live': 'off', html: hd.facts() }));   // optional live line from the circuit module
      if (st.dev) box.append(devCard(st.dev)); else if (open) box.append(h('p', { class: 'pv-hint', text: UI.deviceHint }));
      box.append(fold(SEC.transistor, list('ol', b.transistor), true));
      if (b.dc) box.append(fold(SEC.dc, h('div', { class: 'tv-dc' }, h('table', {}, h('tr', {}, ...b.dc.head.map(t => h('th', { text: t }))), ...b.dc.rows.map(r => h('tr', {}, ...r.map(t => h('td', { text: t }))))), h('p', { class: 'pv-small', html: b.dc.note })), true));
      if (b.devices.length) {
        const dl = h('div', { class: 'pv-chips' });
        b.devices.forEach(d => { if (!d.optional || (info && info.devices.indexOf(d.id) >= 0)) dl.append(btn(d.name, () => select(d.id), { 'aria-pressed': st.dev === d.id })); });
        box.append(fold(SEC.devices, dl, !!st.dev));
      }
      const q = b.qa.filter(x => x.level === 'transistor'); if (q.length) box.append(fold(SEC.qa + ' (' + q.length + ')', qa(q)));
      if (b.deeper && b.deeper.length) box.append(fold(SEC.deeper + ' (' + b.deeper.length + ')', qa(b.deeper)));
    }
    box.append(h('p', { class: 'pv-say', html: '<b>' + SEC.say + '</b> ' + b.say }));
  }
  function renderNav() {
    el.nav.textContent = '';
    ['tia'].concat(C.topologies[st.topo].blocks).forEach(id => el.nav.append(btn(C.blocks[id].short, () => select(id), { 'data-id': id, 'aria-pressed': st.sel === id })));
  }

  /* ---------- which design ---------- */
  function renderTopo() {
    const T = C.topologies[st.topo], seg = h('div', { class: 'pv-seg', role: 'group', 'aria-label': UI.topology }); el.topo.textContent = '';
    ['open', 'shunt'].forEach(t => seg.append(btn(C.topologies[t].name, () => topology(t), { 'aria-pressed': st.topo === t, 'data-topo': t })));
    el.topo.append(h('h2', { text: UI.topology }), seg, h('p', { class: 'pv-one', html: T.one }), fold(SEC.system, list('ol', T.how)), h('p', { class: 'pv-small', html: '<b>' + SEC.say + '</b> ' + T.say }));
  }
  function topology(t, fly) {
    if (t === st.topo || !C.topologies[t]) return;
    leaveTour(true); st.topo = t; st.level = 'system'; st.dev = null; if (!inTopo(st.sel) || !C.blocks[st.sel]) st.sel = 'tia';
    sim.set(Object.assign({}, P[t])); sim.noiseScale = st.noise ? NOISE_X : 1; sim.step(24);     // the new chain starts with a few bits already in it
    if (scene) { scene.setTopology(t, fly); scene.select(st.sel === 'tia' ? null : st.sel); }
    refresh(); renderTopo(); renderNav(); render(); renderTour(); renderControls();
  }

  /* ---------- the tour ---------- */
  const tourOf = () => C.tours[st.topo];
  function renderTour() {
    const t = el.tour, T = tourOf(); t.textContent = ''; t.classList.toggle('on', st.tour !== null);
    if (st.tour === null) { t.append(h('p', { text: st.tourDone ? T.end : T.offer }), btn(T.name, () => tourGo(0), { class: 'pv-main' })); return; }
    const sp = T.stops[st.tour], last = st.tour === T.stops.length - 1;
    t.append(h('p', { class: 'pv-count', text: T.name + ': ' + (st.tour + 1) + ' / ' + T.stops.length }), h('p', { class: 'pv-stop', html: sp.text, style: 'border-color:' + hexOf(sp.colour) }),
      h('div', { class: 'pv-row' }, st.tour > 0 ? btn(UI.tourBack, () => tourGo(st.tour - 1)) : null, btn(last ? UI.tourStop : UI.tourNext, () => last ? leaveTour() : tourGo(st.tour + 1), { class: 'pv-main' }), last ? null : btn(UI.tourStop, () => leaveTour())));
  }
  function tourGo(k) {
    const from = st.tour, sp = tourOf().stops[k];
    st.tour = k; st.level = 'system'; st.sel = sp.at; st.dev = null;
    if (scene) scene.tour(k, from, tourOf().stops);
    render(); renderTour();
  }
  function leaveTour(quiet) { if (st.tour === null) return; st.tour = null; st.tourDone = true; if (scene && !quiet) scene.tourEnd(); else if (scene) { scene.tourStop = scene.tourAt = null; scene.marker.visible = false; } renderTour(); }

  /* ---------- controls: every slider is one parameter of the model ---------- */
  const CT = {};
  C.controls.forEach(d => {
    const r = M.RANGES[d.param], isN = d.param === 'N', log = !isN && r[0] > 0;
    CT[d.id] = { d, min: isN ? r[0] : 0, max: isN ? r[1] : 1000,
      toV: x => isN ? Math.round(x) : log ? r[0] * Math.pow(r[1] / r[0], x / 1000) : r[0] + (r[1] - r[0]) * x / 1000,
      toX: v => isN ? v : log ? 1000 * Math.log(v / r[0]) / Math.log(r[1] / r[0]) : 1000 * (v - r[0]) / (r[1] - r[0]),
      get: () => P[d.topology === 'both' ? st.topo : d.topology][d.param] };
  });
  function control(id, v) {                                             // one entry point, used by the panel and by probes. v is in the model's own units
    const c = CT[id]; if (!c) return; const d = c.d, r = M.RANGES[d.param]; v = Math.max(r[0], Math.min(r[1], d.param === 'N' ? Math.round(v) : v));
    (d.topology === 'both' ? ['shunt', 'open'] : [d.topology]).forEach(t => { P[t][d.param] = v; });
    if (d.topology === 'both' || d.topology === st.topo) { sim.set({ [d.param]: v }); if (d.param === 'N') sim.step(24); }   // a new stage count clears the model's history: refill it
    refresh(); syncControls();
  }
  function syncControls() {
    el.ctl.querySelectorAll('[data-ctl]').forEach(n => { const c = CT[n.dataset.ctl], v = c.get(); n.value = c.toX(v); const o = n.parentNode.querySelector('output'); if (o) o.textContent = show(c.d.param, v); });
  }
  function renderControls() {
    const box = el.ctl, mine = C.controls.filter(d => d.topology === st.topo).concat(C.controls.filter(d => d.topology === 'both')); box.textContent = '';
    mine.slice(0, st.shown).forEach(d => {
      const c = CT[d.id], card = h('div', { class: 'pv-ctl' }), fid = 'tv-c-' + d.id;
      const r = h('input', { type: 'range', id: fid, min: c.min, max: c.max, step: 1, 'data-ctl': d.id, oninput: e => control(d.id, c.toV(+e.currentTarget.value)) });
      card.append(h('label', { for: fid }, h('b', { text: d.label }), ' ', h('output', { for: fid })), r, h('div', { class: 'pv-ends' }, h('span', { text: d.ends[0] }), h('span', { text: d.ends[1] })),
        h('p', { class: 'pv-small', html: d.hint }), fold(SEC.see + ', and why', h('div', {}, h('p', { html: d.see }), h('p', { html: d.why }))));
      box.append(card);
    });
    const left = mine.length - st.shown, row = h('div', { class: 'pv-row' });
    if (left > 0) row.append(btn('More things to try', () => { st.shown += 3; renderControls(); }));
    row.append(btn(UI.reset, resetAll)); box.append(row); syncControls();
  }
  function resetAll() { presets(); sim.set(Object.assign({}, P[st.topo])); sim.step(24); setNoise(false); refresh(); syncControls(); }
  function setPlaying(v) { st.playing = !!v; el.play.textContent = st.playing ? UI.pause : UI.play; }
  function setNoise(on) {
    st.noise = !!on; sim.noiseScale = st.noise ? NOISE_X : 1; el.noise.setAttribute('aria-pressed', st.noise);
    el.noiseNote.textContent = st.noise ? 'Noise is now drawn ' + NOISE_X + ' times larger than it is, in both designs, so you can see where it comes in. The numbers above stay true.' : 'Noise is drawn at its true size. Where you cannot see it, it really is that small.';
  }

  /* ---------- live read-outs: four numbers against the example target, peaking, an eye, one pulse ---------- */
  const RO = [['zt', 'z', 'Ω', x => x.z, 'at least'], ['bw', 'bw', 'Hz', x => x.bw, 'at least'], ['noise', 'noise', 'A rms', x => x.noise.inRms, 'at most'], ['power', 'power', 'W', x => x.power, 'under'], ['peak', null, 'dB', x => x.peakingDb]];
  const val = (r, x) => r[0] === 'peak' ? r[3](x).toFixed(1) + ' dB' : eng(r[3](x), r[2]);
  function refresh() {
    a = M.analyze(P[st.topo]); if (scene) scene.sync(a);
    const m = M.meets(a, M.TARGET).met;
    RO.forEach(r => {
      const e = el.ro[r[0]]; e.v.textContent = val(r, a);
      if (r[1]) { e.t.textContent = UI.target + ': ' + r[4] + ' ' + eng(M.TARGET[r[1]], r[2]) + '. ' + (m[r[1]] ? UI.met : UI.missed) + '.'; e.box.dataset.ok = m[r[1]] ? '1' : '0'; }
    });
    el.checks.textContent = ''; a.checks.forEach(s => el.checks.append(h('li', { text: s })));
    const o = { shunt: st.topo === 'shunt' ? a : M.analyze(P.shunt), open: st.topo === 'open' ? a : M.analyze(P.open) };       // the same numbers for both designs, side by side
    el.cmp.forEach((row, i) => { ['shunt', 'open'].forEach((t, j) => { row[j].textContent = i < 4 ? val(RO[i], o[t]) : (o[t].sensitivity.high10 >= 0 ? '+' : '') + Math.round(o[t].sensitivity.high10 * 100) + ' %'; }); });
    drawPulse();
  }
  function fit(cv) { const r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * r), hh = Math.round(cv.clientHeight * r); if (w && (cv.width !== w || cv.height !== hh)) { cv.width = w; cv.height = hh; } return r; }
  function drawEye() {                                                   // the last bits at the output, two bit periods wide, laid over each other
    const cv = el.eye, r = fit(cv), g = cv.getContext('2d'), W = cv.width, H = cv.height; if (!W) return;
    const tr = sim.eye('vout', 22, 0, false), full = 0.32, Y = v => H / 2 - (H / 2 - 3 * r) * Math.max(-1, Math.min(1, v / full));
    g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(159,198,205,0.3)'; g.lineWidth = r; g.setLineDash([4 * r, 4 * r]); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(244,241,228,0.55)'; g.lineWidth = 1.3 * r;
    for (let k = 0; k < tr.length; k++) { const q = tr[k], n = q.length; g.beginPath(); for (let i = 0; i < n; i++) { const x = W * i / (n - 1), y = Y(q[i]); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
  }
  function drawPulse() {                                                 // one step of light at the output, as a share of where it settles: height, rounding, ringing
    const cv = el.pulse, r = fit(cv), g = cv.getContext('2d'), W = cv.width, H = cv.height; if (!W || !a) return;
    const s = M.stepResponse(P[st.topo], { n: 240 }), v = s.nodes.vout, n = s.t.length, end = v[n - 1] || 1, Y = x => H - 4 * r - (H - 8 * r) * Math.max(0, Math.min(1.5, x)) / 1.5;
    g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(159,198,205,0.3)'; g.lineWidth = r; g.setLineDash([4 * r, 4 * r]); g.beginPath(); g.moveTo(0, Y(1)); g.lineTo(W, Y(1)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = s.overshoot > 0.1 ? '#ffcb1f' : '#f4f1e4'; g.lineWidth = 1.8 * r; g.beginPath();
    for (let i = 0; i < n; i++) { const x = W * i / (n - 1), y = Y(v[i] / end); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke(); el.pulseVal.textContent = 'rise time ' + eng(s.riseTime, 's') + (s.overshoot > 0.005 ? ', overshoot ' + Math.round(s.overshoot * 100) + ' %' : ', no overshoot');
  }
  function live() {
    if (st.frame % 4 === 0) drawEye();
    if (st.frame % 20 === 0 && el.facts && el.facts.isConnected) { const hd = scene && scene.handle(); if (hd && hd.facts) el.facts.innerHTML = hd.facts(); }
  }
  function tick(dt) {
    if (st.playing) sim.step(dt * RATE * (st.slow ? 0.3 : 1));
    if (scene) scene.update(dt, st.playing);
    st.frame++; live();
  }

  /* ---------- building the page ---------- */
  function mount(section) {
    if (st.mounted) return api; st.mounted = true; root = section; section.classList.add('pv', 'tv'); section.textContent = '';
    presets(); sim = new M.Sim(P.shunt, { seed: 1 }); sim.step(30); st.playing = !(window.FX && FX.reduced);
    const canvas = h('canvas', { tabindex: 0, 'aria-label': 'The TIA as a 3D model. Drag to turn it. Select a block to read about it.' }), names = h('div'), cam = h('div');
    const fail = h('p', { class: 'pv-fail', hidden: true, text: 'The 3D view could not start in this browser. The panel, the controls and the live read-outs still work.' });
    const stageEl = h('div', { class: 'pv-stage' }, canvas, names, fail, cam);
    el.topo = h('section', { class: 'pv-box' }); el.tour = h('div', { class: 'pv-tour' }); el.nav = h('nav', { class: 'pv-chips', 'aria-label': 'Blocks' }); el.text = h('div', { class: 'pv-text', 'aria-live': 'polite' });
    el.ctl = h('div'); el.ro = {}; const grid = h('div', { class: 'tv-ro' }), name = id => C.readouts.find(r => r.id === id);
    RO.forEach(r => { const d = name(r[0]), e = el.ro[r[0]] = { v: h('b'), t: h('small') }; e.box = h('div', { title: C.plain(d.one) }, h('span', { text: d.name }), e.v, r[1] ? e.t : h('small', { text: d.one })); grid.append(e.box); });
    el.checks = h('ul', { class: 'tv-checks' });
    el.eye = h('canvas', { 'aria-label': name('eye').name }); el.pulse = h('canvas', { 'aria-label': name('pulse').name }); el.pulseVal = h('span');
    const traces = h('div', { class: 'pv-traces' }, h('div', {}, h('p', {}, h('b', { text: name('eye').name }), ' ', h('span', { text: name('eye').one })), el.eye), h('div', {}, h('p', {}, h('b', { text: name('pulse').name }), ' ', el.pulseVal), el.pulse));
    el.noise = btn(UI.noise, () => setNoise(!st.noise), { 'aria-pressed': 'false' }); el.noiseNote = h('p', { class: 'pv-small' });
    // the comparison: the live numbers of both designs first, then the table of reasons, then the questions
    const cmp = C.compare, lt = h('table', { class: 'tv-live' }, h('tr', {}, h('th'), h('th', { text: C.topologies.shunt.short }), h('th', { text: C.topologies.open.short }))); el.cmp = [];
    RO.slice(0, 4).map(r => name(r[0]).name).concat(['Gain change if every g<sub>m</sub> and R is 10% high']).forEach(t => { const c = [h('td'), h('td')]; el.cmp.push(c); lt.append(h('tr', {}, h('th', { html: t }), c[0], c[1])); });
    const tb = h('table', { class: 'tv-cmp' }, h('tr', {}, h('th', { text: C.topologies.shunt.name }), h('th', { text: C.topologies.open.name })));
    cmp.rows.forEach(r => tb.append(h('tr', { class: 'tv-row' }, h('th', { colspan: 2 }, h('b', { text: r.name }), ' ', h('span', { text: r.edge === 'even' ? UI.even : UI.edge + ': ' + C.topologies[r.edge].short }))),
      h('tr', {}, h('td', { html: r.shunt, 'data-edge': r.edge === 'shunt' }), h('td', { html: r.open, 'data-edge': r.edge === 'open' }))));
    const cmpBox = h('div', { class: 'tv-cmpbox' }, h('p', { html: cmp.one }), h('p', { class: 'pv-small', text: 'With the sliders as they are now:' }), lt,
      h('p', { class: 'pv-small', html: 'The last row assumes nothing holds the bias steady. A bias circuit that keeps g<sub>m</sub> constant would shrink the open-loop figure a lot.' }),
      tb, h('p', { class: 'pv-small', html: cmp.note }), fold(SEC.qa + ' (' + cmp.qa.length + ')', qa(cmp.qa)), h('p', { class: 'pv-say', html: '<b>' + SEC.say + '</b> ' + cmp.say }));
    const key = h('ul', { class: 'pv-key-list' }); C.colours.forEach(c => key.append(h('li', {}, h('i', { style: 'background:' + c.hex }), h('span', { html: '<b>' + c.name + '.</b> ' + c.means }))));
    const gl = h('dl'); C.glossary.forEach(g => gl.append(h('dt', { html: g.term }), h('dd', { html: g.means })));
    const side = h('aside', { class: 'pv-side' },
      h('header', {}, h('h1', { text: C.meta.title }), h('p', { class: 'pv-lead', text: C.meta.lead })),
      el.tour, el.topo, el.nav, el.text,
      h('section', { class: 'pv-box' }, h('h2', { text: SEC.readouts }), grid, el.checks, traces, h('div', { class: 'pv-row' }, el.noise), el.noiseNote, h('p', { class: 'pv-small', html: C.meta.model + ' ' + C.meta.real })),
      h('section', { class: 'pv-box' }, h('h2', { text: SEC.tryIt }), el.ctl),
      fold(SEC.compare, cmpBox, false, 'tv-compare'), fold(SEC.colours, key), fold(SEC.views, list('ul', C.views)), fold(SEC.glossary, gl), h('p', { class: 'pv-small', html: C.meta.typical }));
    section.append(stageEl, side);

    scene = window.TIAScene && window.FX && FX.ok ? window.TIAScene.create({ canvas, labels: names }, sim, C, M) : null;
    el.play = btn(st.playing ? UI.pause : UI.play, () => setPlaying(!st.playing));
    cam.append(el.play, btn('Slower', e => { st.slow = !st.slow; e.currentTarget.setAttribute('aria-pressed', st.slow); }, { 'aria-pressed': 'false' }),
      btn('Whole chain', () => { if (!scene) return; leaveTour(true); if (scene.opened) setLevel('system'); else scene.frame(true); }));
    if (scene) {
      FX.zoomButtons(scene.stage, cam); scene.onClick = select; scene.stage.onFrame(tick); scene.stage.loop(); scene.warm();   // onFrame, so a probe's stage.render(dt) steps the model too
      Object.assign(window.__views.tia, hooks);
    } else {
      fail.hidden = false; cam.classList.add('fx-cam'); (window.__views = window.__views || {}).tia = Object.assign({ gl: null, renderNow() {} }, hooks);
      setInterval(() => { if (!root.hidden && root.offsetParent !== null) tick(0.05); }, 50);            // no 3D: the panel still runs
    }
    setNoise(false); renderTopo(); renderNav(); render(); renderTour(); renderControls(); refresh(); live();
    return api;
  }
  /* hooks for probes and picture setup scripts */
  const hooks = { get sim() { return sim; }, get scene() { return scene; }, get analysis() { return a; }, state: st, params: P, select, setLevel, inner, control, topology, tourGo, leaveTour, setPlaying, setNoise, resetAll,
    more() { st.shown = 99; renderControls(); },
    // jump the model ahead by this many bits and draw (for probes: no need to wait for it)
    run(bits) { sim.step(bits); if (scene) { scene.update(0, st.playing); scene.stage.renderNow(); } st.frame = 0; live(); } };
  const api = { mount,
    show() { if (!root) return; root.hidden = false; drawPulse(); if (scene) { const s = scene.stage; s.resize(); s.wake(); if (st.fitW === s.w && st.fitH === s.h) return; st.fitW = s.w; st.fitH = s.h;   // same size as before: keep the reader's own camera
      if (!scene.opened && st.tour === null) scene.frame(false); } },
    hide() { if (root) root.hidden = true; } };                       // a hidden canvas stops the kit's frame loop
  window.TIAView = api;
})();
