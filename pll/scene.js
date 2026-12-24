/* pll/scene.js: the "Inside the PLL" model. A charge-pump PLL laid out as a visible loop on a chip, every signal read
   from the live simulation (pll/sim.js), and the mechanism that opens a block down to its schematic (see pll/CIRCUITS.md).
   Needs three.js r128, fx/kit.js, pll/sim.js, pll/content.js. No text on the 3D view except short names. */
(function () {
  'use strict';

  /* Circuit modules register here. Defined defensively so circuit files may load before or after this file. */
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };

  const V = 7;                           // world units a signal travels along a wire in one reference period
  const BOARD = 0.14, TOP = 0.5;         // top of the circuit board, top of the chip
  const WY = TOP + 0.04, BY = BOARD + 0.04;   // wires ride just above the surface they are on
  const BW = 2.9, BH = 0.9, BD = 2.2;    // a block on the chip
  const ZB = -3.6, ZF = 3.6;             // the back row (forward path) and the front row (feedback path)
  /* Where things stand. Forward path along the back row, left to right; the divider brings the clock back along the front. */
  const SPOT = {
    ref: { x: -10.9, z: ZB, w: 2.2, h: 0.75, d: 1.6, y: BOARD, lid: 0xc3ccd0 },
    pfd: { x: -5.4, z: ZB }, cp: { x: -0.6, z: ZB }, lf: { x: 4.2, z: ZB },
    vco: { x: 8.6, z: 0 }, div: { x: 0, z: ZF }, buf: { x: 11.8, z: ZF },
    world: { x: -2.9, z: -8.3, w: 2.6, h: 0.6, d: 1.6, y: BOARD }
  };
  const PART_AT = { 'pad.ref': [-8.25, TOP, ZB], 'pad.vdd': [-3.4, TOP, -5.95], 'pad.gnd': [-2.4, TOP, -5.95], door: [15.9, BOARD, ZF], lock: [3.2, TOP, 0.15], chip: [2.9, TOP, -0.4], board: [2, BOARD, -1.3] };
  const ALL = [[-12.3, 0, ZB - 0.9], [-12.3, 0, ZB + 1], [16.2, 0, ZF - 1], [16.2, 2.2, ZF + 0.8], [-8.6, 0, 5.5], [14.4, 0, 5.5], [-4.4, 1.6, -9.2], [-1.4, 1.6, -9.2], [7.2, 2.3, ZB - 0.6]];
  const frac = x => x - Math.floor(x);
  const base = id => id === null || id === undefined ? null : String(id).split(/[#~]/)[0];

  function create(el, sim, C) {
    const FX = window.FX, PAL = FX.PAL, stage = FX.stage(el.canvas, { id: 'pll' });
    if (!stage) return null;
    const scene = stage.scene, api = { stage, V, onClick: null, onHover: null, opened: null, inner: false };
    const labels = api.labels = FX.labels(stage, el.labels, { onClick: id => { if (api.onClick) api.onClick(base(id), id); } });
    const nameOf = id => { const p = C.parts.find(q => q.id === id); if (p) return p.name; const f = C.find(id); return f ? f.item.name : C.blocks[id] ? C.blocks[id].name : id; };
    const MARGIN = { top: 14, left: 14, right: 14, bottom: 70 };

    /* ---------- the still parts: board, chip, pads, door ---------- */
    const slab = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); scene.add(m); return m; };
    const edged = (w, h, d, x, y, z, o) => { const e = FX.boxEdges(w, h, d, o); e.object.position.set(x, y, z); scene.add(e.object); return e; };
    const pill = (id, text, at) => labels.add({ id, text, kind: 'pill', at });
    stage.pick.add('board', slab(31.4, BOARD, 17, FX.mat.dark({ color: 0x04141c }), 2, 0, -1.9));
    edged(31.4, BOARD, 17, 2, 0, -1.9, { color: PAL.inkDim, level: 0.5 }); pill('board', nameOf('board'), [-10, BOARD, 5.6]);
    stage.pick.add('chip', slab(23, TOP - BOARD, 11.8, FX.mat.dark(), 2.9, BOARD, -0.4));
    const chipEdges = edged(23, TOP - BOARD, 11.8, 2.9, BOARD, -0.4, { level: 0.5 }); pill('chip', nameOf('chip'), [11.5, TOP, -5.6]);
    const metal = FX.mat.metal();
    ['pad.ref', 'pad.vdd', 'pad.gnd'].forEach(id => { const a = PART_AT[id]; stage.pick.add(id, slab(0.5, 0.06, 0.5, metal, a[0], TOP, a[2])); pill(id, nameOf(id), [a[0], TOP + 0.1, a[2]]); });
    slab(0.5, 0.06, 0.5, metal, 14.05, TOP, ZF);
    // supply and ground come in from the board, through two pads, and run along the back of the chip (they carry no signal: line art)
    const rail = [], seg = (a, b) => rail.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    [[-3.4, ZB - 1.55, [-5.4, -0.6, 4.2]], [-2.4, ZB - 1.82, []]].forEach(r => {
      seg([r[0], BY, -7.5], [r[0], BY, -6.6]); seg([r[0], BY, -6.6], [r[0], WY, -6.2]); seg([r[0], WY, -6.2], [r[0], WY, r[1]]); seg([-5.9, WY, r[1]], [4.9, WY, r[1]]);
      r[2].forEach(x => seg([x, WY, r[1]], [x, WY, ZB - BD / 2]));
    });
    scene.add(FX.lines(rail, { color: PAL.ink, level: 0.55, width: 0.05 }).object);
    // the doorway back to the link view
    const dz = 0.75, dh = 1.9, dx = PART_AT.door[0];
    scene.add(FX.lines([dx, BOARD, ZF - dz, dx, dh, ZF - dz, dx, dh, ZF - dz, dx, dh, ZF + dz, dx, dh, ZF + dz, dx, BOARD, ZF + dz], { color: PAL.edge, level: 0.9, width: 0.07 }).object);
    stage.pick.box('door', scene, [dx, 1, ZF], [0.5, 1.9, 1.7]);
    labels.add({ id: 'door', text: nameOf('door'), at: [dx, dh + 0.1, ZF] });

    /* ---------- the blocks ---------- */
    const blocks = api.blocks = {}, tags = ['door'];
    Object.keys(SPOT).forEach(id => {
      const s = SPOT[id], b = FX.block({ w: s.w || BW, h: s.h || BH, d: s.d || BD, lidColor: s.lid, rise: 0.55, edgeLevel: 0.42 });
      b.lid.material.color.multiplyScalar(0.13); b.lid.material.envMapIntensity *= 0.22; b.lid.material.metalness = 0.3; b.lid.material.roughness = 0.82;   // a dark, dull lid: only signals may be bright (a shiny one throws a white glare at low angles)
      b.group.position.set(s.x, s.y || TOP, s.z); scene.add(b.group); stage.pick.add(id, b.group); blocks[id] = b; b.spot = s; tags.push(id);
      labels.add({ id, text: C.blocks[id].short, at: [s.x, (s.y || TOP) + b.h + 0.12, s.z - (s.d || BD) * 0.45] });
    });

    /* ---------- the wires ---------- */
    // Split a wire into straight runs and give each an invisible pick box and a hover name. Works in 3D and on a sheet.
    function pickAlong(id, parent, w, pad, flat, name) {
      const P = w.path.P, n = w.n; let a = 0, dir = -1, k = 0;
      const flush = b => {
        if (b - a < 1) return; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (let i = a; i <= b; i++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i * 3 + c]); hi[c] = Math.max(hi[c], P[i * 3 + c]); }
        if (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < 0.35) return;
        const pid = id + '#' + k++, mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
        const m = stage.pick.box(pid, parent, mid, [hi[0] - lo[0] + pad, hi[1] - lo[1] + pad, flat ? 0.04 : hi[2] - lo[2] + pad]);
        pill(pid, name || nameOf(base(id)), out => m.getWorldPosition(out));
      };
      for (let i = 1; i < n; i++) {
        const d = [Math.abs(P[i * 3] - P[i * 3 - 3]), Math.abs(P[i * 3 + 1] - P[i * 3 - 2]), Math.abs(P[i * 3 + 2] - P[i * 3 - 1])], m = Math.max(d[0], d[1], d[2]);
        const ax = d[0] + d[1] + d[2] - m > 0.3 * m ? 3 : d.indexOf(m);                  // 3 = a rounded corner
        if (ax !== dir) { flush(i - 1); a = i - 1; dir = ax; }
      }
      flush(n - 1);
    }
    const wire = (id, pts, color, o) => { const w = FX.wire(pts, Object.assign({ color, step: 0.05, round: 0.25, width: 0.1, minPx: 2.2 }, o)); scene.add(w.object); pickAlong(id, scene, w, 0.34); return w; };
    const face = (id, side) => { const s = SPOT[id], w = (s.w || BW) / 2, d = (s.d || BD) / 2; return side === 'l' ? [s.x - w, s.z] : side === 'r' ? [s.x + w, s.z] : side === 'f' ? [s.x, s.z + d] : [s.x, s.z - d]; };
    const P3 = (xz, y) => [xz[0], y === undefined ? WY : y, xz[1]];
    const NODE = [SPOT.vco.x, SPOT.buf.z];                                               // where the feedback tap leaves the output
    const wRef = wire('wire.ref', [P3(face('ref', 'r'), BY), [-8.95, BY, ZB], [-8.55, WY, ZB], P3(face('pfd', 'l'))], PAL.ref, { round: 0 });
    const up0 = face('pfd', 'r'), up1 = face('cp', 'l');
    const wUp = wire('wire.up', [[up0[0], WY, up0[1] - 0.36], [up1[0], WY, up1[1] - 0.36]], PAL.up, { step: 0.03 });
    const wDn = wire('wire.dn', [[up0[0], WY, up0[1] + 0.36], [up1[0], WY, up1[1] + 0.36]], PAL.dn, { step: 0.03 });
    const wQ = wire('wire.ctrl~q', [P3(face('cp', 'r')), P3(face('lf', 'l'))], PAL.charge);
    const wCtl = wire('wire.ctrl', [P3(face('lf', 'r')), [SPOT.vco.x, WY, SPOT.lf.z], P3(face('vco', 'b'))], PAL.charge);
    const wOut1 = wire('wire.vco', [P3(face('vco', 'f')), P3(NODE), P3(face('buf', 'l'))], PAL.vco, { round: 0 });
    const wOut2 = wire('wire.out', [P3(face('buf', 'r')), [14.3, WY, ZF], [14.7, BY, ZF], [dx, BY, ZF]], PAL.vco, { round: 0 });
    const wFb = wire('wire.fb', [P3(NODE), P3(face('div', 'r'))], PAL.vco);
    const dv = face('div', 'l'), wDiv = wire('wire.div', [P3(dv), [SPOT.pfd.x, WY, dv[1]], P3(face('pfd', 'f'))], PAL.div);
    const LVN = NODE[1] - face('vco', 'f')[1];                                           // VCO to the tap
    /* Local time. A signal takes distance / V to run along a wire, so every block shows a slightly different moment:
       the VCO shows now, the divider shows the VCO as it was one wire ago, the PFD one more wire ago. The wires into the PFD
       are drawn so an edge reaches the PFD exactly when UP or DN answers. Only the control voltage, which has no edges,
       bridges the gap back to "now" at the VCO. */
    const LFB = LVN + wFb.length, LAG = api.lag = (LFB + wDiv.length) / V;
    const flowQ = FX.flow(wQ, { full: 2.4, density: 9, size: 0.1 });
    const meter = FX.meter({ height: 1.5, radius: 0.15 }); meter.object.position.set(7.2, TOP, SPOT.lf.z - 0.5); scene.add(meter.object);
    stage.pick.add('wire.ctrl#m', meter.object); pill('wire.ctrl#m', nameOf('wire.ctrl'), [7.2, TOP + 1.6, SPOT.lf.z - 0.5]);
    // marks that show a broken loop: the gap itself is painted dark, these ticks make it findable
    const tick = (x, z, alongX) => { const a = 0.22, l = FX.lines(alongX ? [x, WY, z - a, x, WY, z + a] : [x - a, WY, z, x + a, WY, z], { color: PAL.bad, width: 0.07 }); l.object.visible = false; scene.add(l.object); return l; };
    const CUT = { a: 2.0, b: 2.7 }, cutMarks = [tick(dv[0] - CUT.a, dv[1], true), tick(dv[0] - CUT.b, dv[1], true)];
    const HOLD = { a: 1.0, b: 1.6 }, holdMarks = [tick(face('cp', 'r')[0] + HOLD.a, SPOT.cp.z, true), tick(face('cp', 'r')[0] + HOLD.b, SPOT.cp.z, true)];

    /* ---------- live things that sit on the blocks ---------- */
    const ring = (r, y, x, z, color, n) => { const pts = []; for (let i = 0; i <= n; i++) { const a = -i / n * 2 * Math.PI; pts.push([x + r * Math.sin(a), y, z + r * Math.cos(a)]); } return FX.wire(pts, { color, step: 0.06, width: 0.09, minPx: 2 }); };
    // VCO: a point of light going round, one eighth of a turn per VCO cycle, so each of the 8 marks it passes is one cycle
    const lidY = 0.07, spin = ring(0.55, lidY, 0, 0, PAL.vco, 48), spinTicks = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * Math.PI; spinTicks.push(0.66 * Math.sin(a), lidY, 0.66 * Math.cos(a), 0.78 * Math.sin(a), lidY, 0.78 * Math.cos(a)); }
    const vcoTop = new THREE.Group(); vcoTop.add(spin.object, FX.lines(spinTicks, { color: PAL.ink, level: 0.8, width: 0.04 }).object); blocks.vco.lid.add(vcoTop);
    // divider: one pip per VCO edge counted; the row fills, and when it is full one divided edge leaves
    const pips = [], divTop = new THREE.Group(), pipGeo = new THREE.BoxGeometry(0.11, 0.05, 0.42); blocks.div.lid.add(divTop);
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(pipGeo, FX.mat.glow(PAL.vco)); divTop.add(m); pips.push({ m, lit: -1 }); }
    let pipN = 0;
    function layPips(N) { pipN = N; for (let i = 0; i < 12; i++) { pips[i].m.visible = i < N; pips[i].m.position.set((i - (N - 1) / 2) * 0.17, lidY, 0); } }
    /* A glowing mark on each lid says what the block does and shows it doing it. All read from the simulation:
       crystal = its beat, PFD = UP and DN, charge pump = which way current runs, filter = the stored voltage. */
    const marks = {}, mark = (id, pts, color, level) => { const seg3 = []; for (let i = 0; i < pts.length; i += 2) seg3.push(pts[i], lidY, pts[i + 1]); const l = FX.lines(seg3, { color, level: level || 0.1, width: 0.085, minPx: 1.6 }); blocks[id].lid.add(l.object); (marks[id] = marks[id] || []).push(l); return l; };
    const seg2 = (...p) => { const o = []; for (let i = 0; i + 3 < p.length; i += 2) o.push(p[i], p[i + 1], p[i + 2], p[i + 3]); return o; };
    const pulseAt = z => seg2(-0.85, z + 0.2, -0.35, z + 0.2, -0.35, z - 0.25, 0.35, z - 0.25, 0.35, z + 0.2, 0.85, z + 0.2), arrowAt = (x, d) => seg2(x, 0.62 * d, x, -0.55 * d).concat(seg2(x - 0.26, -0.22 * d, x, -0.58 * d, x + 0.26, -0.22 * d));
    const mk = {
      ref: mark('ref', seg2(-0.85, 0, -0.42, 0).concat(seg2(0.42, 0, 0.85, 0), seg2(-0.42, -0.4, -0.42, 0.4), seg2(0.42, -0.4, 0.42, 0.4), seg2(-0.22, -0.46, 0.22, -0.46, 0.22, 0.46, -0.22, 0.46, -0.22, -0.46)), PAL.ref),
      up: mark('pfd', pulseAt(-0.42), PAL.up), dn: mark('pfd', pulseAt(0.48), PAL.dn),
      src: mark('cp', arrowAt(-0.5, 1), PAL.charge), snk: mark('cp', arrowAt(0.5, -1), PAL.charge),
      lf: mark('lf', seg2(0, -0.75, 0, -0.14).concat(seg2(0, 0.14, 0, 0.75), seg2(-0.6, -0.14, 0.6, -0.14), seg2(-0.6, 0.14, 0.6, 0.14)), PAL.charge),
      buf: mark('buf', seg2(-0.55, -0.6, -0.55, 0.6, 0.55, 0, -0.55, -0.6).concat(seg2(-0.95, 0, -0.55, 0), seg2(0.55, 0, 0.95, 0)), PAL.vco, 0.75),
      world: mark('world', seg2(-0.55, 0.45, -0.55, -0.35).concat(seg2(-0.85, -0.35, -0.25, -0.35), seg2(0.55, -0.45, 0.55, 0.1), seg2(0.22, 0.1, 0.88, 0.1), seg2(0.34, 0.28, 0.76, 0.28), seg2(0.46, 0.46, 0.64, 0.46)), PAL.ink, 0.9)
    };
    // lock light: an arc that fills while good cycles add up, steady ice blue in lock, slow yellow pulse out of lock
    const LK = PART_AT.lock, lock = ring(0.62, WY, LK[0], LK[2], PAL.ref, 60); scene.add(lock.object);
    stage.pick.box('lock', scene, [LK[0], TOP + 0.1, LK[2]], [1.5, 0.2, 1.5]); pill('lock', nameOf('lock'), [LK[0], TOP + 0.2, LK[2]]);
    // tour marker: the edge the reader is following
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), FX.mat.glow(PAL.ref)); marker.visible = false; scene.add(marker);

    /* ---------- painting the signals, every frame ---------- */
    const st = { wall: 0, vn: 0.5, pulse: 0, cnt: 0 };
    function clock(w, ch, t0, stop) {                      // a comet whose head is the rising edge: bright at the edge, fading over the high half
      const S = w.S, L = w.L, n = w.n;
      for (let i = 0; i < n; i++) { const f = frac(sim.at(ch, t0 - S[i] / V)); L[i] = S[i] > stop ? 0 : f < 0.5 ? 1 - 1.5 * f : 0.05; }
      w.commit();
    }
    function level(w, ch, t0) { const S = w.S, L = w.L, n = w.n; for (let i = 0; i < n; i++) L[i] = sim.at(ch, t0 - S[i] / V) ? 1 : 0.03; w.commit(); }
    const localTime = api.localTime = id => {
      const t = sim.state.t, tp = t - LAG, tc = tp - wUp.length / V;
      return id === 'ref' ? tp + wRef.length / V : id === 'pfd' ? tp : id === 'cp' || id === 'lf' ? tc : id === 'buf' ? t - wOut1.length / V : id === 'div' ? t - LFB / V : t;
    };
    const env = { sim, s: sim.state, t: 0, dt: 0, wdt: 0, playing: true };
    api.update = function (wdt, simDt, playing) {
      const s = sim.state, p = sim.p, t = s.t, tp = t - LAG, tc = tp - wUp.length / V, cut = s.loop === 'cut', hold = s.loop === 'hold';
      st.wall += wdt; st.pulse = 0.5 + 0.5 * Math.sin(st.wall * 3.6);
      clock(wRef, 'refPhase', tp + wRef.length / V, 1e9);
      clock(wDiv, 'divPhase', tp + wDiv.length / V, cut ? CUT.a : 1e9);
      clock(wOut1, 'vcoPhase', t, 1e9); clock(wFb, 'vcoPhase', t - LVN / V, 1e9); clock(wOut2, 'vcoPhase', t - (wOut1.length + BW) / V, 1e9);
      level(wUp, 'up', tp); level(wDn, 'dn', tp);
      // charge: particles run toward the filter while the pump sources current, back while it sinks; no current, no particles
      const span = p.Vmax - p.Vmin, vn = st.vn = FX.clamp((sim.at('vctrl', tc) - p.Vmin) / span, 0, 1);
      let icp = sim.at('icp', tc); if (vn > 1 - 1e-6 && icp > 0 || vn < 1e-6 && icp < 0) icp = 0;   // at a rail the pump has no headroom left: no charge moves
      flowQ.update(playing ? wdt : 0, icp * 2.4);
      for (let i = 0; i < wQ.n; i++) wQ.L[i] = hold && wQ.S[i] > HOLD.a && wQ.S[i] < HOLD.b ? 0 : 0.14 + 0.86 * Math.min(1, Math.abs(icp));
      wQ.commit();
      // control voltage: the brightness of the gold wire and the height of the level in the tube
      for (let i = 0; i < wCtl.n; i++) { const k = wCtl.S[i] / wCtl.length; wCtl.L[i] = 0.1 + 0.9 * FX.clamp((sim.at('vctrl', tc + (t - tc) * k) - p.Vmin) / span, 0, 1); }
      wCtl.commit(); meter.set(vn);
      cutMarks[0].object.visible = cutMarks[1].object.visible = cut; holdMarks[0].object.visible = holdMarks[1].object.visible = hold;
      // VCO spinner and divider pips
      const ph = frac(s.vcoPhase / 8);
      for (let i = 0; i < spin.n; i++) { const d = frac(ph - spin.S[i] / spin.length); spin.L[i] = d < 0.3 ? 1 - 3 * d : 0.1; }
      spin.commit();
      if (s.N !== pipN) layPips(s.N);
      const cnt = st.cnt = Math.min(pipN - 1, Math.floor(frac(sim.at('divPhase', t - LFB / V)) * pipN));
      for (let i = 0; i < pipN; i++) { const lit = i <= cnt ? 1 : 0; if (pips[i].lit !== lit) { pips[i].lit = lit; FX.setGlow(pips[i].m.material, lit ? 1 : 0.07); } }
      mk.ref.set(0.2 + 0.8 * Math.max(0, 1 - 1.6 * frac(sim.at('refPhase', tp + wRef.length / V)))); mk.up.set(sim.at('up', tp) ? 1 : 0.16); mk.dn.set(sim.at('dn', tp) ? 1 : 0.16);
      mk.src.set(0.12 + 0.88 * FX.clamp(icp, 0, 1)); mk.snk.set(0.12 + 0.88 * FX.clamp(-icp, 0, 1)); mk.lf.set(0.15 + 0.85 * vn);
      for (const id in marks) { const on = blocks[id].progress < 0.25; for (let i = 0; i < marks[id].length; i++) marks[id][i].object.visible = on; }
      vcoTop.visible = blocks.vco.progress < 0.25; divTop.visible = blocks.div.progress < 0.25;
      // lock: read from the model's colour
      const ok = s.locked, fill = ok ? 1 : Math.max(0.06, s.lockProgress), b = ok ? 0.95 : 0.3 + 0.7 * st.pulse;
      if (lock.color !== (ok ? PAL.ref : PAL.bad)) { lock.setColor(ok ? PAL.ref : PAL.bad); chipEdges.setColor(ok ? PAL.edge : PAL.bad); }
      for (let i = 0; i < lock.n; i++) lock.L[i] = lock.S[i] <= fill * lock.length ? b : 0.08;
      lock.commit(); chipEdges.set(ok ? 0.5 : 0.2 + 0.45 * st.pulse);
      // the open schematic runs on the same signals, at its block's local time
      if (api.opened) {
        const m = blocks[api.opened].main, sg = (api.inner && m.in ? m.in : m).sheet; sg.legible(sg.group.scale.x * stage.h / (2 * Math.tan(stage.camera.fov * Math.PI / 360) * stage.cam.dist));
        const h = api.inner && m.in ? m.in.handle : m.handle;
        if (h && h.update) { env.s = s; env.t = localTime(api.opened); env.dt = simDt; env.wdt = wdt; env.playing = playing; h.update(env); }
      }
    };

    /* ---------- camera ---------- */
    api.frame = fly => stage.fit(ALL, { yaw: -0.2, pitch: stage.w < 1.7 * stage.h ? 1.02 : 0.88, margin: MARGIN, fly: fly !== false });
    const anchor = id => SPOT[id] ? [SPOT[id].x, SPOT[id].y || TOP, SPOT[id].z] : PART_AT[id] || null;
    api.focus = function (id, fly) {
      const a = anchor(id); if (!a) return api.frame(fly);
      stage.fit([[a[0] - 4, 0, a[2] - 1.6], [a[0] + 4, 0, a[2] - 1.6], [a[0] - 4, 0, a[2] + 1.2], [a[0] + 4, 0, a[2] + 1.2], [a[0], 1.7, a[2]]], { yaw: -0.3, pitch: 0.72, margin: MARGIN, fly: fly !== false });
    };
    const fitOpen = fly => { const b = blocks[api.opened], v = (api.inner && b.main.in ? b.main.in.def : b.main.def).view || {}; stage.fit(b.points().slice(0, 4).concat([[b.spot.x, (b.spot.y || TOP) + b.h, b.spot.z]]), { yaw: v.yaw === undefined ? 0 : v.yaw, pitch: v.pitch === undefined ? 0.3 : v.pitch, margin: MARGIN, fly }); };
    stage.onResize(() => { if (api.opened) fitOpen(false); else if (api.tourStop === undefined || api.tourStop === null) api.frame(false); else api.focus(api.tourAt, false); });

    /* ---------- opening a block down to its schematic ---------- */
    // When no circuit module is registered for a block, lay its parts out as a tray so the reader can still select each one.
    function tray(id) {
      const list = C.blocks[id].devices.filter(d => !d.optional), alt = { div2: 'dff', amp: 'buffer', diode: 'varactor' };
      const cols = Math.max(1, Math.ceil(Math.sqrt(list.length * 1.5))), rows = Math.max(1, Math.ceil(list.length / cols));
      return { coming: true, size: { w: cols * 3.6 + 1, h: rows * 3.8 + 1 }, build(ctx) {
        list.forEach((d, i) => { const mk = FX.sym[alt[d.kind] || d.kind]; if (mk) ctx.dev(d.id, mk({ color: PAL.ink, names: false }), (i % cols - (cols - 1) / 2) * 3.6, ((rows - 1) / 2 - Math.floor(i / cols)) * 3.8, { top: 1.7 }); });
        return {};
      } };
    }
    let uid = 0;                                      // pick ids must be unique across every sheet
    function buildSheet(id, def) {
      const size = def.size || { w: 16, h: 12 }, sh = FX.sheet({ w: size.w, h: size.h, stage }), cb = C.blocks[def.block || id], made = { sheet: sh, def, devices: [], handle: null };
      sh.group.scale.setScalar(Math.min(7 / size.w, 5.6 / size.h));
      const ctx = { FX, PAL, sheet: sh, stage, sim, content: cb, id, V,
        // place a symbol as a named device: clickable, with its name (from the content) on hover
        dev(did, sym, x, y, o) { o = o || {}; sh.put(sym, x, y, Object.assign({}, o, { id: did })); const top = o.top === undefined ? 1.15 : o.top; pill(did, nameOf(did), out => sh.world(x, y + top, out)); made.devices.push(did); return sym; },
        // make a wire (or several) clickable as a named net
        net(nid, w) { [].concat(w).forEach(q => pickAlong(nid + '~' + uid++, sh.group, q, 0.3, true, nameOf(nid))); return w; },
        // a junction dot that is clickable as a named net
        node(nid, x, y, o) { const pid = nid + '~' + uid++, n = FX.sym.node(o); sh.put(n, x, y, { id: pid }); pill(pid, nameOf(nid), out => sh.world(x, y + 0.45, out)); return n; },
        // colour of a net, from the content's colour ids
        color(nid) { const f = C.find(nid) || { item: C.nets.find(n => n.id === nid) }, c = f.item && f.item.colour; return c ? PAL[c === 'ctrl' ? 'charge' : c] : PAL.ink; } };
      made.handle = def.build(ctx) || {}; return made;
    }
    function ensure(id) { const b = blocks[id]; if (!b.main) { b.main = buildSheet(id, reg.defs[id] || tray(id)); b.setSheet(b.main.sheet); } return b.main; }
    // Build the schematics ahead of time, one per idle moment, so the first "open it up" does not stutter.
    api.warm = function () {
      const left = Object.keys(SPOT), later = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 60);
      const next = () => { const id = left.shift(); if (!id) return; if (!blocks[id].main) { ensure(id); stage.renderer.compile(scene, stage.camera); } setTimeout(() => later(next), 80); };
      setTimeout(() => later(next), 900);
    };
    const showTags = only => tags.forEach(id => labels.show(id, !only || id === only));
    api.canOpen = id => !!blocks[id];
    api.info = id => { const b = blocks[id]; if (!b) return null; const def = b.main ? b.main.def : reg.defs[id]; return { coming: !def || !!def.coming, inner: def && def.inner ? def.inner : null, devices: b.main ? b.main.devices : [] }; };
    api.open = function (id) {
      if (!blocks[id] || api.opened === id) return; if (api.opened) api.close(false);
      ensure(id); api.opened = id; api.inner = false; showTags('none'); blocks[id].open(stage); fitOpen(true);
    };
    api.close = function (fly) {
      const id = api.opened; if (!id) return; if (api.inner) api.closeInner(true);
      blocks[id].close(stage, fly === false ? 0.5 : undefined); api.opened = null; showTags(null); stage.pick.select(null); labels.setActive(null); if (fly !== false) api.frame(true);
    };
    // the second schematic of a block ("open one gate"): swap the sheet in the hologram
    api.openInner = function () {
      const b = blocks[api.opened]; if (!b || api.inner || !b.main.def.inner) return; const m = b.main;
      if (!m.in) m.in = buildSheet(api.opened, m.def.inner);
      m.sheet.group.visible = false; m.in.sheet.group.visible = true; b.setSheet(m.in.sheet); api.inner = true; fitOpen(true);
    };
    api.closeInner = function (quiet) {
      const b = blocks[api.opened]; if (!b || !api.inner) return; const m = b.main;
      m.in.sheet.group.visible = false; m.sheet.group.visible = true; b.setSheet(m.sheet); api.inner = false; if (!quiet) fitOpen(true);
    };
    api.handle = () => { const b = blocks[api.opened]; return b ? (api.inner ? b.main.in.handle : b.main.handle) : null; };

    /* ---------- selection ---------- */
    api.select = function (id, pickId) {
      const pid = pickId || (stage.pick.has(id) ? id : stage.pick.has(id + '#0') ? id + '#0' : null);
      stage.pick.select(pid); labels.setActive(pid);
    };
    stage.pick.onClick = id => { if (api.onClick) api.onClick(base(id), id); };
    stage.pick.onHover = id => { if (api.onHover) api.onHover(base(id)); };

    /* ---------- the tour: a marker rides the wires from stop to stop ---------- */
    const lift = pts => pts.map(p => [p[0], p[1] + 0.3, p[2]]), mid = (a, b) => [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
    const refA = P3(face('ref', 'r'), BY), padR = [-8.25, WY, ZB];
    const LEG = {
      'ref>pad.ref': [refA, [-8.95, BY, ZB], padR], 'pad.ref>pfd': [padR, P3(face('pfd', 'l'))],
      'pfd>cp': [[up0[0], WY, up0[1] - 0.36], [up1[0], WY, up1[1] - 0.36]], 'cp>lf': [P3(face('cp', 'r')), P3(face('lf', 'l'))],
      'lf>vco': [P3(face('lf', 'r')), [SPOT.vco.x, WY, SPOT.lf.z], P3(face('vco', 'b'))], 'vco>buf': [P3(face('vco', 'f')), P3(NODE), P3(face('buf', 'l'))],
      'buf>div': [P3(face('buf', 'l')), P3(NODE), P3(face('div', 'r'))], 'div>pfd': [P3(dv), [SPOT.pfd.x, WY, dv[1]], P3(face('pfd', 'f'))]
    };
    Object.keys(LEG).forEach(k => { LEG[k] = FX.path(lift(LEG[k]), { step: 0.1 }); });
    api.tourStop = null; api.tourAt = null;
    api.tour = function (k, from) {
      const stops = C.tour.stops, sp = stops[k], prev = from === undefined || from === null ? null : stops[from];
      stage.stopTween(api.tourTw); api.tourStop = k; api.tourAt = sp.at;
      const col = PAL[sp.colour === 'ctrl' ? 'charge' : sp.colour] || PAL.ref; FX.setGlow(marker.material, 1, col);
      const leg = prev && from === k - 1 ? LEG[prev.at + '>' + sp.at] : null, back = prev && from === k + 1 ? LEG[sp.at + '>' + prev.at] : null, a = anchor(sp.at);
      marker.visible = sp.at !== 'pll';
      if (leg) api.tourTw = stage.tween(1.2, q => leg.at(q * leg.length, marker.position));
      else if (back) api.tourTw = stage.tween(1.2, q => back.at((1 - q) * back.length, marker.position));
      else if (k === 0) LEG['ref>pad.ref'].at(0, marker.position);
      else if (LEG[sp.at + '>' + (stops[k + 1] || {}).at]) LEG[sp.at + '>' + stops[k + 1].at].at(0, marker.position);
      else if (a) marker.position.set(a[0], a[1] + 1.3, a[2]);
      if (api.opened) api.close(false);
      api.select(sp.at === 'pll' ? null : sp.at); api.focus(sp.at, true);
    };
    api.tourEnd = function () { stage.stopTween(api.tourTw); api.tourStop = api.tourAt = null; marker.visible = false; api.select(null); api.frame(true); };

    api.marker = marker; api.lockLight = lock; api.pips = pips; api.wires = { ref: wRef, div: wDiv, up: wUp, dn: wDn, q: wQ, ctrl: wCtl, out: wOut1, out2: wOut2, fb: wFb }; api.meter = meter; api.state = st;
    layPips(sim.state.N); api.frame(false);
    return api;
  }

  window.PLLScene = { create, V };
})();
