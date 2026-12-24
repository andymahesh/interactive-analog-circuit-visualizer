/* pll/app.js: the "Inside the PLL" view. Builds the page parts (3D stage and side panel), owns the simulation clock,
   and connects panel, scene (pll/scene.js), simulation (pll/sim.js) and words (pll/content.js).
   PLLView.mount(section) once, then show() / hide(). Probe hooks: window.__views.pll. */
(function () {
  'use strict';
  const C = window.PLLContent, UI = C.ui, SEC = UI.sections;
  const st = { sel: 'pll', level: 'system', dev: null, playing: true, slow: false, rate: 1, tour: null, tourDone: false, shown: 3, kick: 1, frame: 0, lock: '', slipAt: -1e9, slips: 0, mounted: false };
  let sim, scene, root, el = {};

  /* tiny DOM helper: h('p', { class: 'x', html: '...' }, child, ...) */
  function h(tag, a) {
    const e = document.createElement(tag);
    for (const k in a || {}) { let v = a[k]; if (k.slice(0, 5) === 'aria-' && typeof v === 'boolean') v = String(v); if (v === undefined || v === null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
    for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; if (c !== null && c !== undefined && c !== false) e.append(c); }
    return e;
  }
  const btn = (text, on, a) => h('button', Object.assign({ type: 'button', text, onclick: on }, a));
  const fold = (title, body, open, cls) => h('details', { open: !!open, class: cls }, h('summary', { html: title }), body);
  const list = (tag, items) => { const l = h(tag); items.forEach(s => l.append(h('li', { html: s }))); return l; };
  const hexOf = id => (C.colours.find(c => c.id === id) || {}).hex || '#9fc6cd';

  /* ---------- selection and level ---------- */
  function select(id, pickId, keepView) {
    if (id === null || id === undefined) { if (st.dev) { st.dev = null; scene && scene.select(scene.opened); render(); } return; }
    if (id === 'door') { location.hash = '#link'; return; }
    const f = C.blocks[id] ? null : C.find(id) || (C.nets.find(n => n.id === id) ? { kind: 'net', item: C.nets.find(n => n.id === id) } : null);
    if (f) { st.dev = id; if (scene) scene.select(id, pickId); render(); return; }                 // a device, group or net inside an open schematic
    if (st.sel !== id) { st.level = 'system'; if (scene && scene.opened) scene.close(!keepView); }
    st.sel = id; st.dev = null; if (scene) scene.select(id, pickId); render();
  }
  function setLevel(lv) {
    st.level = lv; st.dev = null;
    if (scene) { if (lv === 'transistor' && scene.canOpen(st.sel)) { leaveTour(true); scene.open(st.sel); } else if (scene.opened) scene.close(); scene.select(st.sel); }
    render();
  }
  function inner(on) { if (!scene) return; if (on) scene.openInner(); else scene.closeInner(); st.dev = null; render(); }

  /* ---------- the text for whatever is selected ---------- */
  function qa(items) { const d = h('div'); items.forEach(q => d.append(fold(q.q, h('p', { html: q.a }), false, 'pv-qa'))); return d; }
  function devCard(id) {
    const f = C.find(id) || { kind: 'net', item: C.nets.find(n => n.id === id) }, it = f.item, card = h('div', { class: 'pv-dev' }, h('h3', { text: it.name }));
    if (it.role) card.append(h('p', { html: '<b>' + SEC.role + '</b> ' + it.role }), h('p', { html: '<b>' + SEC.bigger + '</b> ' + it.bigger }));
    else card.append(h('p', { html: it.one || it.text || '' }));
    return card;
  }
  function render() {
    const box = el.text, b = C.blocks[st.sel]; box.textContent = '';
    [...el.nav.children].forEach(n => n.setAttribute('aria-pressed', n.dataset.id === st.sel));
    if (!b) {                                                            // a pad, a wire, the chip: one short note
      const p = C.parts.find(q => q.id === st.sel); if (!p) return;
      box.append(h('p', { class: 'pv-tag', text: UI.levelTag.system }), h('h2', { text: p.name }), h('p', { class: 'pv-one', html: p.text }), h('p', { class: 'pv-hint', text: UI.selectHint }));
      return;
    }
    const tr = st.level === 'transistor', can = scene && scene.canOpen(b.id), info = can ? scene.info(b.id) : null, open = scene && scene.opened === b.id;
    const sw = h('div', { class: 'pv-seg', role: 'group', 'aria-label': SEC.levels },
      btn(UI.levelTag.system, () => setLevel('system'), { 'aria-pressed': !tr }), btn(UI.levelTag.transistor, () => setLevel('transistor'), { 'aria-pressed': tr }));
    box.append(sw, h('h2', { text: b.name }), h('p', { class: 'pv-one', html: b.one }));
    if (!tr) {
      box.append(h('p', { class: 'pv-like', html: '<b>' + SEC.like + '</b> ' + b.like }));
      if (can) box.append(btn(UI.openBlock, () => setLevel('transistor'), { class: 'pv-main' }));
      box.append(fold(SEC.system, list('ol', b.system), true),
        fold(SEC.key, h('div', { class: 'pv-key' }, h('p', { class: 'pv-formula', html: b.key.formula }), h('p', { html: b.key.reading }))),
        fold(SEC.watch, list('ul', b.watch)), fold(SEC.wrong, list('ul', b.wrong)));
      const q = b.qa.filter(x => x.level !== 'transistor'); if (q.length) box.append(fold(SEC.qa + ' (' + q.length + ')', qa(q)));
      if (!can && b.deeper && b.deeper.length) box.append(fold(SEC.deeper + ' (' + b.deeper.length + ')', qa(b.deeper)));
      if (b.typical && b.typical.length) box.append(fold(SEC.typical, list('ul', b.typical.map(t => '<b>' + t[0] + ':</b> ' + t[1]))));
    } else {
      const row = h('div', { class: 'pv-row' });
      if (open) row.append(btn(UI.closeBlock, () => setLevel('system'), { class: 'pv-main' }));
      if (open && info.inner) row.append(scene.inner ? btn(info.inner.back || UI.closeInner, () => inner(false)) : btn(info.inner.label || UI[info.inner.button] || UI.openGate, () => inner(true)));
      box.append(row);
      el.facts = null; const hd = open && scene.handle(); if (hd && hd.facts) box.append(el.facts = h('p', { class: 'pv-small', 'aria-live': 'off', html: hd.facts() }));   // optional live line from the circuit module
      if (st.dev) box.append(devCard(st.dev)); else if (open) box.append(h('p', { class: 'pv-hint', text: UI.deviceHint }));
      if (open && info.coming) box.append(h('p', { class: 'pv-hint', text: 'The wiring of this schematic is still being drawn. Its parts are laid out so you can select each one, and the steps below describe the full circuit.' }));
      box.append(fold(SEC.transistor, list('ol', b.transistor), true));
      if (b.devices.length) {
        const dl = h('div', { class: 'pv-chips' });
        b.devices.forEach(d => { if (!d.optional || (info && info.devices.indexOf(d.id) >= 0)) dl.append(btn(d.name, () => select(d.id), { 'aria-pressed': st.dev === d.id })); });
        box.append(fold(SEC.devices, dl, !!st.dev));
      }
      const q = b.qa.filter(x => x.level === 'transistor'); if (q.length) box.append(fold(SEC.qa + ' (' + q.length + ')', qa(q)));
      if (can && b.deeper && b.deeper.length) box.append(fold(SEC.deeper + ' (' + b.deeper.length + ')', qa(b.deeper)));
    }
    box.append(h('p', { class: 'pv-say', html: '<b>' + SEC.say + '</b> ' + b.say }));
  }

  /* ---------- the tour ---------- */
  function renderTour() {
    const t = el.tour, T = C.tour; t.textContent = ''; t.classList.toggle('on', st.tour !== null);
    if (st.tour === null) { t.append(h('p', { text: st.tourDone ? T.end : T.offer }), btn(T.name, () => tourGo(0), { class: 'pv-main' })); return; }
    const sp = T.stops[st.tour], last = st.tour === T.stops.length - 1;
    t.append(h('p', { class: 'pv-count', text: T.name + ': ' + (st.tour + 1) + ' / ' + T.stops.length }), h('p', { class: 'pv-stop', html: sp.text, style: 'border-color:' + hexOf(sp.colour) }),
      h('div', { class: 'pv-row' }, st.tour > 0 ? btn(UI.tourBack, () => tourGo(st.tour - 1)) : null, btn(last ? UI.tourStop : UI.tourNext, () => last ? leaveTour() : tourGo(st.tour + 1), { class: 'pv-main' }), last ? null : btn(UI.tourStop, () => leaveTour())));
  }
  function tourGo(k) {
    const from = st.tour, sp = C.tour.stops[k];
    if (from === null) { sim.reset(); setPlaying(!FX.reduced || st.playing); }          // start out of lock, so there is a gap to follow
    st.tour = k; st.level = 'system'; st.sel = sp.at; st.dev = null;
    if (scene) scene.tour(k, from);
    render(); renderTour();
  }
  function leaveTour(quiet) { if (st.tour === null) return; st.tour = null; st.tourDone = true; if (scene && !quiet) scene.tourEnd(); else if (scene) { scene.tourStop = scene.tourAt = null; scene.marker.visible = false; } renderTour(); }

  /* ---------- controls ---------- */
  const numbers = () => { const a = sim.analyze(); el.nums.innerHTML = 'Loop now: bandwidth f<sub>ref</sub>/' + Math.round(a.refOverBw) + ', damping factor ' + a.zeta.toFixed(1) + ', phase margin ' + Math.round(a.pm) + '°.'; };
  const CT = {
    restart: { act() { sim.reset(); } },
    kick: { act() { sim.kick('freq', 0.1 * st.kick); st.kick = -st.kick; } },
    n: { min: () => sim.analyze().Nmin, max: () => sim.analyze().Nmax, step: 1, get: () => sim.state.Ntarget, set(v) { sim.setN(v); sim.preset(); }, fmt: v => 'N = ' + v },
    speed: { get: () => sim.speed, set(v) { sim.preset({ speed: v }); } },
    damping: { get: () => sim.damping, set(v) { sim.preset({ damping: v }); } },
    'break': { on: () => sim.p.loop === 'cut', set(v) { sim.setLoop(v ? 'cut' : 'closed'); } },
    hold: { on: () => sim.p.loop === 'hold', set(v) { sim.setLoop(v ? 'hold' : 'closed'); } },
    mismatch: { min: () => 0, max: () => 0.4, step: 0.02, get: () => sim.p.mismatch, set(v) { sim.set({ mismatch: v }); } },
    leak: { min: () => 0, max: () => 0.05, step: 0.0025, get: () => sim.p.leak, set(v) { sim.set({ leak: v }); } },
    deadzone: { on: () => sim.p.tOn > sim.p.tReset, set(v) { sim.set({ tOn: v ? sim.p.tReset + 0.04 : 0 }); } },
    wander: { on: () => sim.p.wander > 0, set(v) { sim.set({ wander: v ? 0.02 : 0 }); } }
  };
  function control(id, v) {                                             // one entry point, used by the panel and by probes
    const c = CT[id]; if (!c) return;
    if (c.act) c.act(); else c.set(v);
    numbers(); syncControls();
  }
  function syncControls() {
    el.ctl.querySelectorAll('[data-ctl]').forEach(n => {
      const c = CT[n.dataset.ctl];
      if (n.type === 'range') { n.value = c.get(); const o = n.parentNode.querySelector('output'); if (o) o.textContent = c.fmt ? c.fmt(+n.value) : ''; }
      else if (n.dataset.opt) n.setAttribute('aria-pressed', c.get() === n.dataset.opt);
      else if (c.on) n.setAttribute('aria-pressed', c.on());
    });
  }
  function renderControls() {
    const box = el.ctl; box.textContent = '';
    C.controls.slice(0, st.shown).forEach(d => {
      const c = CT[d.id]; if (!c) return; const card = h('div', { class: 'pv-ctl' }), fid = 'pv-c-' + d.id;
      if (c.act) card.append(btn(d.label, () => control(d.id), { 'data-ctl': d.id }));
      else if (c.on) card.append(btn(d.label, e => control(d.id, e.currentTarget.getAttribute('aria-pressed') !== 'true'), { 'data-ctl': d.id, 'aria-pressed': 'false' }));
      else if (d.options) { const g = h('div', { class: 'pv-seg', role: 'group', 'aria-label': d.label }); d.options.forEach(o => g.append(btn(o.label, () => control(d.id, o.id), { 'data-ctl': d.id, 'data-opt': o.id }))); card.append(h('b', { text: d.label }), g); }
      else {
        const r = h('input', { type: 'range', id: fid, min: c.min(), max: c.max(), step: c.step, 'data-ctl': d.id, oninput: e => control(d.id, +e.currentTarget.value) });
        card.append(h('label', { for: fid }, h('b', { text: d.label }), ' ', h('output', { for: fid })), r);
        if (d.ends) card.append(h('div', { class: 'pv-ends' }, h('span', { text: d.ends[0] }), h('span', { text: d.ends[1] })));
      }
      card.append(h('p', { class: 'pv-small', html: d.hint }), fold(SEC.see + ', and why', h('div', {}, h('p', { html: d.see }), h('p', { html: d.why }))));
      box.append(card);
    });
    const left = C.controls.length - st.shown, row = h('div', { class: 'pv-row' });
    if (left > 0) row.append(btn('More things to try', () => { st.shown += 3; renderControls(); }));
    row.append(btn(UI.reset, resetAll)); box.append(row); syncControls();
  }
  function resetAll() { sim.set(Object.assign({}, window.PLLSim.DEFAULTS)); sim.preset({ speed: 'medium', damping: 'wellDamped' }); sim.reset(); numbers(); syncControls(); }
  function setPlaying(v) { st.playing = !!v; el.play.textContent = st.playing ? UI.pause : UI.play; }

  /* ---------- live readouts: lock light, edges in time, three traces ---------- */
  function lockState() {
    const s = sim.state;
    if (s.slipCount !== st.slips) { st.slips = s.slipCount; st.slipAt = s.t; }
    return s.loop !== 'closed' ? 'open' : s.rail ? 'rail' : s.locked ? 'locked' : s.t - st.slipAt < 1.5 ? 'slip' : Math.abs(s.errMeas) > 0.25 ? 'lost' : 'pulling';
  }
  function fit(cv) { const r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * r), hh = Math.round(cv.clientHeight * r); if (w && (cv.width !== w || cv.height !== hh)) { cv.width = w; cv.height = hh; } return r; }
  const SCOPE = [['ref', 'REF'], ['div', 'DIV'], ['up', 'UP'], ['dn', 'DN']], SPAN = 3.5;
  function drawScope() {
    const cv = el.scope, r = fit(cv), g = cv.getContext('2d'), W = cv.width, H = cv.height; if (!W) return;
    const t1 = sim.state.t - (scene ? scene.lag : 0), x0 = 40 * r, rh = H / 4;                    // the PFD's own moment, as the wires show it
    g.clearRect(0, 0, W, H); g.font = '600 ' + 11 * r + 'px Overpass, system-ui, sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 1.6 * r;
    for (let k = 0; k < 4; k++) {
      const name = SCOPE[k][0], lo = (k + 0.8) * rh, hi = (k + 0.25) * rh, col = hexOf(name);
      g.fillStyle = col; g.fillText(SCOPE[k][1], 2 * r, (k + 0.52) * rh); g.strokeStyle = col; g.beginPath();
      let prev = -1;
      for (let x = x0; x <= W; x += r) { const v = sim.at(name, t1 - SPAN * (1 - (x - x0) / (W - x0))) ? hi : lo; if (prev < 0) g.moveTo(x, v); else { if (v !== prev) g.lineTo(x, prev); g.lineTo(x, v); } prev = v; }
      g.stroke();
    }
  }
  const TR = [['meas', '#9fc6cd', () => -0.5, () => 0.5, () => 0], ['vctrl', '#ffd27a', () => sim.p.Vmin, () => sim.p.Vmax, () => NaN], ['freq', '#f4f1e4', () => 2, () => 14, () => sim.state.Ntarget * sim.p.fref]], BACK = 90;
  function drawTraces() {
    for (let k = 0; k < 3; k++) {
      const cv = el.tr[k], r = fit(cv), g = cv.getContext('2d'), W = cv.width, H = cv.height, d = TR[k], lo = d[2](), hi = d[3](), ref = d[4](); if (!W) continue;
      const Y = v => H - 3 * r - (H - 6 * r) * Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
      g.clearRect(0, 0, W, H); g.lineWidth = r;
      if (ref === ref) { g.strokeStyle = 'rgba(159,198,205,0.35)'; g.setLineDash([4 * r, 4 * r]); g.beginPath(); g.moveTo(0, Y(ref)); g.lineTo(W, Y(ref)); g.stroke(); g.setLineDash([]); }
      g.strokeStyle = d[1]; g.lineWidth = 1.8 * r; g.beginPath(); let pen = false;
      for (let i = BACK; i >= 0; i--) { const v = sim.cycle(d[0], i); if (v !== v) continue; const x = W * (1 - i / BACK); if (pen) g.lineTo(x, Y(v)); else { g.moveTo(x, Y(v)); pen = true; } }
      g.stroke();
    }
    const s = sim.state;
    el.val[0].textContent = (s.errMeas * 360).toFixed(0) + '°';   // what the PFD last measured (err itself keeps whole cycles after a broken loop)
    el.val[1].textContent = s.vctrl.toFixed(2) + ' V'; el.val[2].textContent = (s.freqAvg / sim.p.fref).toFixed(2) + ' × reference';
  }
  function live() {
    const k = lockState();
    if (k !== st.lock) { st.lock = k; el.lock.dataset.k = k; el.lockName.textContent = C.lock[k].name; el.lockOne.textContent = C.lock[k].one; }
    if (st.frame % 2 === 0) drawScope();
    if (st.frame % 6 === 0) drawTraces();
    if (st.frame % 20 === 0 && el.facts && el.facts.isConnected) { const hd = scene && scene.handle(); if (hd && hd.facts) el.facts.innerHTML = hd.facts(); }
  }
  function tick(dt) {
    let sd = 0; if (st.playing) { const hd = scene && scene.handle(); sd = dt * st.rate * (st.slow ? 0.3 : 1) * (hd && hd.pace || 1); sim.step(sd); }   // pace: an open circuit may ask for slower time
    if (scene) scene.update(dt, sd, st.playing);
    st.frame++; live();
  }

  /* ---------- building the page ---------- */
  function mount(section) {
    if (st.mounted) return api; st.mounted = true; root = section; section.classList.add('pv'); section.textContent = '';
    sim = new window.PLLSim(); st.playing = !(window.FX && FX.reduced);
    const canvas = h('canvas', { tabindex: 0, 'aria-label': 'The PLL as a 3D model. Drag to turn it. Select a block to read about it.' }), names = h('div'), cam = h('div');
    const fail = h('p', { class: 'pv-fail', hidden: true, text: 'The 3D view could not start in this browser. The panel, the controls and the live traces still work.' });
    const stageEl = h('div', { class: 'pv-stage' }, canvas, names, fail, cam);
    el.lock = h('div', { class: 'pv-lock', role: 'status' }, h('i'), el.lockName = h('b'), el.lockOne = h('span'));
    el.tour = h('div', { class: 'pv-tour' }); el.nav = h('nav', { class: 'pv-chips', 'aria-label': 'Blocks' }); el.text = h('div', { class: 'pv-text', 'aria-live': 'polite' });
    C.order.forEach(id => el.nav.append(btn(C.blocks[id].short, () => select(id), { 'data-id': id })));
    el.ctl = h('div'); el.nums = h('p', { class: 'pv-small' });
    el.scope = h('canvas', { class: 'pv-scope', 'aria-label': C.scope.name }); el.tr = []; el.val = [];
    const traces = h('div', { class: 'pv-traces' });
    C.traces.forEach((t, i) => { el.tr[i] = h('canvas', { 'aria-label': t.name }); el.val[i] = h('span'); traces.append(h('div', { title: C.plain(t.one) }, h('p', {}, h('b', { text: t.name }), ' ', el.val[i]), el.tr[i])); });
    const key = h('ul', { class: 'pv-key-list' }); C.colours.forEach(c => key.append(h('li', {}, h('i', { style: 'background:' + c.hex }), h('span', { html: '<b>' + c.name + '.</b> ' + c.means }))));
    const lv = h('div'); lv.append(h('p', { html: C.levels.intro }));
    C.levels.items.forEach(i => lv.append(h('p', { html: '<b>' + i.name + (i.also ? ' (' + i.also + ')' : '') + '.</b> ' + i.asks + ' ' + i.text + ' ' + i.here })));
    lv.append(h('p', { html: '<b>' + C.levels.example.title + '</b>' }), list('ul', C.levels.example.steps), h('p', { html: C.levels.note }));
    const gl = h('dl'); C.glossary.forEach(g => gl.append(h('dt', { html: g.term }), h('dd', { html: g.means })));
    const side = h('aside', { class: 'pv-side' },
      h('header', {}, h('h1', { text: C.meta.title }), h('p', { class: 'pv-lead', text: C.meta.lead })),
      el.lock, el.tour, el.nav, el.text,
      h('section', { class: 'pv-box' }, h('h2', { text: SEC.tryIt }), el.nums, el.ctl),
      h('section', { class: 'pv-box' }, h('h2', { text: C.scope.name }), h('p', { class: 'pv-small', html: C.scope.one }), el.scope, fold('How to read it', list('ul', C.scope.read)), traces,
        h('p', { class: 'pv-small', html: C.meta.model + ' ' + C.meta.real })),
      fold(SEC.colours, key), fold(SEC.levels, lv), fold(SEC.glossary, gl), h('p', { class: 'pv-small', html: C.meta.typical }));
    section.append(stageEl, side);

    scene = window.PLLScene && window.FX && FX.ok ? window.PLLScene.create({ canvas, labels: names }, sim, C) : null;
    el.play = btn(st.playing ? UI.pause : UI.play, () => setPlaying(!st.playing));
    cam.append(el.play, btn('Slower', e => { st.slow = !st.slow; e.currentTarget.setAttribute('aria-pressed', st.slow); }, { 'aria-pressed': 'false' }),
      btn('Whole loop', () => { if (!scene) return; leaveTour(true); if (scene.opened) setLevel('system'); else scene.frame(true); }));
    if (scene) {
      FX.zoomButtons(scene.stage, cam); scene.onClick = select; scene.stage.onFrame(tick); scene.stage.loop(); scene.warm();   // onFrame, so a probe's stage.render(dt) steps the simulation too
      Object.assign(window.__views.pll, hooks);
    } else {
      fail.hidden = false; cam.classList.add('fx-cam'); (window.__views = window.__views || {}).pll = Object.assign({ gl: null, renderNow() {} }, hooks);
      setInterval(() => { if (!root.hidden && root.offsetParent !== null) tick(0.05); }, 50);            // no 3D: the panel still runs
    }
    render(); renderTour(); renderControls(); numbers(); live();
    return api;
  }
  /* hooks for probes and picture setup scripts */
  const hooks = { get sim() { return sim; }, get scene() { return scene; }, state: st, select, setLevel, inner, control, tourGo, leaveTour, lockState, setPlaying, resetAll,
    more() { st.shown = 99; renderControls(); },
    // jump the simulation ahead by this many reference periods and draw (for probes: no need to wait for it)
    run(periods) { sim.step(periods); if (scene) { scene.update(0, 0, st.playing); scene.stage.renderNow(); } st.frame = 0; live(); } };
  const api = { mount,
    show() { if (!root) return; root.hidden = false; if (scene) { const s = scene.stage; s.resize(); s.wake(); if (st.fitW === s.w && st.fitH === s.h) return; st.fitW = s.w; st.fitH = s.h;   // same size as before: keep the reader's own camera
      if (!scene.opened && st.tour === null) scene.frame(false); } },
    hide() { if (root) root.hidden = true; } };                       // a hidden canvas stops the kit's frame loop
  window.PLLView = api;
})();
