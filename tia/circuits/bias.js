/* tia/circuits/bias.js: the bias network, laid out as in the schematic (tia/REPORT_SCHEMATIC.md), left to right: the divider
   R0 over R1 makes V_CG; R23 into the diode-connected Nref makes v_nbias, the one gate voltage of every sink in the design;
   the divider R24 over R22 makes diff_vbias for the first pair; VDC is the supply. The blocks 'bias' and 'ref' share this sheet.
   Nothing here carries signal: every current is steady, drawn in proportion to its value in the schematic. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  // A DC voltage source: a circle with plus on top. The kit has no such symbol, so it is made here in the kit's line art.
  function vsource(FX, color) {
    const s = [0, 1, 0, 0, 0.45, 0, 0, -0.45, 0, 0, -1, 0, -0.13, 0.2, 0, 0.13, 0.2, 0, 0, 0.07, 0, 0, 0.33, 0, -0.13, -0.2, 0, 0.13, -0.2, 0], g = new THREE.Group();
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, b = a + Math.PI / 12; s.push(0.45 * Math.cos(a), 0.45 * Math.sin(a), 0, 0.45 * Math.cos(b), 0.45 * Math.sin(b), 0); }
    const l = FX.lines(s, { color, off: FX.PAL.ink, level: 0.5, width: 0.05 }), pins = { a: { x: 0, y: 1 }, b: { x: 0, y: -1 } }; g.add(l.object);
    return { kind: 'vsource', group: g, pins, p: pins, bounds: [-0.5, -1, 0.5, 1], set(v) { l.set(v); return this; }, setColor(h) { l.setColor(h); return this; } };
  }
  reg.register('bias', {
    size: { w: 22, h: 13 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, gold = ctx.COL.cur, ice = ctx.COL.bias, lav = ctx.COL.ref;
      const X1 = -7.8, X2 = -1.4, X3 = 4.2, X4 = 8.9, YV = 4.9, YT = 3.1, YN = 1.1, YL = -1.2, YG = -3;    // columns; rows: supply, upper parts, the made voltage, lower parts, ground
      const flows = [];
      const rail = x => { sh.put(S.vdd({ name: 'VDD' }), x, YV); sh.put(S.ground(), x, YG); };
      const col = (x, top, low, c, i) => {                               // one column: supply, upper part, node, lower part, ground
        rail(x); ctx.net('vdd', sh.wire([[x, YV], top.p.a], { color: gold })).setLevel(0.45); const w = sh.wire([top.p.b, low.p.a || low.p.d], { color: c }); w.setLevel(0.6);
        sh.wire([low.p.b || low.p.s, [x, YG]], { color: gold }).setLevel(0.3); sh.dot([x, YN], { color: c }).set(0.7); top.set(0.5); low.set(0.55);
        flows.push([ctx.flow([[x, YV], [x, YG]], 14), 3 * i / 195]); return w;
      };
      const R = (id, x, y) => ctx.dev(id, S.resistor({ color: gold }), x, y, { top: 0 });
      const port = (name, x, c) => { const p = sh.put(S.port({ name, color: c }), x, YN); p.set(0.6); return p; };
      // R0 over R1: V_CG
      const w1 = col(X1, R('bias.r0', X1, YT), R('bias.r1', X1, YL), ice, 40), p1 = port('V_CG', X1 + 2.4, ice), w1b = sh.wire([[X1, YN], p1.p.a], { color: ice });
      ctx.net('vcgb', [w1, w1b]);
      // R23 into Nref, whose gate is joined to its drain: v_nbias
      const n = ctx.dev('bias.nref', S.nmos({ color: gold, gateColor: ice }), X2, YL), w2 = col(X2, R('bias.r23', X2, YT), n, ice, 195);
      const loop = sh.wire([[X2, YN], [X2 - 2, YN], [X2 - 2, YL], n.p.g], { color: ice }), p2 = port('v_nbias', X2 + 2.4, ice), w2b = sh.wire([[X2, YN], p2.p.a], { color: ice });
      ctx.net('vnbias', [w2, loop, w2b]); n.setGate(0.6); sh.wire([[X2 - 0.29, YL], [X2, YL], [X2, YL - 0.36]], { color: gold, width: 0.05 }).setLevel(0.2);   // the body, tied to the source
      // R24 over R22: diff_vbias
      const w3 = col(X3, R('bias.r24', X3, YT), R('bias.r22', X3, YL), lav, 52), p3 = port('diff_vbias', X3 + 2.4, lav), w3b = sh.wire([[X3, YN], p3.p.a], { color: lav });
      ctx.net('vref', [w3, w3b]); [w1b, loop, w2b, w3b].forEach(w => w.setLevel(0.6));
      // the supply itself
      const v = ctx.dev('bias.vdc', vsource(ctx.FX, gold), X4, YL, { top: 0.7 }); sh.put(S.vdd({ name: 'VDD' }), X4, 0.6); sh.put(S.ground(), X4, YG);
      ctx.net('vdd', sh.wire([[X4, 0.6], v.p.a], { color: gold })).setLevel(0.45); sh.wire([v.p.b, [X4, YG]], { color: gold }).setLevel(0.3); v.set(0.6);
      return { update(env) { for (let i = 0; i < flows.length; i++) flows[i][0].update(env.dt, flows[i][1]); } };
    }
  });
})();
