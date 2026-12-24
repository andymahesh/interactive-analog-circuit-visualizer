/* pll/sim.js: behavioural charge-pump PLL. Same code in node and in the browser, no DOM. Global: PLLSim.

   WHAT IT IS. A time-domain model built from the real parts: a reference that produces edges, a divider that counts real
   VCO edges, a tri-state phase-frequency detector (two flags, UP and DN, cleared together after a reset delay), a charge
   pump that pushes Icp*(UP - DN) into the filter, the passive filter (R in series with C1, with C2 across), and a VCO whose
   frequency is f0 + Kvco*(Vctrl - V0). Nothing is scripted: lock, overshoot, cycle slips and ripple come out of those rules.

   HOW IT INTEGRATES. Between two events the pump current is constant, so the filter is a linear circuit with a constant
   source. Its two capacitor voltages, and the VCO phase (the integral of Vctrl), have exact formulas. The model jumps from
   event to event, solving for each event time, so there is no integration step and step(dt) only says how far to run.
   The answer does not depend on how the caller cuts time into steps.

   UNITS. Time: one nominal reference period = 1. Frequency: cycles per reference period. Phase: cycles. See SIM.md for
   the mapping to seconds, hertz, amps, farads and ohms (the page quotes a 100 MHz reference). */
(function (root) {
  'use strict';

  const TWO_PI = 2 * Math.PI;
  const F_FLOOR = 0.25;      // the VCO never runs slower than this: an oscillator cannot stop and run backwards

  // Event kinds written to the event log (sim.ev).
  const EV = { REF: 1, DIV: 2, VCO: 3, UP_RISE: 4, UP_FALL: 5, DN_RISE: 6, DN_FALL: 7, SLIP: 8, LOCK: 9, UNLOCK: 10, RAIL: 11, KICK: 12, NSET: 13 };
  const EV_NAME = []; Object.keys(EV).forEach(k => { EV_NAME[EV[k]] = k; });
  // Internal scheduler kinds.
  const K_REF = 1, K_UPON = 2, K_DNON = 3, K_RESET = 4, K_GRID = 5, K_RAIL = 6, K_VCO = 7;

  const DEFAULTS = {
    N: 8,                // divide ratio
    fref: 1,             // reference frequency (1 = nominal; change it to step the reference)
    f0: 8,               // VCO frequency when Vctrl = V0
    Kvco: 10,            // VCO gain, frequency per volt
    V0: 0.5, Vmin: 0, Vmax: 1,   // VCO centre voltage and the two rails that clamp Vctrl
    Icp: 1,              // charge-pump current
    mismatch: 0,         // (Iup - Idn) / Icp
    leak: 0,             // constant current leaking out of the Vctrl node (negative leaks in)
    R: 1, C1: 1, C2: 0.1,   // loop filter: replaced just below by the solved defaults
    tReset: 0.05,        // PFD reset delay: how long UP and DN are both high every cycle
    tOn: 0,              // time a pump switch needs before it conducts (0 = ideal). tOn > tReset makes a dead zone
    wander: 0,           // slow wander of the VCO's own frequency, as a fraction of f0 (stands in for heat and supply drift)
    wanderPeriod: 300,   // period of that wander
    loop: 'closed',      // 'closed', 'cut' (divider output does not reach the PFD), 'hold' (pump disconnected from the filter)
    lockPhaseIn: 0.1, lockPhaseOut: 0.2,     // lock detector: phase windows, in cycles
    lockFreqIn: 0.004, lockFreqOut: 0.012,   // and limits on the change of phase error from one cycle to the next
    lockCycles: 6, unlockCycles: 3,          // consecutive good cycles to declare lock, bad cycles to drop it
    startOffset: -0.15   // reset() starts the VCO this far (as a fraction) from N*fref
  };

  // Allowed range of every number. set() clamps into these, so the model cannot be driven to NaN.
  const RANGES = {
    N: [1, 1024], fref: [0.25, 4], f0: [1, 2048], Kvco: [0, 1000], V0: [-5, 5], Vmin: [-5, 5], Vmax: [-5, 5],
    Icp: [0.001, 100], mismatch: [-0.9, 0.9], leak: [-10, 10], R: [0.001, 100], C1: [0.01, 10000], C2: [0.001, 10000],
    tReset: [0, 0.45], tOn: [0, 0.45], wander: [0, 0.2], wanderPeriod: [4, 1e6],
    lockPhaseIn: [0.001, 0.45], lockPhaseOut: [0.001, 0.9], lockFreqIn: [1e-5, 0.2], lockFreqOut: [1e-5, 0.5],
    lockCycles: [1, 1000], unlockCycles: [1, 1000], startOffset: [-0.9, 0.9]
  };
  const LOOPS = { closed: 1, cut: 1, hold: 1 };

  // Copy the known keys of src into p, clamped into range. Unknown keys and non-numbers are ignored.
  function merge(p, src) {
    if (src) for (const k in RANGES) {
      const v = +src[k]; if (src[k] === undefined || src[k] === null || v !== v) continue;
      p[k] = Math.min(RANGES[k][1], Math.max(RANGES[k][0], v));
    }
    if (src && LOOPS[src.loop]) p.loop = src.loop;
    p.N = Math.round(p.N); p.lockCycles = Math.round(p.lockCycles); p.unlockCycles = Math.round(p.unlockCycles);
    if (p.Vmax < p.Vmin + 0.05) p.Vmax = p.Vmin + 0.05;
    p.V0 = Math.min(p.Vmax, Math.max(p.Vmin, p.V0));
    if (p.lockPhaseOut < p.lockPhaseIn) p.lockPhaseOut = p.lockPhaseIn;
    if (p.lockFreqOut < p.lockFreqIn) p.lockFreqOut = p.lockFreqIn;
    return p;
  }

  const HIST = ['refPhase', 'divPhase', 'vcoPhase', 'upDuty', 'dnDuty', 'icp', 'vctrl', 'v1', 'err', 'freq'];   // fine history channels
  const AVERAGED = { upDuty: 'up', dnDuty: 'dn', icp: 'icp' };   // stored as the average over each sample interval, so no pulse is lost
  const LEVEL = { ref: 'refPhase', div: 'divPhase', vco: 'vcoPhase' };   // square waves, derived from a phase on request
  const PHASE = { refPhase: 1, divPhase: 1, vcoPhase: 1 };
  const CYC = ['t', 'err', 'meas', 'freq', 'vctrl', 'v1', 'lock', 'slips'];                              // one sample per reference edge

  class PLLSim {
    /* params: any of DEFAULTS. opts: { histDt: 1/64, histLen: 4096, cycleLen: 1024, eventLen: 4096, toggleLen: 1024, vcoEvents: true }. */
    constructor(params, opts) {
      opts = opts || {};
      this.p = merge(Object.assign({}, DEFAULTS), params);
      this.c = {};                                               // constants derived from p, see _derive
      this.o = { v1: 0, v2: 0, dth: 0, th: 0, f: 0, iv: 0 };     // scratch: the result of the last _evalU
      this.state = { t: 0, vctrl: 0, v1: 0, freq: 0, freqAvg: 0, vcoPhase: 0, refPhase: 0, divPhase: 0, err: 0, errMeas: 0,
        up: 0, dn: 0, icp: 0, locked: false, lockProgress: 0, slips: 0, slipCount: 0, N: 0, Ntarget: 0, count: 0, rail: 0, loop: 'closed' };
      const hl = Math.max(16, opts.histLen | 0 || 4096);
      this.hist = { dt: opts.histDt > 0 ? +opts.histDt : 1 / 64, len: hl, n: 0 };
      HIST.forEach(k => { this.hist[k] = new Float64Array(hl); });
      const cl = Math.max(8, opts.cycleLen | 0 || 1024);
      this.cyc = { len: cl, n: 0 }; CYC.forEach(k => { this.cyc[k] = new Float64Array(cl); });
      const el = Math.max(64, opts.eventLen | 0 || 4096);
      this.ev = { len: el, n: 0, t: new Float64Array(el), kind: new Uint8Array(el), val: new Float64Array(el) };
      const tl = Math.max(64, opts.toggleLen | 0 || 1024);       // exact times at which UP and DN changed (even entry = rise)
      this.tog = { up: { len: tl, n: 0, t: new Float64Array(tl) }, dn: { len: tl, n: 0, t: new Float64Array(tl) } };
      this.vcoEvents = opts.vcoEvents !== false;
      this.speed = 'medium'; this.damping = 'wellDamped';          // the presets the default filter was solved for
      this.epoch = 0;
      this.reset();
    }

    // ---------------------------------------------------------------- set-up

    _derive() {
      const p = this.p, c = this.c;
      c.Ct = p.C1 + p.C2; c.a = p.C1 / c.Ct; c.b = p.C2 / c.Ct;
      c.tau = p.R * p.C1 * p.C2 / c.Ct;        // how fast the two capacitor voltages settle toward each other
      c.tau1 = p.R * p.C1;                     // how fast C1 follows while Vctrl is held on a rail
      c.Ra = p.R * c.a;                        // settled (Vctrl - Vc1) per unit of pump current: the "IR step"
      c.Iup = p.Icp * (1 + p.mismatch / 2); c.Idn = p.Icp * (1 - p.mismatch / 2);
      c.fc = p.f0 - p.Kvco * p.V0;             // VCO law written as f = fc + Kvco*Vctrl
      c.ww = TWO_PI / p.wanderPeriod; c.wf = p.f0 * p.wander; c.wp = c.wf / c.ww;
      c.Vhi = p.Vmax;
      // Lowest Vctrl: the rail, or the voltage where the VCO would slow to F_FLOOR, whichever is higher.
      c.Vlo = p.Kvco > 0 ? Math.max(p.Vmin, p.V0 + (F_FLOOR - p.f0 * (1 - p.wander)) / p.Kvco) : p.Vmin;
    }

    /* Start again at t = 0 with empty histories and an idle PFD. o.offset: starting frequency error as a fraction of N*fref
       (default p.startOffset). o.phase: starting phase error in cycles, positive = reference ahead (default 0, limit 0.95).
       A positive phase starts the reference part-way through its cycle, a negative one starts the divider part-way through. */
    reset(o) {
      o = o || {}; const p = this.p, c = this.c; this._derive();
      const off = o.offset === undefined ? p.startOffset : +o.offset || 0, ph = Math.max(-0.95, Math.min(0.95, +o.phase || 0));
      this.N = this.Nnext = p.N;
      this.t = 0; this.ts = 0;                                  // now, and the time of the base point of the formulas
      let v = p.Kvco > 0 ? p.V0 + (p.N * p.fref * (1 + off) - p.f0) / p.Kvco : p.V0;
      v = Math.min(c.Vhi, Math.max(c.Vlo, v));
      this.v1b = this.v2b = v;                                  // capacitor voltages at the base point (v2 is Vctrl)
      this.thb = ph < 0 ? -ph * p.N : 0;                        // VCO phase at the base point, cycles, never wrapped
      this.dphb = this.thb / p.N;                               // divider output phase, cycles, never wrapped
      this.count = Math.floor(this.thb) % p.N;                  // divider counter
      this.mode = 0;                                            // 0 free, +1 Vctrl held on the top rail, -1 on the bottom
      this.I = 0; this.Ipump = 0;                               // current into the Vctrl node, and the pump's share of it
      this.up = 0; this.dn = 0; this.upOn = 0; this.dnOn = 0;   // PFD flags, and whether each pump switch conducts yet
      this.tUpRise = 0; this.tDnRise = 0; this.tUpOn = Infinity; this.tDnOn = Infinity; this.tRst = Infinity;
      this.refCount = 0; this.tRefNext = (ph > 0 ? 1 - ph : 1) / p.fref;
      this.rpA = ph > 0 ? ph : 0; this.rpT = 0; this.rpB = p.fref;   // reference phase = rpA + rpB*(t - rpT) until its next edge
      this.slipOff = 0; this.slipCount = 0;                     // signed and total cycle slips
      this.locked = false; this.good = 0; this.bad = 0; this.eMeas = 0; this.ePrev = NaN; this.tLock = NaN; this.tUnlock = NaN;
      this.aUp = 0; this.aDn = 0; this.aQ = 0;                  // per history interval: UP time, DN time, pump charge
      this.aV = 0; this.thAtRef = this.thb; this.tLastRef = 0; this.freqAvg = this.p.N * p.fref * (1 + off);
      this.hist.n = 0; this.cyc.n = 0; this.ev.n = 0; this.tog.up.n = 0; this.tog.dn.n = 0; this.epoch++;
      this._evKind = 0; this._evTime = 0; this._evSide = 0;
      this._current(0); this._evalU(0);
      this._onGrid(0);                                          // history sample 0 at t = 0
      this._refresh();
      return this;
    }

    // ---------------------------------------------------------------- exact motion between events

    /* State u after the base point, into this.o. Free mode: with d = Vctrl - Vc1 and vq = the charge-weighted mean voltage,
         d(u)  = dInf + (d0 - dInf) e^(-u/tau),  dInf = I R C1/(C1+C2)      vq(u) = vq0 + I u/(C1+C2)
         Vctrl = vq + a d,  Vc1 = vq - b d      (a = C1/(C1+C2), b = C2/(C1+C2))
       and the VCO phase is the integral of fc + Kvco*Vctrl. On a rail Vctrl is constant and C1 relaxes toward it. */
    _evalU(u) {
      const c = this.c, o = this.o, p = this.p;
      if (this.mode === 0) {
        const E1 = -Math.expm1(-u / c.tau);                     // 1 - e^(-u/tau), accurate for tiny u
        const d0 = this.v2b - this.v1b, dInf = this.I * c.Ra, d = d0 + (dInf - d0) * E1;
        const vq0 = c.a * this.v1b + c.b * this.v2b, vq = vq0 + this.I * u / c.Ct;
        o.v2 = vq + c.a * d; o.v1 = vq - c.b * d;
        o.iv = vq0 * u + this.I * u * u / (2 * c.Ct) + c.a * (dInf * u + (d0 - dInf) * c.tau * E1);   // integral of Vctrl
      } else {
        const L = this.mode > 0 ? c.Vhi : c.Vlo;
        o.v2 = L; o.v1 = L + (this.v1b - L) * Math.exp(-u / c.tau1); o.iv = L * u;
      }
      o.dth = c.fc * u + p.Kvco * o.iv; o.f = c.fc + p.Kvco * o.v2;
      if (c.wf > 0) { const t = this.ts + u; o.dth += c.wp * (Math.cos(c.ww * this.ts) - Math.cos(c.ww * t)); o.f += c.wf * Math.sin(c.ww * t); }
      o.th = this.thb + o.dth;
    }

    // Move the base point to time t (t >= ts), adding up what happened on the way.
    _rebase(t) {
      const u = t > this.ts ? t - this.ts : 0, o = this.o;
      this._evalU(u);
      if (this.up) this.aUp += u; if (this.dn) this.aDn += u; this.aQ += this.Ipump * u; this.aV += o.iv;
      this.dphb += o.dth / this.N;
      this.v1b = o.v1; this.v2b = o.v2; this.thb = o.th; if (t > this.ts) this.ts = t;
    }

    /* First time in (0, U] at which a free-running Vctrl would pass a rail, or -1.
       Vctrl(u) = A + B u + D e^(-u/tau) is a ramp plus a dying exponential, so it turns around at most once.
       Check the turning point and the end; between two checked points it is monotonic, so one sign change = one crossing. */
    _railCross(U) {
      const c = this.c, B = this.I / c.Ct, D = c.a * ((this.v2b - this.v1b) - this.I * c.Ra), A = this.v2b - D;
      const r = B * c.tau / D, turn = r > 0 && r < 1 ? -c.tau * Math.log(r) : -1;
      let q0 = 0;
      for (let pass = 0; pass < 2; pass++) {
        const q = pass === 0 && turn > 0 && turn < U ? turn : U;
        const v = A + B * q + D * Math.exp(-q / c.tau);
        if (v > c.Vhi) return this._solveRail(A, B, D, c.Vhi, q0, q, 1);
        if (v < c.Vlo) return this._solveRail(A, B, D, c.Vlo, q0, q, -1);
        if (q >= U) break;
        q0 = q;
      }
      return -1;
    }

    // Root of A + B u + D e^(-u/tau) = L on [lo, hi], where the left side crosses L upward (s = 1) or downward (s = -1).
    _solveRail(A, B, D, L, lo, hi, s) {
      const tau = this.c.tau; let u = hi;
      for (let i = 0; i < 80; i++) {
        const E = Math.exp(-u / tau), g = s * (A + B * u + D * E - L), gp = s * (B - D * E / tau);
        if (g > 0) hi = u; else lo = u;
        let un = gp > 0 ? u - g / gp : 0.5 * (lo + hi);          // Newton, falling back to halving the bracket
        if (!(un > lo && un < hi)) un = 0.5 * (lo + hi);
        const done = Math.abs(un - u) <= 1e-15 || hi - lo <= 1e-15;
        u = un; if (done) break;
      }
      this._evSide = s;
      return u;                                                  // the caller then puts Vctrl exactly on the rail
    }

    // Time after the base point at which the VCO phase reaches `target` (a whole number of cycles), known to lie in (0, U].
    // The phase only rises (the frequency is positive), so Newton inside a shrinking bracket cannot fail.
    _solveEdge(target, U, dthU) {
      const g0 = this.thb - target, o = this.o;                  // negative: how far the base point is from the edge
      let lo = 0, hi = U, u = U * (-g0 / dthU);                  // straight-line first guess
      for (let i = 0; i < 80; i++) {
        this._evalU(u);
        const g = g0 + o.dth;
        if (g >= 0) hi = u; else lo = u;
        let un = u - g / o.f;
        if (!(un >= lo && un <= hi)) un = 0.5 * (lo + hi);
        if (Math.abs(un - u) <= 1e-14 * U) { u = un; break; }
        u = un;
      }
      return u;
    }

    // ---------------------------------------------------------------- the event loop

    // Work out the next internal event from the base point alone (so the result cannot depend on the caller's step size).
    _findNext() {
      let tk = this.tRefNext, kind = K_REF;
      if (this.tUpOn < tk) { tk = this.tUpOn; kind = K_UPON; }
      if (this.tDnOn < tk) { tk = this.tDnOn; kind = K_DNON; }
      if (this.tRst < tk) { tk = this.tRst; kind = K_RESET; }
      const tg = this.hist.n * this.hist.dt;                     // the next history sample
      if (tg < tk) { tk = tg; kind = K_GRID; }
      let U = tk > this.ts ? tk - this.ts : 0;
      if (this.mode === 0 && U > 0) { const uc = this._railCross(U); if (uc >= 0) { U = uc; tk = this.ts + uc; kind = K_RAIL; } }
      const target = Math.floor(this.thb) + 1;                   // the next VCO rising edge
      this._evalU(U);
      if (this.o.th >= target) { tk = this.ts + this._solveEdge(target, U, this.o.dth); kind = K_VCO; }
      this._evTime = tk; this._evKind = kind;
    }

    _process() {
      const kind = this._evKind, t = this._evTime;
      this._evKind = 0;
      this._rebase(t);
      if (kind === K_VCO) this._onVco(t);
      else if (kind === K_REF) this._onRef(t);
      else if (kind === K_GRID) this._onGrid(t);
      else if (kind === K_RESET) this._onReset(t);
      else if (kind === K_UPON) { this.upOn = 1; this.tUpOn = Infinity; this._current(t); }
      else if (kind === K_DNON) { this.dnOn = 1; this.tDnOn = Infinity; this._current(t); }
      else if (kind === K_RAIL) { this.v2b = this._evSide > 0 ? this.c.Vhi : this.c.Vlo; this._setMode(this._evSide, t); }   // hold it there until the current changes
    }

    /* Advance time by dt (any size). Returns this.state, refreshed. Cost grows with dt * (N + 70) events. */
    step(dt) {
      if (!(dt > 0) || dt === Infinity) return this.state;
      const tEnd = this.t + dt;
      for (;;) {
        if (this._evKind === 0) this._findNext();
        if (this._evTime > tEnd) break;
        this._process();
      }
      this.t = tEnd; this._refresh();
      return this.state;
    }

    // ---------------------------------------------------------------- the blocks

    _log(kind, t, val) { const e = this.ev, i = e.n % e.len; e.t[i] = t; e.kind[i] = kind; e.val[i] = val; e.n++; }

    _toggle(g, t) { g.t[g.n % g.len] = t; g.n++; }

    // Exact level of UP or DN at time t: count the toggles up to t (they alternate rise, fall, rise ...).
    // Times older than the stored list read as 0.
    _level(g, t) {
      let lo = g.n > g.len ? g.n - g.len : 0, hi = g.n;          // answer = number of toggles at or before t, between lo and hi
      if (lo & 1) lo++;                                          // the oldest kept entry must be a rise
      while (lo < hi) { const m = (lo + hi) >> 1; if (g.t[m % g.len] <= t) lo = m + 1; else hi = m; }
      return lo & 1;
    }

    _setMode(m, t) { if (m !== this.mode) { this.mode = m; this._log(EV.RAIL, t, m); } }

    // Charge pump: current into the Vctrl node from the two switches, minus leakage. Then decide whether a rail holds Vctrl.
    _current(t) {
      const c = this.c, p = this.p;
      this.Ipump = p.loop === 'hold' ? 0 : (this.upOn ? c.Iup : 0) - (this.dnOn ? c.Idn : 0);
      this.I = this.Ipump - p.leak;
      if (this.v2b > c.Vhi) this.v2b = c.Vhi; else if (this.v2b < c.Vlo) this.v2b = c.Vlo;
      if (this.v1b > c.Vhi) this.v1b = c.Vhi; else if (this.v1b < c.Vlo) this.v1b = c.Vlo;
      // Current that would flow into C2. On a rail, if it still pushes outward, the pump's current source has no headroom
      // left and the node simply stays on the rail.
      const push = this.I - (this.v2b - this.v1b) / p.R;
      this._setMode(this.v2b >= c.Vhi && push >= 0 ? 1 : this.v2b <= c.Vlo && push <= 0 ? -1 : 0, t);
    }

    // Reference edge: the reference is an ideal clock.
    _onRef(t) {
      const p = this.p;
      this.refCount++; this.tRefNext = t + 1 / p.fref;
      this.rpA = this.refCount; this.rpT = t; this.rpB = p.fref;
      this._log(EV.REF, t, this.refCount);
      this._pfdEdge(true, t);
      // one line of the per-cycle history
      const cy = this.cyc, i = cy.n % cy.len, T = t - this.tLastRef;
      this.freqAvg = T > 0 ? (this.thb - this.thAtRef) / T : this.o.f;
      cy.t[i] = t; cy.err[i] = this.refCount - this.dphb - this.slipOff; cy.meas[i] = this.eMeas; cy.freq[i] = this.freqAvg;
      cy.vctrl[i] = T > 0 ? this.aV / T : this.v2b; cy.v1[i] = this.v1b; cy.lock[i] = this.locked ? 1 : 0; cy.slips[i] = this.slipCount;
      cy.n++; this.thAtRef = this.thb; this.tLastRef = t; this.aV = 0;
    }

    // VCO rising edge. The divider counts it, and every N-th one is a rising edge of the divided clock.
    _onVco(t) {
      this.thb = Math.round(this.thb);                           // exactly on the edge
      this.count++;
      if (this.count >= this.N) {
        this.count = 0; this.dphb = Math.round(this.dphb);
        if (this.Nnext !== this.N) { this.N = this.Nnext; this._log(EV.NSET, t, this.N); }   // a new N loads when the count wraps
        if (this.vcoEvents) this._log(EV.VCO, t, 0);
        this._log(EV.DIV, t, this.N);
        if (this.p.loop !== 'cut') this._pfdEdge(false, t);
      } else if (this.vcoEvents) this._log(EV.VCO, t, this.count);
    }

    /* Tri-state PFD: two flip-flops with D tied high. A reference edge sets UP, a divided edge sets DN. When both are set an
       AND gate clears both after tReset. An edge that arrives while its own flag is already set is lost: a cycle slip. */
    _pfdEdge(isRef, t) {
      const p = this.p;
      if (isRef) {
        if (this.up) return this._slip(1, t);
        this.up = 1; this.tUpRise = t; this._log(EV.UP_RISE, t, 0); this._toggle(this.tog.up, t);
        if (p.tOn > 0) this.tUpOn = t + p.tOn; else this.upOn = 1;
      } else {
        if (this.dn) return this._slip(-1, t);
        this.dn = 1; this.tDnRise = t; this._log(EV.DN_RISE, t, 0); this._toggle(this.tog.dn, t);
        if (p.tOn > 0) this.tDnOn = t + p.tOn; else this.dnOn = 1;
      }
      if (this.up && this.dn) this.tRst = t + p.tReset;
      this._current(t);
    }

    _onReset(t) {
      const wUp = t - this.tUpRise, wDn = t - this.tDnRise;
      this.eMeas = (wUp - wDn) * this.p.fref;                    // what the PFD measured this cycle: + means the reference was first
      this.up = this.dn = this.upOn = this.dnOn = 0; this.tUpOn = this.tDnOn = this.tRst = Infinity;
      this._log(EV.UP_FALL, t, wUp); this._log(EV.DN_FALL, t, wDn); this._toggle(this.tog.up, t); this._toggle(this.tog.dn, t);
      this._current(t);
      this._lockCheck(t);
    }

    _slip(sign, t) {
      this.slipOff += sign; this.slipCount++; this._log(EV.SLIP, t, sign);
      this.good = 0; this.ePrev = NaN;
      if (this.locked) { this.locked = false; this.bad = 0; this.tUnlock = t; this._log(EV.UNLOCK, t, 0); }
    }

    /* Lock detector, once per comparison. A cycle is good when the phase error is inside a window AND it has stopped moving
       (its change since the last cycle is the fractional frequency error). Hysteresis: the windows are wider once locked,
       and it takes lockCycles good cycles in a row to lock but unlockCycles bad ones in a row to unlock. */
    _lockCheck(t) {
      const p = this.p, e = this.eMeas, de = e - this.ePrev;     // de is NaN on the first cycle and after a slip: not good
      this.ePrev = e;
      if (!this.locked) {
        this.good = Math.abs(e) <= p.lockPhaseIn && Math.abs(de) <= p.lockFreqIn ? this.good + 1 : 0;
        if (this.good >= p.lockCycles) { this.locked = true; this.bad = 0; this.tLock = t; this._log(EV.LOCK, t, e); }
      } else {
        this.bad = Math.abs(e) <= p.lockPhaseOut && Math.abs(de) <= p.lockFreqOut ? 0 : this.bad + 1;
        if (this.bad >= p.unlockCycles) { this.locked = false; this.good = 0; this.tUnlock = t; this._log(EV.UNLOCK, t, e); }
      }
    }

    // Fine history: one sample every hist.dt. Sample k is taken at time k*dt and stored at index k % len.
    _onGrid(t) {
      const H = this.hist, i = H.n % H.len, h = H.dt;
      const rp = this.rpA + this.rpB * (t - this.rpT);
      H.refPhase[i] = rp; H.divPhase[i] = this.dphb; H.vcoPhase[i] = this.thb;
      H.upDuty[i] = this.aUp / h; H.dnDuty[i] = this.aDn / h; H.icp[i] = this.aQ / h;
      H.vctrl[i] = this.v2b; H.v1[i] = this.v1b; H.err[i] = rp - this.dphb - this.slipOff; H.freq[i] = this.o.f;
      this.aUp = this.aDn = this.aQ = 0; H.n++;
    }

    // ---------------------------------------------------------------- what the caller can do

    // Fill this.state for the current time without touching the base point.
    _refresh() {
      const s = this.state, p = this.p, o = this.o;
      this._evalU(this.t > this.ts ? this.t - this.ts : 0);
      s.t = this.t; s.vctrl = o.v2; s.v1 = o.v1; s.freq = o.f; s.freqAvg = this.freqAvg; s.vcoPhase = o.th;
      s.refPhase = this.rpA + this.rpB * (this.t - this.rpT); s.divPhase = this.dphb + o.dth / this.N;
      s.err = s.refPhase - s.divPhase - this.slipOff; s.errMeas = this.eMeas;
      s.up = this.up; s.dn = this.dn; s.icp = this.Ipump;
      s.locked = this.locked; s.lockProgress = this.locked ? 1 : Math.min(1, this.good / p.lockCycles);
      s.slips = this.slipOff; s.slipCount = this.slipCount; s.N = this.N; s.Ntarget = this.Nnext; s.count = this.count;
      s.rail = o.v2 >= this.c.Vhi - 1e-9 ? 1 : o.v2 <= this.c.Vlo + 1e-9 ? -1 : 0;   // is Vctrl sitting on a rail (within a nanovolt)
      s.loop = p.loop;
    }

    /* Change parameters while running, e.g. set({ R: 0.8, leak: 0.05 }). Values are clamped into PLLSim.RANGES. */
    set(params) {
      const p = this.p, f = p.fref;
      this._rebase(this.t);
      merge(p, params);
      if (p.fref !== f) {                                        // keep the reference phase continuous
        this.rpA += this.rpB * (this.t - this.rpT); this.rpT = this.t; this.rpB = p.fref;
        this.tRefNext = this.t + Math.max(0, this.refCount + 1 - this.rpA) / p.fref;
      }
      this.Nnext = p.N;
      this._derive(); this._current(this.t); this._evKind = 0; this._refresh();
      return this;
    }

    /* New divide ratio. Like a real programmable divider, it loads when the counter next wraps. */
    setN(n) { return this.set({ N: n }); }

    /* 'closed'; 'cut' = the divider's output no longer reaches the PFD; 'hold' = the pump is disconnected from the filter. */
    setLoop(mode) { return this.set({ loop: mode === true ? 'closed' : mode === false ? 'cut' : mode }); }

    /* Disturb it. kick('freq', x): dump charge on the filter so the VCO jumps by the fraction x of N*fref.
       kick('phase', x): the next reference edge, and every one after it, comes x cycles early (negative = late).
       kick('volt', x): Vctrl jumps by x volts. */
    kick(kind, x) {
      const p = this.p, c = this.c; x = +x || 0;
      this._rebase(this.t);
      if (kind === 'phase') {
        this.rpA += this.rpB * (this.t - this.rpT); this.rpT = this.t;      // phase so far, then a straight line to the moved edge
        this.tRefNext = Math.max(this.t, this.tRefNext - x / p.fref);
        if (this.tRefNext > this.t) this.rpB = (this.refCount + 1 - this.rpA) / (this.tRefNext - this.t);
        else { this.rpA = this.refCount + 1; this.rpB = p.fref; }
      } else {
        const dv = kind === 'volt' ? x : p.Kvco > 0 ? x * this.Nnext * p.fref / p.Kvco : 0;
        this.v1b = Math.min(c.Vhi, Math.max(c.Vlo, this.v1b + dv)); this.v2b = Math.min(c.Vhi, Math.max(c.Vlo, this.v2b + dv));
      }
      this._log(EV.KICK, this.t, x);
      this._current(this.t); this._evKind = 0; this._refresh();
      return this;
    }

    /* Solve R, C1, C2 for a named loop speed and/or damping at the present N, Icp and Kvco, and apply them.
       preset({ speed: 'fast' }), preset({ damping: 'underdamped' }), or both. Names: see PLLSim.PRESETS. */
    preset(o) {
      o = o || {};
      const key = v => ('' + v).replace(/[\s_-]+(.)/g, (m, ch) => ch.toUpperCase());     // 'well damped' -> 'wellDamped'
      if (PLLSim.PRESETS.speed[key(o.speed)]) this.speed = key(o.speed);
      if (PLLSim.PRESETS.damping[key(o.damping)]) this.damping = key(o.damping);
      const p = this.p, d = PLLSim.design({ N: this.Nnext, Icp: p.Icp, Kvco: p.Kvco,
        bw: PLLSim.PRESETS.speed[this.speed].bw, zeta: PLLSim.PRESETS.damping[this.damping].zeta });
      return this.set({ R: d.R, C1: d.C1, C2: d.C2 });
    }

    analyze() { return PLLSim.analyze(Object.assign({}, this.p, { N: this.Nnext })); }

    /* "What was signal X at time t?" for any t up to now (later times read as now).
       up, dn: exact 0/1 from the stored switching times.   ref, div, vco: 0/1 square waves made from the matching phase.
       refPhase, divPhase, vcoPhase, vctrl, v1, err, freq: interpolated between history samples.
       upDuty, dnDuty, icp: the average over the history interval that contains t.
       Older than the record: the three phases continue backwards at their oldest known rate (so the clocks look as if they
       were already running before t = 0), up and dn read 0, everything else holds its oldest value. */
    at(name, t) {
      if (name === 'up' || name === 'dn') return this._level(this.tog[name], t);
      if (LEVEL[name]) { const ph = this.at(LEVEL[name], t); return ph - Math.floor(ph) < 0.5 ? 1 : 0; }
      const H = this.hist, a = H[name], last = H.n - 1, first = H.n > H.len ? H.n - H.len : 0, x = t / H.dt;
      if (!(a instanceof Float64Array)) return NaN;
      if (x >= last) {                                           // newer than the last sample: blend toward the live value
        const y = a[last % H.len], span = this.t - last * H.dt;
        if (AVERAGED[name]) return x > last ? this.state[AVERAGED[name]] : y;
        return span > 0 ? y + (this.state[name] - y) * Math.min(1, (t - last * H.dt) / span) : y;
      }
      if (x <= first) {                                          // older than the record: clocks carry on backwards at their oldest known rate
        const y = a[first % H.len];
        return PHASE[name] && last > first ? y + (a[(first + 1) % H.len] - y) * (x - first) : y;
      }
      const k = Math.floor(x);
      if (AVERAGED[name]) return a[(k + 1) % H.len];             // the average over (k, k+1] is stored at k+1
      const y0 = a[k % H.len];
      return y0 + (a[(k + 1) % H.len] - y0) * (x - k);
    }

    // Fill out[] with a channel sampled evenly from t0 to t1 (both ends included). No allocation.
    read(name, t0, t1, out) {
      const n = out.length, d = n > 1 ? (t1 - t0) / (n - 1) : 0;
      for (let i = 0; i < n; i++) out[i] = this.at(name, t0 + d * i);
      return out;
    }

    // Per-cycle history: value `back` reference edges ago (0 = the latest). Channels: t, err, meas, freq, vctrl, v1, lock, slips.
    cycle(name, back) { const c = this.cyc, k = c.n - 1 - (back | 0); return k < 0 || k < c.n - c.len ? NaN : c[name][k % c.len]; }

    // Call fn(kind, t, val, seq) for every logged event with seq >= fromSeq. Returns the seq to pass next time. No allocation.
    eachEvent(fromSeq, fn) {
      const e = this.ev; let s = Math.max(fromSeq | 0, e.n - e.len, 0);
      for (; s < e.n; s++) { const i = s % e.len; fn(e.kind[i], e.t[i], e.val[i], s); }
      return e.n;
    }

    // The same as objects, for tests and tools: [{ seq, t, kind, name, val }].
    events(fromSeq) { const out = []; this.eachEvent(fromSeq || 0, (kind, t, val, seq) => out.push({ seq, t, kind, name: EV_NAME[kind], val })); return out; }
  }

  // ------------------------------------------------------------------ small-signal helpers (no simulation involved)

  /* Linear, averaged view of the loop, valid well inside the loop bandwidth and for bandwidth well under fref.
     Open-loop gain  L(s) = Icp Kvco (1 + s/wz) / (N (C1+C2) s^2 (1 + s/wp)).  Angular values are radians per reference
     period, plain frequencies are in units of fref. */
  PLLSim.analyze = function (params) {
    const p = merge(Object.assign({}, DEFAULTS), params);
    const K = p.Icp * p.Kvco / p.N, Ct = p.C1 + p.C2;
    const wn = Math.sqrt(K / p.C1), zeta = 0.5 * p.R * p.C1 * wn;      // second-order view (C2 ignored)
    const wz = 1 / (p.R * p.C1), wp = Ct / (p.R * p.C1 * p.C2);        // stabilising zero, and the pole C2 adds
    const mag = w => K * Math.sqrt(1 + (w / wz) * (w / wz)) / (Ct * w * w * Math.sqrt(1 + (w / wp) * (w / wp)));
    let lo = 1e-9, hi = 1e9;                                           // |L| only falls with frequency: bisect for |L| = 1
    for (let i = 0; i < 200; i++) { const m = Math.sqrt(lo * hi); if (mag(m) > 1) lo = m; else hi = m; }
    const wc = Math.sqrt(lo * hi), pm = (Math.atan(wc / wz) - Math.atan(wc / wp)) * 180 / Math.PI;
    const z2 = 1 + 2 * zeta * zeta, w3 = wn * Math.sqrt(z2 + Math.sqrt(z2 * z2 + 1));
    // Static phase offset, from charge balance over one reference period: the pump's net charge must equal what leaks away.
    // Both switches conduct for w = tReset - tOn each cycle, and the leading one for the phase error on top of that.
    // If w is negative there is a dead zone of that half-width, and the loop only acts once the error is past its edge.
    const Iup = p.Icp * (1 + p.mismatch / 2), Idn = p.Icp * (1 - p.mismatch / 2), w = (p.tReset - p.tOn) * p.fref;
    const x = p.leak - (Iup - Idn) * Math.max(0, w), dead = Math.max(0, -w);
    const offset = x > 0 ? dead + x / Iup : x < 0 ? -dead + x / Idn : 0;
    const Vlo = p.Kvco > 0 ? Math.max(p.Vmin, p.V0 + (F_FLOOR - p.f0 * (1 - p.wander)) / p.Kvco) : p.Vmin;
    const fmin = p.f0 + p.Kvco * (Vlo - p.V0), fmax = p.f0 + p.Kvco * (p.Vmax - p.V0);
    const vLock = p.Kvco > 0 ? p.V0 + (p.N * p.fref - p.f0) / p.Kvco : NaN;
    return {
      K, wn, fn: wn / TWO_PI, zeta,
      wz, fz: wz / TWO_PI, wp, fp: wp / TWO_PI,
      wc, bw: wc / TWO_PI, refOverBw: p.fref * TWO_PI / wc, pm,          // loop bandwidth = where |L| = 1; phase margin there
      bw3dB: w3 / TWO_PI,                                                // closed-loop -3 dB point (second-order formula)
      offset, deadZone: dead,                                            // predicted static phase error and dead-zone half-width, cycles
      fmin, fmax, Nmin: Math.floor(fmin / p.fref + 1e-9) + 1, Nmax: Math.ceil(fmax / p.fref - 1e-9) - 1,   // ratios it can lock to
      vLock, inRange: vLock > Vlo && vLock < p.Vmax
    };
  };

  /* Solve the filter for a wanted loop bandwidth (in units of fref) and damping factor.
     design({ N, Icp, Kvco, bw, zeta, c2Ratio }) -> { R, C1, C2 }.  zeta is met exactly (it is defined without C2), and C1 is
     trimmed so that the bandwidth of the full loop, C2 included, is the one asked for. C2 = C1 / c2Ratio (default 12), made
     smaller if needed so that the pole it adds stays at least 4 times above the loop bandwidth and does not eat the margin. */
  PLLSim.design = function (o) {
    const N = o.N || DEFAULTS.N, Icp = o.Icp || DEFAULTS.Icp, Kvco = o.Kvco || DEFAULTS.Kvco;
    const zeta = o.zeta || 1, bw = o.bw || 0.05, wc = TWO_PI * bw, z2 = 2 * zeta * zeta;
    let wn = wc / Math.sqrt(z2 + Math.sqrt(z2 * z2 + 1)), d = null;                // second-order relation between bw and wn
    for (let i = 0; i < 12; i++) {
      const C1 = Icp * Kvco / (N * wn * wn), R = 2 * zeta / (wn * C1);
      d = { R, C1, C2: C1 / Math.max(o.c2Ratio || 12, 4 * wc * R * C1 - 1) };      // pole/zero = 1 + C1/C2
      wn *= bw / PLLSim.analyze({ N, Icp, Kvco, R: d.R, C1: d.C1, C2: d.C2 }).bw;
    }
    return d;
  };

  /* What the linear averaged model says happens after a frequency step of `offset` (fraction of N*fref):
       e' = -Kvco x / N,   C2 x' = Icp e - (x - y)/R,   C1 y' = (x - y)/R
     (e = phase error in cycles; x, y = how far Vctrl and Vc1 are from their locked values).
     Returns { overshoot, tPeak, tSettle, tLock, ePeak } and, with o.trace, arrays t, f (frequency error / starting error)
     and e. Options: offset, tEnd, tol (settling band, default 0.02), trace.
     Not valid when ePeak nears 1 cycle (the real loop then slips) or when the bandwidth is not well under fref. */
  PLLSim.predict = function (params, o) {
    const p = merge(Object.assign({}, DEFAULTS), params); o = o || {};
    const off = o.offset === undefined ? p.startOffset : +o.offset || 0, an = PLLSim.analyze(p), tol = o.tol || 0.02, h = 0.01;
    const tEnd = Math.min(20000, o.tEnd || 10 + 14 * Math.max(1 / (an.zeta * an.wn), 2 * an.zeta / an.wn) || 100);
    // The three equations as d/dt [e x y] = A [e x y], stepped with the trapezoid rule: M = (1 - hA/2)^-1 (1 + hA/2).
    // It is stable for any filter values, so a stiff filter (tiny C2) cannot blow it up.
    const g2 = 1 / (p.R * p.C2), g1 = 1 / (p.R * p.C1), k = h / 2;
    const A = [0, -p.Kvco / p.N, 0, p.Icp / p.C2, -g2, g2, 0, g1, -g1];
    const L = A.map((v, i) => (i % 4 === 0 ? 1 : 0) - k * v), U = A.map((v, i) => (i % 4 === 0 ? 1 : 0) + k * v);
    const det = L[0] * (L[4] * L[8] - L[5] * L[7]) - L[1] * (L[3] * L[8] - L[5] * L[6]) + L[2] * (L[3] * L[7] - L[4] * L[6]);
    const inv = [L[4] * L[8] - L[5] * L[7], L[2] * L[7] - L[1] * L[8], L[1] * L[5] - L[2] * L[4], L[5] * L[6] - L[3] * L[8], L[0] * L[8] - L[2] * L[6], L[2] * L[3] - L[0] * L[5],
      L[3] * L[7] - L[4] * L[6], L[1] * L[6] - L[0] * L[7], L[0] * L[4] - L[1] * L[3]].map(v => v / det);
    const M = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M.push(inv[3 * r] * U[c] + inv[3 * r + 1] * U[3 + c] + inv[3 * r + 2] * U[6 + c]);
    const x0 = off * p.N * p.fref / p.Kvco || 1e-9;
    let e = 0, x = x0, y = x0, min = 0, tPeak = 0, tSettle = 0, ePeak = 0, good = 0, ePrev = NaN, tLock = NaN, nextRef = 1 / p.fref;
    const tr = o.trace ? { t: [0], f: [1], e: [0] } : null, n = Math.ceil(tEnd / h);
    for (let i = 1; i <= n; i++) {
      const e1 = M[0] * e + M[1] * x + M[2] * y, x1 = M[3] * e + M[4] * x + M[5] * y, y1 = M[6] * e + M[7] * x + M[8] * y, t = i * h, f = x1 / x0;
      e = e1; x = x1; y = y1;
      if (f < min) { min = f; tPeak = t; }
      if (Math.abs(f) > tol) tSettle = t;
      if (Math.abs(e) > ePeak) ePeak = Math.abs(e);
      if (tr && i % 10 === 0) { tr.t.push(t); tr.f.push(f); tr.e.push(e); }
      if (t >= nextRef - 1e-9) {                               // the simulator's lock rule, applied once per reference period
        nextRef += 1 / p.fref;
        good = Math.abs(e) <= p.lockPhaseIn && Math.abs(e - ePrev) <= p.lockFreqIn ? good + 1 : 0; ePrev = e;
        if (good >= p.lockCycles && tLock !== tLock) tLock = t;
      }
    }
    const out = { overshoot: -min, tPeak, tSettle, tLock, ePeak };
    if (tr) { out.t = tr.t; out.f = tr.f; out.e = tr.e; }
    return out;
  };

  /* Real units for one normalised unit of each quantity. units(100e6, 100e-6): time 10 ns, frequency 100 MHz,
     current 100 uA, capacitance 1 pF, resistance 10 kohm, Kvco 100 MHz/V. Volts are volts. */
  PLLSim.units = function (frefHz, ampsPerUnit) {
    const f = frefHz || 100e6, i = ampsPerUnit || 100e-6;
    return { time: 1 / f, freq: f, volt: 1, current: i, charge: i / f, cap: i / f, res: 1 / i, kvco: f };
  };

  PLLSim.PRESETS = {
    speed: { slow: { bw: 1 / 40 }, medium: { bw: 1 / 20 }, fast: { bw: 1 / 10 } },                 // loop bandwidth as a fraction of fref
    damping: { underdamped: { zeta: 0.3 }, wellDamped: { zeta: 1 }, overdamped: { zeta: 2 } }
  };

  Object.assign(DEFAULTS, PLLSim.design({ N: 8, Icp: 1, Kvco: 10, bw: 1 / 20, zeta: 1 }));        // medium speed, well damped
  PLLSim.DEFAULTS = DEFAULTS; PLLSim.RANGES = RANGES; PLLSim.EV = EV; PLLSim.EV_NAME = EV_NAME;
  PLLSim.HIST = HIST; PLLSim.CYCLE = CYC; PLLSim.F_FLOOR = F_FLOOR;

  root.PLLSim = PLLSim;
  if (typeof module !== 'undefined' && module.exports) module.exports = PLLSim;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
