/* tia/circuits/pd.js: the photodiode, one sheet per design. Sheet 'pdm' (open loop) is the model in the schematic
   (tia/REPORT_SCHEMATIC.md): PD and CP from PD_in to ground, and the spare pulse source I30 with C19 on its own wire.
   Sheet 'pd' (shunt feedback): the photodiode as a circuit sees it. A current source (the light) with two capacitors across the
   input: the diode's own junction, and the pad and wiring. Device and net ids are those of tia/CONTENT.md. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  reg.register('pd', {
    size: { w: 13, h: 10 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, gold = ctx.COL.cur, ice = ctx.COL.bias;
      const XI = -2.6, XC = 0.4, XP = 3.2, YB = 2.6, YI = -1.4;          // columns: source, junction, pad; rows: bias wire, input wire
      const src = ctx.dev('pd.i_sig', S.isource({ color: gold }), XI, 0.6), cd = ctx.dev('pd.c_d', S.capacitor({ color: gold }), XC, 0.6);
      const cp = ctx.dev('pd.c_par', S.capacitor({ color: gold }), XP, YI - 1), bias = ctx.dev('pd.bias', S.port({ name: 'bias', color: ice }), -1.1, 3.9, { top: 0.7 });
      sh.put(S.ground(), XP, YI - 2);
      const wB = [sh.wire([src.p.a, [XI, YB], [XC, YB], cd.p.a], { color: ice }), sh.wire([[-1.1, YB], bias.p.a], { color: ice })];
      const out = sh.put(S.port({ name: 'to TIA', color: gold }), 5.5, YI);
      const wI = [sh.wire([src.p.b, [XI, YI], out.p.a], { color: gold }), sh.wire([cd.p.b, [XC, YI]], { color: gold })];
      sh.dot([-1.1, YB], { color: ice }).set(0.5); [[XC, YI], [XP, YI]].forEach(q => sh.dot(q, { color: gold }).set(0.6));
      ctx.net('pd.vb', wB); ctx.net('iin', wI); wB.forEach(w => w.setLevel(0.5)); bias.set(0.5);
      // the photocurrent: from the bias terminal, down through the diode, out to the amplifier
      const f = ctx.flow([[-1.1, 3.9], [-1.1, YB], [XI, YB], [XI, YI], [5.5, YI]], 26);
      const live = { bit: 0 };
      return { live, update(env) {
        const b = live.bit = env.bit, v = ctx.lv(env.n('vin'));
        src.set(0.12 + 0.88 * b); wI.forEach(w => w.setLevel(0.12 + 0.88 * b)); out.set(b); f.update(env.dt, 3 * b);
        cd.set(v); cp.set(v);                                           // both capacitors charge and discharge with the small input voltage
      } };
    }
  });
  reg.register('pdm', {
    size: { w: 17, h: 9 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, gold = ctx.COL.cur, YT = 1.6, YB = -1.4;
      const pair = (x, src, cap, name, net, color) => {                  // a current source and a capacitor side by side, named wire on top, ground below
        const i = ctx.dev(src, S.isource({ color }), x - 1.4, 0.1), c = ctx.dev(cap, S.capacitor({ color }), x + 1.4, 0.1), port = sh.put(S.port({ name, color }), x + 2.6, 2.7); sh.put(S.ground(), x, -2.2);
        const w = [sh.wire([i.p.a, [x - 1.4, YT], [x + 1.4, YT], c.p.a], { color }), sh.wire([[x, YT], [x, 2.7], port.p.a], { color })], g = [sh.wire([i.p.b, [x - 1.4, YB], [x + 1.4, YB], c.p.b], { color }), sh.wire([[x, YB], [x, -2.2]], { color })];
        const d = [sh.dot([x, YT], { color }), sh.dot([x, YB], { color })]; ctx.net(net, w); ctx.net('gnd', g); return { i, c, port, w, g, d };
      };
      const a = pair(-4.2, 'pdm.pd', 'pdm.cp', 'PD_in', 'pdin', gold), z = pair(3.6, 'pdm.i30', 'pdm.c19', 'PD_in1', 'pdm.in1', ctx.PAL.ink);
      z.w.concat(z.g).forEach(w => w.setLevel(0.2)); [z.i, z.c, z.port].concat(z.d).forEach(q => q.set(0.15));   // not connected to the amplifier: always dark
      const f = ctx.flow([[-1.6, 2.7], [-4.2, 2.7], [-4.2, YT], [-5.6, YT], [-5.6, YB], [-4.2, YB], [-4.2, -2.2]], 22);        // light pulls current out of PD_in, down to ground
      const live = { bit: 0 };
      return { live, update(env) {
        const b = live.bit = env.bit, l = 0.12 + 0.88 * b; a.i.set(l); a.w.forEach(w => w.setLevel(l)); a.g.forEach(w => w.setLevel(0.12 + 0.4 * b)); a.port.set(l); a.d.forEach(q => q.set(l)); a.c.set(ctx.lv(env.n('vin'))); f.update(env.dt, 3 * b);
      } };
    }
  });
})();
