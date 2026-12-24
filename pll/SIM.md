# pll/sim.js: the behavioural PLL simulation

One file, no dependencies, no DOM. In the browser it defines the global `PLLSim`. In node, `require('./pll/sim.js')` returns the same class.
Tests: `node pll/sim.test.js` (22 tests, about 3 seconds, exit code 1 on failure).

It is a real time-domain model of a charge-pump PLL, not an animation. Reference edges, a divider that counts real VCO edges, a tri-state
phase-frequency detector (PFD) with a reset delay, a charge pump with optional mismatch and leakage, the passive loop filter (R in series
with C1, C2 across, both capacitor voltages tracked), a VCO with rail clamps on its control voltage, cycle slips and a lock detector.
Lock, overshoot, ringing, slips, static phase offset and ripple are not scripted. They come out of those parts.

## 1. Usage

```html
<script src="pll/sim.js"></script>
<script>
  const sim = new PLLSim();               // N = 8, starts 15 % below the right frequency, so it has to lock
  let last = performance.now();
  function frame(now) {
    const speed = 0.5;                    // reference periods per second of wall time: slow it down as much as you like
    const s = sim.step(Math.min(0.1, (now - last) / 1000) * speed); last = now;
    // live values, exact at s.t
    s.vctrl; s.v1; s.freq; s.err; s.up; s.dn; s.icp; s.locked; s.lockProgress; s.rail;
    // travelling signals: "what was X at time t - delay"
    const delay = 0.8;                    // how long this point on the wire lags the source, in reference periods
    sim.at('ref', s.t - delay);           // 0 or 1
    sim.at('up', s.t - delay);            // 0 or 1, exact pulse edges
    sim.at('vctrl', s.t - delay);         // volts
    // exact edge events since last frame, no allocation
    cursor = sim.eachEvent(cursor, (kind, t, val) => { if (kind === PLLSim.EV.DIV) { /* a divided edge left the divider at time t */ } });
    requestAnimationFrame(frame);
  }
  let cursor = 0; requestAnimationFrame(frame);
  // controls
  sim.kick('freq', 0.1);                  // "Kick it": the VCO jumps 10 % high
  sim.setN(10);                           // output moves to 10 x fref
  sim.preset({ speed: 'fast', damping: 'underdamped' });
  sim.setLoop('cut');                     // break the feedback; sim.setLoop('closed') mends it
  sim.set({ mismatch: 0.3, leak: 0.03 }); // static phase offset and ripple
  sim.reset();                            // start out of lock again, time back to 0
  const a = sim.analyze();                // a.fn, a.zeta, a.bw, a.pm, a.fz ... for the panel
</script>
```

## 2. Units

Time is normalised: **one nominal reference period = 1**. Nothing in the model knows about seconds, so the scene may advance it at any rate.

| Quantity | One unit is | With a 100 MHz reference and 100 µA per unit of current |
|---|---|---|
| time | one reference period | 10 ns |
| frequency | the reference frequency (cycles per reference period) | 100 MHz |
| phase, phase error | one cycle (multiply by 360 for degrees, by 2π for radians) | |
| voltage | volt | volt |
| current | free choice, call it I_u | 100 µA |
| charge | I_u x reference period | 1 pC |
| capacitance | charge unit per volt | 1 pF |
| resistance | volt per I_u | 10 kΩ |
| Kvco | reference frequency per volt | 100 MHz/V |
| angular values (`wn`, `wz`, `wp`, `wc`) | radians per reference period | x 1e8 for rad/s |

`PLLSim.units(frefHz = 100e6, ampsPerUnit = 100e-6)` returns these factors: `{ time, freq, volt, current, charge, cap, res, kvco }`.

The defaults read, in real units: reference 100 MHz, N = 8 so the output is 800 MHz, Icp = 100 µA, Kvco = 1 GHz/V, R = 2.68 kΩ,
C1 = 44.5 pF, C2 = 3.18 pF, reset delay 0.5 ns. That gives a natural frequency of 2.67 MHz, damping factor 1.0, loop bandwidth 5 MHz
(fref/20), phase margin 61 degrees, zero at 1.33 MHz, third pole at 20 MHz. These are typical textbook values, not a real design.
The loop dynamics depend on Icp x Kvco / N. A real 16 GHz loop (N = 160) with the same filter would need Icp x Kvco 20 times larger.

The worked example in the page text (`pll/CONTENT.md`: N = 160, 16 GHz out, 100 µA, 500 MHz/V, 20 kΩ, 32 pF, 2.1 pF) runs as it stands:
`new PLLSim({ N: 160, f0: 160, Kvco: 5, R: 2, C1: 32, C2: 2.1 })`. `analyze()` gives crossover 0.94 MHz, zero 249 kHz, third pole 4.04 MHz,
phase margin 62.1 degrees, damping factor 1.00, which agrees with the text. With the default 1 V rails that VCO only tunes 157.5 to 162.5,
so start it close: `reset({ offset: -0.01 })` locks in 64 reference cycles with overshoot 0.18.

## 3. Constructor and parameters

`new PLLSim(params?, options?)`

Options (fixed for the life of the object): `histDt` (1/64) sample spacing of the fine history; `histLen` (4096 samples = 64 reference
periods); `cycleLen` (1024) per-cycle history length; `eventLen` (4096) event log length; `toggleLen` (1024) stored UP/DN switch times;
`vcoEvents` (true) log every VCO edge.

Parameters (all can be changed while running with `sim.set({...})`; values outside the range are clamped, non-numbers are ignored).
Current values: `sim.p`. Defaults: `PLLSim.DEFAULTS`. Ranges: `PLLSim.RANGES`.

| Name | Default | Range | Meaning |
|---|---|---|---|
| `N` | 8 | 1 to 1024, integer | Divide ratio. A new value loads when the divider counter next wraps, as in a real programmable divider. |
| `fref` | 1 | 0.25 to 4 | Reference frequency. Leave at 1; change it to step the reference. |
| `f0` | 8 | 1 to 2048 | VCO frequency when Vctrl = V0. |
| `Kvco` | 10 | 0 to 1000 | VCO gain, frequency per volt. |
| `V0`, `Vmin`, `Vmax` | 0.5, 0, 1 | -5 to 5 | VCO centre voltage, and the two rails that clamp Vctrl. |
| `Icp` | 1 | 0.001 to 100 | Charge-pump current. |
| `mismatch` | 0 | -0.9 to 0.9 | (Iup - Idn) / Icp. Iup = Icp(1 + m/2), Idn = Icp(1 - m/2). A few percent is typical; 0.2 to 0.4 makes it visible. |
| `leak` | 0 | -10 to 10 | Constant current leaking out of the Vctrl node (negative leaks in). Real leakage is nanoamps; 0.01 to 0.05 makes it visible. |
| `R`, `C1`, `C2` | 0.2682, 44.49, 3.179 | 0.001 to 100, 0.01 to 1e4, 0.001 to 1e4 | Loop filter. The defaults are the "medium, well damped" preset solved for N = 8. |
| `tReset` | 0.05 | 0 to 0.45 | PFD reset delay: how long UP and DN are both high each cycle. On the long side so the pulses can be seen. |
| `tOn` | 0 | 0 to 0.45 | Time a pump switch needs before it conducts. 0 = ideal. If `tOn > tReset` there is a dead zone of half-width `tOn - tReset`. |
| `wander`, `wanderPeriod` | 0, 300 | 0 to 0.2, 4 to 1e6 | Slow sine wander of the VCO's own frequency, as a fraction of f0. Stands in for heat and supply drift. Off by default. |
| `loop` | 'closed' | 'closed', 'cut', 'hold' | 'cut': the divider output does not reach the PFD. 'hold': the pump is disconnected from the filter. |
| `lockPhaseIn`, `lockPhaseOut` | 0.1, 0.2 | cycles | Lock detector phase windows (to lock, to stay locked). |
| `lockFreqIn`, `lockFreqOut` | 0.004, 0.012 | per cycle | Limits on the change of phase error from one cycle to the next (this is the fractional frequency error). |
| `lockCycles`, `unlockCycles` | 6, 3 | 1 to 1000 | Good cycles in a row to declare lock, bad cycles in a row to drop it. |
| `startOffset` | -0.15 | -0.9 to 0.9 | `reset()` starts the VCO this fraction away from N x fref. |

With the default VCO the reachable output is 3 to 13 (in units of fref), so N from 4 to 12 can lock (`analyze().Nmin`, `.Nmax`).
An N outside that puts Vctrl on a rail and the loop stays unlocked, which is the honest behaviour.

## 4. Methods

| Call | What it does |
|---|---|
| `sim.step(dt)` | Advance time by `dt` (any size, in reference periods). Returns `sim.state`. Cost is about dt x (N + 70) events; roughly 0.5 microseconds for a typical frame. The result does not depend on how time is cut into steps. |
| `sim.reset({ offset, phase })` | Back to t = 0, histories cleared, PFD idle, `sim.epoch` incremented. `offset`: starting frequency error as a fraction (default `p.startOffset`). `phase`: starting phase error in cycles, positive = reference ahead (default 0, limit 0.95). Parameters are kept. |
| `sim.set(params)` | Change any parameters now. |
| `sim.setN(n)` | Same as `set({ N: n })`. `state.Ntarget` changes at once, `state.N` when the counter wraps. |
| `sim.setLoop(mode)` | 'closed', 'cut' or 'hold' (`true` = closed, `false` = cut). |
| `sim.kick('freq', x)` | Dump charge on both capacitors so the VCO jumps by the fraction x of N x fref. The loop then pulls it back. |
| `sim.kick('phase', x)` | The next reference edge, and every later one, arrives x cycles early (negative = late). |
| `sim.kick('volt', x)` | Vctrl and Vc1 jump by x volts. |
| `sim.preset({ speed, damping })` | Solve R, C1, C2 for the named speed and damping at the present N, Icp, Kvco and apply them. Either key may be left out; the other keeps its last value (`sim.speed`, `sim.damping`). Call `sim.preset()` after changing N to re-solve for the new N. |
| `sim.analyze()` | Small-signal numbers for the present parameters, see section 8. |
| `sim.at(name, t)` | Value of a signal at time t, see section 6. |
| `sim.read(name, t0, t1, out)` | Fill the array `out` with `at(name, ...)` sampled evenly from t0 to t1. |
| `sim.cycle(name, back)` | Per-cycle history value `back` reference edges ago (0 = latest). NaN if not stored. |
| `sim.eachEvent(fromSeq, fn)` | Call `fn(kind, t, val, seq)` for each logged event with seq >= fromSeq. Returns the cursor for next time. |
| `sim.events(fromSeq)` | The same as an array of `{ seq, t, kind, name, val }`. Allocates: for tools and tests. |

Safe every frame (no allocation): `step`, `at`, `read`, `cycle`, `eachEvent`. For user actions, not every frame (they build small objects
or do real work): `events`, `analyze`, `preset`, and the static helpers `PLLSim.analyze`, `design`, `predict`.

## 5. Live state: `sim.state`

One object, updated in place by `step` and by every control call. Do not keep old copies.

| Field | Meaning |
|---|---|
| `t` | Time now. |
| `vctrl`, `v1` | Control voltage (the voltage on C2) and the voltage on C1. Current in R is `(vctrl - v1) / sim.p.R`. |
| `freq` | VCO frequency this instant (it carries the ripple). |
| `freqAvg` | VCO frequency averaged over the last full reference period (smooth; use this for readouts). |
| `vcoPhase`, `refPhase`, `divPhase` | Phases in cycles, never wrapped. The fractional part under 0.5 means the square wave is high. The VCO tank can be drawn as cos(2π x vcoPhase). |
| `count` | Divider counter, 0 to N-1: how many VCO edges since the last divided edge. |
| `err` | Phase error in cycles, positive = reference ahead: refPhase - divPhase - slips. Continuous. Normally within one cycle; at very large frequency errors it can pass 1 for a moment, until the next edge registers the slip. |
| `errMeas` | What the PFD measured on the last completed comparison: (UP width - DN width) x fref. |
| `up`, `dn` | The two PFD flags, 0 or 1. Both 1 = the reset is in progress. |
| `icp` | Pump current flowing now: Iup x UP - Idn x DN (0 when the loop is on 'hold'; with `tOn` set, a switch counts only once it conducts). |
| `locked`, `lockProgress` | Lock detector output, and good cycles so far divided by `lockCycles` (0 to 1). Also `sim.tLock`, `sim.tUnlock`. |
| `slips`, `slipCount` | Signed and total cycle slips. |
| `N`, `Ntarget` | Divide ratio in force, and the one waiting to load. |
| `rail` | +1 or -1 when Vctrl sits on the top or bottom rail, else 0. |
| `loop` | 'closed', 'cut' or 'hold'. |

## 6. Histories

**Fine history** `sim.hist`: sample k is taken at time `k * hist.dt` and stored at index `k % hist.len`; `hist.n` samples have been written.
Float64Array channels (`PLLSim.HIST`): `refPhase`, `divPhase`, `vcoPhase`, `vctrl`, `v1`, `err`, `freq` (values at the sample instant) and
`upDuty`, `dnDuty`, `icp` (averages over the interval ending at the sample, so a pulse narrower than a sample is never lost and `icp x dt`
is exactly the charge delivered).

`sim.at(name, t)` is the easy way in:

| Name | Returns |
|---|---|
| `up`, `dn` | 0 or 1, exact: taken from the stored switching times, not from samples. |
| `ref`, `div`, `vco` | 0 or 1: square wave made from the interpolated phase. Measured against the true edge events: REF exact, VCO edges within 1e-4 of a VCO cycle with the default filter (1e-3 with the fast underdamped one), DIV ten times closer. |
| `refPhase`, `divPhase`, `vcoPhase`, `vctrl`, `v1`, `err`, `freq` | Interpolated between samples; between the last sample and now it blends to the live value, so `at(x, state.t)` equals `state.x`. |
| `upDuty`, `dnDuty`, `icp` | Average over the history interval that contains t. |

Times later than now read as now. Times older than the record: the three phases continue backwards at their oldest known rate, so right
after `reset()` the clock wires look as if the clocks were already running; `up` and `dn` read 0; everything else holds its oldest value.

**Per-cycle history** `sim.cyc`: one line per reference edge, `cyc.n` written, index `k % cyc.len`. Channels (`PLLSim.CYCLE`): `t` (edge time),
`err` (phase error at the edge), `meas` (last PFD measurement), `freq` and `vctrl` (averages over the reference period just ended), `v1`,
`lock` (0 or 1), `slips` (total so far). This is what the three panel traces should plot. `sim.cycle(name, back)` reads it.

**Events** `sim.ev`: ring of `{ t, kind, val }` in typed arrays, `ev.n` logged so far, index `seq % ev.len`. Times are exact. Kinds (`PLLSim.EV`,
names in `PLLSim.EV_NAME`):

| Kind | val |
|---|---|
| `REF` | index of the reference edge |
| `DIV` | N in force (a rising edge of the divided clock) |
| `VCO` | divider count after this VCO edge (0 = this edge is also the divided edge) |
| `UP_RISE`, `DN_RISE` | 0 |
| `UP_FALL`, `DN_FALL` | width of the pulse that just ended (both fall together at the reset) |
| `SLIP` | +1 a reference edge was lost (reference ahead by a cycle), -1 a divided edge was lost |
| `LOCK`, `UNLOCK` | phase error at that moment |
| `RAIL` | +1 or -1 Vctrl reached a rail, 0 it left |
| `KICK` | the amount |
| `NSET` | the new N, at the moment it loaded |

With N = 8 there are about 14 events per reference period, so the default log holds about 290 periods.

## 7. The model, in equations

Between two events nothing switches, so the pump current I is constant and the motion is exact (no integration step).

- **Reference.** Ideal. Rising edges 1/fref apart.
- **VCO.** f = f0 + Kvco (Vctrl - V0) [+ f0 x wander x sin(2π t / wanderPeriod)]. Its phase is the integral of f. A rising edge happens each
  time the phase passes a whole number; the time is solved from the exact phase formula by Newton's method inside a bracket.
  The frequency cannot fall under 0.25: the lower clamp on Vctrl is raised if needed so the oscillator never stops or runs backwards.
- **Divider.** A counter. Every N-th VCO edge is a rising edge of the divided clock. A new N loads when the count wraps.
- **PFD.** Two flags. A reference edge sets UP. A divided edge sets DN. When both are set, both are cleared `tReset` later. So in lock both
  are high together for `tReset` every cycle, and out of lock the leading side is high for (time between the two edges) + `tReset`.
  An edge that arrives while its own flag is still set is lost: that is a cycle slip, and it is counted.
- **Charge pump.** I = Iup x UP - Idn x DN - leak, with Iup = Icp (1 + mismatch/2), Idn = Icp (1 - mismatch/2). With `tOn > 0` each switch
  starts to conduct `tOn` after its flag rises.
- **Loop filter.** Vctrl is the voltage on C2. R and C1 in series hang from the same node. With V1 the voltage on C1:
  C2 dVctrl/dt = I - (Vctrl - V1)/R, and C1 dV1/dt = (Vctrl - V1)/R.
  Exact solution for constant I, with d = Vctrl - V1, a = C1/(C1+C2), b = C2/(C1+C2), τ = R C1 C2/(C1+C2):
  d(t) = I R a + (d0 - I R a) e^(-t/τ); the charge-weighted mean vq = a V1 + b Vctrl rises as vq0 + I t/(C1+C2);
  Vctrl = vq + a d, V1 = vq - b d. So a current step makes Vctrl jump by about I x R (smoothed by C2 over τ) on top of a slow ramp.
- **Rails.** Vctrl is held at Vmin or Vmax while the current would push it further out (a real pump's current source runs out of headroom).
  The crossing time is solved exactly. While on a rail, C1 keeps charging toward it through R.
- **Lock detector.** Once per comparison, with e = the measured phase error and Δe = its change since the previous cycle:
  a cycle is good if |e| <= lockPhaseIn and |Δe| <= lockFreqIn. `lockCycles` good cycles in a row give lock. Once locked, the wider limits
  lockPhaseOut and lockFreqOut apply and it takes `unlockCycles` bad cycles in a row to unlock. Any cycle slip unlocks at once.
  The phase window is wide on purpose, so a static offset from leakage or mismatch still counts as locked (which it is).

## 8. Small-signal helper

`PLLSim.analyze(params)` (or `sim.analyze()`): the linear, averaged view. Open-loop gain
L(s) = Icp Kvco (1 + s/ωz) / (N (C1+C2) s² (1 + s/ωp)). Returns:

| Field | Formula | Default value |
|---|---|---|
| `wn`, `fn` | natural frequency ωn = sqrt(Icp Kvco / (N C1)); fn = ωn/2π | 0.1676 rad per period; 0.0267 |
| `zeta` | damping factor = (R C1 / 2) ωn = (R/2) sqrt(Icp Kvco C1 / N) | 1.00 |
| `wz`, `fz` | stabilising zero 1/(R C1) | fz = 0.0133 |
| `wp`, `fp` | pole added by C2, (C1+C2)/(R C1 C2) | fp = 0.200 |
| `wc`, `bw` | loop bandwidth: where \|L\| = 1, found numerically on the full third-order gain | bw = 0.0500 (fref/20) |
| `refOverBw` | fref / bw, for the "bandwidth under fref/10" rule | 20 |
| `pm` | phase margin in degrees = atan(ωc/ωz) - atan(ωc/ωp) | 61.0 |
| `bw3dB` | closed-loop -3 dB point (second-order formula) | 0.0662 |
| `offset` | predicted static phase error in cycles, from charge balance over one period. With w = (tReset - tOn) fref and x = leak - (Iup - Idn) max(w, 0): offset = x/Iup if x > 0, x/Idn if x < 0 (pushed out by the dead-zone half-width when there is one). The simulation matches it to 1e-7 cycles | 0 |
| `deadZone` | dead-zone half-width in cycles, max(0, tOn - tReset) fref | 0 |
| `fmin`, `fmax`, `Nmin`, `Nmax` | VCO range between the rails, and the ratios it can lock to | 3, 13, 4, 12 |
| `vLock`, `inRange` | Vctrl needed for N x fref, and whether it lies between the rails | 0.5, true |
| `K` | Icp Kvco / N | 1.25 |

`PLLSim.design({ N, Icp, Kvco, bw, zeta, c2Ratio })` returns `{ R, C1, C2 }` for a wanted loop bandwidth (as a fraction of fref) and damping
factor. zeta is met exactly, C1 is trimmed so `analyze().bw` equals `bw`, and C2 = C1 / c2Ratio (default 12), made smaller if needed so its
pole stays at least 4 times above the bandwidth.

`PLLSim.PRESETS`: `speed: { slow: bw 1/40, medium: bw 1/20, fast: bw 1/10 }`, `damping: { underdamped: zeta 0.3, wellDamped: zeta 1, overdamped: zeta 2 }`.
`sim.preset` also accepts 'well damped'. Measured from the default 15 % start at N = 8:

| Preset | Lock time (reference cycles) | Overshoot (fraction of the starting error) | Phase margin |
|---|---|---|---|
| slow, well damped | 64 | 0.18 | 61 degrees |
| medium, well damped (the default) | 35 | 0.18 | 61 degrees |
| fast, well damped | 20 | 0.20 | 61 degrees |
| medium, underdamped | 51, rings for about 3 swings | 0.52 | 29 degrees |
| medium, overdamped | 81, sluggish | 0.05 | 72 degrees |

`PLLSim.predict(params, { offset, tEnd, tol, trace })` integrates the linear averaged model (e' = -Kvco x/N; C2 x' = Icp e - (x - y)/R;
C1 y' = (x - y)/R) and returns `{ overshoot, tPeak, tSettle, tLock, ePeak }`, plus arrays `t`, `f`, `e` with `trace: true` (a "theory" curve
to draw over the simulated one). It is not valid when `ePeak` nears 1 cycle, because the real loop then slips cycles.

## 9. What the model leaves out

- Noise of every kind: no thermal or flicker noise, no phase noise, no jitter. The reference is perfect. `wander` is a slow deterministic
  stand-in for drift, not noise.
- The VCO is a phase accumulator with a straight-line tuning curve. No amplitude, no start-up, no varactor curvature, no supply pushing.
- The charge pump is two ideal switched current sources. No output resistance, no current change with Vctrl (only the hard rail clamp),
  no charge injection or clock feedthrough, no UP/DN timing skew. Leakage is a constant current.
- The PFD and divider have no propagation delay and no metastability. Only the reset delay and the optional switch turn-on time are modelled.
- Integer N only. No fractional-N, no sigma-delta, no spurs other than the ripple that mismatch and leakage produce.
- Square waves are derived from phase: no rise time, no duty-cycle error.
- Scale. N = 8 instead of 160, a loop bandwidth of fref/20, a reset delay of 5 % of a period, and percent-level leakage are all chosen so the
  behaviour is visible. Shapes and cause and effect are right; the sizes are exaggerated. Say so once on the page.

## 10. Things the scene should know

Which call serves which control in the build spec:

| Control on the page | Call |
|---|---|
| Start out of lock and watch it lock | `sim.reset()` (15 % low), or `sim.reset({ offset: 0.15 })` to start high |
| Kick it | `sim.kick('freq', 0.1)` (or -0.1), or `sim.kick('phase', 0.25)` |
| Change N | `sim.setN(n)` with n from `sim.analyze().Nmin` to `.Nmax` (4 to 12 by default) |
| Loop speed slow / medium / fast | `sim.preset({ speed })` |
| Damping | `sim.preset({ damping })`, or a raw resistor slider with `sim.set({ R })` (see the note below) |
| Break the loop | `sim.setLoop('cut')`, mend with `sim.setLoop('closed')` |
| Mismatch, leakage | `sim.set({ mismatch: 0.3 })`, `sim.set({ leak: 0.03 })`; predicted offset is `sim.analyze().offset` |
| Lock indicator | `state.locked`, `state.lockProgress` |
| Three traces | `sim.cyc.err`, `sim.cyc.vctrl`, `sim.cyc.freq` against `sim.cyc.t` |
| Scope strip REF, DIV, UP, DN | `sim.read('ref' ... 'dn', t0, t1, buffer)` |
| Follow one edge | the `REF`, `UP_RISE`, `DIV`, `DN_RISE`, `UP_FALL` events and their exact times |
| Numbers for the panel | `sim.analyze()`: `fn`, `zeta`, `bw`, `pm`, `fz` |

- The UP and DN widths are not the phase error itself. The leading pulse is the phase error plus the reset delay, the other pulse is the
  reset delay alone. Their difference is the phase error.
- Lock from the default start takes about 35 reference cycles, with the frequency passing the target by about 18 % of the starting error.
- A big change of N (8 to 12, 12 to 6) makes the loop slip cycles on the way. That is real behaviour and worth showing (`SLIP` events).
- Changing N also changes the loop: natural frequency and damping both fall as 1/sqrt(N). `sim.preset()` re-solves the filter for the new N.
- 'cut' pins UP high: the PFD only ever sees the reference, Vctrl runs to the top rail and the output sits at its maximum (13, not 8),
  with one lost reference edge counted every cycle.
- 'hold' leaves the VCO running on whatever voltage the filter holds. This model has no noise, so a locked loop put on 'hold' with no
  leakage and no wander stays on frequency. To show drift, set a little `leak` (0.01) or `wander` (0.02) first.
- The lock indicator has hysteresis by design: after a disturbance it takes 3 bad cycles to go out, and 6 good ones to come back.
- After `reset()` time restarts at 0 and `sim.epoch` goes up by one: drop any stored event cursor and time stamps.
- A raw resistor slider (C1 and C2 untouched) rings at both ends, and both are true. Too little R: no damping (R x 0.25 gives phase margin
  25 degrees, overshoot 0.55). Too much R: the pole made by C2 moves down into the loop bandwidth and eats the margin (R x 4 gives 26
  degrees, overshoot 0.50), and the ripple on Vctrl grows. Best damping is near R x 1 to 1.5. The damping presets avoid the second effect
  by shrinking C2 with R.
- Why "bandwidth under fref/10" is a rule: the pump only acts once per reference cycle. With the filter solved for fref/10 to fref/5 the
  loop still locks; at fref/4 the overshoot is 0.52 where the linear formula says 0.18; at fref/3 it never settles, although the textbook
  phase margin is still 61 degrees. `sim.set(PLLSim.design({ N: 8, Icp: 1, Kvco: 10, bw: 1/3, zeta: 1 }))` shows it.

## 11. How it was checked

`node pll/sim.test.js`, 22 tests, all passing (node 26):
locks from above and below; final frequency equals N x fref for N = 1 to 160 and the divider counts exactly N VCO edges; changing N relocks;
out-of-range N sits on a rail; broken loop (both kinds) never locks and mends when closed; mismatch and leakage give the static offset
predicted by charge balance, to 1e-7 cycles, with the right sign; lock time and overshoot against the linear model (bandwidth up to fref/20:
overshoot within 0.03 of the step and lock time within 5 % + 1 cycle; at fref/10: 0.10 and 10 % + 1 cycle); presets ordered as named;
step-size independence (lock time and the whole event log bit-identical for steps from 1 to 1/256 and random steps); determinism; a random
sweep of 400 parameter sets with random kicks, N changes, loop breaks and resets (no NaN, no rail escape, time never backwards); 80 random
designs all lock; PFD pulse widths; cycle-slip bookkeeping; lock-detector hysteresis; kicks; histories, events and charge conservation;
the exact filter formulas against brute-force integration; the whole loop against an independent naive fixed-step simulator (the
difference halves when its step halves, in six cases including rails and cycle slips); the small-signal formulas and unit mapping.
The tests were also run against 30 deliberate breakages of the model (wrong sign, wrong factor, a missing term, a skipped step) and caught
all 30.

Node against a browser (node 26.5 and headless Chrome 159, the same scripted runs in both): every run without `wander` gave bit-identical
state, histories and event logs (kicks, N change, mismatch and leakage, presets, reset, slow switches, a rail, the loop cut). Runs with
`wander` on agreed to about 13 digits, not to the last bit. The cause is the engines, not the model: `Math.sin`, `cos`, `exp`, `expm1`,
`log` and `atan` return last-bit different values for some arguments in the two builds (measured directly). So the same code gives the
same physics everywhere, and the same bits within one engine; across engines expect many digits, not always the last one. Safari and
Firefox were not tried.
The waveforms were also looked at as plots (lock transient against the linear model, the scope picture REF/DIV/UP/DN/VCO/Vctrl while
acquiring, in lock, with mismatch, through a phase kick, with the loop cut, during cycle slips, and the dead zone).

Not checked: any real silicon or SPICE data (the comparison is against the model's own equations and an independent brute-force
integration of them), and how the scene uses the API (it did not exist yet when this was written).
