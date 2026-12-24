/* pll/circuits/pfd.js: the phase-frequency detector. Gate level first, then one NAND gate opened (pll/CIRCUITS.md).
   Two D flip-flops with D tied high remember "a REF edge came" (UP) and "a DIV edge came" (DN). When both are high the
   AND gate fires, and after the reset delay both are cleared. The strip at the bottom shows why the delay is there:
   the same pulses with and without it, each driving a pump switch that needs a moment to close. */
(function () {
  'use strict';
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  const LOW = 0.05, DARK = 0x2c535c;      // DARK: a lamp, port or switch that is off must not look lit
  // names on the sheet are drawn larger where the view is narrow, or they could not be read on a phone
  const readable = build => ctx => {
    const h = build(ctx), k = ctx.stage.canvas.clientWidth < 700 ? 1.6 : 1.25; ctx.sheet.group.traverse(o => { if (o.isSprite) o.scale.multiplyScalar(k); }); return h;
  };
  // a dark pane behind the drawing, so the blocks further back do not show through it. It fades with the sheet.
  function pane(sh) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sh.w, sh.h), new THREE.MeshBasicMaterial({ color: 0x03090f, transparent: true, opacity: 0, depthWrite: false }));
    m.position.z = -0.06; m.renderOrder = 0; m.onBeforeRender = () => { m.material.opacity = 0.8 * sh.opacity; }; sh.add(m);
  }

  function build(ctx) {
    pane(ctx.sheet);
    const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, ink = { color: PAL.ink };
    const XF = -4, Y1 = 4.3, Y2 = -0.7, YM = 1.8, XT = 4.5;      // flip-flop column, the two rows, the reset row, the column where UP and DN are tapped

    /* the two flip-flops. The lower one is flipped top to bottom, so both reset pins face the shared reset line. */
    const ffR = ctx.dev('pfd.ff_ref', S.dff({ color: PAL.up }), XF, Y1, { top: 1.3 });
    const ffD = ctx.dev('pfd.ff_div', S.dff({ color: PAL.dn }), XF, Y2, { rot: 180, mirror: true, top: 1.3 });
    const pR = sh.put(S.port({ ink: DARK, name: 'REF', color: PAL.ref }), -6.9, ffR.p.clk.y), pD = sh.put(S.port({ ink: DARK, name: 'DIV', color: PAL.div }), -6.9, ffD.p.clk.y);
    const wR = sh.wire([pR.p.a, ffR.p.clk], { color: PAL.ref }), wD = sh.wire([pD.p.a, ffD.p.clk], { color: PAL.div });
    ctx.net('clk_ref', wR); ctx.net('clk_div', wD);
    // D tied to the supply: always 1
    sh.put(S.vdd(), -6, 5.3); sh.put(S.vdd(), -7.6, -0.9);
    [sh.wire([ffR.p.d, [-6, 5.3]], ink), sh.wire([ffD.p.d, [-7.6, -0.9]], ink)].forEach(w => w.setLevel(0.42));

    /* outputs, and the reset loop between them (drawn right to left, back to where it acts) */
    const pU = sh.put(S.port({ ink: DARK, name: 'UP', color: PAL.up }), 7.7, ffR.p.q.y), pN = sh.put(S.port({ ink: DARK, name: 'DN', color: PAL.dn }), 7.7, ffD.p.q.y);
    const and = ctx.dev('pfd.and', S.and({ ink: DARK, color: PAL.charge }), 2.2, YM, { mirror: true });
    const del = ctx.dev('pfd.delay', S.delay({ ink: DARK, color: PAL.charge }), -1.5, YM, { mirror: true, top: 0.9 });
    const wU = [sh.wire([ffR.p.q, pU.p.a], { color: PAL.up }), sh.wire([[XT, ffR.p.q.y], 'v', and.p.a], { color: PAL.up })];
    const wN = [sh.wire([ffD.p.q, pN.p.a], { color: PAL.dn }), sh.wire([[XT, ffD.p.q.y], 'v', and.p.b], { color: PAL.dn })];
    const dU = sh.dot([XT, ffR.p.q.y], { ink: DARK, color: PAL.up }), dN = sh.dot([XT, ffD.p.q.y], { ink: DARK, color: PAL.dn });
    ctx.net('up', wU); ctx.net('dn', wN);
    const wBoth = ctx.net('pfd.both', sh.wire([and.p.out, del.p.in], { color: PAL.charge }));
    const wRst = ctx.net('pfd.rst', [sh.wire([del.p.out, [XF, YM], 'v', ffR.p.r], { color: PAL.charge }), sh.wire([[XF, YM], ffD.p.r], { color: PAL.charge })]);
    const nRst = ctx.node('pfd.rst', XF, YM, { color: PAL.charge });

    /* the three resting states as lamps. Both outer lamps lit = the reset is on its way. */
    const lamp = (name, x, y, color) => { const n = sh.put(S.node({ ink: DARK, color }), x, y, { scale: 2.4 }); sh.text(name, x + 1.5, y, { size: 0.36 }); return n; };
    const XL = 6.1, lU = lamp('UP high', XL, 3.2, PAL.up), l0 = lamp('both low', XL, YM, PAL.ink), lD = lamp('DN high', XL, 0.4, PAL.dn);
    [sh.wire([[XL, 2.95], [XL, 2.05]], ink), sh.wire([[XL, 1.55], [XL, 0.65]], ink)].forEach(w => w.setLevel(0.3));

    /* why the delay exists. Top pair: the real pulses. Bottom pair: what a detector with no delay would make from the same
       edges, high only from the first edge to the second, so in lock there is nothing left. Pulses run to a pump switch,
       which closes only if the pulse outlasts its turn-on time. */
    const XA = -4.6, XB = 5, XE = 7.6, SPAN = 1.35, V = (XB - XA) / SPAN;    // the strip holds 1.35 reference periods
    const row = (y, color) => {
      const w = sh.wire([[XA, y], [XB, y]], { color, step: 0.06 }), sw = sh.put(S.switch({ ink: DARK, color: PAL.charge }), XB + 1, y, { rot: 90 }), tail = sh.wire([[XB + 2, y], [XE, y]], { color: PAL.charge });
      return { w, sw, tail };
    };
    const rows = [row(-3.6, PAL.up), row(-4.4, PAL.dn), row(-5.7, PAL.up), row(-6.5, PAL.dn)];
    sh.text('with delay', -6.5, -4, { size: 0.4 }); sh.text('no delay', -6.5, -6.1, { size: 0.4 });
    ctx.net('up', rows[0].w); ctx.net('dn', rows[1].w);

    let sim = ctx.sim, T = 0, D = 0.05;                                       // read by the functions below, set once a frame
    const up = t => sim.at('up', t), dn = t => sim.at('dn', t), both = t => up(t) && dn(t) ? 1 : 0;
    const src = [up, dn, t => up(t) && !dn(t) ? 1 : 0, t => dn(t) && !up(t) ? 1 : 0];
    const paints = src.map(f => s => f(T - s / V) ? 1 : LOW);
    // the reset really travels: it leaves the AND gate when both are high and reaches the reset pins one delay later
    const pBoth = s => both(T - D * 0.12 * s / wBoth.length) ? 1 : LOW, pRst = s => both(T - D * (0.85 + 0.15 * Math.min(1, s / wRst[0].length))) ? 1 : LOW;
    const closing = (f, t, need) => { let n = 0; for (let i = 0; i < 6; i++) { if (!f(t - need * i / 5)) break; n++; } return n / 6; };
    const live = { up: 0, dn: 0, ref: 0, div: 0, both: 0, rst: 0, state: 'none', sw: [0, 0, 0, 0], tOn: 0 };
    return {
      live, pace: 0.5,                                                        // slower time while this is open, so the overlap can be seen
      update(env) {
        sim = env.sim; T = env.t; D = sim.p.tReset; const L = live, cut = sim.p.loop === 'cut';
        L.up = up(T); L.dn = dn(T); L.ref = sim.at('ref', T); L.div = cut ? 0 : sim.at('div', T); L.both = both(T); L.rst = both(T - D * 1.0001);
        L.state = L.both ? 'both' : L.up ? 'up' : L.dn ? 'dn' : 'none';
        pR.set(L.ref); wR.setLevel(L.ref || LOW); pD.set(L.div); wD.setLevel(L.div || LOW);
        ffR.set(L.up); ffD.set(L.dn); pU.set(L.up); pN.set(L.dn); dU.set(L.up); dN.set(L.dn);
        for (let i = 0; i < 2; i++) { wU[i].setLevel(L.up || LOW); wN[i].setLevel(L.dn || LOW); wRst[i].paint(pRst); }
        and.set(L.both); wBoth.paint(pBoth); del.set(both(T - D * 0.45)); nRst.set(both(T - D * 0.93));
        lU.set(L.up); lD.set(L.dn); l0.set(L.state === 'none' ? 1 : 0);
        // turn-on time of the drawn switch: the simulation's own value when the reader has set one, else 60 % of the reset delay
        L.tOn = sim.p.tOn > 0 ? sim.p.tOn : 0.6 * D;
        for (let i = 0; i < 4; i++) { const r = rows[i], k = closing(src[i], T - SPAN, L.tOn); L.sw[i] = k; r.w.paint(paints[i]); r.sw.set(k); r.tail.setLevel(k === 1 ? 1 : LOW); }
      }
    };
  }

  /* One NAND gate opened: two PMOS in parallel to VDD, two NMOS in series to ground. Its inputs are UP and DN, because this
     is the gate inside the reset AND (an AND is a NAND followed by an inverter). */
  function buildNand(ctx) {
    pane(ctx.sheet);
    const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, gold = { color: PAL.charge }, XG = 3.6, YP = 2.9, YO = 1.3, YA = -0.4, YB = -2.6;
    const pmA = ctx.dev('pfd.nand.mp_a', S.pmos({ color: PAL.charge, gateColor: PAL.up, style: 'both' }), -1.4, YP);
    const pmB = ctx.dev('pfd.nand.mp_b', S.pmos({ color: PAL.charge, gateColor: PAL.dn, style: 'both' }), 1.4, YP, { mirror: true });
    const nA = ctx.dev('pfd.nand.mn_a', S.nmos({ color: PAL.charge, gateColor: PAL.up }), 0, YA);
    const nB = ctx.dev('pfd.nand.mn_b', S.nmos({ color: PAL.charge, gateColor: PAL.dn }), 0, YB, { mirror: true });
    sh.put(S.vdd({ name: 'VDD' }), -1.4, YP + 1); sh.put(S.vdd({ name: 'VDD' }), 1.4, YP + 1); sh.put(S.ground(), 0, YB - 1);
    const pA = sh.put(S.port({ ink: DARK, name: 'UP', color: PAL.up }), -5, YA), pB = sh.put(S.port({ ink: DARK, name: 'DN', color: PAL.dn }), 5, YB), pY = sh.put(S.port({ ink: DARK, name: 'out', color: PAL.charge }), 2.6, YO);
    const a = [sh.wire([pA.p.a, nA.p.g], { color: PAL.up }), sh.wire([[-XG, YA], 'v', pmA.p.g], { color: PAL.up })], b = [sh.wire([pB.p.a, nB.p.g], { color: PAL.dn }), sh.wire([[XG, YB], 'v', pmB.p.g], { color: PAL.dn })];
    ctx.net('pfd.nand.a', a); ctx.net('pfd.nand.b', b);
    const dA = sh.dot([-XG, YA], { ink: DARK, color: PAL.up }), dB = sh.dot([XG, YB], { ink: DARK, color: PAL.dn });
    const y = ctx.net('pfd.nand.y', [sh.wire([pmA.p.d, 'v', [-1.4, YO], pY.p.a], gold), sh.wire([pmB.p.d, [1.4, YO]], gold), sh.wire([[0, YO], nA.p.d], gold)]);
    const dots = [sh.dot([0, YO], gold), sh.dot([1.4, YO], gold)], x = ctx.net('pfd.nand.x', sh.wire([nA.p.s, nB.p.d], gold)), nx = ctx.node('pfd.nand.x', 0, (nA.p.s.y + nB.p.d.y) / 2, gold);
    // charge onto the output from VDD, or off it to ground: only while the output is moving
    const flow = pts => { const f = FX.flow(pts.map(p => [p[0], p[1], 0.02]), { full: 3, count: 16, size: 0.13, spread: 0.05 }); sh.add(f.object); return f; };
    const fA = flow([[-1.4, YP + 1], [-1.4, YO], [0, YO]]), fB = flow([[1.4, YP + 1], [1.4, YO], [0, YO]]), fN = flow([[0, YO], [0, YB - 1]]);
    const live = { a: 0, b: 0, out: 1, v: 1, pa: 1, pb: 1, na: 0, nb: 0 }; let last = 0;
    return {
      live, pace: 0.25,
      update(env) {
        const L = live, t = env.t, A = L.a = env.sim.at('up', t), B = L.b = env.sim.at('dn', t); L.out = A && B ? 0 : 1;
        L.pa = 1 - A; L.pb = 1 - B; L.na = A; L.nb = B;
        const dt = Math.max(0, t - last), v0 = L.v; last = t; L.v += (L.out - L.v) * (1 - Math.exp(-dt / (0.12 * Math.max(0.01, env.sim.p.tReset))));   // the output takes a short time to charge
        const rate = env.playing ? Math.abs(L.out - v0) * 5 : 0, wdt = env.playing ? env.wdt : 0;
        pmA.set(L.pa).setGate(A); pmB.set(L.pb).setGate(B); nA.set(A && B ? 1 : A * 0.45).setGate(A); nB.set(A && B ? 1 : B * 0.45).setGate(B);   // one NMOS on alone has a channel but no path
        for (let i = 0; i < 2; i++) { a[i].setLevel(A || LOW); b[i].setLevel(B || LOW); dots[i].set(L.v); } for (let i = 0; i < 3; i++) y[i].setLevel(LOW + 0.95 * L.v);
        pA.set(A); pB.set(B); dA.set(A); dB.set(B); pY.set(L.v); const vx = A && !B ? L.v * 0.6 : 0; x.setLevel(LOW + vx); nx.set(vx);
        fA.update(wdt, L.out && L.pa ? rate : 0); fB.update(wdt, L.out && L.pb ? rate : 0); fN.update(wdt, L.out ? 0 : rate);
      }
    };
  }

  reg.register('pfd', { block: 'pfd', size: { w: 18, h: 14.4 }, view: { yaw: 0, pitch: 0.3 }, build: readable(build),
    inner: { button: 'openGate', size: { w: 12.4, h: 10.4 }, view: { yaw: 0, pitch: 0.3 }, build: readable(buildNand) } });
})();
