/* tia/circuits/cg.js: the common-gate input stage, as in the schematic (tia/REPORT_SCHEMATIC.md). From the top: VDD, the load
   resistor RL, the transistor CG with its gate on V_CG, the input node PD_in, the sink with its gate on v_nbias, ground.
   Signs as in the schematic: the photodiode pulls current out of PD_in, so CG carries more and output_CG falls. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  reg.register('cg', {
    size: { w: 13, h: 15 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, gold = ctx.COL.cur, cream = ctx.COL.sig, ice = ctx.COL.bias;
      const YO = 2.45, YC = 1, YI = -1.4, YB = -3.6, YG = -5.4;                    // rows: output, CG, input, sink, ground
      const rl = ctx.dev('cg.rl', S.resistor({ color: gold }), 0, 4, { top: 0 }), mi = ctx.dev('cg.cg', S.nmos({ color: gold, gateColor: ice }), 0, YC);
      const mb = ctx.dev('cg.sink', S.nmos({ color: gold, gateColor: ice }), 0, YB);
      sh.put(S.vdd({ name: 'VDD' }), 0, 5.7); sh.put(S.ground(), 0, YG);
      ctx.net('vdd', sh.wire([[0, 5.7], rl.p.a], { color: gold })).setLevel(0.5); sh.wire([mb.p.s, [0, YG]], { color: gold }).setLevel(0.3);
      const inP = sh.put(S.port({ name: 'PD_in', color: gold }), -4.8, YI), outP = sh.put(S.port({ name: 'output_CG', color: cream }), 4.2, YO);
      const vb = sh.put(S.port({ name: 'V_CG', color: ice }), -4.8, YC), vbn = sh.put(S.port({ name: 'v_nbias', color: ice }), -4.8, YB);
      const wIn = [sh.wire([inP.p.a, [0, YI]], { color: gold }), sh.wire([mi.p.s, mb.p.d], { color: gold })];
      const wOut = [sh.wire([rl.p.b, mi.p.d], { color: cream }), sh.wire([[0, YO], outP.p.a], { color: cream })];
      const wVb = sh.wire([vb.p.a, mi.p.g], { color: ice }), wVbn = sh.wire([vbn.p.a, mb.p.g], { color: ice });
      [YC, YB].forEach(y => sh.wire([[-0.29, y], [0, y], [0, y - 0.36]], { color: gold, width: 0.05 }).setLevel(0.2));   // bodies: CG's to its own source, the sink's to ground
      const d = [sh.dot([0, YI], { color: gold }), sh.dot([0, YO], { color: cream })];
      ctx.net('pdin', wIn); ctx.net('cg_out', wOut); ctx.net('vcgb', wVb); ctx.net('vnbias', wVbn);
      [wVb, wVbn].forEach(w => w.setLevel(0.5)); [vb, vbn].forEach(p => p.set(0.5)); mi.setGate(0.5); mb.setGate(0.5); mb.set(0.6);   // bias: steady, by definition
      // the sink always draws the same current. The photocurrent comes on top of it, so more flows down through RL and CG.
      const fSig = ctx.flow([[0, YI], [-4.8, YI]], 14), fTop = ctx.flow([[0, 5.7], [0, YI]], 18), fBias = ctx.flow([[0, YI], [0, YG]], 8);
      const live = { u: 0 }; let a = null;
      return { live,
        facts() { return a && a.input ? 'Live model, set by the sliders: input resistance about ' + Math.round(a.rin) + ' Ω, close to 1/g<sub>m</sub> = ' + Math.round(a.input.rinIdeal) + ' Ω, and a load of ' + (ctx.sim.p.RL / 1e3).toFixed(1) + ' kΩ.' : ''; },
        update(env) {
          a = env.a; const u = live.u = env.n('vcg'), b = env.bit;
          mi.set(0.6 - 0.3 * u); rl.set(0.6 - 0.3 * u); wIn[0].setLevel(0.12 + 0.88 * b); wIn[1].setLevel(0.6); inP.set(b); d[0].set(0.6);
          wOut.forEach(w => w.setLevel(ctx.lv(u))); outP.set(ctx.lv(u)); d[1].set(ctx.lv(u));
          fSig.update(env.dt, 3 * b); fTop.update(env.dt, 2 - 0.9 * u); fBias.update(env.dt, 1.2);
        } };
    }
  });
})();
