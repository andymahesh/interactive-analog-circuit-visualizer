/* pll/circuits/vco.js: the oscillator at transistor level, plus a three-inverter ring oscillator as "the other kind".
   Top to bottom: VDD, the coil (tapped at its centre), its loss drawn as a dashed resistor, the cross-coupled pair, the
   tail current source. The varactors hang on the outside, so the control voltage can run underneath without crossing.

   Physics used, with th = 2 pi x VCO phase (the simulation's rising edge is th = 0):
     v = Vp - Vn          = A sin th        each side swings A/2 around VDD, in antiphase
     iL (p to n in coil)  = -(A/wL) cos th  from v = L di/dt: a quarter cycle behind v
     iC (p to n in C)     = +(A wC) cos th  from i = C dv/dt: equal and opposite, so the current just circulates
     energy in C ~ sin^2 th, energy in L ~ cos^2 th: the sum is constant
     loss (p to n in Rp)  = v / Rp          in step with v
     pair: M1 has its gate on Vn, so it conducts while Vp is LOW, and M2 while Vp is HIGH.
     So while Vp is high the loss moves charge from p to n, and at that same moment M2 takes it away from n.
     (i2 - i1)/2 is in step with v and equals the loss current: a negative resistance of the right size. */
(function () {
  'use strict';
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  const TAU = Math.PI * 2, STEER = 3;                      // STEER: how sharply the pair switches (swing over overdrive)
  // Fundamental of tanh(STEER sin th). The swing settles where loss = the pair's fundamental, so this also sizes the loss.
  let FUND = 0; for (let i = 0; i < 720; i++) { const s = Math.sin(i * TAU / 720); FUND += Math.tanh(STEER * s) * s / 360; }

  // A symmetric three-turn coil with its centre tap, in the pin frame of the kit's spiral. Half of the winding runs from pin a
  // to the tap, changing sides at each crossover; the other half is its mirror image, so the tap is the electrical middle.
  function coil(FX, color) {
    const half = [[-0.5, -1.5], [-0.5, -1.15]];
    [[1, 1], [0.74, -1], [0.48, 1]].forEach((q, turn) => {
      const r = q[0], side = q[1], a = turn === 1 ? [67.5, 22.5, -22.5, -67.5] : [247.5, 202.5, 157.5, 112.5];
      a.forEach(d => half.push([Math.abs(r * Math.cos(d * Math.PI / 180)) * -side, r * Math.sin(d * Math.PI / 180)]));
    });
    half.push([0, half[half.length - 1][1]]);
    const all = half.concat(half.slice(0, -1).reverse().map(p => [-p[0], p[1]])), seg = [];
    for (let i = 1; i < all.length; i++) seg.push(all[i - 1][0], all[i - 1][1], 0, all[i][0], all[i][1], 0);
    const s = FX.sym.spiral({ color }); s.group.clear();
    const ln = FX.lines(seg, { color, off: 0x3c6b75, level: 0, width: 0.055 }); s.group.add(ln.object);
    s.set = v => { ln.set(FX.clamp(v, 0, 1)); return s; };
    s.pins.ct = { x: 0, y: half[half.length - 1][1] }; s.path = all; return s;
  }

  reg.register('vco', {
    block: 'vco', size: { w: 17, h: 14 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, gold = PAL.charge, cream = PAL.vco, ink = PAL.ink;
      const XV = 4.9, XM = 2.2, XO = 6.7, YL = 3.6, KL = 1.5, YT = 1, YR = 0.1, YM = -2.3, YS = -3.3, BUS = -6.2;   // columns and rows
      const flow = (pts, full, n) => { const f = FX.flow(pts.map(p => [p[0], p[1], 0.03]), { full, count: n, size: 0.13, spread: 0.05, color: gold }); sh.add(f.object); return f; };

      /* the tank: coil between the two outputs, centre tap to VDD, a varactor from each output to the control voltage */
      const L = ctx.dev('vco.l', coil(FX, gold), 0, YL, { scale: KL, top: 1.75 });
      sh.put(S.vdd({ name: 'VDD' }), 0, 6);
      const wTap = sh.wire([[0, 6], L.p.ct], { color: gold, dash: 0.16 });
      const v1 = ctx.dev('vco.var1', S.varactor({ color: gold }), -XV, -0.6), v2 = ctx.dev('vco.var2', S.varactor({ color: gold }), XV, -0.6);
      const side = (x, pin, name) => ({
        port: sh.put(S.port({ name, color: cream }), x * XO, YT),
        w: [sh.wire([pin, 'v', [x * XO, YT]], { color: cream }), sh.wire([[x * XV, YT], [x * XV, 0.4]], { color: cream }), sh.wire([[x * XM, YT], [x * XM, YM + 1]], { color: cream })],
        dots: [sh.dot([x * XV, YT], { color: cream }), sh.dot([x * XM, YT], { color: cream }), sh.dot([x * XM, YR], { color: cream })]
      });
      const P = side(-1, L.p.a, 'out +'), N = side(1, L.p.b, 'out -');
      ctx.net('vco_p', P.w); ctx.net('vco_n', N.w);

      /* the control voltage: under everything, up to the far plate of both varactors */
      const pCtl = sh.put(S.port({ name: 'Vctrl', color: gold }), -XO, BUS), wCtl = [sh.wire([[-XO, BUS], [XV, BUS], v2.p.b], { color: gold }), sh.wire([[-XV, BUS], v1.p.b], { color: gold })];
      const dCtl = sh.dot([-XV, BUS], { color: gold }); ctx.net('ctrl', wCtl);

      /* the loss of the coil, pictured as a resistor across the tank. Not a part anyone builds: dashed, dim leads, no device id */
      const rp = sh.put(S.resistor({ color: gold }), 0, YR, { rot: 90, scale: 0.8 }); sh.text('loss', 0, YR + 0.5, { size: 0.3 });
      const wRp = [sh.wire([[-XM, YR], [-0.8, YR]], { color: ink, dash: 0.14 }), sh.wire([[0.8, YR], [XM, YR]], { color: ink, dash: 0.14 })]; wRp.forEach(w => w.setLevel(0.4));

      /* the cross-coupled pair: each gate goes to the other side's drain (the X every textbook draws) */
      const m1 = ctx.dev('vco.m1', S.nmos({ color: gold, gateColor: cream }), -XM, YM, { mirror: true });
      const m2 = ctx.dev('vco.m2', S.nmos({ color: gold, gateColor: cream }), XM, YM);
      const cross = (x, z) => { const w = FX.wire([[x * XM, -0.9, z], [x * 1, -0.9, z], [-x * 0.75, YM, z], [-x * (XM - 1), YM, z]], { step: 0.12, width: 0.05, off: 0x3c6b75, color: cream }); sh.add(w.object); return w; };
      const xP = cross(-1, 0), xN = cross(1, 0.06);                        // xP carries Vp to M2's gate, xN carries Vn to M1's gate
      const dP = sh.dot([-XM, -0.9], { color: cream }), dN = sh.dot([XM, -0.9], { color: cream });
      ctx.net('vco_p', xP); ctx.net('vco_n', xN);

      /* the tail: one constant current that the pair steers left or right */
      const mt = ctx.dev('vco.m_tail', S.nmos({ color: gold }), 0, -4.4, { mirror: true }), pB = sh.put(S.port({ name: 'bias', color: ink }), 2.3, -4.4), wB = sh.wire([pB.p.a, mt.p.g], { color: ink });
      sh.put(S.ground(), 0, -5.4);
      const wT = sh.wire([m1.p.s, m2.p.s], { color: ink }), dT = sh.dot([0, YS], { color: ink }), wT2 = sh.wire([[0, YS], mt.p.d], { color: ink }); ctx.net('vco.tail', [wT, wT2]); ctx.net('vco.bias', wB);
      wB.setLevel(0.42); pB.set(0.42); mt.set(0.6); mt.setGate(0.5); wTap.setLevel(0.5);

      /* a bead at each output shows the swing as height around VDD (the short tick) */
      const bead = x => { const r = FX.lines([x, YT - 1, 0, x, YT + 1, 0, x - 0.16, YT, 0, x + 0.16, YT, 0], { color: ink, level: 0.35, width: 0.03 }); sh.add(r.object); const b = sh.dot([x, YT], { color: cream }); b.set(1); return b; };
      const bP = bead(-7.75), bN = bead(7.75);

      /* energy you can see. Magnetic: field loops through the middle of the coil and back outside it. Electric: field lines
         between the varactor plates. Both are lit by the stored energy, so they trade places twice per cycle. */
      const mag = [], el = [];
      for (let k = 0; k < 10; k++) { const a = (k + 0.5) * TAU / 10, c = Math.cos(a), s = Math.sin(a); for (let j = 0; j < 20; j++) for (const u of [j, j + 1]) { const b = u * TAU / 20, r = 1.3 + 0.95 * Math.cos(b); mag.push(r * c, YL + r * s, 0.8 * Math.sin(b)); } }
      for (const x of [-XV, XV]) for (const o of [0.3, 0.52, 0.76]) for (const sg of [-1, 1]) for (let j = 0; j < 8; j++) for (const u of [j, j + 1]) { const b = u * Math.PI / 8; el.push(x + sg * (0.36 + o * Math.sin(b)), -0.6 + (0.16 + o * 0.45) * Math.cos(b), 0.02); }
      const fMag = FX.lines(mag, { color: gold, off: 0x0a1a20, level: 0, width: 0.022, minPx: 0.8, core: 0 }), fEl = FX.lines(el, { color: cream, off: 0x0a1a20, level: 0, width: 0.03, minPx: 0.8, core: 0 }); sh.add(fMag.object); sh.add(fEl.object);

      /* currents. The tank current is drawn through the coil and along the arms to the varactors (it also returns through the
         control line, which is a signal ground in the middle: left undrawn, because no steady current flows there). */
      const pin = L.path.map(p => [p[0] * KL, YL + p[1] * KL]);
      const iCoil = flow(pin, 1.5, 46), iP = flow([pin[0], [pin[0][0], YT], [-XV, YT], [-XV, -0.4]], 1.5, 22), iN = flow([pin[pin.length - 1], [-pin[0][0], YT], [XV, YT], [XV, -0.4]], 1.5, 22);
      const iRp = flow([[-XM, YR], [XM, YR]], 2.6, 14), i1 = flow([[-XM, YT], [-XM, YS], [0, YS]], 3, 22), i2 = flow([[XM, YT], [XM, YS], [0, YS]], 3, 22);
      const iT = flow([[0, YS], [0, -5.4]], 3, 9), iV = flow([[0, 6], [0, L.p.ct.y]], 3, 7);

      const live = { th: 0, vp: 0, vn: 0, iL: 0, iC: 0, eL: 0, eC: 0, i1: 0, i2: 0, loss: 0, tail: 0, vctrl: 0, cap: 0, f: 0 };
      return {
        live, pace: 0.2,                                                    // the page slows down while this is open: 8 swings a second are too fast to follow
        facts: () => 'Right now: control voltage ' + live.vctrl.toFixed(2) + ' V, output ' + live.f.toFixed(1) + ' × f<sub>ref</sub>. Tank capacitance is ' + Math.round(100 * live.cap) + '% of its mid-range value. Time runs slower while this is open.',
        update(env) {
          const sim = env.sim, p = sim.p, th = TAU * sim.at('vcoPhase', env.t), s = Math.sin(th), c = Math.cos(th), dt = env.playing ? env.wdt : 0;
          const st = Math.tanh(STEER * s), v = sim.at('vctrl', env.t), fc = p.f0 + p.Kvco * (v - p.V0);
          live.th = th; live.vp = s / 2; live.vn = -s / 2; live.iL = -c; live.iC = c; live.eC = s * s; live.eL = c * c;
          live.i1 = (1 - st) / 2; live.i2 = (1 + st) / 2; live.loss = FUND * s / 2;       // in units of the tail current
          live.tail = Math.abs(s); live.vctrl = v; live.f = sim.at('freq', env.t); live.cap = (p.f0 / fc) * (p.f0 / fc);   // f = 1/(2 pi sqrt(LC)), so C goes as 1/f^2
          const a = 0.5 + 0.48 * s, b = 0.5 - 0.48 * s, cv = FX.clamp((v - p.Vmin) / (p.Vmax - p.Vmin), 0, 1);
          for (let i = 0; i < 3; i++) { P.w[i].setLevel(a); N.w[i].setLevel(b); P.dots[i].set(a); N.dots[i].set(b); }
          P.port.set(a); N.port.set(b); xP.setLevel(a); xN.setLevel(b); dP.set(a); dN.set(b); bP.group.position.y = YT + 0.95 * s; bN.group.position.y = YT - 0.95 * s;
          m1.setGate(b); m2.setGate(a); m1.set(live.i1); m2.set(live.i2);
          L.set(0.12 + 0.75 * Math.abs(c)); fMag.set(0.6 * live.eL); fEl.set(0.75 * live.eC); rp.set(0.8 * Math.abs(s));
          v1.set(0.1 + 0.8 * (1 - cv)); v2.set(0.1 + 0.8 * (1 - cv));                     // brighter = more capacitance: it falls as Vctrl rises
          for (let i = 0; i < 2; i++) wCtl[i].setLevel(0.2 + 0.75 * cv); pCtl.set(cv); dCtl.set(cv);
          const tl = 0.25 + 0.35 * live.tail; wT.setLevel(tl); wT2.setLevel(tl); dT.set(tl);                              // the tail node follows whichever gate is higher: twice the frequency
          iCoil.update(dt, 6 * live.iL); iP.update(dt, 6 * live.iC); iN.update(dt, -6 * live.iC);
          iRp.update(dt, 5 * live.loss); i1.update(dt, 3 * live.i1); i2.update(dt, 3 * live.i2); iT.update(dt, 3); iV.update(dt, 3);
        }
      };
    },

    /* The other common kind. Each stage needs a time td to charge or discharge the next gate, so exactly one node is moving
       at any moment and the change runs round and round: one full cycle is six stage delays, f = 1/(2 x 3 x td). */
    inner: {
      label: 'See a ring oscillator', back: 'Back to the LC oscillator', size: { w: 14, h: 8 }, view: { yaw: 0, pitch: 0.3 },
      build(ctx) {
        const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, cream = PAL.vco, X = [-4, -0.3, 3.4], Y = 0.8, LOW = -2, ids = ['a', 'b', 'c'];
        const inv = X.map((x, i) => ctx.dev('vco.ring.inv' + (i + 1), S.inverter({ color: cream }), x, Y, { scale: 1.3 })), XC = 5.4;
        const w = [sh.wire([inv[0].p.out, inv[1].p.in], { color: cream }), sh.wire([inv[1].p.out, inv[2].p.in], { color: cream }), sh.wire([inv[2].p.out, [XC, Y], [XC, LOW], [-6, LOW], [-6, Y], inv[0].p.in], { color: cream })];
        w.forEach((q, i) => ctx.net('vco.ring.' + ids[i], q));
        const wo = sh.wire([[XC, Y], [6.3, Y]], { color: cream }), po = sh.put(S.port({ color: cream }), 6.3, Y), d = sh.dot([XC, Y], { color: cream });
        const fl = w.map((q, i) => FX.flow(q, { full: 1.6, count: i === 2 ? 60 : 8, size: 0.13, spread: 0.05, color: PAL.charge }));
        const live = { a: 0, b: 0, c: 0, moving: 0, v: [0, 0, 0], r: [0, 0, 0] }, V = live.v, R = live.r;
        return {
          live, pace: 0.2,
          update(env) {
            const ph = env.sim.at('vcoPhase', env.t), dt = env.playing ? env.wdt : 0; live.moving = 0;
            for (let i = 0; i < 3; i++) {
              // node c is the clock output; a is 2/3 of a cycle later (mod 1), b 4/3: each stage adds half a cycle (inversion) plus td = 1/6
              let u = ph - (i + 1) * 2 / 3 + 1 / 12; u -= Math.floor(u);        // the rising ramp is centred on the simulated edge
              V[i] = u < 1 / 6 ? u * 6 : u < 0.5 ? 1 : u < 2 / 3 ? 1 - (u - 0.5) * 6 : 0; R[i] = u < 1 / 6 ? 1 : u >= 0.5 && u < 2 / 3 ? -1 : 0;
              if (R[i]) live.moving++;
              w[i].setLevel(0.06 + 0.9 * V[i]); inv[i].set(R[i] ? 1 : 0.08 + 0.4 * V[i]);   // the inverter doing the work right now is the bright one
              fl[i].update(dt, (i === 2 ? 5 : 2.5) * R[i]);                       // charge out to the next gate while rising, back while falling
            }
            live.a = V[0]; live.b = V[1]; live.c = V[2]; wo.setLevel(0.06 + 0.9 * V[2]); po.set(V[2]); d.set(V[2]);
          }
        };
      }
    }
  });
})();
