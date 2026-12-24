/* tia/model.js: small-signal model of two transimpedance amplifiers. Same code in node and browser, no DOM. Global: TIAModel.

   WHAT IT IS. Each topology is a two-node front end followed by a row of single-pole stages:
     shunt     input node and amplifier output, tied together by R_F (and C_F)      -> common-source buffer
     openloop  source (input) and drain of a common-gate device                     -> N differential pairs -> source followers
   The front end is a 2x2 admittance matrix, Y(s) = G + s C. The transfer function, poles, noise and time response all come
   from that one matrix and the stage list, so the numbers in the panel and the waveforms in the scene cannot disagree.

   UNITS. SI everywhere: ohm, farad, siemens, ampere, volt, hertz, watt. The running simulation counts time in bit periods.
   SIGN. Photocurrent is positive when the photodiode pulls current OUT of the input node, so a "1" makes vin dip. The other
   nodes are drawn with the sign the circuit gives them; see MODEL.md. Gains in analyze() are magnitudes. */
(function (root) {
  'use strict';
  const PI2 = 2 * Math.PI, KB = 1.380649e-23, MAXN = 10;

  const COMMON = {
    VDD: 1, T: 300, gamma: 1,        // supply; temperature in kelvin (noise only); channel noise factor
    Cin: 100e-15,                    // photodiode + pad + wiring at the input
    fT: 60e9,                        // gate capacitance of any device = gm / (2 pi fT): a bigger gm is never free
    gmF: 1.5e-3, gmIdF: 10,          // output device (follower or buffer): gm, and gm per ampere of bias current
    eta: 0.15, RLoad: 100e3, CLoad: 50e-15,   // body effect gmb/gm, and what the follower drives
    kgm: 1, kR: 1,                   // process shift: multiplies every gm / every resistor, bias currents and capacitances held
    Vth: 0.3,                        // used only by the headroom checks
    Ipp: 2.67e-6, rate: 400e6, edge: 0.1      // photocurrent "1" level, bits per second, edge time as a fraction of a bit
  };
  const DEFAULTS = {
    shunt: Object.assign({ topology: 'shunt' }, COMMON, {
      RF: 82e3, CF: 0,               // feedback resistor, added feedback capacitor (a plain inverter's own Cgd is always there too)
      cascode: 0,                    // 1: cascoded amplifier. Cgd no longer bridges input to output, and A can go above about 25
      gm: 0.8e-3, A: 25,             // amplifier gm (gmn + gmp for an inverter) and dc gain; its output resistance is A/gm
      Cw: 8e-15, gmId: 20,           // wiring at the amplifier output; gm per ampere (an inverter gets two gm from one current)
      RB: 1.35e3, gmIdF: 8           // common-source buffer: load resistor (gain gmF x RB, about 2), gm per ampere
    }),
    openloop: Object.assign({ topology: 'openloop' }, COMMON, {
      gm1: 0.6e-3, A1: 20, gmId1: 15,  // common-gate device: gm, intrinsic gain gm*ro, gm per ampere
      RL: 7e3, CD: 8e-15,            // its load resistor and drain wiring
      gmIdB: 7, roB: 60e3,           // bias current source under it: low gm per ampere = quiet, but needs more voltage
      refLeg: 1,                     // current of the leg that makes the reference voltage, relative to the input leg
      N: 6, gmS: 0.155e-3, RS: 11.2e3, CS: 10e-15, gmIdS: 8    // each pair: gm per side, load per side, wiring, gm per ampere
    })
  };
  const RANGES = {
    Cin: [20e-15, 500e-15], gmF: [0.3e-3, 5e-3], CLoad: [10e-15, 200e-15], VDD: [0.8, 1.2], T: [233, 398], gamma: [0.67, 1.5],
    kgm: [0.8, 1.2], kR: [0.8, 1.2], Ipp: [0.2e-6, 20e-6], rate: [50e6, 2e9],
    RF: [5e3, 500e3], RB: [100, 5e3], CF: [0, 10e-15], gm: [0.2e-3, 10e-3], A: [3, 60], cascode: [0, 1],
    gm1: [0.2e-3, 5e-3], RL: [500, 15e3], N: [1, MAXN], gmS: [0.1e-3, 3e-3], RS: [500, 15e3], CS: [2e-15, 50e-15], gmIdB: [4, 15]
  };
  const TARGET = { z: 150e3, bw: 300e6, noise: 125e-9, power: 10e-3, vout: 0.4, VDD: 1, Cin: 100e-15 };

  function params(p) {
    if (typeof p === 'string') p = { topology: p };
    const top = (p && p.topology) || 'shunt';
    if (!DEFAULTS[top]) throw new Error('TIAModel: unknown topology ' + top);
    const q = Object.assign({}, DEFAULTS[top]);
    for (const k in p) if (p[k] !== undefined && k in q) q[k] = p[k];
    for (const k in q) if (k !== 'topology' && !Number.isFinite(q[k])) throw new Error('TIAModel: ' + k + ' is not a number');
    if (top === 'openloop') q.N = Math.max(1, Math.min(MAXN, Math.round(q.N)));
    return q;
  }

  /* ---- from device parameters to a circuit: front end {g, c, srcs}, then stages {gain, fp, sOut, vmax} ----
     Matrix order: node 1 = input, node 2 = amplifier output or common-gate drain. */
  function circuit(p) {
    const kT4 = 4 * KB * p.T, wT = PI2 * p.fT, km = p.kgm, kr = p.kR;
    const gate = g => g / wT;                       // capacitance uses the nominal gm: a process shift does not resize the device
    const c = { p, stages: [], currents: {} };
    if (p.topology === 'shunt') {
      const gm = p.gm * km, go = p.gm / p.A, gf = 1 / (p.RF * kr), Cgg = gate(p.gm);
      // Plain stage: Cgd (a quarter of the gate capacitance) sits right across R_F. Cascoded: it ends on a quiet node with
      // gain about 1, so it loads the input as 2 Cgd instead.
      const cas = p.cascode ? 1 : 0, Cf = p.CF + (cas ? 0 : 0.25 * Cgg), Ci = p.Cin + (cas ? 1.25 : 0.75) * Cgg, RB = 1 / (1 / (p.RB * kr) + 1 / p.RLoad), Ab = p.gmF * km * RB;
      const CL = p.Cw + gate(p.gmF) * (1 + 0.25 * Ab);          // the buffer's gate, with its own Cgd seen 1 + gain times
      c.g = [gf, -gf, gm - gf, go + gf]; c.c = [Ci + Cf, -Cf, -Cf, CL + Cf];
      c.srcs = [{ id: 'RF', S: kT4 * gf, j: [1, -1] }, { id: 'amp', S: kT4 * p.gamma * gm, j: [0, 1] }];
      c.d = { gm, ro: 1 / go, A: gm / go, RF: p.RF * kr, Cf, Ci, CL, fA: go / (PI2 * CL) };
      c.v2max = 0.4 * p.VDD;                        // an inverter output runs out of room near the rails
      // Common-source buffer. It inverts, so on the page (photocurrent flowing in) the core falls and the output rises for a 1.
      c.stages.push({ id: 'out', gain: Ab, fp: 1 / (PI2 * RB * p.CLoad), sOut: kT4 * (p.gamma * p.gmF * km + 1 / (p.RB * kr)) * RB * RB, vmax: p.gmF / p.gmIdF * p.RB * kr });
      c.d.rout = RB; c.d.legs = 1; c.d.Ab = Ab;
      c.currents.core = p.gm / p.gmId; c.currents.buffer = p.gmF / p.gmIdF;
    } else {
      const I1 = p.gm1 / p.gmId1, gm = p.gm1 * km, g0 = p.gm1 / p.A1, gL = 1 / (p.RL * kr), gb = 1 / p.roB, gmB = I1 * p.gmIdB * km;
      const Ci = p.Cin + gate(p.gm1), CD = p.CD + gate(p.gmS);
      c.g = [gm + g0 + gb, -g0, -(gm + g0), gL + g0]; c.c = [Ci, 0, 0, CD];
      c.srcs = [{ id: 'bias', S: kT4 * p.gamma * gmB, j: [1, 0] }, { id: 'cg', S: kT4 * p.gamma * gm, j: [1, -1] },
        { id: 'load', S: kT4 * gL, j: [0, 1] }];
      c.d = { gm, ro: 1 / g0, RL: p.RL * kr, Ci, CD, gmB, I1 };
      c.v2max = I1 * p.RL * kr;
      const R = p.RS * kr, g = p.gmS * km, CS = p.CS + gate(p.gmS), It = 2 * p.gmS / p.gmIdS;
      // Differential output. Each side adds its own device and resistor noise, hence the factor 2. Tail noise is common mode.
      for (let k = 1; k <= p.N; k++) c.stages.push({ id: 's' + k, gain: g * R, fp: 1 / (PI2 * R * CS), sOut: 2 * kT4 * (p.gamma * g + 1 / R) * R * R, vmax: It * R });
      Object.assign(c.d, { Av: g * R, CS, It, RS: R, gmS: g });
      c.currents.input = I1; c.currents.reference = I1 * p.refLeg; c.currents.pairs = p.N * It;
    }
    if (p.topology !== 'shunt') {
      // Source followers, one per side: gain gm/(gm + gmb + 1/RLoad), output resistance 1/(that sum).
      const legs = 2, gF = p.gmF * km, gs = gF * (1 + p.eta) + 1 / p.RLoad;
      c.stages.push({ id: 'out', gain: gF / gs, fp: gs / (PI2 * p.CLoad), sOut: legs * kT4 * 1.5 * p.gamma * gF / (gs * gs), vmax: Infinity });
      c.d.rout = 1 / gs; c.d.legs = legs;           // 1.5: the follower plus a bias source with half its gm
      c.currents.follower = legs * p.gmF / p.gmIdF;
    }
    const [a, b, e, f] = c.g, [ca, cb, ce, cf] = c.c;
    c.poly = [a * f - b * e, a * cf + f * ca - b * ce - e * cb, ca * cf - cb * ce];       // det Y(s) = c0 + c1 s + c2 s^2
    return c;
  }

  /* |H|^2 pieces of the front end at angular frequency w. h2 = dc-signed complex transfer photocurrent -> node 2. */
  function front(c, w) {
    const dr = c.poly[0] - c.poly[2] * w * w, di = c.poly[1] * w, m = dr * dr + di * di;
    const div = (r, i) => [(r * dr + i * di) / m, (i * dr - r * di) / m];
    return {
      m, div,
      v1: div(c.g[3], w * c.c[3]),                  // node 1 per ampere injected into node 1 (this is Zin)
      v2: div(-c.g[2], -w * c.c[2])                 // node 2 per ampere injected into node 1
    };
  }
  function srcGain2(c, s, w, m) {                   // |node 2 per ampere of noise source s|^2, j = where its current enters
    const r = -c.g[2] * s.j[0] + c.g[0] * s.j[1], i = w * (-c.c[2] * s.j[0] + c.c[0] * s.j[1]);
    return (r * r + i * i) / m;
  }
  function mag2(c, f) {                             // |V/I|^2 at the final output
    const v = front(c, PI2 * f).v2; let m = v[0] * v[0] + v[1] * v[1];
    for (const s of c.stages) m *= s.gain * s.gain / (1 + (f / s.fp) * (f / s.fp));
    return m;
  }
  function find3dB(fn) {                            // first crossing of half the dc power, then bisection
    const half = fn(0) / 2; let lo = 1e4, hi = lo;
    while (fn(hi) > half && hi < 1e14) { lo = hi; hi *= 1.08; }
    for (let i = 0; i < 45; i++) { const mid = Math.sqrt(lo * hi); if (fn(mid) > half) lo = mid; else hi = mid; }
    return Math.sqrt(lo * hi);
  }
  function peak(fn, fmax) {
    const d = fn(0); let best = d; for (let f = fmax / 1000; f < fmax * 3; f *= 1.02) best = Math.max(best, fn(f));
    return 10 * Math.log10(best / d);
  }
  const cascadeFactor = N => Math.sqrt(Math.pow(2, 1 / N) - 1);
  const cascadeBW = (f, N) => f * cascadeFactor(N);

  /* Output noise power of every contributor, integrated over all frequency (Simpson in ln f). */
  function noise(c) {
    const ids = c.srcs.map(s => s.id).concat(c.stages.map(s => s.id)), sum = ids.map(() => 0);
    const n = 480, a = Math.log(1e4), h = (Math.log(1e13) - a) / n;
    const at = f => {
      const m = front(c, PI2 * f).m, out = []; let tail = 1;
      for (let k = c.stages.length - 1; k >= 0; k--) {
        const s = c.stages[k], lp = 1 / (1 + (f / s.fp) * (f / s.fp));
        out[c.srcs.length + k] = s.sOut * lp * tail; tail *= s.gain * s.gain * lp;
      }
      c.srcs.forEach((s, k) => { out[k] = s.S * srcGain2(c, s, PI2 * f, m) * tail; });
      return out;
    };
    const lowF = at(0);
    for (let i = 0; i <= n; i++) {
      const f = Math.exp(a + i * h), w = (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h / 3 * f, v = at(f);
      for (let k = 0; k < sum.length; k++) sum[k] += w * v[k];
    }
    for (let k = 0; k < sum.length; k++) sum[k] += lowF[k] * 1e4;
    return { ids, sum, at };
  }

  /* Loop gain of the shunt-feedback stage (return ratio of gm): T(s) = gm Yf / det Y with gm = 0. Phase margin where |T| = 1. */
  function phaseMargin(c) {
    const { gm, RF, Cf } = c.d, gf = 1 / RF, go = 1 / c.d.ro, [ca, , , cf] = c.c;
    const c0 = gf * go, c1 = gf * cf + (go + gf) * ca - 2 * gf * Cf, c2 = ca * cf - Cf * Cf;
    const T = f => { const w = PI2 * f; return { m: gm * Math.hypot(gf, w * Cf) / Math.hypot(c0 - c2 * w * w, c1 * w), ph: Math.atan2(w * Cf, gf) - Math.atan2(c1 * w, c0 - c2 * w * w) }; };
    if (T(1).m <= 1) return { pm: 180, fu: 0 };
    let lo = 1, hi = 1e14; for (let i = 0; i < 80; i++) { const m = Math.sqrt(lo * hi); if (T(m).m > 1) lo = m; else hi = m; }
    return { pm: 180 + T(lo).ph * 180 / Math.PI, fu: lo };
  }

  function basics(p) {                              // gain only, for the sensitivity differences
    return Math.sqrt(mag2(circuit(p), 0));
  }

  function analyze(input) {
    const p = params(input), c = circuit(p), d = c.d, z = Math.sqrt(mag2(c, 0)), bw = find3dB(f => mag2(c, f));
    const [c0, c1, c2] = c.poly, disc = c1 * c1 - 4 * c0 * c2, w0 = Math.sqrt(c0 / c2), Q = Math.sqrt(c0 * c2) / c1;
    const q = -(c1 + Math.sqrt(Math.max(0, disc))) / 2;                        // numerically safe roots
    const poles = disc >= 0 ? [{ re: c0 / q, im: 0 }, { re: q / c2, im: 0 }]
      : [1, -1].map(s => ({ re: -c1 / (2 * c2), im: s * Math.sqrt(-disc) / (2 * c2) }));
    const front2 = f => { const v = front(c, PI2 * f).v2; return v[0] * v[0] + v[1] * v[1]; };
    const zFront = Math.sqrt(front2(0)), rin = front(c, 0).v1[0], fbw = find3dB(front2);
    const nz = noise(c), tot = nz.sum.reduce((a, b) => a + b, 0), by = {};
    nz.ids.forEach((id, k) => { by[id] = Math.sqrt(nz.sum[k]) / z; });
    const inRms = Math.sqrt(tot) / z, density0 = Math.sqrt(nz.at(0).reduce((a, b) => a + b, 0)) / z;
    const amps = Object.values(c.currents).reduce((a, b) => a + b, 0);
    const a = {
      topology: p.topology, params: p, z, zdBohm: 20 * Math.log10(z), bw, peakingDb: peak(f => mag2(c, f), bw), rin, rout: d.rout,
      riseTime: 0.35 / bw,
      noise: { inRms, outRms: Math.sqrt(tot), density0, avgDensity: inRms / Math.sqrt(bw), by },
      current: amps, currents: c.currents, power: amps * p.VDD,
      front: { z: zFront, f0: w0 / PI2, Q, poles, bw: fbw, zero: c.c[2] ? -c.g[2] / c.c[2] / PI2 : null,
        peakingDb: Q > Math.SQRT1_2 ? 20 * Math.log10(Q / Math.sqrt(1 - 1 / (4 * Q * Q))) : 0 },
      signal: { voutPp: p.Ipp * z, qFactor: p.Ipp / (2 * inRms) }
    };
    // Per-stage table: own gain and pole, transimpedance and bandwidth up to and including that stage, noise share.
    const tab = [{ id: p.topology === 'shunt' ? 'core' : 'cg', gain: zFront, unit: 'ohm', pole: fbw, z: zFront, bw: fbw }];
    let zc = zFront; const upto = [];
    c.stages.forEach(s => {
      upto.push(s); zc *= s.gain; const u = upto.slice();
      const fn = f => u.reduce((m, t) => m * t.gain * t.gain / (1 + (f / t.fp) * (f / t.fp)), front2(f));
      tab.push({ id: s.id, gain: s.gain, unit: 'V/V', pole: s.fp, z: zc, bw: find3dB(fn), noise: by[s.id], vmax: s.vmax });
    });
    tab[0].noise = Math.sqrt(c.srcs.reduce((m, s) => m + by[s.id] * by[s.id], 0));
    a.stages = tab;
    // Sensitivity: percent change of gain per percent change of every gm (or every resistor) at fixed bias current.
    const e = 0.01, sens = k => Math.log(basics(Object.assign({}, p, { [k]: p[k] * (1 + e) })) / basics(Object.assign({}, p, { [k]: p[k] * (1 - e) }))) / Math.log((1 + e) / (1 - e));
    const zs = [0.9, 1.1].map(k => basics(Object.assign({}, p, { kgm: p.kgm * k, kR: p.kR * k })) / z);
    a.sensitivity = { gm: sens('kgm'), R: sens('kR'), low10: zs[0] - 1, high10: zs[1] - 1 };
    const checks = [];
    if (p.topology === 'shunt') {
      a.core = Object.assign({ A: d.A, ro: d.ro, fA: d.fA, gbw: d.A * d.fA, Cf: d.Cf, Ci: d.Ci, CL: d.CL }, phaseMargin(c),
        { textbook: { z: d.RF * d.A / (1 + d.A), rin: d.RF / (1 + d.A), f0: Math.sqrt((1 + d.A) * d.fA / (PI2 * d.RF * (d.Ci + d.Cf))) },
          zLimit: d.A * d.fA / (PI2 * (d.Ci + d.Cf) * bw * bw) });
      if (d.A > 26 && !p.cascode) checks.push('Gain ' + d.A.toFixed(0) + ' is more than one plain short-channel stage usually gives (about 10 to 25); it needs a cascode.');
      if (Q > 0.9) checks.push('Front end peaks: Q = ' + Q.toFixed(2) + '. Add C_F, lower R_F, or use a faster amplifier.');
      if (p.Ipp * zFront / 2 > c.v2max) checks.push('Output swing does not fit under the supply.');
      if (p.Ipp * z / 2 > c.stages[0].vmax) checks.push('The buffer clips: its output cannot rise above the supply.');
      a.headroom = c.v2max - p.Ipp * zFront / 2;
    } else {
      const VovB = 2 / p.gmIdB, Vov1 = 2 / p.gmId1, VovS = 2 / p.gmIdS;
      a.headroom = p.VDD - d.I1 * d.RL - VovB - Vov1;                           // what is left across the input branch
      a.pairs = { N: p.N, gain: d.Av, totalGain: Math.pow(d.Av, p.N), fStage: c.stages[0].fp, shrink: cascadeFactor(p.N),
        bw: cascadeBW(c.stages[0].fp, p.N), itail: d.It, vmax: d.It * d.RS,
        headroom: p.VDD - d.It * d.RS / 2 - p.Vth - VovS - 0.15 };              // next gate sits at VDD - It R/2; 0.15 V left for the tail
      a.input = { rinIdeal: 1 / d.gm, pole: 1 / (PI2 * rin * d.Ci), gmB: d.gmB, loadPole: 1 / (PI2 * d.RL * d.CD) };
      a.offset = { outPerIn: z / zFront, inputAmpsPerVolt: 1 / zFront };        // V out per V of reference error; same error as photocurrent
      if (a.headroom < 0) checks.push('Input branch needs ' + (-a.headroom).toFixed(2) + ' V more than the supply has: I x R_L is too large.');
      if (a.pairs.headroom < 0) checks.push('Pairs drop too much voltage in their loads for the next pair to stay on.');
      if (p.Ipp * z / (2 * c.stages[p.N].gain) > 0.7 * a.pairs.vmax) checks.push('The last pair is close to fully switched, so it limits and gain falls.');
    }
    a.checks = checks;
    return a;
  }

  /* Frequency response. stages[k][i] is the magnitude at the output of row k of analyze().stages. */
  function response(input, o) {
    o = o || {}; const c = circuit(params(input)), n = o.n || 200, f0 = o.f0 || 1e6, f1 = o.f1 || 1e10, nz = noise(c);
    const mk = () => new Float64Array(n), r = { f: mk(), mag: mk(), db: mk(), phase: mk(), zin: mk(), inDensity: mk(), stages: [mk()].concat(c.stages.map(mk)) };
    const z0 = Math.sqrt(mag2(c, 0)), sgn = Math.sign(front(c, 0).v2[0]); let prev = 0, wrap = 0;
    for (let i = 0; i < n; i++) {
      const f = f0 * Math.pow(f1 / f0, n > 1 ? i / (n - 1) : 0), F = front(c, PI2 * f), v = F.v2; let m = Math.hypot(v[0], v[1]);
      let ph = Math.atan2(sgn * v[1], sgn * v[0]);  // relative to dc, so it starts at 0
      if (ph - prev > Math.PI) wrap -= PI2; else if (ph - prev < -Math.PI) wrap += PI2; prev = ph; ph += wrap;
      r.stages[0][i] = m;
      c.stages.forEach((s, k) => { m *= s.gain / Math.hypot(1, f / s.fp); ph -= Math.atan(f / s.fp); r.stages[k + 1][i] = m; });
      r.f[i] = f; r.mag[i] = m; r.db[i] = 20 * Math.log10(m / z0); r.phase[i] = ph * 180 / Math.PI;
      r.zin[i] = Math.hypot(F.v1[0], F.v1[1]);
      r.inDensity[i] = Math.sqrt(nz.at(f).reduce((a, b) => a + b, 0)) / m;      // referred through the gain at that frequency
    }
    return r;
  }

  /* Same total gain and same gain-bandwidth product per stage, split over 1..Nmax stages. */
  function cascadeTrade(totalGain, gbw, Nmax) {
    const out = [];
    for (let N = 1; N <= (Nmax || MAXN); N++) { const g = Math.pow(totalGain, 1 / N), fs = gbw / g; out.push({ N, gain: g, fStage: fs, bw: cascadeBW(fs, N) }); }
    return out;
  }

  /* ---- time domain ---- */
  function expm(M) {                                // small dense matrix exponential: scale, Taylor, square
    const n = M.length, mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
    let norm = 0; M.forEach(r => { norm = Math.max(norm, r.reduce((s, v) => s + Math.abs(v), 0)); });
    const k = Math.max(0, Math.ceil(Math.log2(norm || 1)) + 2), f = Math.pow(2, -k);
    let S = M.map((r, i) => r.map((_, j) => +(i === j))), T = S; const A = M.map(r => r.map(v => v * f));
    for (let i = 1; i <= 12; i++) { T = mul(T, A).map(r => r.map(v => v / i)); S = S.map((r, a) => r.map((v, b) => v + T[a][b])); }
    for (let i = 0; i < k; i++) S = mul(S, S);
    return S;
  }
  /* One-step update, exact for inputs that change linearly over h seconds. */
  function discretise(c, h) {
    const [a, b, e, f] = c.c, det = a * f - b * e, iC = [[f / det, -b / det], [-e / det, a / det]], G = [[c.g[0], c.g[1]], [c.g[2], c.g[3]]];
    // state [x1 x2 | j1 j2 | dj1 dj2]: x' = -C^-1 G x + C^-1 j
    const M = Array.from({ length: 6 }, () => new Array(6).fill(0));
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { M[i][j] = -h * (iC[i][0] * G[0][j] + iC[i][1] * G[1][j]); M[i][2 + j] = h * iC[i][j]; }
    M[2][4] = M[3][5] = 1;
    const E = expm(M);
    return {
      E,
      st: c.stages.map(s => { const x = h * PI2 * s.fp, k = Math.exp(-x), g1 = 1 - (1 - k) / x; return { k, g0: 1 - k - g1, g1, gain: s.gain, vmax: s.vmax }; }),
      sig: c.srcs.map(s => Math.sqrt(s.S / (2 * h))), sigSt: c.stages.map(s => Math.sqrt(s.sOut / (2 * h)))
    };
  }
  const soft = (v, m) => (m === Infinity ? v : m * Math.tanh(v / m));

  /* Advance state x = [v1, v2, stage outputs...] by one step. i0, i1: photocurrent at both ends; rnd: gaussian source or null. */
  function advance(c, k, x, i0, i1, rnd, limit) {
    let j1 = -i0, j2 = 0; const E = k.E, di = -(i1 - i0);
    if (rnd) for (let s = 0; s < c.srcs.length; s++) { const n = rnd() * k.sig[s]; j1 += n * c.srcs[s].j[0]; j2 += n * c.srcs[s].j[1]; }
    const a = x[0], b = x[1], sgn = c.p.topology === 'shunt' ? 1 : -1;          // one inverted pair output: a "1" is up from s1 on
    let u0 = limit ? soft(b, c.v2max) : b;
    x[0] = E[0][0] * a + E[0][1] * b + E[0][2] * j1 + E[0][3] * j2 + E[0][4] * di;
    x[1] = E[1][0] * a + E[1][1] * b + E[1][2] * j1 + E[1][3] * j2 + E[1][4] * di;
    let u1 = limit ? soft(x[1], c.v2max) : x[1]; u0 *= sgn; u1 *= sgn;
    for (let s = 0; s < k.st.length; s++) {
      const q = k.st[s], old = x[2 + s]; let d0 = u0 * q.gain, d1 = u1 * q.gain;
      if (limit) { d0 = soft(d0, q.vmax); d1 = soft(d1, q.vmax); }
      let v = q.k * old + q.g0 * d0 + q.g1 * d1;
      if (rnd) v += (1 - q.k) * rnd() * k.sigSt[s];
      x[2 + s] = v; u0 = old; u1 = v;
    }
  }
  const nodeNames = p => (p.topology === 'shunt' ? ['vin', 'vcore', 'vout'] : ['vin', 'vcg'].concat(Array.from({ length: p.N }, (_, k) => 's' + (k + 1)), ['vout']));

  /* Noise-free linear response to a 1 A step of photocurrent. Returns {t, nodes:{name: samples}, riseTime, overshoot, delay}. */
  function stepResponse(input, o) {
    const p = params(input), c = circuit(p), n = (o && o.n) || 2000, tEnd = (o && o.tEnd) || 3 / find3dB(f => mag2(c, f)), h = tEnd / n;
    const k = discretise(c, h), names = nodeNames(p), x = new Float64Array(names.length), t = new Float64Array(n + 1), nodes = {};
    names.forEach(m => { nodes[m] = new Float64Array(n + 1); });
    for (let i = 1; i <= n; i++) { advance(c, k, x, 1, 1, null, false); t[i] = i * h; names.forEach((m, j) => { nodes[m][i] = x[j]; }); }
    const v = nodes.vout, end = Math.sqrt(mag2(c, 0)), cross = l => { let i = 1; while (i < n && v[i] < l * end) i++; return t[i - 1] + h * (l * end - v[i - 1]) / (v[i] - v[i - 1]); };
    let mx = 0; for (let i = 0; i <= n; i++) mx = Math.max(mx, v[i]);
    return { t, nodes, riseTime: cross(0.9) - cross(0.1), delay: cross(0.5), overshoot: Math.max(0, mx / end - 1) };
  }

  /* Running simulation with ring buffers. Time in bit periods. */
  const PER = 64;                                   // stored samples per bit
  class Sim {
    constructor(p, o) {
      o = o || {}; this.histBits = o.histBits || 64; this.len = this.histBits * PER; this.seed = o.seed === undefined ? 1 : o.seed;
      this.pattern = o.pattern || null; this.noiseScale = 1; this.limit = o.limit !== false; this.p = params(p);
      const w = MAXN + 3; this.w = w; this.buf = [new Float64Array(this.len * w), new Float64Array(this.len * w)]; // noisy, clean
      this.x = [new Float64Array(w), new Float64Array(w)]; this.build(); this.reset();
    }
    build() {
      const p = this.p, c = this.c = circuit(p), hs = 1 / (p.rate * PER);
      // Substeps keep the noise bandwidth of the held random numbers well above the fastest pole.
      let tau = Math.min.apply(null, c.stages.map(s => 1 / (PI2 * s.fp))); tau = Math.min(tau, c.poly[2] / c.poly[1]);
      this.sub = Math.max(1, Math.min(16, Math.ceil(hs / (tau / 2)))); this.k = discretise(c, hs / this.sub);
      this.names = nodeNames(p); this.idx = {}; this.names.forEach((n, i) => { this.idx[n] = i; });
    }
    reset(seed) {
      if (seed !== undefined) this.seed = seed;
      let a = (this.seed * 2654435761) >>> 0, spare = null;
      const uni = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const gauss = () => { if (spare !== null) { const s = spare; spare = null; return s; } const r = Math.sqrt(-2 * Math.log(1 - uni())), q = PI2 * uni(); spare = r * Math.sin(q); return r * Math.cos(q); };
      this.rnd = () => gauss() * this.noiseScale;
      this.t = 0; this.n = 0; this.x.forEach(x => x.fill(0)); this.buf.forEach(b => b.fill(0));
      return this;
    }
    /* Change parameters while running. Node voltages carry over; changing N or topology restarts the stage voltages. */
    set(q) {
      const top = q.topology && q.topology !== this.p.topology, N = this.p.N;
      this.p = params(top ? Object.assign({}, q) : Object.assign({}, this.p, q)); this.build();
      if (top || this.p.N !== N) { this.x.forEach(x => x.fill(0)); this.buf.forEach(b => b.fill(0)); }
      return this;
    }
    bit(k) {                                        // the pattern, or a 127-bit pseudo-random sequence
      if (k < 0) return 0;
      if (this.pattern && this.pattern.length) return this.pattern[k % this.pattern.length] ? 1 : 0;
      return PRBS[k % 127];
    }
    iin(t) {                                        // photocurrent at time t (0 or Ipp, straight edges starting at the bit boundary)
      const k = Math.floor(t), b = this.bit(k), a = this.bit(k - 1), u = this.p.edge > 0 ? Math.min(1, (t - k) / this.p.edge) : 1;
      return this.p.Ipp * (a + (b - a) * u);
    }
    step(dBits) {
      this.t += Math.max(0, Math.min(this.histBits, dBits)); const target = Math.floor(this.t * PER + 1e-9), s = this.sub, w = this.w;
      const mean = this.p.Ipp / 2;                  // the average photocurrent is assumed cancelled; see MODEL.md
      while (this.n < target) {
        for (let i = 0; i < s; i++) {
          const i0 = this.iin((this.n + i / s) / PER) - mean, i1 = this.iin((this.n + (i + 1) / s) / PER) - mean;
          advance(this.c, this.k, this.x[0], i0, i1, this.rnd, this.limit); advance(this.c, this.k, this.x[1], i0, i1, null, this.limit);
        }
        this.n++; const at = (this.n % this.len) * w;
        for (let j = 0; j < w; j++) { this.buf[0][at + j] = this.x[0][j]; this.buf[1][at + j] = this.x[1][j]; }
      }
      return this;
    }
    /* Value of a node at time t (bits), interpolated. clean = true gives the same signal without noise. */
    at(node, t, clean) {
      if (node === 'iin') return t < 0 ? 0 : this.iin(t);
      const j = this.idx[node]; if (j === undefined) return 0;
      const q = Math.max(0, this.n - this.len + 2, Math.min(this.n, t * PER)), i = Math.floor(q), f = q - i, b = this.buf[clean ? 1 : 0], w = this.w, L = this.len;
      const a = b[(i % L) * w + j]; return f ? a + f * (b[((i + 1) % L) * w + j] - a) : a;
    }
    /* Last `count` two-bit-wide eye traces of a node: array of Float64Array(2*PER+1), oldest first. delay in bits. */
    eye(node, count, delay, clean) {
      const out = [], d = delay || 0, last = Math.floor(this.n / PER - d) - 2;
      for (let k = Math.max(0, last - count + 1, Math.ceil((this.n - this.len + 2) / PER - d)); k <= last; k++) {
        const y = new Float64Array(2 * PER + 1); for (let i = 0; i <= 2 * PER; i++) y[i] = this.at(node, k + d + i / PER, clean); out.push(y);
      }
      return out;
    }
  }
  const PRBS = (() => { let s = 0x5B; const o = []; for (let i = 0; i < 127; i++) { const b = ((s >> 6) ^ (s >> 5)) & 1; o.push(s & 1); s = ((s << 1) | b) & 127; } return o; })();

  /* ---- design helper ---- */
  function meets(a, target) {
    const t = Object.assign({}, TARGET, target), m = { z: a.z >= t.z * 0.995, bw: a.bw >= t.bw, noise: a.noise.inRms <= t.noise, power: a.power < t.power }, misses = [];
    if (!m.z) misses.push('Transimpedance ' + (a.z / 1e3).toFixed(0) + ' kohm is below ' + t.z / 1e3 + ' kohm.');
    if (!m.bw) misses.push('Bandwidth ' + (a.bw / 1e6).toFixed(0) + ' MHz is below ' + t.bw / 1e6 + ' MHz.');
    if (!m.noise) misses.push('Input noise ' + (a.noise.inRms * 1e9).toFixed(0) + ' nA rms is above ' + t.noise * 1e9 + ' nA.');
    if (!m.power) misses.push('Power ' + (a.power * 1e3).toFixed(2) + ' mW is not below ' + t.power * 1e3 + ' mW.');
    return { ok: !misses.length, met: m, misses };
  }
  const bisect = (fn, lo, hi) => { for (let i = 0; i < 40; i++) { const m = Math.sqrt(lo * hi); if (fn(m)) hi = m; else lo = m; } return hi; };   // smallest x with fn true

  function design(topology, target) {
    const t = Object.assign({}, TARGET, target), base = params({ topology, RB: t.RB, VDD: t.VDD, Cin: t.Cin, Ipp: t.vout / t.z }), goal = t.bw * 1.1;
    const bwOf = p => { const c = circuit(p); return find3dB(f => mag2(c, f)); };
    let best = base, extra = {};
    if (topology === 'shunt') {
      // For a given gm: R_F follows from the gain, then raise A until the front end is just maximally flat (Q = 0.707) or A
      // reaches what the stage can give. More gm is not always faster (its own Cgd slows the loop), so scan gm.
      const cas = t.cascode ? 1 : 0, Amax = t.Amax || (cas ? 60 : 25);
      const shuntAt = z => {
        let b = null;
        for (let gm = 1.5e-4; gm < 1e-2; gm *= 1.06) {
          const mk = A => { const p = Object.assign({}, base, { gm, A, cascode: cas }), zf = z / circuit(p).stages[0].gain; p.RF = (zf * (1 + A) + A / gm) / A; return p; };
          const q = p => { const c = circuit(p).poly; return Math.sqrt(c[0] * c[2]) / c[1]; };
          const p = mk(q(mk(Amax)) < Math.SQRT1_2 ? Amax : bisect(A => q(mk(A)) >= Math.SQRT1_2, 2, Amax)), bw = bwOf(p);
          if (!b || bw > b.bw) b = { p, bw };
          if (bw >= goal) break;                    // smallest gm (least power) that is fast enough, with 10 % in hand
        }
        return b;
      };
      const b = shuntAt(t.z); best = b.p;
      if (b.bw < t.bw) {                            // say what this amplifier could do instead
        const z = 1 / bisect(g => shuntAt(1 / g).bw >= t.bw, 1 / t.z, 1 / 1e3);
        extra = { zAtTargetBw: z, reason: 'With A limited to ' + Amax + ', bandwidth cannot pass about sqrt(2) x A / (2 pi R_F C_in). At this bandwidth the stage gives about ' +
          (z / 1e3).toFixed(0) + ' kohm. Use a cascoded amplifier, or a smaller R_F followed by a voltage gain stage.' };
      }
    } else {
      let score = Infinity;
      for (let gm1 = 0.3e-3; gm1 < 6e-3; gm1 *= 1.12) for (const drop of [0.25, 0.32, 0.4]) {
        const p = Object.assign({}, base, { gm1, RL: drop * t.VDD / (gm1 / base.gmId1) });
        const build = RS => {                       // gain per stage from what is missing; two passes because gmS loads the front end
          const q = Object.assign({}, p, { RS }); for (let i = 0; i < 2; i++) { const c = circuit(q); q.gmS = Math.pow(t.z / (Math.abs(front(c, 0).v2[0]) * c.stages[q.N].gain), 1 / q.N) / RS; } return q;
        };
        if (bwOf(build(300)) < goal) continue;      // the input or drain pole alone is already too slow
        const q = build(1 / bisect(g => bwOf(build(1 / g)) >= goal, 1 / 30e3, 1 / 300)), c = circuit(q), nz = noise(c).sum.reduce((a, b) => a + b, 0);
        const n = Math.sqrt(nz) / t.z, pw = Object.values(c.currents).reduce((a, b) => a + b, 0) * q.VDD;
        const s = (n > t.noise * 0.95 ? 1e3 * n / t.noise : 0) + pw / t.power;  // noise first, then least power
        if (s < score) { score = s; best = q; }
      }
    }
    const a = analyze(best); return Object.assign({ params: best, analysis: a }, meets(a, t), extra);
  }

  const PRESETS = {
    shunt: {
      target: {},                                             // plain inverter, R_F 82 kohm, buffer with a gain of 2: meets the whole target
      single: { RF: 160e3, RB: 670 },                         // all of the gain in R_F, buffer gain 1: about 260 MHz, short of 300 MHz
      cascode: { cascode: 1, A: 40, gm: 1.5e-3, RF: 158e3, RB: 670 },     // the same with a cascoded amplifier: fast enough
      peaking: { gm: 0.3e-3, Cw: 30e-15, RF: 85e3 },          // slow amplifier: its pole is too close to the input pole
      compensated: { gm: 0.3e-3, Cw: 30e-15, RF: 85e3, CF: 10e-15 },      // the same amplifier, flattened by C_F
      fast: { RF: 20e3, gm: 4e-3, A: 12 }                     // small R_F: more bandwidth, more noise, less gain
    },
    openloop: {
      target: {},                                             // meets the whole target
      lowNoise: { gmIdB: 5 },                                 // bias source with more overdrive: quieter, less headroom
      threeStages: { N: 3 },                                  // half the pairs: more bandwidth, far less gain
      fast: { gm1: 1.5e-3, RL: 3.2e3, gmS: 0.5e-3, RS: 3.7e3 }             // everything quicker, more noise and power
    }
  };
  const preset = (top, name) => params(Object.assign({ topology: top }, PRESETS[top][name]));

  const TIAModel = { analyze, response, stepResponse, design, meets, cascadeBW, cascadeFactor, cascadeTrade, params, preset, Sim, DEFAULTS, RANGES, PRESETS, TARGET, PER_BIT: PER, MAXN, version: 1 };
  root.TIAModel = TIAModel;
  if (typeof module !== 'undefined' && module.exports) module.exports = TIAModel;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
