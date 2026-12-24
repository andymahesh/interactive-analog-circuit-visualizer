/* pll/circuits/divider.js: the divider at gate level, then one current-mode latch opened (pll/CIRCUITS.md).
   Three divide-by-2 stages in a row give 8. For other N each stage can be told to take one extra edge of its own clock once
   per output cycle (a divide-by-2-or-3 cell). That extra edge is worth 1, 2 or 4 VCO edges, so three stages reach
   N = 8 + 1 b0 + 2 b1 + 4 b2 = 8..15, and with the last stage bypassed, two stages reach N = 4 + b0 + 2 b1 = 4..7.
   The lamps +1, +2, +4 show which stages are told to; with N = 8 all are dark and this is the plain chain.
   Everything is worked out from the logged VCO edges. The rising edge of the last stage in use is the simulated DIV edge for
   every N. Its falling edge matches the simulation's 50 % DIV wave only for N = 4 and 8: real 2-or-3 chains have uneven duty. */
(function () {
  'use strict';
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  const LOW = 0.05, HOLD = 0.45, DARK = 0x2c535c;      // DARK: a lamp, port or switch that is off must not look lit
  // names on the sheet are drawn larger where the view is narrow, or they could not be read on a phone
  const readable = build => ctx => {
    const h = build(ctx), k = ctx.stage.canvas.clientWidth < 700 ? 1.6 : 1.25; ctx.sheet.group.traverse(o => { if (o.isSprite) o.scale.multiplyScalar(k); }); return h;
  };
  // a dark pane behind the drawing, so the blocks further back do not show through it. It fades with the sheet.
  function pane(sh) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sh.w, sh.h), new THREE.MeshBasicMaterial({ color: 0x03090f, transparent: true, opacity: 0, depthWrite: false }));
    m.position.z = -0.06; m.renderOrder = 0; m.onBeforeRender = () => { m.material.opacity = 0.8 * sh.opacity; }; sh.add(m);
  }

  /* state of the chain c VCO edges after a divided edge. Every stage toggles on a rising edge, and all rise together at c = 0.
     The extra edge is taken at the end of the output cycle, which stretches the low half of that stage. */
  function chain(c, N, q) {
    const three = N >= 8, m = three ? N - 8 : N - 4, b0 = m & 1, b1 = (m >> 1) & 1, b2 = three ? (m >> 2) & 1 : 0;
    q.b0 = b0; q.b1 = b1; q.b2 = b2; q.three = three; q.ok = N >= 4 && N <= 15;
    const n2 = three ? 2 + b2 : 1, n1 = 2 * n2 + b1;                         // cycles of stage 2 and of stage 1 per output cycle
    const i1 = Math.min(n1 - 1, c >> 1), i2 = Math.min(n2 - 1, i1 >> 1);     // which of those cycles we are in
    q.q1 = c - 2 * i1 < 1 ? 1 : 0; q.q2 = i1 - 2 * i2 < 1 ? 1 : 0; q.q3 = three && i2 < 1 ? 1 : 0;
    q.x0 = b0 && c - 2 * i1 === 2 ? 1 : 0; q.x1 = b1 && i1 - 2 * i2 === 2 ? 1 : 0; q.x2 = b2 && i2 === 2 ? 1 : 0;   // taking its extra edge now
    q.out = three ? q.q3 : q.q2; return q;
  }
  /* reads the edge log at past times. at(t) must be called with falling t between two calls of start(): it only walks back. */
  function reader() {
    const EV = window.PLLSim.EV, r = { c: 0, N: 8, high: 0, logged: false }; let sim, e, iV, iD, lo;
    r.start = s => { sim = s; e = s.ev; iV = iD = e.n - 1; lo = Math.max(0, e.n - e.len); };
    r.at = t => {
      while (iV >= lo && (e.kind[iV % e.len] !== EV.VCO || e.t[iV % e.len] > t)) iV--;
      while (iD >= lo && (e.kind[iD % e.len] !== EV.DIV || e.t[iD % e.len] > t)) iD--;
      r.logged = iV >= lo && iD >= lo; const ph = sim.at('vcoPhase', t);
      if (r.logged) { r.c = e.val[iV % e.len]; r.N = e.val[iD % e.len]; }
      else { const d = sim.at('divPhase', t); r.N = sim.state.N; r.c = Math.min(r.N - 1, Math.floor((d - Math.floor(d)) * r.N + 1e-6)); }   // just after a reset: before the first logged edge
      r.high = ph - Math.floor(ph) < 0.5 ? 1 : 0; return r;
    };
    return r;
  }

  function build(ctx) {
    pane(ctx.sheet);
    const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, div = { color: PAL.div, ink: DARK }, vco = { color: PAL.vco, ink: DARK }, ink = { color: PAL.ink, ink: DARK };
    const Y = 2.3, YQ = Y + 0.5, YL = Y + 1.6, YB = 5.1, YC = 0.1, X = [-5.4, -0.7, 4];
    const st = ['div.s1', 'div.s2', 'div.s3'].map((id, i) => ctx.dev(id, S.dff({ color: PAL.div, reset: false }), X[i], Y, { top: 1.3 }));
    // the inverted output goes back over the top to D: at every clock edge the stage loads the opposite of what it holds
    const fb = st.map((s, i) => sh.wire([s.p.qb, [X[i] + 1.95, Y - 0.5], 'v', [X[i] + 1.95, YL], [X[i] - 1.95, YL], 'v', [X[i] - 1.95, YQ], s.p.d], div));
    const pV = sh.put(S.port({ ink: DARK, name: 'VCO', color: PAL.vco }), -8.3, Y - 0.5), pO = sh.put(S.port({ ink: DARK, name: 'DIV', color: PAL.div }), 8.4, YQ);
    const wV = ctx.net('vco_p', sh.wire([pV.p.a, st[0].p.clk], vco));
    const wire2 = (a, b, x) => sh.wire([a, [x, a.y], 'v', [x, b.y], b], div);
    const w1 = ctx.net('div.q1', wire2(st[0].p.q, st[1].p.clk, -3.05)), xT = 1.65, w2 = ctx.net('div.q2', wire2(st[1].p.q, st[2].p.clk, xT));
    // stage 3 is in use for N of 8 and more; below that its clock is passed round it
    const sw3 = sh.put(S.switch(div), 6.75, YQ, { rot: 90, scale: 0.6 }), swB = sh.put(S.switch(div), 4, YB, { rot: 90, scale: 0.6 }), xO = 7.6;
    const w3 = ctx.net('clk_div', [sh.wire([st[2].p.q, sw3.p.a], div), sh.wire([sw3.p.b, pO.p.a], div)]);
    const wB = [sh.wire([[xT, YQ], 'v', [xT, YB], swB.p.a], div), sh.wire([swB.p.b, [xO, YB], 'v', [xO, YQ]], div)], dT = sh.dot([xT, YQ], div), dO = sh.dot([xO, YQ], div);
    // the "take one extra edge" inputs
    const add = X.map((x, i) => { const w = sh.wire([[x, YC], [x, Y - 1]], ink), p = sh.put(S.port(ink), x, YC); sh.text('+' + (1 << i), x + 0.6, YC, { size: 0.42 }); return { w, p }; });

    /* the four clocks against time, newest at the left, two reference periods long: count the bright bars */
    const XA = -6.4, XB = 8.2, SPAN = 2, V = (XB - XA) / SPAN, NAMES = ['VCO', 'Q1', 'Q2', 'DIV'], rows = NAMES.map((n, i) => { sh.text(n, -7.6, -1.5 - i * 0.85, { size: 0.42 }); return sh.wire([[XA, -1.5 - i * 0.85], [XB, -1.5 - i * 0.85]], { color: i ? PAL.div : PAL.vco, step: 0.1 }); });
    ctx.net('vco_p', rows[0]); ctx.net('div.q1', rows[1]); ctx.net('div.q2', rows[2]); ctx.net('clk_div', rows[3]);
    /* the count: N lamps, one more lit at each VCO edge, all dark again at the divided edge */
    const pips = []; for (let i = 0; i < 15; i++) pips.push(sh.put(S.node(vco), 0, -5.7, { scale: 1.9 }));
    let shown = 0;
    const place = N => { shown = N; const g = Math.min(1.1, 14 / N); pips.forEach((p, i) => { p.group.visible = i < N; p.group.position.x = (i - (Math.min(N, 15) - 1) / 2) * g; }); };

    const rd = reader(), q = {}, live = { c: 0, N: 8, vco: 0, q1: 0, q2: 0, q3: 0, out: 0, div: 0, logged: false, add: [0, 0, 0] };
    return {
      live, pace: 0.35,                                                      // slower time while this is open, so the edges can be counted
      update(env) {
        const sim = env.sim, L = live; rd.start(sim); rd.at(env.t); chain(rd.c, rd.N, q);
        L.logged = rd.logged; L.c = rd.c; L.N = rd.N; L.vco = rd.high; L.div = sim.at('div', env.t); L.q1 = q.q1; L.q2 = q.q2; L.q3 = q.q3; L.out = q.ok ? q.out : L.div; L.add[0] = q.b0; L.add[1] = q.b1; L.add[2] = q.b2;
        pV.set(L.vco); wV.setLevel(L.vco || LOW); w1.setLevel(L.q1 || LOW); w2.setLevel(L.q2 || LOW); dT.set(L.q2);
        st[0].set(L.q1); st[1].set(L.q2); st[2].set(L.q3); fb[0].setLevel(L.q1 ? LOW : 0.55); fb[1].setLevel(L.q2 ? LOW : 0.55); fb[2].setLevel(!q.three || L.q3 ? LOW : 0.55);
        sw3.set(q.three ? 1 : 0); swB.set(q.three ? 0 : 1); w3[0].setLevel(L.q3 || LOW); w3[1].setLevel(L.out || LOW); wB[0].setLevel(!q.three && L.q2 ? 1 : LOW); wB[1].setLevel(!q.three && L.out ? 1 : LOW); dO.set(L.out); pO.set(L.out);
        for (let i = 0; i < 3; i++) { const on = L.add[i], now = i === 0 ? q.x0 : i === 1 ? q.x1 : q.x2, v = now ? 1 : on ? HOLD : 0; add[i].p.set(v); add[i].w.setLevel(v); }
        if (rd.N !== shown) place(rd.N); for (let i = 0; i < 15; i++) pips[i].set(i <= L.c ? 1 : 0);
        const A = rows[0], B = rows[1], C = rows[2], D = rows[3], n = A.n;     // same samples on all four rows: one walk back through the log
        for (let i = 0; i < n; i++) { rd.at(env.t - A.S[i] / V); chain(rd.c, rd.N, q); A.L[i] = rd.high || LOW; B.L[i] = q.q1 || LOW; C.L[i] = q.q2 || LOW; D.L[i] = q.out || LOW; }
        A.commit(); B.commit(); C.commit(); D.commit();
      }
    };
  }

  /* One CML latch: the second latch of stage 1. It samples while the VCO is high and holds while it is low, so its output is
     the stage output Q1. Its input comes from the first latch, which already holds the opposite value when the clock rises. */
  function buildLatch(ctx) {
    pane(ctx.sheet);
    const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, gold = { color: PAL.charge }, dv = { color: PAL.div, ink: DARK }, ck = { color: PAL.vco, ink: DARK }, ink = { color: PAL.ink };
    const Y = 1.2, YQB = 3, YQ = 3.8, YR = 4.9, YS = Y - 1.5, YCK = -1.8, YT = -3.3, X1 = -4.4, X2 = -1.9, X3 = 1.9, X4 = 4.6, XS = (X1 + X2) / 2, XH = (X3 + X4) / 2, XM = 0.1;
    const mk = gc => S.nmos({ color: PAL.charge, gateColor: gc });
    const mD = ctx.dev('div.latch.m_d', mk(PAL.div), X1, Y), mDb = ctx.dev('div.latch.m_db', mk(PAL.div), X2, Y, { mirror: true });
    const h1 = ctx.dev('div.latch.m_h1', mk(PAL.div), X3, Y), h2 = ctx.dev('div.latch.m_h2', mk(PAL.div), X4, Y, { mirror: true });
    const mC = ctx.dev('div.latch.m_ck', mk(PAL.vco), XS, YCK), mCb = ctx.dev('div.latch.m_ckb', mk(PAL.vco), XH, YCK, { mirror: true });
    const mT = ctx.dev('div.latch.m_tail', mk(PAL.ink), XM, YT - 1.4), r1 = ctx.dev('div.latch.r1', S.resistor(gold), X1, YR), r2 = ctx.dev('div.latch.r2', S.resistor(gold), X4, YR);
    sh.put(S.vdd({ name: 'VDD' }), X1, YR + 1); sh.put(S.vdd({ name: 'VDD' }), X4, YR + 1); sh.put(S.ground(), XM, YT - 2.4);
    const port = (n, x, y, o) => sh.put(S.port(Object.assign({ name: n }, o)), x, y);
    const pD = port('D', -7, Y, dv), pDb = port('~D', -0.35, Y, dv), pC = port('CK', -5.6, YCK, ck), pCb = port('~CK', 6.2, YCK, ck), pQ = sh.put(S.port(dv), 6.9, YQ), pQb = sh.put(S.port(dv), 6.9, YQB), pB = port('bias', -2.4, YT - 1.4, ink);
    const wD = ctx.net('div.latch.d', sh.wire([pD.p.a, mD.p.g], dv)), wDb = ctx.net('div.latch.db', sh.wire([pDb.p.a, mDb.p.g], dv));
    const wC = ctx.net('div.latch.ck', sh.wire([pC.p.a, mC.p.g], ck)), wCb = ctx.net('div.latch.ckb', sh.wire([pCb.p.a, mCb.p.g], ck));
    ctx.net('div.latch.bias', sh.wire([pB.p.a, mT.p.g], ink)).setLevel(0.42);
    sh.text('Q', 7.5, YQ, { size: 0.32 }); sh.text('~Q', 7.5, YQB, { size: 0.32 });        // beside, not above: the two lines are close together
    // the two output nodes, and the cross-coupling: each hold gate is tied to the opposite output
    const xq = 0.45, xqb = 6.2;
    const wQb = ctx.net('div.latch.qb', [sh.wire([mD.p.d, r1.p.b], dv), sh.wire([[X1, YQB], pQb.p.a], dv), sh.wire([h1.p.d, [X3, YQB]], dv), sh.wire([[xqb, YQB], 'v', [xqb, Y], h2.p.g], dv)]);
    const wQ = ctx.net('div.latch.q', [sh.wire([mDb.p.d, 'v', [X2, YQ], pQ.p.a], dv), sh.wire([h2.p.d, r2.p.b], dv), sh.wire([[xq, YQ], 'v', [xq, Y], h1.p.g], dv)]);
    const dQb = [[X1, YQB], [X3, YQB], [xqb, YQB]].map(p => sh.dot(p, dv)), dQ = [[xq, YQ], [X4, YQ]].map(p => sh.dot(p, dv));
    const wS = ctx.net('div.latch.s', [sh.wire([mD.p.s, 'v', [X1, YS], [X2, YS], mDb.p.s], gold), sh.wire([[XS, YS], mC.p.d], gold)]), wH = ctx.net('div.latch.h', [sh.wire([h1.p.s, 'v', [X3, YS], [X4, YS], h2.p.s], gold), sh.wire([[XH, YS], mCb.p.d], gold)]);
    const wT = ctx.net('div.latch.tail', sh.wire([mC.p.s, 'v', [XS, YT], [XH, YT], mCb.p.s], gold)); wT.setLevel(0.6); sh.dot([XM, YT], gold).set(0.6);
    // the tail current's four possible ways down. At any moment nearly all of it is in one of them.
    const down = x => [[x, YS], [x, YT], [XM, YT], [XM, YT - 2.4]], flow = pts => { const f = FX.flow(pts.map(p => [p[0], p[1], 0.02]), { full: 3, count: 34, size: 0.13, spread: 0.05 }); sh.add(f.object); return f; };
    const F = [flow([[X1, YR + 1], [X1, YS], [XS, YS]].concat(down(XS).slice(1))), flow([[X4, YR + 1], [X4, YQ], [X2, YQ], [X2, YS], [XS, YS]].concat(down(XS).slice(1))),
      flow([[X1, YR + 1], [X1, YQB], [X3, YQB], [X3, YS], [XH, YS]].concat(down(XH).slice(1))), flow([[X4, YR + 1], [X4, YS], [XH, YS]].concat(down(XH).slice(1)))];
    const rd = reader(), q = {}, nx = {}, I = [0, 0, 0, 0], live = { ck: 0, d: 0, q: 0, sample: 0, hold: 0, I }; let vq = 0.5, last = 0;
    return {
      live, pace: 0.15,
      update(env) {
        const sim = env.sim, L = live, t = env.t; rd.start(sim); rd.at(t); chain(rd.c, rd.N, q);
        const sn = Math.sin(2 * Math.PI * sim.at('vcoPhase', t)), a = 0.5 + 0.5 * Math.tanh(3 * sn);       // share of the tail current on the sampling side: the pair steers smoothly
        L.ck = rd.high; L.q = q.q1; chain((rd.c + 1) % rd.N, rd.N, nx); L.d = L.ck ? L.q : nx.q1;   // while holding, D already shows what the next edge will load (usually the opposite of Q; the same when an extra edge is taken)
        L.sample = a; L.hold = 1 - a;
        const dt = Math.max(0, t - last); last = t; vq += (L.q - vq) * (1 - Math.exp(-dt / 0.012));           // the output settles through the load resistor
        I[0] = a * L.d; I[1] = a * (1 - L.d); I[2] = (1 - a) * L.q; I[3] = (1 - a) * (1 - L.q);              // D high: m_d pulls the inverted output down. Q high: m_h1 keeps it down
        const lo = v => 0.12 + 0.88 * v, wdt = env.playing ? env.wdt : 0;                                     // a small swing: the low side is only I x R below VDD
        for (let i = 0; i < 4; i++) F[i].update(wdt, 3 * I[i]);
        mD.set(I[0]).setGate(L.d); mDb.set(I[1]).setGate(1 - L.d); h1.set(I[2]).setGate(vq); h2.set(I[3]).setGate(1 - vq); mC.set(a).setGate(0.5 + 0.5 * sn); mCb.set(1 - a).setGate(0.5 - 0.5 * sn); mT.set(0.8).setGate(0.42);
        r1.set(I[0] + I[2]); r2.set(I[1] + I[3]); pD.set(L.d); pDb.set(1 - L.d); wD.setLevel(lo(L.d)); wDb.setLevel(lo(1 - L.d));
        pC.set(0.5 + 0.5 * sn); pCb.set(0.5 - 0.5 * sn); wC.setLevel(0.5 + 0.5 * sn); wCb.setLevel(0.5 - 0.5 * sn); pB.set(0.42);
        pQ.set(vq); pQb.set(1 - vq); for (let i = 0; i < 3; i++) { wQ[i].setLevel(lo(vq)); dQb[i].set(1 - vq); } for (let i = 0; i < 4; i++) wQb[i].setLevel(lo(1 - vq)); dQ[0].set(vq); dQ[1].set(vq);
        wS[0].setLevel(a); wS[1].setLevel(a); wH[0].setLevel(1 - a); wH[1].setLevel(1 - a);
      }
    };
  }

  reg.register('div', { block: 'div', size: { w: 18.6, h: 13.2 }, view: { yaw: 0, pitch: 0.3 }, build: readable(build), chain,
    inner: { button: 'openLatch', size: { w: 16.4, h: 14.4 }, view: { yaw: 0, pitch: 0.3 }, build: readable(buildLatch) } });
})();
