/* pll/circuits/buffer.js: the PLL's connections to the world, three schematics (pll/CIRCUITS.md):
   'buf' the output buffer, 'ref' the crystal oscillator, 'world' supply, ground and where noise gets in. */
(function () {
  'use strict';
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  const TAU = 2 * Math.PI, VIEW = { yaw: 0, pitch: 0.3 }, up01 = v => 0.5 + 0.5 * v, lvl = v => 0.05 + 0.95 * v;
  // names on the sheet are drawn larger where the view is narrow, or they could not be read on a phone
  const readable = build => ctx => {
    const h = build(ctx), k = ctx.stage.canvas.clientWidth < 700 ? 1.6 : 1.25; ctx.sheet.group.traverse(o => { if (o.isSprite) o.scale.multiplyScalar(k); }); return h;
  };
  // a dark pane behind the drawing, so the blocks further back do not show through it. It fades with the sheet.
  function pane(sh) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sh.w, sh.h), new THREE.MeshBasicMaterial({ color: 0x03090f, transparent: true, opacity: 0, depthWrite: false }));
    m.position.z = -0.06; m.renderOrder = 0; m.onBeforeRender = () => { m.material.opacity = 0.8 * sh.opacity; }; sh.add(m);
  }
  const flowOn = (ctx, pts, full, n) => { const f = ctx.FX.flow(pts.map(p => [p[0], p[1], 0.02]), { full, count: n || 14, size: 0.13, spread: 0.05 }); ctx.sheet.add(f.object); return f; };

  /* ---------- the output buffer: coupling capacitor, self-biased first inverter, two bigger ones ---------- */
  function buildBuf(ctx) {
    pane(ctx.sheet);
    const PAL = ctx.PAL, sh = ctx.sheet, S = ctx.FX.sym, c = { color: PAL.vco };
    const ST = [{ x: -3.1, k: 0.85 }, { x: 0.6, k: 1.2 }, { x: 4.9, k: 1.65 }];                       // symbols grow with transistor width (really about 1, 4, 16)
    const pin = sh.put(S.port({ name: 'VCO', color: PAL.vco }), -8.2, 0), pout = sh.put(S.port({ name: 'to link', color: PAL.vco }), 8.4, 0);
    const cac = ctx.dev('buf.c_ac', S.capacitor(c), -6.4, 0, { rot: 90, top: 0.8 }), wIn = ctx.net('vco_p', sh.wire([pin.p.a, cac.p.a], c));
    ST.forEach((s, i) => {
      const y = s.k + 0.45, id = 'buf.inv' + (i + 1), m = { scale: s.k, top: s.k + 0.2 };
      s.p = ctx.dev(id + '.mp', S.pmos(c), s.x, y, m); s.n = ctx.dev(id + '.mn', S.nmos(c), s.x, -y, m); s.gx = s.x - s.k; s.top = y + s.k;
      sh.put(S.vdd({ name: 'VDD' }), s.x, s.top); sh.put(S.ground(), s.x, -s.top); s.gate = sh.wire([s.p.p.g, s.n.p.g], c); s.drain = sh.wire([s.p.p.d, s.n.p.d], c);
      s.dg = sh.dot([s.gx, 0], c); s.dd = sh.dot([s.x, 0], c); s.fu = flowOn(ctx, [[s.x, s.top], [s.x, 0]], 3); s.fd = flowOn(ctx, [[s.x, 0], [s.x, -s.top]], 3); s.v = 0; s.i = 0;
    });
    const w0 = sh.wire([cac.p.b, [ST[0].gx, 0]], c), w1 = sh.wire([[ST[0].x, 0], [ST[1].gx, 0]], c), w2 = sh.wire([[ST[1].x, 0], [ST[2].gx, 0]], c), w3 = sh.wire([[ST[2].x, 0], pout.p.a], c);
    // the bias resistor goes round the first inverter, output back to input
    const YR = 3.6, xa = -4.8, xb = -1.9, r = ctx.dev('buf.r_fb', S.resistor(c), (xa + xb) / 2, YR, { rot: 270, top: 0.6 });
    const wA = sh.wire([[xa, 0], 'v', [xa, YR], r.p.b], c), wB = sh.wire([r.p.a, [xb, YR], 'v', [xb, 0]], c), dA = sh.dot([xa, 0], c), dB = sh.dot([xb, 0], c);
    ctx.net('buf.g1', [w0, wA, ST[0].gate]); ctx.net('buf.n1', [w1, wB, ST[0].drain, ST[1].gate]); ctx.net('buf.n2', [w2, ST[1].drain, ST[2].gate]); ctx.net('clk_out', [w3, ST[2].drain]);
    const live = { vin: 0, v: [0, 0, 0], p: [0, 0, 0], n: [0, 0, 0] }, GAIN = [3, 8, 20];             // each stage makes the edge sharper
    let sim = ctx.sim, T = 0; const outAt = s => { const ph = sim.at('vcoPhase', T - s / ctx.V / 0.4); return lvl(up01(-Math.tanh(20 * Math.sin(TAU * ph)))); };   // the clock runs off along the wire
    return {
      live, pace: 0.2,
      update(env) {
        sim = env.sim; T = env.t; const x = TAU * sim.at('vcoPhase', T), sn = Math.sin(x), cs = Math.cos(x), wdt = env.playing ? env.wdt : 0, L = live, g = up01(sn); L.vin = sn;
        pin.set(g); wIn.setLevel(lvl(g)); cac.set(g); w0.setLevel(lvl(g)); wA.setLevel(lvl(g)); dA.set(g);
        let vi = g;
        for (let i = 0; i < 3; i++) {
          const s = ST[i], sg = i === 1 ? 1 : -1, th = Math.tanh(GAIN[i] * sn), v = up01(sg * th), slope = sg * cs * (1 - th * th);   // output voltage and how fast it is moving
          L.v[i] = v; L.p[i] = v; L.n[i] = 1 - v;                                                      // output high: held up by the PMOS. Low: held down by the NMOS
          s.p.set(v).setGate(vi); s.n.set(1 - v).setGate(vi); s.gate.setLevel(lvl(vi)); s.dg.set(vi); s.drain.setLevel(lvl(v)); s.dd.set(v);
          s.fu.update(wdt, slope > 0 ? 4 * slope : 0); s.fd.update(wdt, slope < 0 ? -4 * slope : 0);   // current flows only while the output moves
          vi = v;
        }
        r.set(0.2 + 0.3 * Math.abs(L.v[0] - g)); wB.setLevel(lvl(L.v[0])); dB.set(L.v[0]); w1.setLevel(lvl(L.v[0])); w2.setLevel(lvl(L.v[1])); w3.paint(outAt); pout.set(L.v[2]);
      }
    };
  }

  /* ---------- the crystal oscillator (Pierce): an inverter biased as an amplifier, with the crystal across it ---------- */
  function buildRef(ctx) {
    pane(ctx.sheet);
    const PAL = ctx.PAL, sh = ctx.sheet, S = ctx.FX.sym, c = { color: PAL.ref, ink: 0x2c535c }, Y0 = 1.1, XI = -3, XO = 2.4, X = -0.3, YR = 5, YX = -3.4;
    const mp = ctx.dev('ref.mp', S.pmos(c), X, Y0 + 1.4), mn = ctx.dev('ref.mn', S.nmos(c), X, Y0 - 1.4);
    sh.put(S.vdd({ name: 'VDD' }), X, Y0 + 2.4); sh.put(S.ground(), X, Y0 - 2.4);
    const rf = ctx.dev('ref.r_fb', S.resistor(c), (XI + XO) / 2, YR, { rot: 270, top: 0.6 }), xt = ctx.dev('ref.xtal', S.crystal(c), (XI + XO) / 2, YX, { rot: 90, scale: 1.3, top: 0.9 });
    const c1 = ctx.dev('ref.c1', S.capacitor(c), XI, YX - 1.3), c2 = ctx.dev('ref.c2', S.capacitor(c), XO, YX - 1.3), buf = ctx.dev('ref.buf', S.inverter(c), 4.7, Y0);
    sh.put(S.ground(), XI, YX - 2.3); sh.put(S.ground(), XO, YX - 2.3); const pO = sh.put(S.port({ name: 'REF', ink: 0x2c535c, color: PAL.ref }), 7, Y0);
    const wi = ctx.net('ref.xi', [sh.wire([[XI, YR], [XI, YX - 0.3]], c), sh.wire([[XI, YR], rf.p.b], c), sh.wire([[XI, YX], xt.p.a], c), sh.wire([[XI, Y0], [mp.p.g.x, Y0]], c), sh.wire([mp.p.g, mn.p.g], c)]);
    const wo = ctx.net('ref.xo', [sh.wire([[XO, YR], [XO, YX - 0.3]], c), sh.wire([rf.p.a, [XO, YR]], c), sh.wire([xt.p.b, [XO, YX]], c), sh.wire([[X, Y0], buf.p.in], c), sh.wire([mp.p.d, mn.p.d], c)]);
    const di = [[XI, Y0], [XI, YX], [mp.p.g.x, Y0]].map(p => sh.dot(p, c)), dO = [[X, Y0], [XO, Y0], [XO, YX]].map(p => sh.dot(p, c)), wR = ctx.net('clk_ref', sh.wire([buf.p.out, pO.p.a], c));
    // chip above, board below: the crystal and its capacitors are outside
    sh.wire([[-7, -2.35], [7, -2.35]], { color: PAL.ink, dash: 0.25 }).setLevel(0.3); sh.text('chip', -6.2, -1.95, { size: 0.4 }); sh.text('board', -6.2, -2.8, { size: 0.4 });
    const live = { xi: 0, xo: 0, out: 0 };
    return {
      live,
      update(env) {
        const sn = Math.sin(TAU * env.sim.at('refPhase', env.t)), a = up01(sn), b = up01(-sn), sq = env.sim.at('ref', env.t); live.xi = a; live.xo = b; live.out = sq;
        for (let i = 0; i < 5; i++) { wi[i].setLevel(lvl(a)); wo[i].setLevel(lvl(b)); } for (let i = 0; i < 3; i++) { di[i].set(a); dO[i].set(b); }
        c1.set(a); c2.set(b); xt.set(0.35 + 0.65 * Math.abs(sn)); rf.set(0.15 + 0.15 * Math.abs(sn));
        mn.set(0.5 + 0.35 * sn).setGate(a); mp.set(0.5 - 0.35 * sn).setGate(a);                       // both stay on: this inverter is an amplifier
        buf.set(sq); wR.setLevel(sq || 0.05); pO.set(sq);
      }
    };
  }

  /* ---------- supply and ground: package inductance, decoupling, regulator, noise ----------
     The simulation has no supply noise. What moves here is worked out from its VCO edges: at each edge the output buffer takes
     a gulp of current, and the on-chip rails ring behind the package inductance. The size of the ripple is exaggerated. */
  function buildWorld(ctx) {
    pane(ctx.sheet);
    const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, ink = { color: PAL.ink }, gold = { color: PAL.charge }, bad = { color: PAL.bad };
    const YV = 3.7, YG = -3.3, XC = -2.6, XP = 3.2, XB = 6.4, YA = 1.6, YC = 0.1, YS = -5.2;
    // two symbols the kit does not have, made of its line art
    const own = (kind, seg, pins, bounds, o) => { const l = FX.lines(seg, { color: o.color, off: PAL.ink, width: 0.05 }), g = new THREE.Group(); g.add(l.object); return { kind, group: g, pins, p: pins, bounds, set(v) { l.set(v); return this; } }; };
    const amp = own('amp', [-0.6, 0.8, 0, -0.6, -0.8, 0, -0.6, -0.8, 0, 0.7, 0, 0, 0.7, 0, 0, -0.6, 0.8, 0, -1, 0.4, 0, -0.6, 0.4, 0, -1, -0.4, 0, -0.6, -0.4, 0, 0.7, 0, 0, 1, 0, 0, -0.45, 0.4, 0, -0.21, 0.4, 0, -0.45, -0.4, 0, -0.21, -0.4, 0, -0.33, -0.28, 0, -0.33, -0.52, 0],
      { minus: { x: -1, y: 0.4 }, plus: { x: -1, y: -0.4 }, out: { x: 1, y: 0 } }, [-1, -0.8, 1, 0.8], gold);
    const noise = (x, y, rot) => sh.put(own('noise', [-1, 0, 0, -0.75, 0.25, 0, -0.75, 0.25, 0, -0.45, -0.25, 0, -0.45, -0.25, 0, -0.15, 0.25, 0, -0.15, 0.25, 0, 0.1, 0, 0, 0.1, 0, 0, 0.45, 0, 0, 0.45, 0, 0, 0.22, 0.15, 0, 0.45, 0, 0, 0.22, -0.15, 0], {}, [-1, -0.25, 0.45, 0.25], bad), x, y, { rot });

    const pv = ctx.dev('world.vdd', S.port({ name: 'VDD pin', color: PAL.charge }), -7.6, YV, { top: 0.8 }), pg = ctx.dev('world.gnd', S.port({ name: 'GND pin', color: PAL.charge }), -7.6, YG, { top: 0.8 });
    const lv = ctx.dev('world.l_vdd', S.inductor(gold), -5.2, YV, { rot: 90, top: 0.6 }), lg = ctx.dev('world.l_gnd', S.inductor(gold), -5.2, YG, { rot: 270, top: 0.6 });
    const wb = ctx.net('world.vdd_board', sh.wire([pv.p.a, lv.p.a], gold)), gb = ctx.net('world.gnd_board', sh.wire([pg.p.a, lg.p.b], gold)); wb.setLevel(0.6); gb.setLevel(0.3); pv.set(0.6); pg.set(0.3);
    const rv = ctx.net('vdd', sh.wire([lv.p.b, [XB, YV]], gold)), rg = ctx.net('gnd', sh.wire([lg.p.a, [XB, YG]], gold));
    const cd = ctx.dev('world.c_dec', S.capacitor(gold), XC, 0.2, { scale: 1.3 }), wc = [sh.wire([[XC, YV], cd.p.a], gold), sh.wire([cd.p.b, [XC, YG]], gold)];
    // the regulator: more clean voltage than vref raises the PMOS gate, which lets less through
    const mp = ctx.dev('world.reg_pass', S.pmos(gold), XP, YA), am = ctx.dev('world.reg_amp', amp, 1, YA, { top: 1 }), wp = sh.wire([[XP, YV], mp.p.s], gold);
    const wg = ctx.net('world.gate', sh.wire([am.p.out, mp.p.g], gold)), pr = sh.put(S.port({ name: 'vref', color: PAL.ink }), -0.9, YA + 0.4), wr = ctx.net('world.vref', sh.wire([pr.p.a, am.p.minus], ink)); wr.setLevel(0.42); pr.set(0.42);
    const iv = sh.put(S.isource({ color: PAL.vco }), XP, -1.5), wl = ctx.net('world.vdd_clean', [sh.wire([mp.p.d, iv.p.a], gold), sh.wire([[XP, YC], [-0.9, YC], 'v', [-0.9, YA - 0.4], am.p.plus], gold)]), w2 = sh.wire([iv.p.b, [XP, YG]], gold); sh.text('VCO', XP + 0.95, -1.5, { size: 0.4 });
    const ib = sh.put(S.isource({ color: PAL.vco }), XB, 0.2), wB = [sh.wire([[XB, YV], ib.p.a], gold), sh.wire([ib.p.b, [XB, YG]], gold)]; sh.text('buffer', XB + 1.3, 0.2, { size: 0.4 });
    const dot = [[XC, YV], [XP, YV]].map(p => sh.dot(p, gold)), dog = [[XC, YG], [XP, YG]].map(p => sh.dot(p, gold)), dc = ctx.node('world.vdd_clean', XP, YC, gold);
    // the edge of the chip, the silicon under everything, and the three ways noise gets in
    sh.wire([[-3.7, 5], [-3.7, YS - 0.7]], { color: PAL.ink, dash: 0.25 }).setLevel(0.3); sh.text('board', -4.85, 5, { size: 0.4 }); sh.text('chip', -2.75, 5, { size: 0.4 });
    sh.wire([[-3.2, YS], [7.6, YS]], { color: PAL.ink, dash: 0.5 }).setLevel(0.45); sh.text('substrate', -1.6, YS - 0.42, { size: 0.4 });
    const nz = [noise(-7.6, YV - 1.35, 90), noise(-7.6, YG - 1.35, 90), noise(XP, YS + 0.75, 90), noise(XB, YS + 0.75, 90)];
    const fL = flowOn(ctx, [[-7.6, YV], [XC, YV], [XP, YV], [XP, YG], [XC, YG], [-7.6, YG]], 3, 60), fC = flowOn(ctx, [[XC, 0.7], [XC, YV], [XB, YV], [XB, YG], [XC, YG], [XC, -0.3]], 6, 60);
    const live = { spike: 0, ripple: 0, clean: 0, rail: 0.6 };
    return {
      live, pace: 0.2,
      update(env) {
        const ph = 2 * env.sim.at('vcoPhase', env.t), x = ph - Math.floor(ph), wdt = env.playing ? env.wdt : 0, L = live;   // x runs 0..1 between two output edges
        L.spike = Math.exp(-7 * x); L.ripple = -Math.exp(-3 * x) * Math.sin(TAU * 1.5 * x + 0.6); L.rail = 0.62 + 0.36 * L.ripple; L.clean = 0.62 + 0.03 * L.ripple;
        const g = 0.3 - 0.25 * L.ripple;                                                               // the ground bounces the other way
        rv.setLevel(L.rail); rg.setLevel(g); wc[0].setLevel(L.rail); wc[1].setLevel(g); wp.setLevel(L.rail); wB[0].setLevel(L.rail); wB[1].setLevel(g); w2.setLevel(g);
        for (let i = 0; i < 2; i++) { dot[i].set(L.rail); dog[i].set(g); wl[i].setLevel(L.clean); } dc.set(L.clean);
        lv.set(0.45 + 0.3 * L.spike); lg.set(0.45 + 0.3 * L.spike); cd.set(0.85 - 0.45 * L.spike); ib.set(L.spike); iv.set(0.6); mp.set(0.6).setGate(0.5 + 0.4 * L.ripple); am.set(0.6); wg.setLevel(0.5 + 0.4 * L.ripple);
        const n = 0.35 + 0.65 * Math.abs(L.ripple); for (let i = 0; i < 4; i++) nz[i].set(n);
        fL.update(wdt, 1.4); fC.update(wdt, 9 * L.spike);                                               // steady current through the package, the gulps from the capacitor
      }
    };
  }

  reg.register('buf', { block: 'buf', size: { w: 18.6, h: 10.4 }, view: VIEW, build: readable(buildBuf) });
  reg.register('ref', { block: 'ref', size: { w: 16, h: 13.6 }, view: VIEW, build: readable(buildRef) });
  reg.register('world', { block: 'world', size: { w: 17.4, h: 13 }, view: VIEW, build: readable(buildWorld) });
})();
