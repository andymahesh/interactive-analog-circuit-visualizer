/* tia/circuits/sf.js: the shunt-feedback TIA at transistor level, and its output buffer.
   Sheet 'sf': a CMOS inverter used as the amplifier, R_F from its output back to its input, and the optional C_F
   across R_F. Three content blocks (sf, rf, cf) share this one drawing. Sheet 'sfb': a common-source buffer.
   Signs as in the words: photocurrent flows in, the input rises a little, the inverter output falls, the buffer turns it up again. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  const lr = s => s.p.a.x < s.p.b.x ? [s.p.a, s.p.b] : [s.p.b, s.p.a];   // a laid-down part: its left and right pins
  const k = v => (v / 1e3).toFixed(v < 1e4 ? 1 : 0) + ' kΩ';

  reg.register('sf', {
    size: { w: 14, h: 14 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, PAL = ctx.PAL, gold = ctx.COL.cur, cream = ctx.COL.sig;
      const Y0 = -1.2, XF = 4, YR = 3.9, YC = 5.6;                       // the signal row, where the feedback taps off, the R_F and C_F rows
      const pm = ctx.dev('sf.m_amp_p', S.pmos({ color: gold, gateColor: gold }), 0, Y0 + 2), nm = ctx.dev('sf.m_amp', S.nmos({ color: gold, gateColor: gold }), 0, Y0 - 2);
      sh.put(S.vdd({ name: 'VDD' }), 0, Y0 + 3.5); sh.put(S.ground(), 0, Y0 - 3);
      sh.wire([[0, Y0 + 3.5], pm.p.s], { color: gold }).setLevel(0.5);
      const inP = sh.put(S.port({ name: 'in', color: gold }), -6, Y0), outP = sh.put(S.port({ name: 'out', color: cream }), 6, Y0);
      const wIn = [sh.wire([inP.p.a, [-2, Y0]], { color: gold }), sh.wire([pm.p.g, [-2, Y0 + 2], [-2, Y0 - 2], nm.p.g], { color: gold })];
      const wOut = [sh.wire([pm.p.d, nm.p.d], { color: cream }), sh.wire([[0, Y0], outP.p.a], { color: cream })];
      const rf = ctx.dev('sf.rf', S.resistor({ color: gold }), 0, YR, { rot: 90, top: 0.75 }), cf = ctx.dev('sf.cf', S.capacitor({ color: cream }), 0, YC, { rot: 90, top: 0.85 });
      const r = lr(rf), c = lr(cf);
      const wFi = sh.wire([[-XF, Y0], [-XF, YR], r[0]], { color: gold }), wFo = sh.wire([r[1], [XF, YR], [XF, Y0]], { color: cream });
      const wCi = sh.wire([[-XF, YR], [-XF, YC], c[0]], { color: gold }), wCo = sh.wire([c[1], [XF, YC], [XF, YR]], { color: cream });
      const dots = [sh.dot([-2, Y0], { color: gold }), sh.dot([-XF, Y0], { color: gold }), sh.dot([0, Y0], { color: cream }), sh.dot([XF, Y0], { color: cream }), sh.dot([-XF, YR], { color: gold }), sh.dot([XF, YR], { color: cream })];
      ctx.net('iin', wIn.concat([wFi, wCi])); ctx.net('sf_out', wOut.concat([wFo, wCo]));
      // the photocurrent comes in, finds the gates closed to it, goes up and over through R_F, and is swallowed at the output
      const fSig = ctx.flow([[-6, Y0], [-XF, Y0], [-XF, YR], [XF, YR], [XF, Y0], [0, Y0], [0, Y0 - 3]], 34), fBias = ctx.flow([[0, Y0 + 3.5], [0, Y0 - 3]], 12);
      const live = { u: 0, out: 0 }; let a = null;
      return { live,
        facts() { return a && a.core ? 'Now: R<sub>F</sub> = ' + k(ctx.sim.p.RF) + ', amplifier gain A = ' + Math.round(a.core.A) + ', so the input looks like about ' + k(a.rin) + '.' : ''; },
        update(env) {
          a = env.a; const u = live.u = env.n('vin'), o = live.out = env.n('vcore'), b = env.bit, cfOn = env.sim.p.CF > 0;
          nm.set(0.55 + 0.4 * u); pm.set(0.55 - 0.4 * u); nm.setGate(ctx.lv(u)); pm.setGate(ctx.lv(u));   // input up: NMOS pulls harder, PMOS lets go, output falls
          wIn.forEach(w => w.setLevel(ctx.lv(u))); inP.set(b); wOut.forEach(w => w.setLevel(ctx.lv(o))); outP.set(ctx.lv(o));
          rf.set(0.12 + 0.88 * b); wFi.setLevel(0.12 + 0.88 * b); wFo.setLevel(ctx.lv(o));
          cf.set(cfOn ? ctx.lv(-o) : 0.04); wCi.setLevel(cfOn ? 0.5 : 0.1); wCo.setLevel(cfOn ? ctx.lv(o) : 0.1);   // C_F = 0 means it is not fitted: drawn dark
          dots[0].set(ctx.lv(u)); dots[1].set(ctx.lv(u)); dots[2].set(ctx.lv(o)); dots[3].set(ctx.lv(o)); dots[4].set(0.5); dots[5].set(ctx.lv(o));
          fSig.update(env.dt, 3 * b); fBias.update(env.dt, 1.4);
        } };
    }
  });

  reg.register('sfb', {
    size: { w: 12, h: 10 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, gold = ctx.COL.cur, cream = ctx.COL.sig;
      const m = ctx.dev('sfb.m1', S.nmos({ color: gold, gateColor: cream }), 0, -1.6), rl = ctx.dev('sfb.rl', S.resistor({ color: gold }), 0, 1.6, { top: 0, mirror: false });
      const cl = ctx.dev('sfb.c_l', S.capacitor({ color: cream }), 3, -1, { top: 0 });
      sh.put(S.vdd({ name: 'VDD' }), 0, 3.1); sh.put(S.ground(), 0, -2.6); sh.put(S.ground(), 3, -2);
      sh.wire([[0, 3.1], rl.p.a], { color: gold }).setLevel(0.5);
      const inP = sh.put(S.port({ name: 'in', color: cream }), -5, -1.6), outP = sh.put(S.port({ name: 'out', color: cream }), 5, 0);
      const wIn = sh.wire([inP.p.a, m.p.g], { color: cream }), wOut = [sh.wire([rl.p.b, m.p.d], { color: cream }), sh.wire([[0, 0], outP.p.a], { color: cream })];
      const d = [sh.dot([0, 0], { color: cream }), sh.dot([3, 0], { color: cream })];
      ctx.net('sf_out', wIn); ctx.net('out', wOut);
      const f = ctx.flow([[0, 3.1], [0, -2.6]], 14), live = { g: 0, out: 0 };
      let a = null;
      return { live,
        facts() { return a && a.core ? 'Now: gain g<sub>m</sub>R<sub>L</sub> = ' + a.stages[1].gain.toFixed(1) + ', and the input is upside down, so this stage turns the signal upright.' : ''; },
        update(env) {
        a = env.a; const g = live.g = env.n('vcore'), o = live.out = env.n('vout');       // gate down for a 1: less current, less drop in the load, output up
        m.setGate(ctx.lv(g)); m.set(0.55 + 0.4 * g); rl.set(0.55 + 0.4 * g); wIn.setLevel(ctx.lv(g)); inP.set(ctx.lv(g));
        wOut.forEach(w => w.setLevel(ctx.lv(o))); outP.set(ctx.lv(o)); cl.set(ctx.lv(o)); d[0].set(ctx.lv(o)); d[1].set(ctx.lv(o)); f.update(env.dt, 1.6 + 1.1 * g);
      } };
    }
  });
})();
