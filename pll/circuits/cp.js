/* pll/circuits/cp.js: the charge pump at transistor level. The exemplar circuit module: copy its shape (pll/CIRCUITS.md).
   Drain-switched pump. From the top: VDD, PMOS current source, PMOS switch, the output node, NMOS switch, NMOS current
   source, ground. Two current mirrors on the left set both currents from one reference current.
   Device and net ids are the ones in pll/CONTENT.md, so every click finds its text. */
(function () {
  'use strict';
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };

  reg.register('cp', {
    block: 'cp',                          // which content block the device ids belong to
    size: { w: 16, h: 13 },               // sheet size in grid units (1 unit = one symbol pitch)
    view: { yaw: 0, pitch: 0.3 },         // how the camera should look at the open schematic
    build(ctx) {
      const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, gold = PAL.charge;
      const XA = -6.5, XB = -3.5, XS = 3;                      // columns: reference leg, mirror leg, the pump stack
      const YP = 3.5, YSW = 1.5, YN = -3.5, VDD = 5, GND = -4.5; // rows: PMOS sources, switches (+ and -), NMOS sources, rails

      /* the pump stack */
      const mUpSrc = ctx.dev('cp.m_up_src', S.pmos({ color: gold }), XS, YP);
      const mUpSw = ctx.dev('cp.m_up_sw', S.pmos({ color: gold, gateColor: PAL.up }), XS, YSW);
      const mDnSw = ctx.dev('cp.m_dn_sw', S.nmos({ color: gold, gateColor: PAL.dn }), XS, -YSW);
      const mDnSrc = ctx.dev('cp.m_dn_src', S.nmos({ color: gold }), XS, YN);
      sh.put(S.vdd({ name: 'VDD' }), XS, VDD); sh.put(S.ground(), XS, GND);
      sh.wire([[XS, VDD], mUpSrc.p.s], { color: gold });
      const out = sh.put(S.port({ name: 'to filter', color: gold }), 6.6, 0), nOut = ctx.node('ctrl', XS, 0, { color: gold });
      const wStack = sh.wire([mUpSw.p.d, mDnSw.p.d], { color: gold }), wOut = sh.wire([[XS, 0], out.p.a], { color: gold });
      ctx.net('ctrl', wOut);
      // the two nodes behind the switches: where a source meets its switch (the pins touch, so a dot stands for the net)
      ctx.node('cp.x', XS, 2.5, { color: gold }); ctx.node('cp.y', XS, -2.5, { color: gold });

      /* the inputs: UP goes through an inverter, because a PMOS switch closes when its gate is LOW */
      const pUp = sh.put(S.port({ name: 'UP', color: PAL.up }), -1.2, YSW), pDn = sh.put(S.port({ name: 'DN', color: PAL.dn }), -1.2, -YSW);
      const inv = sh.put(S.inverter({ color: PAL.up }), 0.5, YSW, { scale: 0.8 });
      const wUp = sh.wire([pUp.p.a, inv.p.in], { color: PAL.up }), wUpb = sh.wire([inv.p.out, mUpSw.p.g], { color: PAL.up }), wDn = sh.wire([pDn.p.a, mDnSw.p.g], { color: PAL.dn });
      ctx.net('up', wUp); ctx.net('cp.upb', wUpb); ctx.net('dn', wDn);

      /* the bias mirrors. Reference leg: the reference current runs through a diode-connected NMOS (gate tied to drain),
         which makes the gate voltage vbn. Mirror leg: an NMOS sharing vbn copies the current and pulls it through a
         diode-connected PMOS, which makes vbp. The pump's two current sources share those two gate voltages. */
      const iRef = ctx.dev('cp.i_ref', S.isource({ color: gold }), XA, 1.6);
      const mBn = ctx.dev('cp.m_bias_n', S.nmos({ color: gold }), XA, YN, { mirror: true });
      const mBn2 = ctx.dev('cp.m_bias_n2', S.nmos({ color: gold }), XB, YN);
      const mBp = ctx.dev('cp.m_bias_p', S.pmos({ color: gold }), XB, YP, { mirror: true });
      [XA, XB].forEach(x => { sh.put(S.vdd(), x, VDD); sh.put(S.ground(), x, GND); });
      const legA = [sh.wire([[XA, VDD], iRef.p.a], { color: gold }), sh.wire([iRef.p.b, mBn.p.d], { color: gold })];
      const legB = [sh.wire([[XB, VDD], mBp.p.s], { color: gold }), sh.wire([mBp.p.d, mBn2.p.d], { color: gold })];
      const vbnX = (mBn.p.g.x + mBn2.p.g.x) / 2, vbpX = -1.8, bus = -5.7, upX = 1.3, ink = { color: PAL.ink };   // bias voltages carry no signal: plain line colour
      const wVbn = [sh.wire([mBn.p.g, mBn2.p.g], ink), sh.wire([[XA, -2.2], [vbnX, -2.2], 'v', [vbnX, YN]], ink),
        sh.wire([[vbnX, YN], 'v', [vbnX, bus], [upX, bus], 'v', [upX, YN], mDnSrc.p.g], ink)];
      const wVbp = [sh.wire([mBp.p.g, mUpSrc.p.g], ink), sh.wire([[XB, 2.2], [vbpX, 2.2], 'v', [vbpX, YP]], ink)];
      [[XA, -2.2], [vbnX, YN], [XB, 2.2], [vbpX, YP]].forEach(q => sh.dot(q, ink).set(0.42));
      ctx.net('cp.vbn', wVbn); ctx.net('cp.vbp', wVbp);

      /* charge you can see. Positive rate runs along the listed points. */
      const flow = (pts, full, n) => { const f = FX.flow(pts.map(p => [p[0], p[1], 0.02]), { full, count: n, size: 0.13, spread: 0.05 }); sh.add(f.object); return f; };
      const fUp = flow([[XS, VDD], [XS, 0]], 3, 22), fDn = flow([[XS, 0], [XS, GND]], 3, 22), fOut = flow([[XS, 0], [6.6, 0]], 3, 16);
      const fA = flow([[XA, VDD], [XA, GND]], 4, 14), fB = flow([[XB, VDD], [XB, GND]], 4, 14);
      const SPEED = 3.2, BIAS = 0.45;                                   // sheet units per second at the nominal pump current; glow of the bias legs
      [iRef, mBn, mBn2, mBp].forEach(d => d.set(BIAS)); legA.concat(legB).forEach(w => w.setLevel(BIAS));
      wVbn.concat(wVbp).forEach(w => w.setLevel(0.42)); [mUpSrc, mDnSrc, mBn, mBn2, mBp].forEach(d => d.setGate(0.5));

      const live = { up: 0, dn: 0, iUp: 0, iDn: 0, iOut: 0, rateUp: 0, rateDn: 0, rateOut: 0 };
      return {
        live,                                                            // what the schematic is showing now (read by the probe)
        update(env) {
          const sim = env.sim, p = sim.p, t = env.t, hold = p.loop === 'hold';
          // the two PFD outputs as they are at this block, and the two currents they switch (mismatch makes them unequal)
          const up = sim.at('up', t), dn = sim.at('dn', t), vc = sim.at('vctrl', t);
          // a slow switch (tOn, the dead-zone control) conducts only once its flag has been up for tOn
          const on = q => sim.at(q, t) && (!p.tOn || sim.at(q, t - p.tOn));
          let iUp = on('up') ? p.Icp * (1 + p.mismatch / 2) : 0, iDn = on('dn') ? p.Icp * (1 - p.mismatch / 2) : 0;
          // at a rail the source on that side has no voltage left across it: it passes only what the filter still takes
          const take = hold ? 0 : (vc - sim.at('v1', t)) / p.R + p.leak;
          if (!hold && vc >= p.Vmax - 1e-6 && iUp - iDn > take) iUp = Math.max(0, iDn + take);
          else if (!hold && vc <= p.Vmin + 1e-6 && iUp - iDn < take) iDn = Math.max(0, iUp - take);
          const iOut = hold ? 0 : iUp - iDn, k = 0.62 / p.Icp, dt = env.playing ? env.wdt : 0;
          live.up = up; live.dn = dn; live.iUp = iUp; live.iDn = iDn; live.iOut = iOut;
          // a current source carries current only while its switch is closed: the glow follows the switch
          mUpSrc.set(iUp * k); mUpSw.set(iUp * k); mDnSw.set(iDn * k); mDnSrc.set(iDn * k);
          mUpSw.setGate(1 - up); mDnSw.setGate(dn); inv.set(1 - up);     // gate voltages: the PMOS gate is low while UP is high
          pUp.set(up); pDn.set(dn); wUp.setLevel(up ? 1 : 0.05); wUpb.setLevel(up ? 0.05 : 1); wDn.setLevel(dn ? 1 : 0.05);
          // UP alone: charge runs down from VDD and out to the filter. DN alone: back from the filter and down to ground.
          // Both (the overlap): straight from VDD to ground, and only the difference of the two currents reaches the filter.
          live.rateUp = iUp / p.Icp * SPEED; live.rateDn = iDn / p.Icp * SPEED; live.rateOut = iOut / p.Icp * SPEED;
          fUp.update(dt, live.rateUp); fDn.update(dt, live.rateDn); fOut.update(dt, live.rateOut);
          fA.update(dt, SPEED * 0.5); fB.update(dt, SPEED * 0.5);        // the bias legs carry their small current all the time
          const v = FX.clamp((vc - p.Vmin) / (p.Vmax - p.Vmin), 0, 1);
          wStack.setLevel(0.25 + 0.75 * v); wOut.setLevel(0.25 + 0.75 * v); nOut.set(v); out.set(v);   // the output node is the control voltage
        }
      };
    }
  });
})();
