/* pll/circuits/filter.js: the loop filter at circuit level. R in series with C1, and C2 across both, on the control-voltage node.
   On the right, the same two capacitor voltages as a moving trace, full height = the whole control range:
     filled area  V1, the voltage stored on C1 (slow: the memory, the integral path)
     bright line  Vctrl, the voltage on C2 (what the VCO sees)
     thin line    V1 + I R, where Vctrl would jump at once if C2 were not there (the instant step, the proportional path)
   Currents, all from the simulation: iR = (Vctrl - V1)/R flows through R into C1; C2 takes what is left, iC2 = Ipump - leak - iR.
   After a pulse Ipump is zero, so iC2 = -iR: C2 empties through R into C1. That is the smoothing. */
(function () {
  'use strict';
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };

  // A line whose shape changes every frame (kit wires have a fixed shape). Points go in X, Y; commit() rebuilds the ribbon in place.
  function ribbon(n, color, alpha, width, base) {
    const pos = new Float32Array(n * 6), idx = [], g = new THREE.BufferGeometry(), X = new Float32Array(n), Y = new Float32Array(n);
    for (let i = 0; i < n - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    g.setIndex(idx); const attr = new THREE.BufferAttribute(pos, 3); attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', attr);
    const m = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: alpha }, uFade: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 uColor; uniform float uAlpha, uFade; void main(){ gl_FragColor = vec4(uColor, uAlpha * uFade); }' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3;
    return { object: mesh, X, Y, commit() {
      for (let i = 0; i < n; i++) {
        const k = i * 6; let nx = 0, ny = width / 2;
        if (base === undefined) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dy = Y[b] - Y[a], l = Math.hypot(dx, dy) || 1; nx = -dy / l * width / 2; ny = dx / l * width / 2; }
        pos[k] = X[i] + nx; pos[k + 1] = Y[i] + ny; pos[k + 3] = X[i] - nx; pos[k + 4] = base === undefined ? Y[i] - ny : base; pos[k + 2] = pos[k + 5] = 0.02;
      }
      attr.needsUpdate = true;
    } };
  }

  reg.register('lf', {
    block: 'lf', size: { w: 18, h: 11 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const FX = ctx.FX, PAL = ctx.PAL, sh = ctx.sheet, S = FX.sym, gold = PAL.charge, o = { color: gold };
      const XR = -4.6, XC = -1, YT = 3.6, YM = 0, GND = -3.9;                              // columns, then rows: control node, stored node, ground
      const r = ctx.dev('lf.r', S.resistor(o), XR, 1.8, { scale: 1.3, top: 1.5 }), c1 = ctx.dev('lf.c1', S.capacitor(o), XR, -1.9, { scale: 1.6, top: 0.9 }), c2 = ctx.dev('lf.c2', S.capacitor(o), XC, 0.2);
      const pin = sh.put(S.port({ name: 'pump', color: gold }), -7.7, YT), pout = sh.put(S.port({ name: 'to VCO', color: gold }), 7, YT);
      const wTop = sh.wire([[-7.7, YT], [7, YT]], o), wR = sh.wire([[XR, YT], r.p.a], o), wC2 = sh.wire([[XC, YT], c2.p.a], o), wMid = sh.wire([r.p.b, c1.p.a], o);
      ctx.net('ctrl', [wTop, wR, wC2]); ctx.net('lf.mid', wMid);
      const nR = ctx.node('ctrl', XR, YT, o), nC = ctx.node('ctrl', XC, YT, o), nM = ctx.node('lf.mid', XR, YM, o);
      sh.wire([c1.p.b, [XR, GND]], { color: PAL.ink }).setLevel(0.3); sh.wire([c2.p.b, [XC, GND]], { color: PAL.ink }).setLevel(0.3); sh.put(S.ground(), XR, GND); sh.put(S.ground(), XC, GND);
      sh.text('R', XR - 0.6, 1.8, { size: 0.34 }); sh.text('C1', XR - 1.15, -1.9, { size: 0.34 }); sh.text('C2', XC - 0.8, 0.2, { size: 0.34 });

      /* the trace: newest on the right */
      const X0 = 1.3, X1 = 7.6, Y0 = -3.9, Y1 = 2.3, n = 190, SPAN = 6, h = SPAN / (n - 1);     // SPAN: reference periods shown
      const box = FX.lines([X0, Y0, 0, X1, Y0, 0, X0, Y0, 0, X0, Y1, 0, X0, Y1, 0, X0 + 0.25, Y1, 0, X1, Y0, 0, X1, Y0 + 0.25, 0], { color: PAL.ink, level: 0.5, width: 0.03 }); sh.add(box.object);
      const fill = ribbon(n, gold, 0.2, 0, Y0), edge = ribbon(n, gold, 0.4, 0.05), ghost = ribbon(n, PAL.ink, 0.9, 0.035), line = ribbon(n, gold, 1, 0.085);
      const scope = new THREE.Group(); [fill, edge, ghost, line].forEach(q => scope.add(q.object)); sh.add(scope); ctx.stage.pick.box('ctrl~lfscope', scope, [(X0 + X1) / 2, (Y0 + Y1) / 2, 0], [X1 - X0, Y1 - Y0, 0.04]);

      const flow = (pts, count) => { const f = FX.flow(pts.map(p => [p[0], p[1], 0.03]), { full: 1.6, count, size: 0.14, spread: 0.05 }); sh.add(f.object); return f; };
      const fIn = flow([[-7.7, YT], [XR, YT]], 14), fAcross = flow([[XR, YT], [XC, YT]], 14), fR = flow([[XR, YT], [XR, -1.5]], 22), fC = flow([[XC, YT], [XC, 0.4]], 14), SPEED = 3.6;

      // pump current at time t. With a slow switch (tOn, the dead-zone control) a switch conducts only tOn after its flag rises.
      const pump = (sim, t) => { const p = sim.p; if (p.loop === 'hold') return 0; const on = q => sim.at(q, t) && (!p.tOn || sim.at(q, t - p.tOn)) ? 1 : 0;
        return on('up') * p.Icp * (1 + p.mismatch / 2) - on('dn') * p.Icp * (1 - p.mismatch / 2); };
      const live = { v1: 0, vctrl: 0, iIn: 0, iR: 0, iC2: 0, step: 0, rail: 0, fill: 0, traceV: 0, traceV1: 0, pm: 0, cost: 0 };
      return {
        live,
        // what C2 costs: phase margin = atan(wc/wz) - atan(wc/wp), and the second term is C2's pole
        facts() { const a = ctx.sim.analyze(), k = 180 / Math.PI; live.pm = a.pm; live.cost = Math.atan(a.wc / a.wp) * k;
          return 'Right now: C<sub>1</sub> holds ' + live.v1.toFixed(2) + ' V, the control voltage is ' + live.vctrl.toFixed(2) + ' V. In the trace, the filled area is C<sub>1</sub>, the bright line is the control voltage, and the thin line is the instant step you would get without C<sub>2</sub>. That smoothing costs ' + Math.round(live.cost) + '° of phase margin at this bandwidth, leaving ' + Math.round(a.pm) + '°.'; },
        update(env) {
          const sim = env.sim, p = sim.p, t = env.t, dt = env.playing ? env.wdt : 0, rng = p.Vmax - p.Vmin, nv = v => FX.clamp((v - p.Vmin) / rng, 0, 1);
          const v = sim.at('vctrl', t), v1 = sim.at('v1', t), iR = (v - v1) / p.R, leak = p.leak || 0; let iIn = pump(sim, t), iC = iIn - leak - iR;
          // at a rail the pump runs out of headroom: it delivers only what R still takes, and C2 holds
          live.rail = v >= p.Vmax - 1e-6 && iC > 0 ? 1 : v <= p.Vmin + 1e-6 && iC < 0 ? -1 : 0; if (live.rail) { iC = 0; iIn = iR + leak; }
          live.v1 = v1; live.vctrl = v; live.iIn = iIn; live.iR = iR; live.iC2 = iC; live.step = iIn * p.R; live.fill = nv(v1);
          const a = nv(v), b = nv(v1), k = 1 / p.Icp, lv = 0.25 + 0.75 * a;
          wTop.setLevel(lv); wR.setLevel(lv); wC2.setLevel(lv); nR.set(lv); nC.set(lv); pin.set(lv); pout.set(lv); wMid.setLevel(0.25 + 0.75 * b); nM.set(0.25 + 0.75 * b);
          c1.set(b); c2.set(a); r.set(0.08 + 1.6 * Math.abs(iR) * k);
          fIn.update(dt, SPEED * iIn * k); fR.update(dt, SPEED * iR * k); fAcross.update(dt, SPEED * iC * k); fC.update(dt, SPEED * iC * k);
          // samples sit on a fixed time grid and slide left between grid steps, so pulse edges do not shimmer
          const q = Math.floor(t / h) * h, off = (t - q) / SPAN * (X1 - X0), H = Y1 - Y0;
          for (let i = 0; i < n; i++) {
            const last = i === n - 1, u = last ? t : q - (n - 2 - i) * h, x = last ? X1 : Math.max(X0, X0 + (i + 1) * (X1 - X0) / (n - 1) - off), w = sim.at('v1', u);
            fill.X[i] = edge.X[i] = ghost.X[i] = line.X[i] = x; fill.Y[i] = edge.Y[i] = Y0 + H * nv(w); line.Y[i] = Y0 + H * nv(sim.at('vctrl', u)); ghost.Y[i] = Y0 + H * nv(w + pump(sim, u) * p.R);
          }
          live.traceV = line.Y[n - 1]; live.traceV1 = fill.Y[n - 1]; live.y0 = Y0; live.h = H;
          fill.commit(); edge.commit(); ghost.commit(); line.commit();
        }
      };
    }
  });
})();
