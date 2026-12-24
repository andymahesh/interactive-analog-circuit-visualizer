/* pll/sim.test.js: checks for pll/sim.js. Run:  node pll/sim.test.js   (plain node, no packages, a few seconds).
   Each test states its tolerance. Exit code 1 if anything fails. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const PLLSim = require('./sim.js');

let passed = 0, failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { const note = fn(); passed++; console.log('ok    ' + name + '  [' + (Date.now() - t0) + ' ms]' + (note ? '\n        ' + note : '')); }
  catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + (e && e.message)); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }
function near(got, want, tol, msg) { if (!(Math.abs(got - want) <= tol)) throw new Error(msg + ': got ' + got + ', want ' + want + ' +/- ' + tol); }
const f4 = x => (+x).toFixed(4);

// Seeded random numbers, so the sweeps are the same on every run.
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* Run a fresh acquisition and measure it from the per-cycle history.
   overshoot = how far the cycle-averaged frequency passes the target, as a fraction of the starting error.
   crossings = how many times the frequency error changes sign (ringing). */
function acquire(params, offset, cycles, prep) {
  const s = new PLLSim(params, { cycleLen: Math.max(1024, cycles + 8) }); if (prep) prep(s);
  s.reset({ offset });
  const target = s.p.N * s.p.fref, step0 = target * offset;
  let overshoot = 0, crossings = 0, prev = 0;
  for (let i = 0; i < cycles; i++) {
    s.step(1);
    const d = (s.state.freqAvg - target) / step0;          // starts at 1, ends at 0, negative = overshoot
    if (-d > overshoot) overshoot = -d;
    if (i > 0 && Math.abs(d) > 0.004 && Math.abs(prev) > 0.004 && (d > 0) !== (prev > 0)) crossings++;
    if (Math.abs(d) > 0.004) prev = d;
  }
  return { s, tLock: s.tLock, overshoot, crossings, slips: s.slipCount, locked: s.locked };
}
const names = (s, from) => s.events(from).map(e => e.name);

// ------------------------------------------------------------------------------------------------------------------

test('loads as module.exports, as a global, and in a bare context with no DOM', () => {
  ok(typeof PLLSim === 'function' && globalThis.PLLSim === PLLSim, 'global PLLSim missing');
  const box = {};                                            // a context with no window, document, module or require
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'sim.js'), 'utf8'), box);
  ok(typeof box.PLLSim === 'function', 'no global in a bare context');
  const s = new box.PLLSim(); s.step(100);
  ok(s.state.locked === true, 'did not run in a bare context');
});

test('locks from below and from above (15 % frequency error) in a few tens of cycles with slight overshoot', () => {
  const out = [];
  for (const off of [-0.15, 0.15]) {
    const r = acquire(null, off, 200), st = r.s.state;
    ok(r.locked, 'not locked from ' + off);
    ok(r.tLock > 20 && r.tLock < 60, 'lock time ' + r.tLock + ' is not "a few tens" of reference cycles');
    ok(r.overshoot > 0.08 && r.overshoot < 0.30, 'overshoot ' + r.overshoot + ' is not slight and visible');
    ok(r.slips === 0, 'unexpected cycle slips');
    near(st.freqAvg, 8, 1e-6, 'final frequency'); near(st.err, 0, 1e-6, 'final phase error');
    near(st.vctrl, 0.5, 1e-6, 'final control voltage'); near(st.v1, 0.5, 1e-6, 'final C1 voltage');
    ok(names(r.s).filter(n => n === 'LOCK').length === 1 && !names(r.s).includes('UNLOCK'), 'lock indicator chattered');
    out.push((off < 0 ? 'below' : 'above') + ': lock at ' + r.tLock.toFixed(1) + ' cycles, overshoot ' + (100 * r.overshoot).toFixed(1) + ' % of the step');
  }
  return out.join('; ');
});

test('final frequency equals N*fref for several N, and the divider counts real VCO edges', () => {
  const tried = [];
  // (a) the default VCO, every ratio inside its tuning range
  const an = PLLSim.analyze();
  for (let N = an.Nmin; N <= an.Nmax; N += 2) {
    const s = new PLLSim({ N }); s.preset(); s.reset({ offset: N === an.Nmin ? 0.1 : -0.1 }); s.step(260);
    ok(s.locked, 'N=' + N + ' not locked'); near(s.state.freqAvg, N, 1e-6 * N, 'N=' + N + ' frequency'); tried.push(N);
  }
  // (b) other VCOs, scaled so Kvco/N (the loop gain) stays the same; up to the 160 the page mentions
  for (const N of [1, 2, 5, 16, 33, 64, 160]) {
    const s = new PLLSim({ N, f0: N, Kvco: 1.25 * N }); s.reset({ offset: -0.1 }); s.step(200);
    ok(s.locked, 'N=' + N + ' not locked');
    const p0 = s.state.vcoPhase, t0 = s.t; s.step(50);
    near((s.state.vcoPhase - p0) / (s.t - t0), N, 1e-7 * N, 'N=' + N + ' edges per reference period');   // counted, not read from Vctrl
    let run = 0, bad = 0, divs = 0;                           // VCO edges between two divided edges must be exactly N
    s.eachEvent(0, kind => { if (kind === PLLSim.EV.VCO) run++; else if (kind === PLLSim.EV.DIV) { if (divs++ > 0 && run !== N) bad++; run = 0; } });
    ok(divs > 3 && bad === 0, 'N=' + N + ': divider did not count N VCO edges per output edge');
    tried.push(N);
  }
  return 'N = ' + tried.join(', ') + ' (tolerance 1e-6 relative)';
});

test('changing N while running relocks to the new frequency; a ratio out of range sits on the rail', () => {
  const s = new PLLSim(); s.step(80); ok(s.locked, 'no first lock');
  const log = [];
  for (const N of [10, 12, 6, 4, 8]) {
    const seq = s.ev.n, t0 = s.t; s.setN(N);
    ok(s.state.Ntarget === N, 'target not taken');
    s.step(1.5); ok(s.state.N === N, 'new N not loaded within two divider cycles');
    const ld = s.events(seq).find(e => e.name === 'NSET'), dv = s.events(seq).find(e => e.name === 'DIV');
    ok(ld && dv && ld.t === dv.t, 'N must load exactly when the counter wraps');
    s.step(400);
    ok(s.locked, 'N=' + N + ' did not relock'); near(s.state.freqAvg, N, 1e-6 * N, 'N=' + N + ' frequency');
    ok(s.tUnlock > t0 && s.tLock > s.tUnlock, 'lock indicator should have dropped during the change and come back');
    log.push(N + ' after ' + (s.tLock - t0).toFixed(0) + ' cycles');
  }
  s.setN(20); s.step(300);                                   // the VCO tops out at 13
  ok(!s.locked && s.state.rail === 1, 'should sit on the top rail, unlocked'); near(s.state.vctrl, s.p.Vmax, 1e-9, 'Vctrl on the top rail');
  near(s.state.freqAvg, PLLSim.analyze().fmax, 1e-9, 'frequency on the rail');
  s.setN(1); s.step(300);                                    // and bottoms out at 3
  ok(!s.locked && s.state.rail === -1, 'should sit on the bottom rail, unlocked'); near(s.state.vctrl, s.p.Vmin, 1e-9, 'Vctrl on the bottom rail');
  for (let k = Math.max(0, s.hist.n - s.hist.len); k < s.hist.n; k++) { const v = s.hist.vctrl[k % s.hist.len]; ok(v >= s.p.Vmin && v <= s.p.Vmax, 'Vctrl left the rails in the history'); }
  s.setN(8); s.step(400); ok(s.locked, 'did not recover from the rail'); near(s.state.freqAvg, 8, 1e-6, 'recovered frequency');
  return 'relock: ' + log.join(', ');
});

test('a broken loop drifts and never locks (feedback cut; pump disconnected), and closing it restores lock', () => {
  // (a) divider output never reaches the PFD: it only ever sees the reference, so UP stays high and Vctrl runs to the top rail
  let s = new PLLSim({ loop: 'cut' }); s.step(300);
  ok(!names(s).includes('LOCK') && !s.locked, 'cut loop must never lock');
  ok(s.state.up === 1 && s.state.dn === 0 && s.state.rail === 1 && s.state.vctrl === 1, 'cut loop should pin UP and the top rail');
  near(s.state.freqAvg, 13, 1e-9, 'cut loop frequency'); ok(Math.abs(s.state.freqAvg - 8) > 1, 'cut loop is at the wrong frequency');
  ok(s.slipCount >= 295, 'every further reference edge is a lost edge');
  // (b) pump disconnected from the start: nothing corrects the 15 % error, the phase just keeps sliding
  s = new PLLSim({ loop: 'hold' }); s.step(300);
  ok(!names(s).includes('LOCK'), 'open loop must never lock');
  near(s.state.freqAvg, 6.8, 1e-9, 'open loop keeps its starting frequency');
  near(s.slipCount, 0.15 * 300, 2, 'one cycle slip per 1/0.15 reference cycles');
  // (c) lock first, then disconnect the pump with a little leakage: the frequency drifts away and lock is lost for good
  s = new PLLSim(); s.step(100); ok(s.locked, 'no lock before the break');
  s.set({ loop: 'hold', leak: 0.01 });
  let last = s.state.freqAvg, monotonic = true, seq = s.ev.n;
  for (let i = 0; i < 300; i++) { s.step(1); if (i > 1 && s.state.freqAvg > last + 1e-12) monotonic = false; last = s.state.freqAvg; }
  ok(monotonic && s.state.freqAvg < 7.5, 'frequency should drift steadily down, got ' + s.state.freqAvg);
  ok(!s.locked && names(s, seq).includes('UNLOCK') && !names(s, seq).includes('LOCK'), 'lock should be lost and stay lost');
  const drift = 8 - s.state.freqAvg;
  // (d) reconnect
  s.set({ loop: 'closed', leak: 0 }); s.step(300);
  ok(s.locked, 'closing the loop did not restore lock'); near(s.state.freqAvg, 8, 1e-6, 'restored frequency');
  return 'cut: pinned at 13 (wanted 8). open with leak 0.01: drifted ' + drift.toFixed(2) + ' in 300 cycles';
});

test('charge-pump mismatch produces a static phase offset of the predicted sign and size, and ripple', () => {
  const out = [], tR = PLLSim.DEFAULTS.tReset;
  for (const m of [-0.4, -0.1, 0.1, 0.3]) {
    const s = new PLLSim({ mismatch: m }); s.step(500);
    // charge balance by hand: the stronger side is on for tReset, the weaker side for tReset plus the offset
    const want = m > 0 ? -tR * m / (1 - m / 2) : -tR * m / (1 + m / 2);
    ok(s.locked, 'm=' + m + ' not locked');
    near(s.state.errMeas, want, 1e-7, 'm=' + m + ' static offset'); near(s.analyze().offset, want, 1e-12, 'analyze().offset');
    ok(Math.sign(s.state.errMeas) === -Math.sign(m), 'sign: a stronger UP current must make the divider edge come first');
    near(s.state.freqAvg, 8, 1e-7, 'still exactly on frequency');
    let lo = Infinity, hi = -Infinity; for (let k = s.hist.n - 64; k < s.hist.n; k++) { const v = s.hist.vctrl[k % s.hist.len]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    ok(hi - lo > 1e-4, 'mismatch should leave ripple on Vctrl');
    out.push('m=' + m + ': ' + s.state.errMeas.toFixed(5) + ' cycles, ripple ' + ((hi - lo) * 1000).toFixed(2) + ' mV');
  }
  const z = new PLLSim(); z.step(500); let lo = Infinity, hi = -Infinity; for (let k = z.hist.n - 64; k < z.hist.n; k++) { const v = z.hist.vctrl[k % z.hist.len]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  ok(hi - lo < 1e-6 && Math.abs(z.state.errMeas) < 1e-7, 'a matched, leak-free pump should have no offset and no ripple');
  return out.join('; ');
});

test('leakage produces a static phase offset (leak / pump current), alone and together with mismatch', () => {
  const out = [];
  for (const [leak, m] of [[0.01, 0], [0.05, 0], [-0.03, 0], [0.05, 0.3], [-0.02, -0.2]]) {
    const s = new PLLSim({ leak, mismatch: m }); s.step(600);
    const Iup = 1 + m / 2, Idn = 1 - m / 2, x = leak - (Iup - Idn) * s.p.tReset, want = x >= 0 ? x / Iup : x / Idn;
    ok(s.locked, 'not locked'); near(s.state.errMeas, want, 1e-7, 'leak=' + leak + ' m=' + m + ' offset');
    near(s.analyze().offset, want, 1e-12, 'analyze().offset'); near(s.state.freqAvg, 8, 1e-7, 'frequency');
    if (m === 0) ok(Math.sign(s.state.errMeas) === Math.sign(leak), 'sign: charge leaking out must make the reference edge come first');
    out.push('leak=' + leak + (m ? ' m=' + m : '') + ': ' + s.state.errMeas.toFixed(5));
  }
  return out.join('; ') + ' cycles';
});

test('lock time and overshoot follow the small-signal prediction', () => {
  // Tolerances. Loop bandwidth <= fref/20: overshoot within 0.03 of the step, lock time within 5 % + 1 cycle.
  // At fref/10 the averaged model is weaker (the loop only acts once per reference cycle): 0.10, and 10 % + 1 cycle.
  let worstO = 0, worstT = 0; const rows = [];
  for (const speed of ['slow', 'medium', 'fast']) for (const damping of ['underdamped', 'wellDamped', 'overdamped']) for (const off of [-0.05, 0.05]) {
    const r = acquire(null, off, 420, s => s.preset({ speed, damping })), pr = PLLSim.predict(r.s.p, { offset: off });
    const tolO = speed === 'fast' ? 0.10 : 0.03, tolT = (speed === 'fast' ? 0.10 : 0.05) * pr.tLock + 1;
    ok(r.locked && r.slips === 0, speed + '/' + damping + ' did not lock cleanly');
    near(r.overshoot, pr.overshoot, tolO, speed + '/' + damping + ' ' + off + ' overshoot'); near(r.tLock, pr.tLock, tolT, speed + '/' + damping + ' ' + off + ' lock time');
    if (speed !== 'fast') { worstO = Math.max(worstO, Math.abs(r.overshoot - pr.overshoot)); worstT = Math.max(worstT, Math.abs(r.tLock - pr.tLock) / pr.tLock); }
    if (off < 0) rows.push(speed + '/' + damping + ' ' + r.tLock.toFixed(0) + ' vs ' + pr.tLock.toFixed(0) + ', ' + r.overshoot.toFixed(2) + ' vs ' + pr.overshoot.toFixed(2));
  }
  const d = acquire(null, -0.15, 200), pd = PLLSim.predict(null, { offset: -0.15 });      // the default 15 % start
  near(d.overshoot, pd.overshoot, 0.03, 'default overshoot'); near(d.tLock, pd.tLock, 0.05 * pd.tLock + 1, 'default lock time');
  // ringing period of the underdamped loop against 2*pi / (wn * sqrt(1 - zeta^2)), within 12 % (C2 shifts it a little)
  const u = acquire(null, -0.05, 300, s => s.preset({ damping: 'underdamped' })), an = u.s.analyze(), c = u.s.cyc, zc = [];
  for (let k = 1; k < c.n; k++) { const a = c.freq[k - 1] - 8, b = c.freq[k] - 8; if (a * b < 0 && Math.abs(a - b) > 1e-4) zc.push(c.t[k - 1] + (c.t[k] - c.t[k - 1]) * a / (a - b)); }
  const period = 2 * (zc[2] - zc[1]), want = 2 * Math.PI / (an.wn * Math.sqrt(1 - an.zeta * an.zeta));
  near(period, want, 0.12 * want, 'ringing period');
  return 'sim vs linear model (lock time, overshoot): ' + rows.join(' | ') + '. Worst at <= fref/20: overshoot ' + worstO.toFixed(3) + ', lock time ' + (100 * worstT).toFixed(1) + ' %. Ringing period ' + period.toFixed(1) + ' vs ' + want.toFixed(1);
});

test('each preset behaves as its name says', () => {
  const lockT = {}, res = {};
  for (const speed of ['slow', 'medium', 'fast']) {
    const r = acquire(null, -0.15, 300, s => s.preset({ speed })); ok(r.locked, speed + ' not locked'); lockT[speed] = r.tLock;
    near(r.s.analyze().bw, PLLSim.PRESETS.speed[speed].bw, 1e-9, speed + ' bandwidth'); near(r.s.analyze().zeta, 1, 1e-9, 'damping kept');
  }
  ok(lockT.slow > 1.4 * lockT.medium && lockT.medium > 1.4 * lockT.fast, 'slow / medium / fast lock times are not well separated: ' + JSON.stringify(lockT));
  for (const damping of ['underdamped', 'wellDamped', 'overdamped']) {
    const r = acquire(null, -0.15, 400, s => s.preset({ damping })); ok(r.locked, damping + ' not locked'); res[damping] = r;
    near(r.s.analyze().zeta, PLLSim.PRESETS.damping[damping].zeta, 1e-9, damping + ' zeta'); near(r.s.analyze().bw, 0.05, 1e-9, 'bandwidth kept');
  }
  const u = res.underdamped, w = res.wellDamped, o = res.overdamped;
  ok(u.overshoot > 0.4 && u.crossings >= 3 && u.s.analyze().pm < 40, 'underdamped should ring: ' + u.overshoot + ', ' + u.crossings);
  ok(w.overshoot > 0.08 && w.overshoot < 0.25 && w.crossings <= 1 && w.s.analyze().pm > 55 && w.s.analyze().pm < 70, 'well damped: ' + w.overshoot + ', ' + w.crossings);
  ok(o.overshoot < 0.1 && o.tLock > 1.5 * w.tLock, 'overdamped should barely overshoot and be sluggish');
  const a = new PLLSim(); a.preset({ speed: 'fast', damping: 'well damped' }); ok(a.speed === 'fast' && a.damping === 'wellDamped', 'spaced preset name');
  return 'lock time slow/medium/fast = ' + [lockT.slow, lockT.medium, lockT.fast].map(x => x.toFixed(0)).join('/') + ' cycles. overshoot, sign changes, phase margin: underdamped ' +
    u.overshoot.toFixed(2) + ', ' + u.crossings + ', ' + u.s.analyze().pm.toFixed(0) + ' deg; well damped ' + w.overshoot.toFixed(2) + ', ' + w.crossings + ', ' + w.s.analyze().pm.toFixed(0) + ' deg; overdamped ' + o.overshoot.toFixed(2) + ', ' + o.crossings + ', ' + o.s.analyze().pm.toFixed(0) + ' deg';
});

test('results do not depend on the step size', () => {
  const run = (dt, steps) => { const s = new PLLSim(); for (let i = 0; i < steps; i++) s.step(typeof dt === 'function' ? dt() : dt); return s; };
  const ref = run(1, 80), r = rng(7);
  let worst = 0; const dts = [0.5, 0.25, 0.125, 1 / 64, 1 / 256, 0.1, 0.037, 0.001];
  for (const dt of dts) { const s = run(dt, Math.ceil(80 / dt)); worst = Math.max(worst, Math.abs(s.tLock - ref.tLock) / ref.tLock); }
  const s2 = run(() => 0.002 + 0.3 * r(), 700); worst = Math.max(worst, Math.abs(s2.tLock - ref.tLock) / ref.tLock);
  ok(worst < 0.02, 'lock time moved by ' + worst + ' when the step changed (the brief allows 2 %)');
  ok(worst < 1e-12, 'lock time should be identical, moved by ' + worst);
  // the whole event log, not just the lock time: step 1 against step 1/128, bit for bit
  const a = run(1, 60), b = run(1 / 128, 60 * 128); ok(a.ev.n === b.ev.n, 'different number of events');
  for (let i = 0; i < a.ev.n; i++) ok(a.ev.t[i] === b.ev.t[i] && a.ev.kind[i] === b.ev.kind[i] && a.ev.val[i] === b.ev.val[i], 'event ' + i + ' differs');
  for (const k of PLLSim.HIST) for (let i = 0; i < a.hist.n; i++) ok(a.hist[k][i] === b.hist[k][i], 'history ' + k + '[' + i + '] differs');
  for (const k of ['vctrl', 'v1', 'vcoPhase', 'err', 'freq']) ok(a.state[k] === b.state[k], 'state.' + k + ' differs at t = 60');
  return 'lock time identical for steps 1, 1/2, 1/4, 1/8, 1/64, 1/256, 0.1, 0.037, 0.001 and random; ' + a.ev.n + ' events and all history samples bit-identical for step 1 vs 1/128';
});

test('determinism: same calls, same answer; no hidden randomness or clock', () => {
  const script = s => { s.step(12.3); s.kick('freq', 0.07); s.step(30); s.setN(10); s.step(55.5); s.set({ mismatch: 0.2, leak: 0.01, wander: 0.01 }); s.step(40); s.kick('phase', -0.2); s.setLoop('hold'); s.step(20); s.setLoop('closed'); s.step(80); return s; };
  const a = script(new PLLSim());
  const rand = Math.random, now = Date.now; Math.random = () => { throw new Error('Math.random used'); }; Date.now = () => { throw new Error('Date.now used'); };
  let b; try { b = script(new PLLSim()); } finally { Math.random = rand; Date.now = now; }
  ok(JSON.stringify(a.state) === JSON.stringify(b.state), 'state differs between two identical runs');
  ok(a.ev.n === b.ev.n, 'event count differs'); for (let i = 0; i < a.ev.len; i++) ok(a.ev.t[i] === b.ev.t[i] && a.ev.kind[i] === b.ev.kind[i], 'event ' + i + ' differs');
  const c = new PLLSim(); c.step(77); c.reset(); script(c);                  // reset() must give a clean start too
  ok(JSON.stringify(c.state) === JSON.stringify(a.state), 'a reset simulator differs from a new one');
});

test('no NaN, no rail escape, time and phase never go backwards over a long random sweep', () => {
  const r = rng(12345), R = PLLSim.RANGES, lg = (a, b) => Math.exp(Math.log(a) + r() * (Math.log(b) - Math.log(a))), un = (a, b) => a + r() * (b - a);
  const loops = ['closed', 'cut', 'hold'];
  const params = wild => {
    if (wild) {                                              // anywhere inside the documented ranges, however silly
      const p = {}; for (const k in R) { const [a, b] = R[k]; p[k] = a > 0 && b / a > 50 ? lg(a, b) : un(a, b); }
      p.N = Math.round(lg(1, 64)); p.f0 = lg(1, 200); p.loop = loops[Math.floor(r() * 3)]; return p;
    }
    const N = Math.round(lg(1, 40));                         // plausible loops
    return { N, f0: N * un(0.7, 1.3), Kvco: N * lg(0.1, 5), Icp: lg(0.05, 5), R: lg(0.01, 5), C1: lg(0.5, 500), C2: lg(0.01, 50), tReset: un(0, 0.2), tOn: r() < 0.3 ? un(0, 0.2) : 0,
      mismatch: un(-0.5, 0.5), leak: r() < 0.5 ? un(-0.1, 0.1) : 0, wander: r() < 0.3 ? un(0, 0.1) : 0, wanderPeriod: lg(10, 1000), fref: r() < 0.2 ? un(0.5, 2) : 1, loop: r() < 0.8 ? 'closed' : loops[1 + Math.floor(r() * 2)] };
  };
  let runs = 0, steps = 0, events = 0;
  for (let k = 0; k < 400; k++) {
    const wild = k % 4 === 3, p = params(wild), s = new PLLSim(p), tag = 'run ' + k + ' ' + JSON.stringify(p) + ': ';
    let lastPh = -Infinity;
    for (let i = 0; i < 100; i++) {
      s.step(r() < 0.2 ? un(0.001, 0.1) : un(0.1, 4)); steps++;
      const st = s.state;
      for (const key in st) if (typeof st[key] === 'number' && !Number.isFinite(st[key])) throw new Error(tag + 'state.' + key + ' = ' + st[key]);
      ok(st.vctrl >= s.c.Vlo - 1e-9 && st.vctrl <= s.c.Vhi + 1e-9 && st.v1 >= s.c.Vlo - 1e-9 && st.v1 <= s.c.Vhi + 1e-9, tag + 'voltage outside the rails: ' + st.vctrl + ', ' + st.v1);
      ok(st.freq >= PLLSim.F_FLOOR - 1e-9, tag + 'VCO below its floor: ' + st.freq);
      ok(st.vcoPhase >= lastPh, tag + 'VCO phase went backwards'); lastPh = st.vcoPhase;
      const a = r();                                         // poke it
      if (a < 0.04) s.kick('freq', un(-0.3, 0.3)); else if (a < 0.08) s.kick('phase', un(-0.6, 0.6)); else if (a < 0.10) s.kick('volt', un(-0.5, 0.5));
      else if (a < 0.14) s.setN(Math.max(1, Math.round(p.N * un(0.5, 1.6)))); else if (a < 0.18) s.setLoop(loops[Math.floor(r() * 3)]);
      else if (a < 0.22) s.set(params(wild && r() < 0.5)); else if (a < 0.23) { s.reset({ offset: un(-0.4, 0.4), phase: un(-0.5, 0.5) }); lastPh = -Infinity; }
    }
    for (const ch of PLLSim.HIST) for (let i = 0; i < Math.min(s.hist.n, s.hist.len); i++) ok(Number.isFinite(s.hist[ch][i]), tag + 'history ' + ch + ' not finite');
    for (const ch of PLLSim.CYCLE) for (let i = 0; i < Math.min(s.cyc.n, s.cyc.len); i++) ok(Number.isFinite(s.cyc[ch][i]), tag + 'cycle history ' + ch + ' not finite');
    let pt = -Infinity; s.eachEvent(0, (kind, t, val) => { ok(Number.isFinite(t) && Number.isFinite(val) && t >= pt, tag + 'event times out of order'); pt = t; });
    for (const ch of ['vctrl', 'up', 'dn', 'ref', 'div', 'vco', 'err', 'icp', 'upDuty']) ok(Number.isFinite(s.at(ch, s.t - un(0, 80))), tag + 'at(' + ch + ') not finite');
    for (const v of Object.values(s.analyze())) ok(typeof v !== 'number' || !Number.isNaN(v) || p.Kvco === 0, tag + 'analyze() gave NaN');
    runs++; events += s.ev.n;
  }
  // garbage in: must be ignored or clamped, never poison the state
  const g = new PLLSim({ N: NaN, R: -5, C1: 0, C2: Infinity, Kvco: 'x', loop: 'sideways', tReset: 99 }); g.set({ Icp: undefined, leak: null, f0: -3 }); g.step(NaN); g.step(-1); g.step(50); g.kick('freq', NaN); g.setN(0); g.step(50);
  for (const key in g.state) ok(typeof g.state[key] !== 'number' || Number.isFinite(g.state[key]), 'garbage input poisoned state.' + key);
  return runs + ' random parameter sets (every 4th anywhere in the allowed ranges), ' + steps + ' steps with random kicks, N changes, loop breaks, parameter changes and resets';
});

test('randomly designed loops all lock on N*fref', () => {
  const r = rng(2024), un = (a, b) => a + r() * (b - a); let n = 0, slow = 0, slipped = 0;
  for (let k = 0; k < 80; k++) {
    const N = 1 + Math.floor(r() * 48), kv = un(0.8, 2), bw = 1 / un(12, 40), zeta = un(0.4, 2), off = un(-0.2, 0.2) || 0.1;
    const base = { N, f0: N * un(0.85, 1.15), Kvco: N * kv, Icp: un(0.3, 3) }, d = PLLSim.design(Object.assign({ bw, zeta }, base)), p = Object.assign(base, d);
    const s = new PLLSim(p); s.reset({ offset: off });
    const pr = PLLSim.predict(p, { offset: off }), an = PLLSim.analyze(p), budget = Math.ceil(3 * pr.tLock + 150);
    s.step(budget);
    ok(s.locked, 'did not lock in ' + budget + ' cycles: ' + JSON.stringify(p) + ' offset ' + off);
    s.step(9.5 * Math.max(2 * an.zeta / an.wn, 1 / (an.zeta * an.wn)));        // let the slowest closed-loop pole die away
    near(s.state.freqAvg, N, 1e-6 * N, 'frequency for ' + JSON.stringify(p)); near(s.state.err, 0, 1e-4, 'phase error for ' + JSON.stringify(p));
    if (s.slipCount) slipped++; if (s.tLock > 1.25 * pr.tLock + 2) slow++; n++;
  }
  return n + ' designs (N 1..48, bandwidth fref/40..fref/12, zeta 0.4..2, start error up to 20 %): all locked; ' + slipped + ' slipped cycles on the way, ' + slow + ' took over 1.25x the linear estimate';
});

test('PFD: UP and DN both high for the reset delay in lock; widths carry the phase error; three states', () => {
  const s = new PLLSim(); const tR = s.p.tReset;
  // while acquiring from below the reference is first: UP is wide, DN is exactly the reset delay
  s.step(6); let ev = s.events(), ups = ev.filter(e => e.name === 'UP_FALL'), dns = ev.filter(e => e.name === 'DN_FALL');
  ok(ups.length >= 4 && ups.length === dns.length, 'pulses missing');
  for (let i = 0; i < ups.length; i++) { near(dns[i].val, tR, 1e-12, 'DN width while the reference leads'); ok(ups[i].val > tR + 0.05, 'UP should be wide'); ok(ups[i].t === dns[i].t, 'both must fall together'); }
  // UP width = (divided edge - reference edge) + reset delay, from the edge events themselves
  const refs = ev.filter(e => e.name === 'REF'), divs = ev.filter(e => e.name === 'DIV');
  near(ups[2].val, divs[2].t - refs[2].t + tR, 1e-12, 'UP width against the edge times');
  // at('up') and at('dn') are exact: they switch at the event times
  const rise = ev.find(e => e.name === 'UP_RISE' && e.t > 2), fall = ev.find(e => e.name === 'UP_FALL' && e.t > rise.t);
  ok(s.at('up', rise.t - 1e-9) === 0 && s.at('up', rise.t + 1e-9) === 1 && s.at('up', fall.t - 1e-9) === 1 && s.at('up', fall.t + 1e-9) === 0, 'at(up) is not exact');
  ok(s.at('dn', fall.t - tR - 1e-9) === 0 && s.at('dn', fall.t - tR + 1e-9) === 1 && s.at('dn', fall.t + 1e-9) === 0, 'at(dn) is not exact');
  // the three states: never DN alone while the reference leads
  for (let t = 1; t < 6; t += 0.0031) ok(!(s.at('dn', t) === 1 && s.at('up', t) === 0), 'DN alone while the reference leads, at t=' + t);
  // in lock: both pulses equal the reset delay, every cycle, and they overlap completely
  s.step(200); const seq = s.ev.n; s.step(20); ev = s.events(seq);
  const lu = ev.filter(e => e.name === 'UP_FALL'), ld = ev.filter(e => e.name === 'DN_FALL');
  ok(lu.length >= 19, 'one comparison per cycle expected');
  for (let i = 0; i < lu.length; i++) { near(lu[i].val, tR, 1e-7, 'UP width in lock'); near(ld[i].val, tR, 1e-7, 'DN width in lock'); }
  // from above the roles swap
  const h = new PLLSim(); h.reset({ offset: 0.15 }); h.step(6); ev = h.events();
  for (const e of ev.filter(e => e.name === 'UP_FALL')) near(e.val, tR, 1e-12, 'UP width while the divider leads');
  ok(ev.filter(e => e.name === 'DN_FALL').every(e => e.val > tR + 0.03), 'DN should be wide from above');
  return 'reset delay ' + tR + ' of a reference period';
});

test('cycle slips are counted, and the phase error is the unwrapped phase difference minus the slips', () => {
  const s = new PLLSim(); s.reset({ offset: -0.45 });        // far off: the reference laps the divided clock several times
  let maxErr = 0, sawBig = false, slipEvents = 0, seq = 0;
  for (let i = 0; i < 4000; i++) { s.step(0.05); const st = s.state;
    maxErr = Math.max(maxErr, Math.abs(st.err)); if (st.refPhase - st.divPhase > 1.5) sawBig = true;
    near(st.refPhase - st.divPhase - st.err, st.slips, 1e-9, 'bookkeeping');
    seq = s.eachEvent(seq, kind => { if (kind === PLLSim.EV.SLIP) slipEvents++; }); }
  ok(s.slipCount >= 2 && s.state.slips === s.slipCount, 'expected several slips, all with the reference ahead; got ' + s.slipCount);
  ok(slipEvents === s.slipCount, 'SLIP events (' + slipEvents + ') do not match the count (' + s.slipCount + ')');
  // a slip is only noticed at the next edge, so the running error can pass 1 cycle for a moment, never 2
  ok(sawBig && maxErr < 2, 'phase error after removing slips should stay under two cycles, was ' + maxErr);
  for (let k = 0; k < s.cyc.n; k++) ok(Math.abs(s.cyc.err[k]) <= 1 + 1e-9, 'at a reference edge the error must be within one cycle');
  ok(s.locked, 'should still lock in the end'); near(s.state.freqAvg, 8, 1e-6, 'frequency after slipping');
  const u = new PLLSim(); u.reset({ offset: 0.45 }); u.step(200); ok(u.state.slips < 0 && u.locked, 'from above the slips are negative');
  const lin = new PLLSim(); lin.step(200); ok(lin.slipCount === 0, 'the default 15 % start must not slip');
  return s.slipCount + ' slips from -45 %, ' + (-u.state.slips) + ' from +45 %, none from 15 %';
});

test('lock detector: needs consecutive good cycles, has hysteresis, does not chatter', () => {
  const s = new PLLSim(), p = s.p; s.step(200);
  const c = s.cyc, lockEv = s.events().find(e => e.name === 'LOCK');
  // the comparisons just before LOCK were all inside the tight windows, and the one before those was not
  const meas = s.events().filter(e => e.name === 'UP_FALL' && e.t <= lockEv.t).map(e => e.val - p.tReset);      // phase error per cycle (reference led)
  const n = meas.length, good = i => Math.abs(meas[i]) <= p.lockPhaseIn && Math.abs(meas[i] - meas[i - 1]) <= p.lockFreqIn;
  for (let i = n - p.lockCycles; i < n; i++) ok(good(i), 'cycle ' + i + ' before LOCK was not good');
  ok(!good(n - p.lockCycles - 1), 'lock should have been declared a cycle earlier');
  near(s.state.lockProgress, 1, 0, 'lockProgress');
  // hysteresis: a disturbance between the two frequency windows does not drop lock, yet a loop in that state would not be called locked
  const small = (p.lockFreqIn + p.lockFreqOut) / 2;          // 0.008: outside the lock-in window, inside the stay-locked window
  let seq = s.ev.n; s.kick('freq', small); s.step(40);
  ok(!names(s, seq).includes('UNLOCK') && s.locked, 'a kick inside the stay-locked window dropped lock');
  const fresh = new PLLSim(); fresh.reset({ offset: small }); fresh.step(2.5);
  ok(!fresh.locked, 'the same error must not count as locked when starting unlocked');
  // a big kick drops lock after unlockCycles bad comparisons, then lock returns once, cleanly
  seq = s.ev.n; const t0 = s.t; s.kick('freq', 0.1); s.step(150);
  const evs = s.events(seq).filter(e => e.name === 'LOCK' || e.name === 'UNLOCK');
  ok(evs.length === 2 && evs[0].name === 'UNLOCK' && evs[1].name === 'LOCK', 'expected exactly UNLOCK then LOCK, got ' + evs.map(e => e.name));
  ok(evs[0].t - t0 > p.unlockCycles - 1 && evs[0].t - t0 < p.unlockCycles + 2, 'unlock should take ' + p.unlockCycles + ' bad cycles, took ' + (evs[0].t - t0));
  ok(c.lock[(c.n - 1) % c.len] === 1 && s.tUnlock === evs[0].t && s.tLock === evs[1].t, 'lock bookkeeping');
  return 'kick of ' + small + ' kept lock; kick of 0.1 unlocked after ' + (evs[0].t - t0).toFixed(1) + ' cycles and relocked after ' + (evs[1].t - t0).toFixed(1);
});

test('kicks: a frequency kick and a phase kick are what they say, and the loop recovers', () => {
  const s = new PLLSim(); s.step(150);
  const f0 = s.state.freq; s.kick('freq', 0.05); near(s.state.freq - f0, 0.05 * 8, 1e-9, 'frequency jump'); near(s.state.vctrl - s.state.v1, 0, 1e-9, 'both capacitors move together');
  s.step(200); ok(s.locked, 'no recovery from the frequency kick'); near(s.state.freqAvg, 8, 1e-6, 'frequency after'); near(s.state.err, 0, 1e-6, 'phase after');
  s.step(0.5); const e0 = s.state.err, seq = s.ev.n; s.kick('phase', 0.2); near(s.state.err - e0, 0, 1e-9, 'the phase moves over the rest of the cycle, not at once'); s.step(1);
  const m = s.events(seq).find(e => e.name === 'UP_FALL');   // the first comparison after the kick sees almost all of it
  ok(m && m.val - s.p.tReset > 0.12 && m.val - s.p.tReset < 0.2 + 1e-9, 'phase kick not seen by the PFD: ' + (m && m.val));
  s.step(250.5); ok(s.locked, 'no recovery from the phase kick'); near(s.state.err, e0, 1e-6, 'phase error after'); near(s.state.freqAvg, 8, 1e-6, 'frequency after');
  const refs = s.events().filter(e => e.name === 'REF'); near(refs[refs.length - 1].t % 1, 0.8, 1e-9, 'every later reference edge stays 0.2 early');
  s.kick('phase', -0.3); s.step(300); ok(s.locked, 'no recovery from a late reference'); near(s.state.err, e0, 1e-6, 'phase error after a late reference');
  s.kick('volt', -0.1); near(s.state.freq, 8 - 1, 1e-6, 'volt kick'); s.step(300); ok(s.locked, 'no recovery from the volt kick');
});

test('histories and events: on a fixed grid, exact where promised, charge is conserved', () => {
  const s = new PLLSim(); s.step(40.3); const H = s.hist, p = s.p;
  near(H.dt, 1 / 64, 0, 'default sample spacing'); ok(H.n === Math.floor(40.3 * 64) + 1, 'one sample per grid point, including t = 0');
  // interpolated channels return the stored samples on the grid and the live state at "now"
  for (const k of [100, 777, 2000]) for (const ch of ['vctrl', 'v1', 'err', 'freq', 'vcoPhase']) near(s.at(ch, k * H.dt), H[ch][k], 1e-12, 'at(' + ch + ') on the grid');
  for (const ch of ['vctrl', 'v1', 'err', 'freq', 'vcoPhase', 'refPhase', 'divPhase']) near(s.at(ch, s.t), s.state[ch], 1e-12, 'at(' + ch + ', now)');
  near(s.at('vctrl', 1e9), s.state.vctrl, 1e-12, 'future times clamp to now'); near(s.at('vctrl', -5), H.vctrl[0], 0, 'old times clamp to the oldest sample');
  near(H.freq[0], 6.8, 1e-12, 'sample 0 holds the starting frequency'); near(s.at('vcoPhase', -1), -6.8, 1e-6, 'before t = 0 the VCO phase runs back at its starting rate');
  near(s.at('refPhase', -0.25), -0.25, 1e-12, 'and so does the reference'); ok(s.at('ref', -0.25) === 0 && s.at('ref', -0.75) === 1 && s.at('up', -0.75) === 0, 'square waves before t = 0');
  // charge conservation over the acquisition: pump charge in = change of charge on C1 and C2 (no leak, no rail)
  const k0 = 10 * 64, k1 = 30 * 64; let q = 0, upT = 0;
  for (let k = k0 + 1; k <= k1; k++) { q += H.icp[k] * H.dt; upT += H.upDuty[k] * H.dt; }
  near(q, p.C1 * (H.v1[k1] - H.v1[k0]) + p.C2 * (H.vctrl[k1] - H.vctrl[k0]), 1e-10, 'charge delivered vs charge stored');
  // the UP duty history adds up to the UP pulse widths from the events
  let w = 0; for (const e of s.events()) if (e.name === 'UP_FALL' && e.t > 10 && e.t <= 30) w += Math.min(e.val, e.t - 10);
  near(upT, w, 1e-9, 'UP time from the duty history vs from the events');
  // VCO phase history against the VCO edge events: whole cycles at the edges, and the count matches
  const vco = s.events().filter(e => e.name === 'VCO'); let worst = 0;
  for (const e of vco.slice(-200)) { const ph = s.at('vcoPhase', e.t); worst = Math.max(worst, Math.abs(ph - Math.round(ph))); }
  ok(worst < 2e-3, 'interpolated VCO phase is off by ' + worst + ' cycles at the edges');
  ok(Math.floor(s.state.vcoPhase) === s.events().filter(e => e.name === 'VCO').length, 'every VCO cycle produced exactly one edge event');
  // square waves from phase: REF rises at REF events, DIV at DIV events
  for (const e of s.events().filter(e => e.name === 'REF').slice(-6, -1)) ok(s.at('ref', e.t - 1e-4) === 0 && s.at('ref', e.t + 1e-4) === 1 && s.at('ref', e.t + 0.5 + 1e-4) === 0, 'REF square wave');
  for (const e of s.events().filter(e => e.name === 'DIV').slice(-5)) ok(s.at('div', e.t - 2e-3) === 0 && s.at('div', e.t + 2e-3) === 1, 'DIV square wave');
  // read() and cycle()
  const buf = new Float64Array(5); s.read('vctrl', 39, 40, buf); for (let i = 0; i < 5; i++) near(buf[i], s.at('vctrl', 39 + i / 4), 0, 'read()');
  near(s.cycle('t', 0), 40, 1e-12, 'latest reference edge'); near(s.cycle('t', 3), 37, 1e-12, 'three edges back'); near(s.cycle('freq', 0), s.state.freqAvg, 0, 'cycle(freq)');
  ok(Number.isNaN(s.cycle('t', 4000)), 'older than stored');
  // rings wrap without losing order
  const small = new PLLSim(null, { histLen: 256, eventLen: 128, cycleLen: 16, toggleLen: 64 }); small.step(500);
  let cnt = 0, pt = -1; const next = small.eachEvent(0, (kind, t) => { ok(t >= pt, 'ring order'); pt = t; cnt++; }); ok(cnt === 128 && next === small.ev.n, 'event ring should hand back its last 128');
  near(small.at('vctrl', 0), small.hist.vctrl[(small.hist.n - 256) % 256], 0, 'oldest kept sample'); near(small.at('vctrl', 499.99), 0.5, 1e-6, 'recent sample after wrapping');
  ok(small.at('up', 498.9) === 0 && small.at('up', 499.02) === 1 && small.at('dn', 499.02) === 1 && small.at('up', 3) === 0, 'UP and DN levels after the ring wrapped');
  ok(Number.isNaN(small.cycle('freq', 16)) && Number.isFinite(small.cycle('freq', 15)), 'cycle ring');
  ok(small.eachEvent(small.ev.n, () => { throw new Error('no new events expected'); }) === small.ev.n, 'cursor');
  const quiet = new PLLSim(null, { vcoEvents: false }); quiet.step(50); ok(!names(quiet).includes('VCO') && names(quiet).includes('DIV'), 'vcoEvents: false');
});

test('exact filter and VCO motion against brute-force integration of the same circuit', () => {
  // Hold the pump on (cut the feedback: UP stays high) and integrate the two capacitor equations with small Euler-free RK4 steps.
  const p = Object.assign({}, PLLSim.DEFAULTS, { loop: 'cut', leak: 0.02 }), s = new PLLSim(p);
  s.step(1 + 1e-9);                                          // just after the first reference edge: UP is now on for good
  let v1 = s.state.v1, v2 = s.state.vctrl, th = s.state.vcoPhase; const I = p.Icp - p.leak, h = 1e-4;
  const d1 = (a, b) => (b - a) / (p.R * p.C1), d2 = (a, b) => (I - (b - a) / p.R) / p.C2;
  for (let i = 0; i < 12000; i++) {
    const k1a = d1(v1, v2), k1b = d2(v1, v2), k2a = d1(v1 + h / 2 * k1a, v2 + h / 2 * k1b), k2b = d2(v1 + h / 2 * k1a, v2 + h / 2 * k1b);
    const k3a = d1(v1 + h / 2 * k2a, v2 + h / 2 * k2b), k3b = d2(v1 + h / 2 * k2a, v2 + h / 2 * k2b), k4a = d1(v1 + h * k3a, v2 + h * k3b), k4b = d2(v1 + h * k3a, v2 + h * k3b);
    const v2old = v2; v1 += h / 6 * (k1a + 2 * k2a + 2 * k3a + k4a); v2 += h / 6 * (k1b + 2 * k2b + 2 * k3b + k4b);
    th += h * (p.f0 + p.Kvco * ((v2old + v2) / 2 - p.V0));
  }
  s.step(1.2);
  near(s.state.vctrl, v2, 1e-9, 'Vctrl'); near(s.state.v1, v1, 1e-9, 'Vc1'); near(s.state.vcoPhase, th, 1e-6, 'VCO phase');
  // on the rail Vctrl is pinned and C1 keeps charging toward it through R
  while (s.state.rail !== 1) s.step(0.25);
  ok(s.state.vctrl === 1 && s.state.v1 < 0.9, 'Vctrl should reach the rail well before C1 does'); const a = s.state.v1; s.step(p.R * p.C1);
  ok(s.state.rail === 1 && s.state.vctrl === 1, 'still on the rail'); near((1 - s.state.v1) / (1 - a), Math.exp(-1), 1e-9, 'C1 relaxes toward the rail with time constant R*C1');
  return 'Vctrl and Vc1 agree to 1e-9 V, VCO phase to 1e-6 cycles';
});

test('the event-driven answer is the limit of a brute-force fixed-step simulation of the whole loop', () => {
  // An independent, deliberately naive simulator: tiny fixed steps, edges noticed one step late, no formulas shared with sim.js.
  function naive(p, T, h, offset) {
    const Iup = p.Icp * (1 + p.mismatch / 2), Idn = p.Icp * (1 - p.mismatch / 2), per = Math.round(1 / h), out = [];
    let v1 = p.V0 + (p.N * p.fref * (1 + offset) - p.f0) / p.Kvco, v2 = v1, th = 0, rp = 0, up = 0, dn = 0, tRst = Infinity, count = 0;
    for (let i = 0; i < T * per; i++) {
      const I = (up ? Iup : 0) - (dn ? Idn : 0) - p.leak;                                   // charge pump
      const m1 = v1 + h / 2 * (v2 - v1) / (p.R * p.C1), m2 = v2 + h / 2 * (I - (v2 - v1) / p.R) / p.C2, v2old = v2;
      v1 += h * (m2 - m1) / (p.R * p.C1); v2 += h * (I - (m2 - m1) / p.R) / p.C2;          // filter, midpoint rule
      if (v2 > p.Vmax) v2 = p.Vmax; if (v2 < p.Vmin) v2 = p.Vmin;                           // rails
      const thOld = th, rpOld = rp, t = (i + 1) * h; th += h * (p.f0 + p.Kvco * ((v2old + v2) / 2 - p.V0)); rp = t * p.fref;   // VCO, reference
      if (Math.floor(rp + 1e-9) > Math.floor(rpOld + 1e-9) && !up) up = 1;                 // PFD: reference edge
      if (Math.floor(th) > Math.floor(thOld) && ++count >= p.N) { count = 0; if (!dn) dn = 1; }   // divider, then PFD: divided edge
      if (up && dn && tRst === Infinity) tRst = t + p.tReset;
      if (t >= tRst) { up = dn = 0; tRst = Infinity; }
      if ((i + 1) % per === 0) out.push([v2, th]);
    }
    return out;
  }
  const cases = [['from below', {}, -0.15], ['from above', {}, 0.15], ['mismatch and leak', { mismatch: 0.3, leak: 0.03 }, -0.15], ['top rail at 0.53 V', { Vmax: 0.53 }, -0.15],
    ['fast and underdamped', PLLSim.design({ N: 8, Icp: 1, Kvco: 10, bw: 0.1, zeta: 0.3 }), -0.15], ['with cycle slips', {}, -0.45]], rows = [];
  for (const [label, extra, off] of cases) {
    const p = Object.assign({}, PLLSim.DEFAULTS, extra), T = 60, s = new PLLSim(p), exact = []; s.reset({ offset: off });
    for (let i = 0; i < T; i++) { s.step(1); exact.push([s.state.vctrl, s.state.vcoPhase]); }
    const err = h => { const nv = naive(p, T, h, off); let dv = 0, dp = 0; for (let i = 0; i < T; i++) { dv = Math.max(dv, Math.abs(nv[i][0] - exact[i][0])); dp = Math.max(dp, Math.abs(nv[i][1] - exact[i][1])); } return { dv, dp }; };
    const coarse = err(4e-4), fine = err(2e-4);
    ok(fine.dp < 3e-3 && fine.dv < 1e-3, label + ': brute force and event-driven disagree: ' + JSON.stringify(fine));
    ok(fine.dp < 0.75 * coarse.dp, label + ': the brute-force error should shrink with its step: ' + coarse.dp + ' -> ' + fine.dp);
    if (label === 'top rail at 0.53 V') ok(s.events().some(e => e.name === 'RAIL' && e.val === 1), 'this case was meant to touch the rail');
    if (label === 'with cycle slips') ok(s.slipCount > 0, 'this case was meant to slip');
    rows.push(label + ' ' + fine.dp.toExponential(1));
  }
  return 'largest VCO phase difference over 60 cycles (about 480 VCO cycles), brute-force step 2e-4: ' + rows.join(', ') + ' cycles; halves when the step halves';
});

test('small-signal helper: formulas, design round trip, units', () => {
  const p = PLLSim.DEFAULTS, a = PLLSim.analyze();
  near(a.wn, Math.sqrt(p.Icp * p.Kvco / (p.N * p.C1)), 1e-12, 'natural frequency'); near(a.zeta, p.R / 2 * Math.sqrt(p.Icp * p.Kvco * p.C1 / p.N), 1e-12, 'damping factor');
  near(a.fz, 1 / (2 * Math.PI * p.R * p.C1), 1e-12, 'zero'); near(a.wp, 1 / (p.R * p.C1 * p.C2 / (p.C1 + p.C2)), 1e-9, 'third pole');
  // loop gain by complex arithmetic: Icp*Kvco/N * Z(s)/s with Z = (1 + sRC1) / (s (C1+C2) (1 + sRCs)); |L| = 1 and the phase at the crossover
  const w = a.wc, Cs = p.C1 * p.C2 / (p.C1 + p.C2), K = p.Icp * p.Kvco / p.N;
  const mag = K * Math.hypot(1, w * p.R * p.C1) / (w * w * (p.C1 + p.C2) * Math.hypot(1, w * p.R * Cs)), ph = -180 + (Math.atan(w * p.R * p.C1) - Math.atan(w * p.R * Cs)) * 180 / Math.PI;
  near(mag, 1, 1e-9, 'loop gain at the crossover'); near(a.pm, 180 + ph, 1e-9, 'phase margin'); near(a.bw, 0.05, 1e-9, 'default bandwidth fref/20'); near(a.zeta, 1, 1e-9, 'default damping');
  ok(a.pm > 55 && a.pm < 70 && a.refOverBw > 19.99 && a.refOverBw < 20.01 && a.fz < a.bw && a.fp > 3.9 * a.bw, 'zero below, pole well above the bandwidth');
  ok(a.Nmin === 4 && a.Nmax === 12 && a.fmin === 3 && a.fmax === 13 && a.inRange && a.vLock === 0.5 && a.offset === 0, 'tuning range ' + JSON.stringify(a));
  ok(!PLLSim.analyze({ N: 20 }).inRange, 'N = 20 is out of range');
  for (const [bw, zeta, N] of [[1 / 40, 0.3, 8], [1 / 15, 0.7, 4], [1 / 10, 2, 32], [1 / 25, 1.3, 160]]) {
    const d = PLLSim.design({ N, Icp: 0.7, Kvco: 3 * N, bw, zeta }), b = PLLSim.analyze(Object.assign({ N, Icp: 0.7, Kvco: 3 * N }, d));
    near(b.bw, bw, 1e-9, 'designed bandwidth'); near(b.zeta, zeta, 1e-9, 'designed damping'); ok(b.fp >= 3.99 * b.bw, 'C2 pole at least 4x above the bandwidth');
  }
  // real units for a 100 MHz reference and 100 uA per unit of current
  const u = PLLSim.units(100e6, 100e-6);
  near(u.time, 10e-9, 1e-20, 'time unit'); near(u.cap, 1e-12, 1e-24, 'capacitance unit'); near(u.res, 1e4, 1e-6, 'resistance unit'); near(u.kvco, 100e6, 0, 'Kvco unit');
  const wnSI = Math.sqrt(p.Icp * u.current * p.Kvco * u.kvco / (p.N * p.C1 * u.cap));      // rad/s from the textbook formula in SI units
  near(wnSI * u.time, a.wn, 1e-9, 'natural frequency in SI units');
  near(p.R * u.res * p.C1 * u.cap / u.time, p.R * p.C1, 1e-9, 'R*C in SI units');
  const pr = PLLSim.predict(null, { trace: true }); ok(pr.t.length === pr.f.length && pr.f[0] === 1 && Math.abs(pr.f[pr.f.length - 1]) < 1e-3 && pr.ePeak > 0.3 && pr.ePeak < 0.5, 'predict trace');
  return 'defaults: wn ' + f4(a.wn) + ' rad per ref period, zeta ' + a.zeta.toFixed(2) + ', bandwidth fref/' + a.refOverBw.toFixed(0) + ', phase margin ' + a.pm.toFixed(1) + ' deg, zero at fref/' + (1 / a.fz).toFixed(0) +
    '; R ' + (p.R * u.res / 1e3).toFixed(2) + ' kohm, C1 ' + (p.C1 * u.cap * 1e12).toFixed(1) + ' pF, C2 ' + (p.C2 * u.cap * 1e12).toFixed(2) + ' pF';
});

test('extras: reference step, VCO wander is corrected only when the loop is closed, dead zone when tOn > tReset', () => {
  // reference frequency step: the output follows N*fref
  const s = new PLLSim(); s.step(100); s.set({ fref: 1.05 }); s.step(300); ok(s.locked, 'no relock after a reference step'); near(s.state.freqAvg, 8 * 1.05, 1e-6, 'N*fref after the step');
  // slow wander of the VCO's own frequency (2 % of f0): held out by the closed loop, fully visible with the pump disconnected
  const w = new PLLSim({ wander: 0.02, wanderPeriod: 300 }); w.step(300); let closed = 0, open = 0;
  for (let i = 0; i < 600; i++) { w.step(1); closed = Math.max(closed, Math.abs(w.state.freqAvg - 8)); } ok(w.locked, 'wander should not unlock a closed loop');
  w.setLoop('hold'); for (let i = 0; i < 600; i++) { w.step(1); open = Math.max(open, Math.abs(w.state.freqAvg - 8)); }
  ok(!w.locked && open > 0.15 && closed < open / 20, 'closed ' + closed + ' vs open ' + open);
  // dead zone: with switches slower than the reset delay, a small phase error produces no pump current at all
  const run = tOn => { const d = new PLLSim({ tOn, tReset: 0.03 }); d.reset({ offset: 0, phase: 0.03 }); d.step(200); let q = 0; for (let k = 0; k < d.hist.n && k < d.hist.len; k++) q += Math.abs(d.hist.icp[k]); return { e: d.state.errMeas, q }; };
  const ideal = run(0), dead = run(0.08);
  near(ideal.e, 0, 1e-6, 'ideal switches remove the error'); near(dead.e, 0.03, 1e-9, 'inside the dead zone the error stays'); ok(dead.q === 0 && ideal.q > 0, 'no pump current inside the dead zone');
  near(PLLSim.analyze({ tOn: 0.08, tReset: 0.03 }).deadZone, 0.05, 1e-12, 'dead-zone half-width'); ok(PLLSim.analyze().deadZone === 0, 'no dead zone by default');
  // static offset with slow switches: mismatch acts over (tReset - tOn); with a dead zone, leakage parks the loop just past its edge
  for (const [prm, want] of [[{ mismatch: 0.3, tOn: 0.02 }, -0.3 * 0.03 / 0.85], [{ leak: 0.02, tOn: 0.08, tReset: 0.03 }, 0.05 + 0.02], [{ leak: -0.02, mismatch: 0.2, tOn: 0.08, tReset: 0.03 }, -(0.05 + 0.02 / 0.9)]]) {
    const z = new PLLSim(prm); z.step(700); near(PLLSim.analyze(prm).offset, want, 1e-12, 'predicted offset for ' + JSON.stringify(prm)); near(z.state.errMeas, want, 1e-6, 'simulated offset for ' + JSON.stringify(prm));
  }
  return 'wander seen at the output: ' + closed.toFixed(4) + ' closed vs ' + open.toFixed(3) + ' open (in units of fref)';
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
