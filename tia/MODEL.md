# tia/model.js: small-signal model of two TIAs

One file, no dependencies, no DOM. Browser global `TIAModel`; node `require('./tia/model.js')`. Tests: `node tia/model.test.js` (20 tests, about 5 s).
Everything is SI (ohm, F, S, A, V, Hz, W). Only the running simulation (`Sim`) counts time in bit periods. All values are typical, not a real design.

## 1. Usage

```js
const p = TIAModel.preset('openloop', 'target');      // or 'shunt'; returns a full parameter object
const a = TIAModel.analyze({ ...p, N: 5 });           // any missing parameter takes its default. About 0.2 ms: call it on slider input
a.z; a.bw; a.noise.inRms; a.power;                    // the four live read-outs
const sim = new TIAModel.Sim(p, { seed: 1 });
sim.step(bitsPerSecondOfWallTime * dt);               // every frame, about 0.2 ms per simulated bit
sim.at('vout', sim.t - delay);                        // volts, delay in bits (how far along the wire this point is)
sim.at('vout', sim.t - delay, true);                  // the same without noise
sim.set({ gm1: 1e-3 });                               // slider; also accepts { topology }, which starts from that topology's defaults
```

## 2. API

| Call | Returns |
|---|---|
| `analyze(params)` | object in section 4. `params` may be just `'shunt'` or `'openloop'` |
| `response(params, {f0=1e6, f1=1e10, n=200})` | typed arrays `f, mag` (ohm), `db` (relative to dc), `phase` (degrees, 0 at dc), `zin` (ohm), `inDensity` (A/√Hz referred through the gain at that f), `stages[k]` (transimpedance up to row k of `analyze().stages`) |
| `stepResponse(params, {n=2000, tEnd=3/bw})` | `t` (s), `nodes[name]` (V per A, linear, no noise), `riseTime` (10 to 90 %), `delay` (to 50 %), `overshoot` (fraction) |
| `design(topology, target)` | `{params, analysis, ok, met:{z,bw,noise,power}, misses:[text]}`; a shunt design that fails adds `zAtTargetBw` and `reason`. Up to about 0.3 s: call on a click, not per frame. Target fields: `z, bw, noise, power, vout, VDD, Cin`, and for shunt `cascode` (0/1), `Amax` (25 plain, 60 cascoded) |
| `meets(analysis, target)` | `{ok, met, misses}` |
| `cascadeBW(f, N)`, `cascadeFactor(N)` | f·√(2^(1/N) − 1), and the factor alone |
| `cascadeTrade(totalGain, gbw, Nmax=10)` | array of `{N, gain, fStage, bw}`: same gain and same gain-bandwidth per stage split over N stages |
| `params(p)`, `preset(topology, name)` | full parameter objects. Unknown keys are ignored; a non-finite value throws |
| `DEFAULTS, RANGES, PRESETS, TARGET, PER_BIT, MAXN` | constants. `RANGES[k] = [min, max]` for sliders; `N` is rounded and held to 1..10 |

`new Sim(params, {seed=1, histBits=64, pattern=null, limit=true})`. `pattern`: array of 0/1 that repeats; null is a 127-bit pseudo-random sequence.
- `step(bits)`, `reset(seed?)`, `set(params)`, `t` (now, in bits), `names`, `c.d` (derived device values), `noiseScale` (1 = true level; anything else must be labelled as exaggerated on the page), `bit(k)`, `iin(t)`.
- `at(node, t, clean=false)`: history reaches back `histBits` bits. `eye(node, count, delayBits, clean)`: traces two bits wide, `2*PER_BIT+1` samples each.
- Changing `N` or the topology clears the node history.

Nodes, and which way a "1" (photodiode pulls more current out of the input) moves them:

| shunt | openloop |
|---|---|
| `iin` 0 to Ipp (A) | `iin` |
| `vin` down (small) | `vin` down |
| `vcore` amplifier output, up | `vcg` common-gate drain, **down** (more current through the load) |
| `vout` buffer output, a 1 is up (the buffer inverts; with current flowing in, as the page draws it, the core falls and this rises) | `s1`..`sN` differential output of each pair, up; draw the two sides as ±v/2 |
| | `vout` differential, up |

Voltages are changes around the bias point, and the average photocurrent (Ipp/2) is assumed cancelled, so signals swing both ways around 0.

## 3. Parameters (default; slider range in `RANGES`)

Shared: `VDD` 1 V · `T` 300 K (noise only) · `gamma` 1 channel noise factor (2/3 long channel, 1 to 1.5 short) · `Cin` 100 fF · `fT` 60 GHz, effective, so gate capacitance Cgg = gm/(2π fT) ·
`gmF` 1.5 mS output device (follower, or the shunt design's buffer) · `gmIdF` 10 /V (8 in shunt) · `eta` 0.15 body effect · `RLoad` 100 kΩ · `CLoad` 50 fF · `kgm`, `kR` 1 (process shift: scales every gm / every resistor, bias currents and capacitances held) · `Vth` 0.3 V (headroom checks only) ·
`Ipp` 2.67 µA (0.4 V at 150 kΩ) · `rate` 400 Mb/s · `edge` 0.1 bit.

Shunt: `RB` 1.35 kΩ buffer load (gain gmF·RB, about 2) · `RF` 82 kΩ · `CF` 0 (0 to 10 fF) · `gm` 0.8 mS (gmn + gmp) · `A` 25 (output resistance ro = A/gm) · `cascode` 0 · `Cw` 8 fF at the amplifier output · `gmId` 20 /V.
Moving `gm` at fixed `A` makes the amplifier faster (ro falls); moving `A` at fixed `gm` makes it slower (gain-bandwidth stays).

Open loop: `gm1` 0.6 mS · `A1` 20 intrinsic gain · `gmId1` 15 /V · `RL` 7 kΩ · `CD` 8 fF · `gmIdB` 7 /V bias source (lower = quieter, more voltage) · `roB` 60 kΩ · `refLeg` 1 ·
`N` 6 · `gmS` 0.155 mS per side · `RS` 11.2 kΩ per side · `CS` 10 fF · `gmIdS` 8 /V.

## 4. What `analyze` returns

- `z, zdBohm, bw, peakingDb, riseTime` (0.35/bw estimate), `rin, rout, power, current, currents{}`.
- `noise`: `inRms, outRms, density0` (low-frequency A/√Hz), `avgDensity` (inRms/√bw), `by{}` in A rms per contributor. **Contributors add as squares.** Keys: shunt `RF, amp, out`; open loop `bias, cg, load, s1..sN, out`.
- `front`: `z, bw, f0, Q, poles[{re, im}]` (rad/s), `zero` (Hz or null), `peakingDb` (two-pole formula).
- `stages[]`: one row per block `{id, gain, unit, pole, z, bw, noise}`; `gain, pole` are its own, `z, bw` are up to and including it. Row 0 is `core` or `cg`; its `pole` is the front end's -3 dB frequency.
- `signal`: `voutPp` (linear), `qFactor` = Ipp/(2·inRms).
- `sensitivity`: `gm, R` = % change of gain per % change of every gm / every resistor; `low10, high10` = fractional gain change with gm and R both 10 % low / high.
- `headroom` (V left over; negative = does not fit), `checks[]` (plain-word warnings).
- shunt only, `core`: `A, ro, fA, gbw, Cf, Ci, CL, pm` (degrees), `fu`, `textbook{z, rin, f0}`, `zLimit`.
- open loop only: `pairs{N, gain, totalGain, fStage, shrink, bw, itail, vmax, headroom}`, `input{rinIdeal, pole, loadPole, gmB}`, `offset{outPerIn, inputAmpsPerVolt}` (a 1 mV reference error looks like `inputAmpsPerVolt`·1 mV of photocurrent).

## 5. Equations

**Front end**, both topologies: (G + sC)·[v1, v2] = injected currents. D(s) = det(G + sC) = c0 + c1 s + c2 s²; ω0 = √(c0/c2), Q = √(c0 c2)/c1.

**Shunt feedback.** Yf = 1/RF + s·Cf, go = gm/A, Cgg = gm/(2π fT).
- Plain stage: Cf = CF + Cgg/4 (its Cgd sits across R_F), Ci = Cin + 3Cgg/4. Cascoded: Cf = CF, Ci = Cin + 5Cgg/4. CL = Cw + buffer gate, its Cgd counted 1 + gain times. fA = go/(2π CL).
- D = s²(Ci CL + Ci Cf + Cf CL) + s[Ci go + (Ci + CL)/RF + Cf(gm + go)] + (gm + go)/RF
- |Zt| = |gm − Yf| / |D|. At dc: (A·RF − ro)/(1 + A). Zin at dc: (RF + ro)/(1 + A).
- Textbook limit (ro ≪ RF, Cf small), in `core.textbook`: Zt = RF·A/(1+A), Rin = RF/(1+A), ω0² = (1+A)·2π fA/(RF·Ci), and with τi = RF·Ci, τa = 1/(2π fA): Q = √((1+A) τi τa)/(τi + τa). Maximally flat at Q = 0.707, where τi/τa ≈ 2A.
- Peak height for Q > 0.707: Q/√(1 − 1/(4Q²)). Overshoot: exp(−πζ/√(1−ζ²)), ζ = 1/(2Q).
- Limit on gain at a bandwidth, `zLimit`: R_F ≲ A·fA/(2π Ci·BW²).
- Loop gain T(s) = gm·Yf / D(s with gm = 0), T(0) = A; phase margin where |T| = 1.
- Noise at the amplifier output: R_F, 4kT/RF·|gm + sCi|²/|D|²; channel, 4kTγ·gm·|sCi + Yf|²/|D|². At the input that is 4kT/RF plus (4kTγ/gm)·|1/RF + jω(Ci + Cf)|², so the channel part rises as (ωC)².

**Common gate.** g0 = gm1/A1, gb = 1/roB, I = gm1/gmId1, Ci = Cin + Cgg1, C2 = CD + gate of the first pair.
- G = [gm1 + g0 + gb, −g0; −(gm1 + g0), 1/RL + g0], C = diag(Ci, C2). Zin at dc = [(1 + RL·g0)/(gm1 + g0)] ∥ roB: about 1/gm1, raised by the load through ro. Input pole ≈ 1/(2π Rin Ci).
- Noise currents: bias source 4kTγ·I·gmIdB straight into the input; load 4kT/RL into the drain; channel 4kTγ·gm1 between the two nodes. The channel current circulates in the device, so at the input it is multiplied only by |gb + sCi|/|gm1 + g0| and matters at high frequency.

**Differential pair** (each): gain gmS·RS, pole 1/(2π RS·(CS + gate)), output noise 8kT(γ·gmS + 1/RS)·RS² through its own pole, tail current 2gmS/gmIdS, output limit ±Itail·RS. N identical stages: BW = f·√(2^(1/N) − 1).

**Common-source buffer** (shunt): gain gmF·(RB ∥ RLoad), Rout RB ∥ RLoad, pole 1/(2π Rout CLoad), noise 4kT(γ·gmF + 1/RB)·Rout², output limit ±I·RB.

**Followers** (open loop): gs = gmF(1 + eta) + 1/RLoad; gain gmF/gs, Rout 1/gs, pole gs/(2π CLoad), noise 4kT·1.5γ·gmF/gs² per leg, two legs.

**Totals.** Input-referred rms = √(∫ output noise density df)/|Zt(0)|, over all frequency (Simpson in ln f, 10 kHz to 10 THz), so the noise bandwidth is included. Power = VDD × sum of bias currents, each gm/(gm per ampere).

**Time domain.** The same matrix and poles, stepped with exact matrix exponentials (exact for straight-line input segments), 64 stored samples per bit, up to 16 substeps. Every noise source is a seeded Gaussian current of variance S/(2h) fed in at its own node, so the noise is filtered by the circuit exactly as the signal is. `limit: true` bends a pair's output as Itail·RS·tanh(…) and the shunt amplifier's at ±0.4 VDD.

## 6. Presets against the example target (150 kΩ, 300 MHz, 125 nA, 10 mW)

| Preset | Zt | BW | Noise | Power | |
|---|---|---|---|---|---|
| openloop `target` | 161 kΩ | 386 MHz | 99.5 nA | 0.61 mW | meets all four |
| shunt `target` (plain inverter, A = 25, R_F 82 kΩ, buffer gain 2) | 155 kΩ | 438 MHz | 26.9 nA | 0.23 mW | meets all four |
| shunt `single` (R_F 160 kΩ, buffer gain 1) | 152 kΩ | **259 MHz** | 16.1 nA | 0.23 mW | **misses bandwidth** |
| shunt `cascode` (A = 40, R_F 158 kΩ, buffer gain 1) | 153 kΩ | 461 MHz | 21.7 nA | 0.26 mW | meets all four (cascode headroom not checked) |

Why `single` misses: with a flat response the bandwidth cannot pass about √2·A/(2π R_F C_in), and the amplifier's own Cgd and output resistance take their share. More gm does not help, because Cgd grows with it.
The best this model finds with buffer gain 1 is 264 MHz at 150 kΩ, or 129 kΩ at 300 MHz. The way out used by default is a smaller R_F followed by a gain of 2, which is also what the buffer schematic draws.
At 100 fF shunt feedback therefore wins on noise (27 against 100 nA) and gain spread (+10 % on gm and R: +34 %, against +246 %). The open loop keeps its speed better as C_in grows: at 200 fF it has 294 MHz against 229 MHz.
`single` and `cascode` also trip the buffer clipping check at 0.4 Vpp: 670 Ω drops only 0.13 V.
In the open-loop chain the largest single noise term here is the first pair, then the bias source, so gain before the first pair is what buys noise.

Other presets. Shunt: `peaking` (Q 1.27, slow amplifier), `compensated` (same with C_F = 10 fF, Q 0.72, less bandwidth), `fast` (R_F 20 kΩ). Open loop: `lowNoise`, `threeStages`, `fast`.

## 7. Left out

- 1/f noise, photodiode shot noise (roughly 10 to 15 nA for these pulses: add separately), correlated gate noise, resistor-mismatch and random offset (only the gain an offset sees is given), noise of the reference voltage, supply noise.
- Extra poles: cascode node, tail node, resistor parasitics, bond wire. A real shunt-feedback loop therefore has less phase margin than shown; this one has two poles and can never oscillate.
- Miller multiplication of Cgd in the pairs and in the common-gate load; lump it into `CS`, `CD` if wanted. The follower's gate load is not counted separately.
- In cascode mode the noise and voltage of the cascode devices are not counted. The model does not check their headroom.
- `A`, `gmId…`, `fT` and `Vth` are independent inputs, not tied by a device model. Large-signal bending is a tanh, not a transistor curve. The dc photocurrent and the loop that cancels it are not modelled.
- `kgm`/`kR` are uniform shifts with no bias tracking; a constant-gm bias would shrink the open-loop spread a lot. Worth saying in the comparison.
