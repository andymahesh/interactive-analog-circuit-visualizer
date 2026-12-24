/* tia/scene.js: the "Inside the TIA" model. One chain on a chip, photodiode on the left, load on the right, in two
   topologies that swap with an eased move: shunt feedback, and open loop with a common-gate input. Every signal is read
   from the live model (tia/model.js): gold current on the input wire, and behind the chain a row of glowing traces whose
   height is the true voltage at that point, so the signal is seen growing from block to block. A block opens down to its
   schematic with the same mechanism as the PLL view (see pll/CIRCUITS.md; modules register on window.TIACircuits).
   Needs three.js r128, fx/kit.js, tia/model.js, tia/content.js. No text on the 3D view except short names. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };

  const V = 1.3;                          // world units a bit travels along the chain in one bit period
  const BOARD = 0.14, TOP = 0.5, WY = 0.04;   // board top, chip top; wires ride just above the chip (y = 0 below is the chip surface)
  const PDX = -10.6, XL = 11.6;           // the photodiode and the load: the two ends of the chain
  const TZ = -2.0, TY = 2.05, KV = 5;     // the traces: how far behind the chain, how high their zero line, world units per volt
  const VF = 0.5;                         // a wire is at full brightness half this many volts above its resting level
  const S1X = -3.5, ZD = 0.4, PH = 0.2;   // first gain stage; half the gap between the two wires of a differential signal; plinth height
  const RFZ = 3.0, CFZ = 4.6, XIN = -6.6, XOUT = -0.2;   // the feedback loop of the shunt design, drawn in front of the amplifier
  /* Where things stand (x, z on the chip; t = which design it belongs to; host/dev = the schematic it opens and the part it is there). */
  const SPOT = {
    pd: { t: 'shunt', x: PDX, z: 0, w: 2, h: 0.8, d: 1.8 }, pdm: { t: 'open', x: PDX, z: 0, w: 2, h: 0.8, d: 1.8 },
    sf: { t: 'shunt', x: -3.4, z: 0, w: 3.2, h: 0.95, d: 2.2 }, sfb: { t: 'shunt', x: 5, z: 0, w: 2.6, h: 0.9, d: 2 },
    rf: { t: 'shunt', x: -3.4, z: RFZ, w: 1.6, h: 0.5, d: 0.9, host: 'sf', dev: 'sf.rf' }, cf: { t: 'shunt', x: -3.4, z: CFZ, w: 1.6, h: 0.5, d: 0.9, host: 'sf', dev: 'sf.cf' },
    cg: { t: 'open', x: -7.2, z: 0, w: 2.2, h: 0.9, d: 2 }, ref: { t: 'open', x: -4.7, z: 3.2, w: 1.9, h: 0.6, d: 1.3, host: 'bias', dev: 'bias.r24' }, bias: { t: 'open', x: -7.7, z: 3.2, w: 1.9, h: 0.6, d: 1.3 },
    cas: { t: 'open', x: 1.1, z: 0, w: 10.2, h: PH, d: 2.7 }, dp: { t: 'open', x: S1X, z: 0, y: PH, w: 0.7, h: 0.75, d: 1.7 },
    fol: { t: 'open', x: 8.6, z: 0, w: 2.2, h: 0.9, d: 2 }
  };
  const SIGN = { shunt: { vin: -1, vcore: -1 }, open: {} };   // the model pulls photocurrent out of the input, and so does the open-loop schematic. The shunt words and schematic push it in: linear, so flip those two.
  const PART_AT = { light: [-13.2, 0.42, 0], load: [XL, 0, 0], chip: [0.2, 0, 1.4] };
  const base = id => id === null || id === undefined ? null : String(id).split(/[#~]/)[0];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function create(el, sim, C, M) {
    const FX = window.FX, PAL = FX.PAL, stage = FX.stage(el.canvas, { id: 'tia' });
    if (!stage) return null;
    const COL = { cur: PAL.charge, sig: PAL.vco, pos: PAL.up, neg: PAL.dn, ref: PAL.div, bias: PAL.ref, bad: PAL.bad };
    const scene = stage.scene, api = { stage, V, onClick: null, onHover: null, opened: null, openedAs: null, inner: false, topo: 'shunt', shown: 'shunt', N: 6, full: {}, cfOn: false };
    const labels = api.labels = FX.labels(stage, el.labels, { onClick: id => { if (api.onClick) api.onClick(base(id), id); } });
    const nameOf = id => { const p = C.parts.find(q => q.id === id); if (p) return p.name; const f = C.find(id); return f ? f.item.name : C.blocks[id] ? C.blocks[id].name : id; };
    const MARGIN = { top: 14, left: 14, right: 14, bottom: 70 };
    const root = new THREE.Group(); root.position.y = TOP; scene.add(root);                  // on the chip: y = 0 is its surface
    const G = { shunt: new THREE.Group(), open: new THREE.Group() }; root.add(G.shunt, G.open); G.open.visible = false; G.open.scale.y = 1e-3;
    const pill = (id, text, at) => labels.add({ id, text, kind: 'pill', at });
    const first = {};                                                                        // net or part id -> the pick target that stands for it

    /* ---------- the still parts: board, chip, load pad (fully matt: a shiny top throws a glare brighter than any signal) ---------- */
    const slab = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); scene.add(m); return m; };
    const edged = (w, h, d, x, y, z, o) => { const e = FX.boxEdges(w, h, d, o); e.object.position.set(x, y, z); scene.add(e.object); return e; };
    slab(31.4, BOARD, 12.6, FX.mat.dark({ color: 0x04141c, roughness: 1 }), 0.2, 0, 1.4); edged(31.4, BOARD, 12.6, 0.2, 0, 1.4, { color: PAL.inkDim, level: 0.5 });
    stage.pick.add('chip', slab(25.6, TOP - BOARD, 9.2, FX.mat.dark({ roughness: 1 }), 0.2, BOARD, 1.4)); edged(25.6, TOP - BOARD, 9.2, 0.2, BOARD, 1.4, { level: 0.5 });
    pill('chip', nameOf('chip'), [12, TOP, 5.4]);
    stage.pick.add('load', slab(0.6, 0.07, 1.5, FX.mat.metal(), XL, TOP, 0)); pill('load', nameOf('load'), [XL, TOP + 0.15, 0]);

    /* ---------- the blocks ---------- */
    const blocks = api.blocks = {};
    function casing(s, par) {
      const b = FX.block({ w: s.w, h: s.h, d: s.d, rise: 0.55, edgeLevel: 0.42 });
      b.lid.material.color.multiplyScalar(0.13); b.lid.material.envMapIntensity *= 0.22; b.lid.material.metalness = 0.3; b.lid.material.roughness = 0.82;   // a dark, dull lid: only signals may be bright
      b.group.position.set(s.x, s.y || 0, s.z); par.add(b.group); b.spot = s; return b;
    }
    Object.keys(SPOT).forEach(id => {
      const s = SPOT[id], b = blocks[id] = casing(s, s.t === 'both' ? root : G[s.t]); stage.pick.add(id, b.group);
      labels.add({ id, text: C.blocks[id].short, at: [s.x, TOP + (s.y || 0) + s.h + 0.12, s.z - s.d * 0.45] });
    });
    // gain stages 2 to 10 stand on the same plinth as the first; only as many as the model has are shown
    const stages = [null, blocks.dp];
    for (let k = 2; k <= M.MAXN; k++) { const b = stages[k] = casing({ x: S1X, y: PH, z: 0, w: 0.7, h: 0.6, d: 1.7 }, G.open), pid = 'cas#s' + k; stage.pick.add(pid, b.group); pill(pid, nameOf('cas'), out => b.group.getWorldPosition(out).setY(TOP + PH + 0.75)); }
    /* A glowing mark on each lid says what the block is and shows it working: every one is lit by its own signal. */
    const lidY = 0.07, mark = (b, polys, color) => { const s3 = []; polys.forEach(p => { for (let i = 0; i + 3 < p.length; i += 2) s3.push(p[i], lidY, p[i + 1], p[i + 2], lidY, p[i + 3]); }); const l = FX.lines(s3, { color, level: 0.4, width: 0.075, minPx: 1.5 }); b.lid.add(l.object); return l; };
    const tri = s => [[-s, -s, -s, s, s, 0, -s, -s], [-1.9 * s, 0, -s, 0], [s, 0, 1.9 * s, 0]];
    const DIODE = [[-0.7, 0, -0.25, 0], [-0.25, -0.32, -0.25, 0.32, 0.25, 0, -0.25, -0.32], [0.25, -0.32, 0.25, 0.32], [0.25, 0, 0.7, 0]];
    const mk = { pd: mark(blocks.pd, DIODE, COL.cur), pdm: mark(blocks.pdm, DIODE, COL.cur), bias: mark(blocks.bias, [[-0.6, -0.2, 0.6, -0.2], [-0.6, 0, 0.6, 0], [-0.6, 0.2, 0.6, 0.2]], COL.bias),
      sf: mark(blocks.sf, tri(0.5), COL.sig), sfb: mark(blocks.sfb, tri(0.4), COL.sig), fol: mark(blocks.fol, tri(0.4), COL.sig),
      rf: mark(blocks.rf, [[-0.6, 0, -0.4, 0, -0.3, -0.2, -0.1, 0.2, 0.1, -0.2, 0.3, 0.2, 0.4, 0, 0.6, 0]], COL.cur),
      cf: mark(blocks.cf, [[-0.6, 0, -0.08, 0], [-0.08, -0.28, -0.08, 0.28], [0.08, -0.28, 0.08, 0.28], [0.08, 0, 0.6, 0]], COL.sig),
      cg: mark(blocks.cg, [[-0.75, 0, 0.75, 0], [0.42, -0.26, 0.75, 0, 0.42, 0.26], [-0.1, -0.5, -0.1, -0.16]], COL.cur),
      ref: mark(blocks.ref, [[-0.6, 0, 0.6, 0], [-0.6, -0.22, -0.6, 0.22], [0.6, -0.22, 0.6, 0.22]], COL.ref), st: [] };
    for (let k = 1; k <= M.MAXN; k++) mk.st[k] = mark(stages[k], [[-0.16, -0.3, -0.16, 0.3, 0.2, 0, -0.16, -0.3]], COL.pos);
    const pitch = () => api.N > 1 ? Math.min(1.6, 9 / (api.N - 1)) : 0, stageX = k => S1X + pitch() * (k - 1);

    /* ---------- the wires on the chip ---------- */
    // Split a wire into straight runs and give each an invisible pick box and a hover name (as in the PLL view).
    let uid = 0;
    function pickAlong(id, parent, w, pad, flat, name) {
      const P = w.path.P, n = w.n; let a = 0, dir = -1, k = 0;
      const flush = b => {
        if (b - a < 1) return; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (let i = a; i <= b; i++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i * 3 + c]); hi[c] = Math.max(hi[c], P[i * 3 + c]); }
        if (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < 0.35) return;
        const pid = id + '#' + k++, mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
        const m = stage.pick.box(pid, parent, mid, [hi[0] - lo[0] + pad, hi[1] - lo[1] + pad, flat ? 0.04 : hi[2] - lo[2] + pad]);
        pill(pid, name || nameOf(base(id)), out => m.getWorldPosition(out)); if (!first[base(id)]) first[base(id)] = pid;
      };
      for (let i = 1; i < n; i++) {
        const d = [Math.abs(P[i * 3] - P[i * 3 - 3]), Math.abs(P[i * 3 + 1] - P[i * 3 - 2]), Math.abs(P[i * 3 + 2] - P[i * 3 - 1])], m = Math.max(d[0], d[1], d[2]);
        const ax = d[0] + d[1] + d[2] - m > 0.3 * m ? 3 : d.indexOf(m);
        if (ax !== dir) { flush(i - 1); a = i - 1; dir = ax; }
      }
      flush(n - 1);
    }
    const W = { shunt: [], open: [] };
    const wire = (t, id, pts, color, o) => { const par = t ? G[t] : root, w = FX.wire(pts, Object.assign({ color, step: 0.1, round: 0.2, width: 0.1, minPx: 2.2 }, o)); par.add(w.object); pickAlong(id + '~' + uid++, par, w, 0.34); if (t) W[t].push(w); return w; };
    const L = id => SPOT[id].x - SPOT[id].w / 2, R = id => SPOT[id].x + SPOT[id].w / 2;
    // light arrives from the left; the photodiode turns it into current
    const wLight = wire(null, 'light', [[-14.8, 0.42, 0], [L('pd'), 0.42, 0]], COL.cur, { round: 0, width: 0.07 }), lightDots = FX.pulses(wLight, { spacing: 0.3 });
    // shunt feedback: input, amplifier output, buffered output, and the loop through R_F (and C_F) from the output back to the input
    const sIn = wire('shunt', 'iin', [[R('pd'), WY, 0], [L('sf'), WY, 0]], COL.cur, { round: 0 }), sCore = wire('shunt', 'sf_out', [[R('sf'), WY, 0], [L('sfb'), WY, 0]], COL.sig, { round: 0 });
    const sOut = wire('shunt', 'out', [[R('sfb'), WY, 0], [XL - 0.3, WY, 0]], COL.sig, { round: 0 });
    const sFo = wire('shunt', 'sf_out', [[XOUT, WY, 0], [XOUT, WY, RFZ], [R('rf'), WY, RFZ]], COL.sig), sFi = wire('shunt', 'iin', [[L('rf'), WY, RFZ], [XIN, WY, RFZ], [XIN, WY, 0]], COL.cur);
    const sCo = wire('shunt', 'sf_out', [[XOUT, WY, RFZ], [XOUT, WY, CFZ], [R('cf'), WY, CFZ]], COL.sig), sCi = wire('shunt', 'iin', [[L('cf'), WY, CFZ], [XIN, WY, CFZ], [XIN, WY, RFZ]], COL.cur);
    const flow = (t, pts) => { const f = FX.flow(pts, { full: 2.4, density: 5, size: 0.1 }); G[t].add(f.object); return f; };
    const fSIn = flow('shunt', [[R('pd'), WY, 0], [XIN, WY, 0]]), fLoop = flow('shunt', [[XIN, WY, 0], [XIN, WY, RFZ], [XOUT, WY, RFZ], [XOUT, WY, 0]]);
    // open loop: input, common-gate output and the reference meet at the first pair; then two wires, one per side, to the followers
    const PYW = PH + WY, oIn = wire('open', 'pdin', [[R('pd'), WY, 0], [L('cg'), WY, 0]], COL.cur, { round: 0 });
    const oCg = wire('open', 'cg_out', [[R('cg'), WY, 0], [-5.3, WY, 0], [-5.3, WY, -ZD], [S1X - 0.35, WY, -ZD]], COL.sig);
    const oRef = wire('open', 'vref', [[SPOT.ref.x, WY, SPOT.ref.z - SPOT.ref.d / 2], [SPOT.ref.x, WY, ZD], [S1X - 0.35, WY, ZD]], COL.ref);
    const side = (id, z, c) => wire('open', id, [[S1X + 0.35, PYW, z], [R('cas'), PYW, z], [R('cas') + 0.25, WY, z], [L('fol'), WY, z]], c, { round: 0 });
    const oP = side('cas', -ZD, COL.pos), oN = side('cas', ZD, COL.neg);
    const oOp = wire('open', 'outn', [[R('fol'), WY, -ZD], [XL - 0.3, WY, -ZD]], COL.pos, { round: 0 }), oOn = wire('open', 'outp', [[R('fol'), WY, ZD], [XL - 0.3, WY, ZD]], COL.neg, { round: 0 });
    // the still voltages from the bias block: V_CG to the common gate, and v_nbias, one wire to every sink in the design
    const FZ = SPOT.bias.z + SPOT.bias.d / 2, BZ = SPOT.bias.z - SPOT.bias.d / 2, NZ = 4.5, edge = id => SPOT[id].z + SPOT[id].d / 2, steady = [wire('open', 'vcgb', [[-7.9, WY, BZ], [-7.9, WY, edge('cg')]], COL.bias, { round: 0 })];
    [[[-7.1, WY, BZ], [-7.1, WY, edge('cg')]], [[SPOT.bias.x, WY, FZ], [SPOT.bias.x, WY, NZ], [SPOT.fol.x, WY, NZ], [SPOT.fol.x, WY, edge('fol')]], [[SPOT.cas.x, WY, NZ], [SPOT.cas.x, WY, edge('cas')]]].forEach(p => steady.push(wire('open', 'vnbias', p, COL.bias)));
    steady.forEach(w => w.setLevel(0.4));
    const fOIn = flow('open', [[L('cg'), WY, 0], [R('pd'), WY, 0]]);          // light draws current out of the common gate, into the photodiode

    /* ---------- the traces: the voltage along the chain, drawn to one scale ---------- */
    // An FX.wire whose points are moved every frame. Sample i sits at x = PDX + i * dx; only its height changes.
    const TN = 372, dx = (XL - PDX) / (TN - 1);
    function trace(color) {
      const w = FX.wire([[PDX, TY, TZ], [XL, TY, TZ]], { color, step: dx, width: 0.07, minPx: 2, core: 0.4, off: PAL.inkDim });
      const A = w.mesh.geometry.attributes.position, B = w.mesh.geometry.attributes.other, y = new Float32Array(w.n); w.mesh.frustumCulled = false; root.add(w.object);
      w.y = y; w.push = function () {
        for (let i = 0, q = 0; i < w.n - 1; i++, q += 12) { const a = y[i], b = y[i + 1]; A.array[q + 1] = A.array[q + 4] = B.array[q + 7] = B.array[q + 10] = a; A.array[q + 7] = A.array[q + 10] = B.array[q + 1] = B.array[q + 4] = b; }
        A.needsUpdate = B.needsUpdate = true; w.commit();
      };
      return w;
    }
    const tS = trace(COL.sig), tP = trace(COL.pos), tN = trace(COL.neg), n = tS.n;
    const mapName = new Array(n), mapSign = new Float32Array(n), mapDiff = new Uint8Array(n);
    function remap() {                                   // which node each point of the traces shows, for the design and stage count on show now
      const open = api.shown === 'open', bx = open ? [SPOT.cg.x] : [SPOT.sf.x, SPOT.sfb.x], nm = open ? ['vin', 'vcg'] : ['vin', 'vcore', 'vout'];
      if (open) { for (let k = 1; k <= api.N; k++) { bx.push(stageX(k)); nm.push('s' + k); } bx.push(SPOT.fol.x); nm.push('vout'); }
      for (let i = 0, j = 0; i < n; i++) { const x = PDX + i * dx; while (j < bx.length && x >= bx[j]) j++; mapName[i] = nm[j]; mapSign[i] = SIGN[api.shown][nm[j]] || 1; mapDiff[i] = open && j >= 2 ? 1 : 0; }
    }

    /* ---------- painting the signals, every frame ---------- */
    const lv = v => clamp(0.5 + v / VF, 0.05, 1), st = api.state = { wall: 0 }, SN = []; for (let k = 0; k <= M.MAXN; k++) SN.push('s' + k);
    function paint(w, name, sign, dim) { const P = w.P, Lw = w.L, t = sim.t; for (let i = 0; i < w.n; i++) Lw[i] = lv(sign * sim.at(name, t - (P[i * 3] - PDX) / V)) * dim; w.commit(); }
    function paintI(w) { const P = w.P, Lw = w.L, t = sim.t, k = 0.88 / sim.p.Ipp; for (let i = 0; i < w.n; i++) Lw[i] = 0.12 + k * sim.at('iin', t - (P[i * 3] - PDX) / V); w.commit(); }
    function paintSide(w, sign) {                        // one side of the differential chain: which stage's output a point carries depends on where it is
      const P = w.P, Lw = w.L, t = sim.t, pt = pitch(), N = api.N;
      for (let i = 0; i < w.n; i++) { const x = P[i * 3], k = pt ? clamp(Math.floor((x - S1X) / pt) + 1, 1, N) : 1; Lw[i] = lv(sign * sim.at(SN[k], t - (x - PDX) / V) / 2); }
      w.commit();
    }
    const lightF = s => 0.15 + 0.85 * sim.iin(sim.t + (wLight.length - s + 1) / V) / sim.p.Ipp;
    const localTime = api.localTime = id => sim.t - (SPOT[SPOT[id].host || id].x - PDX) / V;
    // what a circuit module is told every frame (pll/CIRCUITS.md, with these extras): v(node) volts with the page's signs,
    // n(node) the same as a share of that node's own full swing (-1..1), bit the photocurrent as 0..1
    const env = { sim, t: 0, dt: 0, wdt: 0, playing: true, bit: 0, N: 6, a: null, v: name => (SIGN[api.shown][name] || 1) * sim.at(name, env.t), n: name => clamp(env.v(name) / (api.full[name] || 1), -1, 1) };
    api.update = function (wdt, playing) {
      const t = sim.t, open = api.shown === 'open'; st.wall += wdt;
      lightDots.set(t * V, lightF); wLight.paint(lightF);
      if (!open) {
        paintI(sIn); paint(sCore, 'vcore', -1, 1); paint(sOut, 'vout', 1, 1); paint(sFo, 'vcore', -1, 1); paintI(sFi);
        const dim = api.cfOn ? 1 : 0.3; paint(sCo, 'vcore', -1, dim); for (let i = 0; i < sCi.n; i++) sCi.L[i] = 0.3 * dim; sCi.commit();
        const r = 2.4 * sim.at('iin', localTime('sf')) / sim.p.Ipp, d = playing ? wdt : 0; fSIn.update(d, r); fLoop.update(d, r);   // the photocurrent goes round through R_F: that is the feedback
      } else {
        paintI(oIn); paint(oCg, 'vcg', 1, 1); oRef.setLevel(0.5); paintSide(oP, 1); paintSide(oN, -1); paint(oOp, 'vout', 0.5, 1); paint(oOn, 'vout', -0.5, 1);
        fOIn.update(playing ? wdt : 0, 2.4 * sim.at('iin', localTime('cg')) / sim.p.Ipp);
      }
      const at = (name, x) => sim.at(name, t - (x - PDX) / V); const pdl = 0.15 + 0.85 * at('iin', PDX) / sim.p.Ipp; mk.pd.set(pdl); mk.pdm.set(pdl);
      if (!open) { mk.sf.set(lv(-at('vcore', SPOT.sf.x))); mk.sfb.set(lv(at('vout', SPOT.sfb.x))); mk.rf.set(0.15 + 0.85 * at('iin', SPOT.sf.x) / sim.p.Ipp); mk.cf.set(api.cfOn ? 0.7 : 0.1); }
      else { mk.cg.set(lv(at('vcg', SPOT.cg.x))); mk.ref.set(0.6); mk.bias.set(0.6); mk.fol.set(lv(at('vout', SPOT.fol.x))); for (let k = 1; k <= api.N; k++) mk.st[k].set(lv(at(SN[k], stageX(k)))); }
      for (let i = 0; i < n; i++) {
        const v = mapSign[i] * sim.at(mapName[i], t - i * dx / V) * KV, d = mapDiff[i];
        tS.y[i] = d ? TY : TY + clamp(v, -1.5, 1.5); tS.L[i] = d ? 0 : 1; tP.y[i] = d ? TY + clamp(v / 2, -1.5, 1.5) : TY; tN.y[i] = d ? TY - clamp(v / 2, -1.5, 1.5) : TY; tP.L[i] = tN.L[i] = d;
      }
      tS.push(); tP.push(); tN.push();
      if (api.opened) {
        const m = blocks[api.opened].main, sg = (api.inner && m.in ? m.in : m).sheet; sg.legible(sg.group.scale.x * stage.h / (2 * Math.tan(stage.camera.fov * Math.PI / 360) * stage.cam.dist));
        const h = api.inner && m.in ? m.in.handle : m.handle;
        if (h && h.update) { env.t = localTime(api.opened); env.wdt = wdt; env.playing = playing; env.dt = playing ? wdt : 0; env.bit = sim.at('iin', env.t) / sim.p.Ipp; env.N = api.N; h.update(env); }
      }
    };

    /* ---------- following the model: stage count, full swings, which design ---------- */
    function layStages() {
      for (let k = 2; k <= M.MAXN; k++) { const b = stages[k], on = k <= api.N; b.group.visible = on; b.group.position.x = stageX(k); }
      const fold = 1 - (blocks.cas.progress > 0 ? blocks.cas.progress : 0);       // the stages fold flat while the plinth is open
      for (let k = 1; k <= M.MAXN; k++) stages[k].group.scale.y = Math.max(1e-3, fold);
    }
    api.sync = function (a) {
      env.a = a; const N = a.pairs ? a.pairs.N : api.N, half = sim.p.Ipp / 2, f = api.full = { vin: Math.max(1e-6, 1.25 * half * a.rin) };   // a quarter more than the clean swing, so noise does not pin the picture at its ends
      a.stages.forEach(r => { f[r.id === 'core' ? 'vcore' : r.id === 'cg' ? 'vcg' : r.id === 'out' ? 'vout' : r.id] = clamp(1.25 * half * r.z, 1e-6, 0.3); });
      api.cfOn = sim.p.CF > 0;
      if (N !== api.N) { api.N = N; layStages(); remap(); }
    };
    const tagIds = Object.keys(SPOT), showTags = () => tagIds.forEach(id => labels.show(id, !api.opened && (SPOT[id].t === 'both' || SPOT[id].t === api.shown)));
    function swap(k, from, to) {                         // the old chain sinks flat into the chip, then the new one rises
      const a = FX.seg(k, 0, 0.5), b = FX.seg(k, 0.5, 1);
      G[from].scale.y = Math.max(1e-3, 1 - a); G[to].scale.y = Math.max(1e-3, b); W[from].forEach(w => w.setFade(1 - a)); W[to].forEach(w => w.setFade(b));
      G[from].visible = a < 1; G[to].visible = b > 0; [tS, tP, tN].forEach(w => w.setFade(k < 0.5 ? 1 - a : b));
      if (k >= 0.5 && api.shown !== to) { api.shown = to; remap(); showTags(); }
    }
    api.setTopology = function (t, fly) {
      if (t === api.topo) return; if (api.opened) api.close(false); stage.stopTween(api.swapTw);
      const from = api.topo; api.topo = t; stage.pick.select(null); labels.setActive(null);
      if (api.shown !== from) { swap(1, t, from); }      // a switch in the middle of a switch: finish the first one at once
      if (fly === false) swap(1, from, t); else api.swapTw = stage.tween(1.3, k => swap(k, from, t));
      api.frame(fly !== false);
    };

    /* ---------- camera ---------- */
    // on a narrow screen the long chain is seen more from its end, so it can be drawn larger
    const narrow = () => stage.w < 1.3 * stage.h, ALL = () => [[narrow() ? -12 : -15, 0, -1], [narrow() ? -12 : -15, 0, 2], [XL + 1.2, 0, -1], [XL + 1.2, 0, 2], [0, 0, api.topo === 'shunt' ? CFZ + 0.9 : SPOT.ref.z + 1.6], [PDX, TOP + TY + 1.3, TZ], [XL, TOP + TY + 1.3, TZ]];
    api.frame = fly => stage.fit(ALL(), { yaw: narrow() ? -0.62 : -0.16, pitch: narrow() ? 0.6 : stage.w < 1.7 * stage.h ? 0.72 : 0.5, margin: MARGIN, fly: fly !== false });
    const anchor = id => SPOT[id] ? [SPOT[id].x, TOP + (SPOT[id].y || 0), SPOT[id].z] : PART_AT[id] ? [PART_AT[id][0], TOP + PART_AT[id][1], PART_AT[id][2]] : null;
    api.focus = function (id, fly) {
      const a = anchor(id); if (!a || id === 'chip') return api.frame(fly);
      stage.fit([[a[0] - 4.2, 0, a[2] - 1.6], [a[0] + 4.2, 0, a[2] - 1.6], [a[0] - 4.2, 0, a[2] + 1.4], [a[0] + 4.2, 0, a[2] + 1.4], [a[0], TOP + TY + 1.2, TZ]], { yaw: -0.26, pitch: 0.5, margin: MARGIN, fly: fly !== false });
    };
    const fitOpen = fly => { const b = blocks[api.opened], v = (api.inner && b.main.in ? b.main.in.def : b.main.def).view || {}; stage.fit(b.points().slice(0, 4).concat([[b.spot.x, TOP + (b.spot.y || 0) + b.h, b.spot.z]]), { yaw: v.yaw === undefined ? 0 : v.yaw, pitch: v.pitch === undefined ? 0.3 : v.pitch, margin: MARGIN, fly }); };
    stage.onResize(() => { if (api.opened) fitOpen(false); else if (api.tourAt === null) api.frame(false); else api.focus(api.tourAt, false); });

    /* ---------- opening a block down to its schematic (the PLL view's mechanism) ---------- */
    function buildSheet(id, def) {
      const size = def.size || { w: 16, h: 12 }, sh = FX.sheet({ w: size.w, h: size.h, stage }), made = { sheet: sh, def, devices: [], handle: null };
      sh.group.scale.setScalar(Math.min(Math.max(7, blocks[id].w * 0.92) / size.w, 5.6 / size.h));
      const ctx = { FX, PAL, COL, sheet: sh, stage, sim, id, V, content: C.blocks[def.block || id],
        // place a symbol as a named device: clickable, with its name (from the content) on hover
        dev(did, sym, x, y, o) { o = o || {}; sh.put(sym, x, y, Object.assign({}, o, { id: did })); const top = o.top === undefined ? 1.15 : o.top; pill(did, nameOf(did), out => sh.world(x, y + top, out)); made.devices.push(did); return sym; },
        // make a wire (or several) clickable as a named net
        net(nid, w) { [].concat(w).forEach(q => pickAlong(nid + '~' + uid++, sh.group, q, 0.3, true, nameOf(nid))); return w; },
        // a junction dot that is clickable as a named net
        node(nid, x, y, o) { const pid = nid + '~' + uid++, nd = FX.sym.node(o); sh.put(nd, x, y, { id: pid }); pill(pid, nameOf(nid), out => sh.world(x, y + 0.45, out)); return nd; },
        // colour of a net, from the content's colour ids
        color(nid) { const f = C.find(nid), c = f && f.item.colour; return c ? COL[c] : PAL.ink; },
        // charge moving along sheet points; add its update(dt, rate) to the module's update
        flow(pts, count, color) { const f = FX.flow(pts.map(p => [p[0], p[1], 0.02]), { full: 3, count: count || 14, size: 0.13, spread: 0.05, color: color || PAL.charge }); sh.add(f.object); return f; },
        // brightness of a wire or gate for a signal given as a share of its full swing (-1..1): half lit at rest
        lv: x => clamp(0.5 + 0.45 * x, 0.05, 1) };
      made.handle = def.build(ctx) || {}; return made;
    }
    const hostOf = id => SPOT[id] ? SPOT[id].host || id : null;
    function ensure(id) { const b = blocks[id]; if (!b.main) { b.main = buildSheet(id, reg.defs[id]); b.setSheet(b.main.sheet); } return b.main; }
    api.warm = function () {
      const left = Object.keys(SPOT).filter(id => reg.defs[id]), later = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 60);
      const next = () => { const id = left.shift(); if (!id) return; if (!blocks[id].main) { ensure(id); stage.renderer.compile(scene, stage.camera); } setTimeout(() => later(next), 80); };
      setTimeout(() => later(next), 900);
    };
    api.canOpen = id => !!(hostOf(id) && reg.defs[hostOf(id)]);
    api.hostOf = hostOf; api.partOf = id => SPOT[id] && SPOT[id].dev || null;
    api.info = id => { const h = hostOf(id), b = blocks[h]; if (!b) return null; const def = reg.defs[h]; return { coming: !def, inner: def && def.inner ? def.inner : null, devices: b.main ? b.main.devices : [] }; };
    api.open = function (id) {
      const h = hostOf(id); if (!api.canOpen(id)) return; if (api.opened === h) { api.openedAs = id; return; } if (api.opened) api.close(false);
      ensure(h); api.opened = h; api.openedAs = id; api.inner = false; showTags(); [tS, tP, tN].forEach(w => { w.object.visible = false; });
      blocks[h].open(stage); if (h === 'cas') api.foldTw = stage.tween(1.2, layStages, layStages); fitOpen(true);
    };
    api.close = function (fly) {
      const id = api.opened; if (!id) return; if (api.inner) api.closeInner(true);
      blocks[id].close(stage, fly === false ? 0.5 : undefined); if (id === 'cas') api.foldTw = stage.tween(fly === false ? 0.5 : 1.2, layStages, layStages);
      api.opened = api.openedAs = null; showTags(); [tS, tP, tN].forEach(w => { w.object.visible = true; }); stage.pick.select(null); labels.setActive(null); if (fly !== false) api.frame(true);
    };
    api.openInner = function () {
      const b = blocks[api.opened]; if (!b || api.inner || !b.main.def.inner) return; const m = b.main;
      if (!m.in) m.in = buildSheet(api.opened, m.def.inner);
      m.sheet.group.visible = false; m.in.sheet.group.visible = true; b.setSheet(m.in.sheet); api.inner = true; fitOpen(true);
    };
    api.closeInner = function (quiet) {
      const b = blocks[api.opened]; if (!b || !api.inner) return; const m = b.main;
      m.in.sheet.group.visible = false; m.sheet.group.visible = true; b.setSheet(m.sheet); api.inner = false; if (!quiet) fitOpen(true);
    };
    api.handle = () => { const b = blocks[api.opened]; return b && b.main ? (api.inner ? b.main.in.handle : b.main.handle) : null; };

    /* ---------- selection ---------- */
    api.select = function (id, pickId) {
      const pid = pickId || (stage.pick.has(id) ? id : first[id] && stage.pick.has(first[id]) ? first[id] : null);
      stage.pick.select(pid); labels.setActive(pid);
    };
    stage.pick.onClick = id => { if (api.onClick) api.onClick(base(id), id); };
    stage.pick.onHover = id => { if (api.onHover) api.onHover(base(id)); };

    /* ---------- the tour: a marker moves along the chain from stop to stop ---------- */
    const marker = api.marker = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), FX.mat.glow(PAL.charge)); marker.visible = false; scene.add(marker);
    const perch = id => { const a = anchor(id); return a ? [a[0], a[1] + (SPOT[id] ? SPOT[id].h + 0.55 : 0.5), a[2]] : null; };
    api.tourStop = null; api.tourAt = null;
    api.tour = function (k, from, stops) {
      const sp = stops[k], to = perch(sp.at), was = from === null || from === undefined ? null : perch(stops[from].at);
      stage.stopTween(api.tourTw); api.tourStop = k; api.tourAt = sp.at; FX.setGlow(marker.material, 1, COL[sp.colour] || PAL.charge);
      marker.visible = !!to;
      if (to && was) api.tourTw = stage.tween(1.2, q => marker.position.set(FX.lerp(was[0], to[0], q), FX.lerp(was[1], to[1], q) + 0.8 * Math.sin(Math.PI * q), FX.lerp(was[2], to[2], q)));
      else if (to) marker.position.set(to[0], to[1], to[2]);
      if (api.opened) api.close(false);
      api.select(to ? sp.at : null); if (to) api.focus(sp.at, true); else api.frame(true);
    };
    api.tourEnd = function () { stage.stopTween(api.tourTw); api.tourStop = api.tourAt = null; marker.visible = false; api.select(null); api.frame(true); };

    api.traces = { sig: tS, pos: tP, neg: tN }; api.wires = { sIn, sCore, sOut, sFo, sFi, oIn, oCg, oRef, oP, oN, oOp, oOn }; api.stages = stages; api.groups = G; api.stageX = stageX;
    layStages(); remap(); showTags(); api.frame(false);
    return api;
  }

  window.TIAScene = { create, V };
})();
