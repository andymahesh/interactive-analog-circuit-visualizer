/* tia/circuits/dp.js: the differential gain stages, as in the schematic (tia/REPORT_SCHEMATIC.md). One cell, drawn by one
   function: two NMOS with joined sources and grounded bodies, two load resistors on a shared VDD rail, one sink on v_nbias.
   Sheet 'dp' is stage 1 on its own (signal against the reference, with C1). Sheet 'cas' is all six, three over three.
   Signs: light pulls output_CG down, so Vo+ (left drain) rises. Every stage inverts: the + wire of stage k rises for odd k. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  const X = 2.6, YR = 3.4, YO = 1.8, YT = -1.7, YS = -3.3, YV = 5, YG = -4.7, GX = X + 2.6;   // half the pair's width; rows: loads, outputs, tail node, sink, rail, ground; where the gate ports stand
  const up = k => k % 2 === 1;                                         // does the + wire of stage k rise for a 1?
  const vo = (k, s) => 'Vo' + (k > 1 ? k : '') + s;

  // draw stage k with its centre at (cx, cy). id: maps l r rl rr s c1 to device ids
  function cell(ctx, k, cx, cy, id, tail, bias) {
    const S = ctx.FX.sym, sh = ctx.sheet, C = ctx.COL, gold = C.cur, ice = C.bias, first = k === 1, P = (x, y) => [cx + x, cy + y];
    const cp = up(k) ? C.pos : C.neg, cn = up(k) ? C.neg : C.pos, gl = first ? C.sig : up(k - 1) ? C.pos : C.neg, gr = first ? C.ref : up(k - 1) ? C.neg : C.pos;
    const ml = ctx.dev(id.l, S.nmos({ color: gold, gateColor: gl }), cx - X, cy), mr = ctx.dev(id.r, S.nmos({ color: gold, gateColor: gr }), cx + X, cy, { mirror: true });
    const rl = ctx.dev(id.rl, S.resistor({ color: gold }), cx - X, cy + YR, { top: 0 }), rr = ctx.dev(id.rr, S.resistor({ color: gold }), cx + X, cy + YR, { top: 0 });
    const ms = ctx.dev(id.s, S.nmos({ color: gold, gateColor: ice }), cx, cy + YS);
    sh.put(S.vdd({ name: 'VDD' }), cx, cy + YV); ctx.net('vdd', sh.wire([rl.p.a, P(-X, YV), P(X, YV), rr.p.a], { color: gold })).setLevel(0.45);
    sh.put(S.ground(), cx, cy + YG); sh.wire([ms.p.s, P(0, YG)], { color: gold }).setLevel(0.3);
    // bodies: both of the pair to a ground between them, the sink's to its source
    sh.wire([P(-X - 0.29, 0), P(X + 0.29, 0)], { width: 0.05 }).setLevel(0.25); sh.put(S.ground(), cx, cy - 0.35); sh.wire([P(0, 0), P(0, -0.35)], { width: 0.05 }).setLevel(0.25);
    sh.wire([P(-0.29, YS), P(0, YS), P(0, YS - 0.36)], { color: gold, width: 0.05 }).setLevel(0.2);
    const port = (n, c, x, y) => sh.put(S.port({ name: n, color: c }), cx + x, cy + y);
    const il = port(first ? 'output_CG' : vo(k - 1, '+'), gl, -GX, 0), ir = port(first ? 'diff_vbias' : vo(k - 1, '-'), gr, GX + (first ? 0.8 : 0), 0);
    const op = port(vo(k, '+'), cp, -X + 1.6, YO), om = port(vo(k, '-'), cn, X + 1.6, YO);
    const wl = sh.wire([il.p.a, ml.p.g], { color: gl }), wr = sh.wire([ir.p.a, mr.p.g], { color: gr });
    const wp = [sh.wire([rl.p.b, ml.p.d], { color: cp }), sh.wire([P(-X, YO), op.p.a], { color: cp })], wn = [sh.wire([rr.p.b, mr.p.d], { color: cn }), sh.wire([P(X, YO), om.p.a], { color: cn })];
    const wt = [sh.wire([ml.p.s, P(-X, YT), P(X, YT), mr.p.s], { color: gold }), sh.wire([P(0, YT), ms.p.d], { color: gold })];
    const dp = sh.dot(P(-X, YO), { color: cp }), dn = sh.dot(P(X, YO), { color: cn }), nt = ctx.node(tail, cx, cy + YT, { color: gold });
    const wb = sh.wire(bias.map((q, i) => i ? q : ms.p.g), { color: ice });
    ctx.net(first ? 'cg_out' : 's' + (k - 1) + 'p', wl); ctx.net(first ? 'vref' : 's' + (k - 1) + 'n', wr); ctx.net('s' + k + 'p', wp); ctx.net('s' + k + 'n', wn); ctx.net(tail, wt); ctx.net('vnbias', wb);
    wb.setLevel(0.5); ms.setGate(0.5);
    if (first) {                                                       // only stage 1 has C1, from the reference gate to ground
      const c = ctx.dev(id.c1, S.capacitor({ color: C.ref }), cx + X + 1.9, cy - 1.4, { top: 0 }); sh.put(S.ground(), cx + X + 1.9, cy - 2.4);
      const w = sh.wire([P(X + 1.9, 0), c.p.a], { color: C.ref }); ctx.net('vref', w); w.setLevel(0.6); wr.setLevel(0.6); ir.set(0.6); mr.setGate(0.6); c.set(0.6); sh.dot(P(X + 1.9, 0), { color: C.ref }).set(0.6);
    }
    const fl = ctx.flow([P(-X, YV), P(-X, YT), P(0, YT)], 14), fr = ctx.flow([P(X, YV), P(X, YT), P(0, YT)], 14), ft = ctx.flow([P(0, YT), P(0, YG)], 8);
    // u: left gate, o: the + output, each as a share of full swing; on: is this stage running in the model?
    return function (env, u, o, on) {
      const lv = on ? ctx.lv : off, gd = on ? 1 : 0.1;
      ml.setGate(lv(u)); wl.setLevel(lv(u)); il.set(lv(u)); if (!first) { mr.setGate(lv(-u)); wr.setLevel(lv(-u)); ir.set(lv(-u)); }
      ml.set(gd * (0.5 - 0.4 * o)); rl.set(gd * (0.5 - 0.4 * o)); mr.set(gd * (0.5 + 0.4 * o)); rr.set(gd * (0.5 + 0.4 * o)); ms.set(gd * 0.7);   // the side whose output is high carries less current
      wp[0].setLevel(lv(o)); wp[1].setLevel(lv(o)); op.set(lv(o)); dp.set(lv(o)); wn[0].setLevel(lv(-o)); wn[1].setLevel(lv(-o)); om.set(lv(-o)); dn.set(lv(-o));
      const t = gd * (first ? 0.55 + 0.2 * u : 0.55); wt[0].setLevel(t); wt[1].setLevel(t); nt.set(t);         // one-sided drive in stage 1: the shared source follows by about half the input
      fl.update(env.dt, on ? 1.5 * (1 - 0.7 * o) : 0); fr.update(env.dt, on ? 1.5 * (1 + 0.7 * o) : 0); ft.update(env.dt, on ? 2.4 : 0);
    };
  }
  const off = () => 0.05;

  reg.register('dp', {
    size: { w: 16, h: 13 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, vb = ctx.sheet.put(S.port({ name: 'v_nbias', color: ctx.COL.bias }), -GX, YS); vb.set(0.5);
      const paint = cell(ctx, 1, 0, 0, { l: 'dp.m1', r: 'dp.m2', rl: 'dp.r1', rr: 'dp.r2', s: 'dp.sink', c1: 'dp.c1' }, 'dp.tail', [null, vb.p.a]);
      const live = { u: 0, out: 0 }; let a = null;
      return { live,
        facts() { return a && a.pairs ? 'Live model, set by the sliders: gain g<sub>m</sub>R<sub>L</sub> = ' + a.pairs.gain.toFixed(2) + ' and its own pole at ' + (a.pairs.fStage / 1e9).toFixed(2) + ' GHz, the same for all ' + a.pairs.N + ' stages.' : ''; },
        update(env) { a = env.a; live.u = env.n('vcg'); live.out = env.n('s1'); paint(env, live.u, live.out, true); } };
    }
  });

  reg.register('cas', {
    size: { w: 42, h: 27 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const sh = ctx.sheet, S = ctx.FX.sym, ice = ctx.COL.bias, PX = 13.4, ROW = [6.9, -6], XB = -20, BUS = -5.9;      // cell pitch, row centres, the riser of the bias bus, its height under a row
      const st = [], live = { N: 0, s: [0, 0, 0, 0, 0, 0, 0] }, name = ['s0', 's1', 's2', 's3', 's4', 's5', 's6']; let a = null;
      for (let k = 1; k <= 6; k++) {
        const cx = PX * ((k - 1) % 3 - 1), cy = ROW[k < 4 ? 0 : 1], id = q => 'cas.s' + k + '_' + q;
        st[k] = cell(ctx, k, cx, cy, { l: id('l'), r: id('r'), rl: id('rl'), rr: id('rr'), s: id('s'), c1: 'cas.c1' }, 'cas.t' + k, [null, [cx - 1.8, cy + YS], [cx - 1.8, cy + BUS]]);
        sh.dot([cx - 1.8, cy + BUS], { color: ice }).set(0.5);
      }
      // v_nbias: one wire under both rows, to the gate of every sink
      const vb = sh.put(S.port({ name: 'v_nbias', color: ice }), XB, ROW[0] + BUS + 1.6), bus = ROW.map(y => sh.wire([[XB, y + BUS], [PX - 1.8, y + BUS]], { color: ice }));
      bus.push(sh.wire([vb.p.a, [XB, ROW[1] + BUS]], { color: ice })); ctx.net('vnbias', bus); bus.forEach(w => w.setLevel(0.5)); vb.set(0.5); sh.dot([XB, ROW[0] + BUS], { color: ice }).set(0.5);
      return { live,
        facts() { return a && a.pairs ? 'Live model, set by the sliders: ' + a.pairs.N + (a.pairs.N === 1 ? ' stage' : ' stages') + (a.pairs.N > 6 ? ' (the drawing has six)' : a.pairs.N < 6 ? ' (the unused ones are dark)' : '') + ', gain ' + a.pairs.gain.toFixed(2) + ' each and ' + a.pairs.totalGain.toFixed(1) + ' in all. Each alone reaches ' + (a.pairs.fStage / 1e6).toFixed(0) + ' MHz, together ' + (a.pairs.bw / 1e6).toFixed(0) + ' MHz.' : ''; },
        update(env) {
          a = env.a; const N = live.N = env.N; let u = env.n('vcg');
          for (let k = 1; k <= 6; k++) { const on = k <= N, o = on ? (up(k) ? 1 : -1) * env.n(name[k]) : 0; live.s[k] = on ? env.n(name[k]) : 0; st[k](env, u, o, on); u = o; }     // each stage's + output is the next one's left gate
        } };
    }
  });
})();
