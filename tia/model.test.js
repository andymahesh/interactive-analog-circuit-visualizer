/* node tia/model.test.js : checks the TIA model against an independent nodal solver, numeric integrals and textbook laws. */
'use strict';
const M = require('./model.js'), K4 = 4 * 1.380649e-23, P2 = 2 * Math.PI;
let fails = 0, count = 0;
const test = (n, f) => { count++; try { const m = f(); console.log('ok   ' + n + (m ? '  (' + m + ')' : '')); } catch (e) { fails++; console.log('FAIL ' + n + '\n     ' + e.message); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-300), m + ': ' + a + ' vs ' + b);
let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };

/* ---- independent reference: stamp every device into a complex nodal matrix (both halves of the pairs), Gaussian elimination ---- */
function solve(A, b) {
  const n = b.length; A = A.map(r => r.map(z => z.slice())); b = b.map(z => z.slice());
  const mul = (a, c) => [a[0] * c[0] - a[1] * c[1], a[0] * c[1] + a[1] * c[0]], div = (a, c) => { const d = c[0] * c[0] + c[1] * c[1]; return [(a[0] * c[0] + a[1] * c[1]) / d, (a[1] * c[0] - a[0] * c[1]) / d]; };
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i; r < n; r++) if (Math.hypot(...A[r][i]) > Math.hypot(...A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const f = div(A[r][i], A[i][i]); if (!f[0] && !f[1]) continue; for (let c = i; c < n; c++) { const t = mul(f, A[i][c]); A[r][c][0] -= t[0]; A[r][c][1] -= t[1]; } const t = mul(f, b[i]); b[r][0] -= t[0]; b[r][1] -= t[1]; }
  }
  const x = []; for (let i = n - 1; i >= 0; i--) { let s = b[i].slice(); for (let c = i + 1; c < n; c++) { const t = mul(A[i][c], x[c]); s[0] -= t[0]; s[1] -= t[1]; } x[i] = div(s, A[i][i]); }
  return x;
}
function net(p, f) {                                  // returns nodal matrix, noise sources {S, a, b} (current from node b into node a), outputs
  const w = P2 * f, wT = P2 * p.fT, N = p.topology === 'shunt' ? 0 : p.N, n = p.topology === 'shunt' ? 3 : 2 + 2 * N + 2;
  const A = Array.from({ length: n }, () => Array.from({ length: n }, () => [0, 0])), S = [], add = (i, j, g, c) => { if (i >= 0 && j >= 0) { A[i][j][0] += g; A[i][j][1] += w * (c || 0); } };
  const Y = (a, b, g, c) => { add(a, a, g, c); add(b, b, g, c); add(a, b, -g, -(c || 0)); add(b, a, -g, -(c || 0)); };     // -1 is ground
  const gm = (out, plus, minus, g) => { add(out, plus, g); add(out, minus, -g); };                               // current g(v+ - v-) leaving node out
  const T4 = K4 * p.T, km = p.kgm, kr = p.kR; let outP, outN = -1;
  const follower = (i, o) => { const g = p.gmF * km; gm(o, o, i, g); Y(o, -1, g * p.eta + 1 / p.RLoad, p.CLoad); S.push({ S: T4 * p.gamma * g * 1.5, a: o, b: -1 }); };
  if (p.topology === 'shunt') {
    const G = p.gm * km, cg = p.gm / wT, R = p.RF * kr, g = p.gmF * km, gl = 1 / (p.RB * kr) + 1 / p.RLoad;
    Y(0, -1, 0, p.Cin + 0.75 * cg); if (p.cascode) Y(0, -1, 0, 0.5 * cg); else Y(0, 1, 0, 0.25 * cg);
    Y(0, 1, 1 / R, p.CF); gm(1, 0, -1, G); Y(1, -1, p.gm / p.A, p.Cw + p.gmF / wT * (1 + 0.25 * g / gl));
    S.push({ S: T4 / R, a: 0, b: 1 }, { S: T4 * p.gamma * G, a: 1, b: -1 }); outP = 2;
    gm(2, 1, -1, g); Y(2, -1, gl, p.CLoad); S.push({ S: T4 * p.gamma * g, a: 2, b: -1 }, { S: T4 / (p.RB * kr), a: 2, b: -1 });   // common-source buffer
  } else {
    const G = p.gm1 * km, I = p.gm1 / p.gmId1;
    Y(0, -1, 1 / p.roB, p.Cin + p.gm1 / wT); gm(1, -1, 0, G); gm(0, 0, -1, G); Y(0, 1, p.gm1 / p.A1, 0); Y(1, -1, 1 / (p.RL * kr), p.CD + p.gmS / wT);
    S.push({ S: T4 * p.gamma * I * p.gmIdB * km, a: 0, b: -1 }, { S: T4 * p.gamma * G, a: 0, b: 1 }, { S: T4 / (p.RL * kr), a: 1, b: -1 });
    let ip = 1, im = -1; const g = p.gmS * km, R = p.RS * kr;       // im = -1: the reference side is a quiet voltage
    for (let k = 0; k < N; k++) {
      const a = 2 + 2 * k, b = a + 1;                               // ideal tail: each side carries +-g/2 of the difference
      gm(a, ip, im, g / 2); gm(b, im, ip, g / 2);
      for (const o of [a, b]) Y(o, -1, 1 / R, p.CS + p.gmS / wT);
      const Sd = T4 * p.gamma * g; S.push({ S: Sd, dev: [a, b] }, { S: Sd, dev: [b, a] }, { S: T4 / R, a, b: -1 }, { S: T4 / R, a: b, b: -1 });
      ip = a; im = b;
    }
    follower(ip, n - 2); follower(im, n - 1); outP = n - 2; outN = n - 1;
  }
  const inj = (arr) => { const b = Array.from({ length: n }, () => [0, 0]); arr.forEach(([i, v]) => { if (i >= 0) b[i][0] += v; }); const x = solve(A, b); return outN < 0 ? x[outP] : [x[outP][0] - x[outN][0], x[outP][1] - x[outN][1]]; };
  return { z: () => inj([[0, 1]]), inoise: () => S.reduce((s, q) => {
    // a pair device's channel noise flows into its own drain and through the common source: half returns via the other side
    const v = q.dev ? inj([[q.dev[0], 0.5], [q.dev[1], -0.5]]) : inj([[q.a, 1], [q.b, -1]]); return s + q.S * (v[0] * v[0] + v[1] * v[1]); }, 0) };
}
const mag = z => Math.hypot(z[0], z[1]);
const cases = [];
for (const t of ['shunt', 'openloop']) for (const k in M.PRESETS[t]) cases.push([t + '/' + k, M.preset(t, k)]);

test('transfer function equals brute-force nodal analysis, all presets, 1 MHz to 10 GHz', () => {
  let worst = 0;
  for (const [n, p] of cases) { const r = M.response(p, { n: 25 }); for (let i = 0; i < 25; i++) { const z = mag(net(p, r.f[i]).z()); near(r.mag[i], z, 1e-8, n + ' at ' + r.f[i]); worst = Math.max(worst, Math.abs(r.mag[i] / z - 1)); } }
  return cases.length + ' presets, worst error ' + worst.toExponential(1);
});
test('reported -3 dB bandwidth is where the nodal solution has fallen by 3 dB', () => {
  for (const [n, p] of cases) { const a = M.analyze(p); near(mag(net(p, a.bw).z()) / mag(net(p, 1).z()), Math.SQRT1_2, 1e-6, n); }
});
test('noise equals brute-force trapezoid over the nodal network', () => {
  const out = [];
  for (const [n, p] of [cases[0], cases[1], cases[3], ['openloop/target', M.preset('openloop', 'target')]]) {
    let s = 0, last = 0, fl = 0; const z0 = mag(net(p, 1).z()), m = 700;
    for (let i = 0; i <= m; i++) { const f = 1e4 * Math.pow(1e8, i / m), v = net(p, f).inoise(); if (i) s += (f - fl) * (v + last) / 2; else s = v * f; last = v; fl = f; }
    const a = M.analyze(p); near(a.noise.inRms, Math.sqrt(s) / z0, 3e-3, n); out.push((a.noise.inRms * 1e9).toFixed(1));
  }
  return out.join(', ') + ' nA rms';
});
test('contributors add in power to the total, and the spot noise rises with frequency through C_in', () => {
  for (const [n, p] of cases) { const a = M.analyze(p); near(Object.values(a.noise.by).reduce((x, y) => x + y * y, 0), a.noise.inRms ** 2, 1e-9, n); }
  const r = M.response(M.preset('shunt', 'target'), { f0: 1e6, f1: 1e9, n: 3 });
  ok(r.inDensity[2] > 3 * r.inDensity[0], 'no rise'); return (r.inDensity[0] * 1e12).toFixed(2) + ' to ' + (r.inDensity[2] * 1e12).toFixed(2) + ' pA/rtHz at 1 GHz';
});
test('amplifier noise density follows 4kT gamma/gm (w C)^2 once w C dominates', () => {
  const p = M.params({ topology: 'shunt', cascode: 1, RF: 5e8, gmF: 5e-3, T: 300 }), r = M.response(p, { f0: 2e8, f1: 2e8, n: 1 }), c = M.analyze(p).core;
  near(r.inDensity[0], Math.sqrt(K4 * 300 / p.gm) * P2 * 2e8 * c.Ci, 0.05, 'density');
});
test('cascade shrinkage: f sqrt(2^(1/N) - 1), against the full model with everything else fast', () => {
  near(M.cascadeFactor(1), 1, 1e-12, 'N=1'); near(M.cascadeFactor(6), 0.34994, 1e-4, 'N=6');
  for (const N of [1, 2, 4, 6, 9]) { const a = M.analyze({ topology: 'openloop', N, Cin: 1e-19, fT: 1e15, CD: 1e-19, CLoad: 1e-19 }); near(a.bw, M.cascadeBW(a.pairs.fStage, N), 2e-3, 'N=' + N); }
});
test('gain split over stages: bandwidth has a best stage count near 2 ln(gain)', () => {
  const t = M.cascadeTrade(24, 10e9), b = t.reduce((x, y) => (y.bw > x.bw ? y : x)); ok(Math.abs(b.N - 2 * Math.log(24)) <= 1.5, 'best N = ' + b.N); return 'gain 24: best N = ' + b.N;
});
test('shunt feedback approaches the textbook limits (R_F A/(1+A), R_F/(1+A), Q, peaking)', () => {
  const p = { topology: 'shunt', cascode: 1, fT: 1e15, gm: 50e-3, A: 20, Cw: 3e-12, RF: 100e3, gmF: 1e-1, CLoad: 1e-18 }, a = M.analyze(p), t = a.core.textbook;
  near(a.front.z, t.z, 5e-3, 'gain'); near(a.rin, t.rin, 5e-3, 'rin');
  const ti = 1e5 * 1e-13, ta = 1 / (P2 * a.core.fA), Q = Math.sqrt(21 * ti * ta) / (ti + ta);
  near(a.front.Q, Q, 0.01, 'Q'); near(a.front.f0, t.f0, 0.01, 'f0'); ok(Q > 0.8, 'case not peaking'); near(a.front.peakingDb, a.peakingDb, 0.02, 'peaking');
  return 'Q ' + a.front.Q.toFixed(2) + ', peak ' + a.peakingDb.toFixed(2) + ' dB';
});
test('trends: C_F lowers Q; a slower amplifier raises it; larger R_F lowers bandwidth and R_F noise', () => {
  const P = M.preset('shunt', 'peaking'), q = o => M.analyze(Object.assign({}, P, o)); let last = 9;
  for (const CF of [0, 1e-15, 3e-15, 6e-15]) { const v = q({ CF }).front.Q; ok(v < last, 'CF'); last = v; }
  ok(q({}).front.Q > q({ Cw: 8e-15 }).front.Q, 'amplifier pole'); const lo = q({ RF: 80e3 }), hi = q({ RF: 250e3 });
  ok(lo.bw > hi.bw && lo.noise.by.RF > hi.noise.by.RF, 'R_F'); ok(q({ CF: 5e-15 }).core.pm > q({}).core.pm + 10, 'phase margin');
});
test('poles satisfy the characteristic polynomial and match f0, Q', () => {
  for (const [n, p] of cases) { const a = M.analyze(p), [x, y] = a.front.poles, w2 = x.re * y.re - x.im * y.im; near(w2, (P2 * a.front.f0) ** 2, 1e-9, n); near(-(x.re + y.re), P2 * a.front.f0 / a.front.Q, 1e-9, n); ok(x.re < 0 && y.re < 0, 'unstable'); }
});
test('common-gate input resistance is about 1/gm, raised by the load through ro', () => {
  const p = M.preset('openloop', 'target'), a = M.analyze(p), g0 = p.gm1 / p.A1, r = (1 + p.RL * g0) / (p.gm1 + g0); near(a.rin, 1 / (1 / r + 1 / p.roB), 1e-9, 'rin');
  return (1 / p.gm1).toFixed(0) + ' ohm ideal, ' + a.rin.toFixed(0) + ' ohm in the model';
});
test('sensitivity: open loop moves as gm^N R^(N+1), shunt feedback as R_F times one buffer gain', () => {
  const o = M.analyze('openloop').sensitivity, s = M.analyze('shunt').sensitivity;
  near(o.gm, 6, 0.02, 'gm'); near(o.R, 7, 0.02, 'R'); near(s.gm, 1.05, 0.02, 'shunt gm'); near(s.R, 1.98, 0.02, 'shunt R');
  return '+10 % on gm and R: ' + (100 * o.high10).toFixed(0) + ' % against ' + (100 * s.high10).toFixed(0) + ' %';
});
test('step response: single pole gives 0.35/BW, final value is the dc gain', () => {
  const p = { topology: 'openloop', N: 1, CD: 1e-19, CLoad: 1e-19, Cin: 1e-19, fT: 1e15, CS: 1e-13 }, a = M.analyze(p), s = M.stepResponse(p, { tEnd: 12 / (P2 * a.bw), n: 4000 });
  near(s.riseTime * a.bw, Math.log(9) / P2, 2e-3, 'tr x BW'); near(s.nodes.vout[4000], a.z, 1e-4, 'dc'); return 'tr x BW = ' + (s.riseTime * a.bw).toFixed(4);
});
test('step response of every preset: rise time 0.33 to 0.40 / BW (exact two-pole form when Q > 1), overshoot matches Q', () => {
  const o = []; for (const [n, p] of cases) { const a = M.analyze(p), s = M.stepResponse(p); const k = s.riseTime * a.bw; 
    // The 0.35 rule is for one pole or a flat response. A peaking front end is held to the exact two-pole step response instead.
    if (a.front.Q > 1) { const z = 1 / (2 * a.front.Q), w = P2 * a.front.f0, wd = w * Math.sqrt(1 - z * z), y = t => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t));
      const x = l => { let t = 0; while (y(t) < l) t += 1e-13; return t; }; near(s.riseTime, x(0.9) - x(0.1), 0.01, n); } else ok(k > 0.33 && k < 0.40, n + ' ' + k);
    o.push(k.toFixed(2)); }
  const p = M.preset('shunt', 'peaking'), Q = M.analyze(p).front.Q, z = 1 / (2 * Q); near(M.stepResponse(p).overshoot, Math.exp(-Math.PI * z / Math.sqrt(1 - z * z)), 0.05, 'overshoot'); return o.join(' ');
});
test('running noise has the rms the integral predicts, at the output and referred to the input', () => {
  const o = [];
  for (const [n, p] of cases) { const s = new M.Sim(p, { pattern: [1], limit: false, histBits: 8, seed: 3 }); s.step(8); let v = 0, m = 0; for (let k = 0; k < 6000; k++) { s.step(1); for (const d of [0, 0.5]) { const e = s.at('vout', s.t - d) - s.at('vout', s.t - d, true); v += e * e; m++; } }
    const a = M.analyze(p), r = Math.sqrt(v / m) / a.noise.outRms; ok(Math.abs(r - 1) < 0.05, n + ' ratio ' + r); o.push(r.toFixed(2)); }
  return 'sim/integral ' + o.join(' ');
});
test('deterministic: same seed same waveform, independent of how time is cut; other seed differs', () => {
  const a = new M.Sim('openloop', { seed: 5 }), b = new M.Sim('openloop', { seed: 5 }), c = new M.Sim('openloop', { seed: 6 });
  a.step(20); c.step(20); for (let i = 0; i < 1280; i++) b.step(1 / 64);
  let d = 0; for (let t = 1; t < 19; t += 0.13) { ok(a.at('vout', t) === b.at('vout', t), 'differs at ' + t); d += Math.abs(a.at('vout', t) - c.at('vout', t)); } ok(d > 0, 'seed ignored');
});
test('a "1" is up at the output and dips the input node, in both; all nodes readable', () => {
  for (const t of ['shunt', 'openloop']) { const s = new M.Sim(t, { pattern: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1] }); s.step(29.9); const v = n => s.at(n, 29.8, true) - s.at(n, 24.8, true);
    ok(v('vout') > 0.25 && v('vin') < 0 && v('iin') > 0, t); for (const n of s.names) ok(Number.isFinite(v(n)) && v(n) !== 0, n); if (t === 'openloop') ok(v('vcg') < 0 && v('s1') > 0, 'signs'); }
  ok(new M.Sim('shunt').step(40).eye('vout', 20, 0.5).length === 20, 'eye');
});
test('design targets: open loop, shunt with a gain-of-2 buffer, and cascoded shunt meet all four; all gain in R_F misses bandwidth and says why', () => {
  for (const [t, n] of [['openloop', 'target'], ['shunt', 'target'], ['shunt', 'cascode']]) { const m = M.meets(M.analyze(M.preset(t, n))); ok(m.ok, t + n + m.misses); }
  const pr = M.meets(M.analyze(M.preset('shunt', 'single'))); ok(!pr.ok && pr.misses.length === 1 && !pr.met.bw, 'plain preset ' + pr.misses);
  ok(M.design('openloop').ok, 'open design'); ok(M.design('shunt', { cascode: 1 }).ok, 'cascode design');
  ok(M.design('shunt').ok, 'shunt with gain-of-2 buffer'); const d = M.design('shunt', { RB: 670 }); ok(!d.ok && !d.met.bw && d.met.z && d.met.noise && d.met.power && d.reason, 'plain design');
  const e = M.design('shunt', { RB: 670, z: d.zAtTargetBw * 0.99 }); ok(e.met.bw, 'zAtTargetBw is not reachable'); near(d.analysis.bw, 264e6, 0.02, 'bw');
  return d.misses[0] + ' It could give ' + (d.zAtTargetBw / 1e3).toFixed(0) + ' kohm at 300 MHz';
});
test('random sweep over the ranges: finite, positive, stable, no NaN in the running signal', () => {
  for (let i = 0; i < 400; i++) {
    const t = i % 2 ? 'shunt' : 'openloop', p = { topology: t }; for (const k in M.RANGES) { const [a, b] = M.RANGES[k]; if (k in M.DEFAULTS[t]) p[k] = a + (b - a) * rnd(); } if (t === 'shunt') p.cascode = Math.round(p.cascode);
    const a = M.analyze(p); for (const v of [a.z, a.bw, a.rin, a.rout, a.noise.inRms, a.power, a.front.Q, a.riseTime]) ok(v > 0 && Number.isFinite(v), JSON.stringify(p));
    for (const r of a.stages) ok([r.gain, r.pole, r.z, r.bw, r.noise].every(v => v > 0 && Number.isFinite(v)), 'stage'); ok(a.front.poles.every(q => q.re < 0), 'pole');
    const s = new M.Sim(p, { histBits: 4 }); s.step(3); for (const n of s.names) ok(Number.isFinite(s.at(n, 2.9)), n);
  }
  let threw = 0; try { M.analyze({ RF: NaN }); } catch (e) { threw = 1; } ok(threw, 'NaN accepted');
});
test('cheap: analyze and one bit of simulation', () => {
  let t = process.hrtime.bigint(); for (let i = 0; i < 100; i++) M.analyze('openloop'); const a = Number(process.hrtime.bigint() - t) / 1e8;
  const s = new M.Sim('openloop'); t = process.hrtime.bigint(); s.step(60); for (let i = 0; i < 9; i++) s.step(60); const b = Number(process.hrtime.bigint() - t) / 6e8;
  ok(a < 20 && b < 2, a + ' ' + b); return a.toFixed(2) + ' ms per analyze, ' + b.toFixed(3) + ' ms per bit';
});
console.log((count - fails) + '/' + count + ' passed'); process.exit(fails ? 1 : 0);
