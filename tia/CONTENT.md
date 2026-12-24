# tia/content.js: every word of the "Inside the TIA" view

Data only. Browser: global `TIAContent`. Node: `require("./tia/content.js")`. Check after any edit: `node tia/content.test.js` (must end `FAILURES 0`).
Rendering rules are those of `pll/CONTENT.md` (innerHTML for text, `plain()` for labels, side panel only, same reveal order). Block fields are identical to the PLL's.
Plain text, safe for labels: `id name short role label hint`. All else may hold `<b> <sub> <sup>`, including `qa[].q`, `glossary[].term`, `typical`.

## What differs from PLLContent
```
topologies.shunt | .open   { id, name, short, blocks[] in signal order, one, how[3], say }
blocks[id].topology        "both" | "shunt" | "open"
blocks[id].sheet           schematic the block is drawn on = prefix of its device ids ("" for tia)
compare                    { title, one, columns, rows[8]{ id, name, shunt, open, edge: shunt|open|even }, note, qa[8], say }
tours.shunt | .open        { name, offer, stops[]{ at: block or part id, colour, text }, end }
controls[]                 { id, topology, param, label, hint, ends[2], see, why }
readouts[]                 { id, name, unit, one }       ids: zt bw noise power peak eye pulse
target                     example target in SI units     views[3]  the note tying this view to the other two
```
No `levels traces scope lock`. Colour ids: `cur` #ffd27a · `sig` #f4f1e4 · `pos` #ff8a5c · `neg` #5aa2ff · `ref` #b9a4ff · `bias` #7fe3f0 · `bad` #ffcb1f.
Control ids: both: `cin` `light`; shunt: `rf` `gain` `amp` `cf`; open: `gm` `rd` `stages` `rl`.
`controls[].param` is the parameter to set in `tia/model.js`. The see texts were compared with that model; keep the other parameters fixed when a slider moves.

## Matching the model's signs and names (read this before wiring)
- Topology `open` here is `openloop` in the model. The model's RL is R_D here; its RS is R_L of a gain stage.
- Shunt words and schematics have photocurrent flowing INTO the input; the model has it pulled OUT. The circuit is linear there, so show `−vin` and `−vcore`. The open-loop schematic pulls it OUT like the model: no flip, `vcg` falls for a 1. `vout` and `s1..sN` keep their sign: up for a 1 in both.
- The shunt buffer is a common-source stage in the drawing and in the model: gain gmF·RB, about 2 by default. An NMOS follower has no headroom from 0.5 V on a 1 V supply.
- Wires to model nodes: iin, pdin → vin, sf_out → vcore, out → vout, cg_out → vcg, skp/skn → ±sK/2 for odd K and ∓sK/2 for even K, outp/outn → ∓vout/2.

## Blocks
| id | Block | Topology | Sheet | File |
|---|---|---|---|---|
| `tia` | The whole TIA | both | none (chain view) |  |
| `pd` | Photodiode as a source | shunt | pd | tia/circuits/pd.js |
| `sf` | Core amplifier | shunt | sf | tia/circuits/sf.js |
| `rf` | Feedback resistor | shunt | sf | tia/circuits/sf.js |
| `cf` | Feedback capacitor | shunt | sf | tia/circuits/sf.js |
| `sfb` | Output buffer | shunt | sfb | tia/circuits/sf.js |
| `pdm` | Photodiode model | open | pdm | tia/circuits/pd.js |
| `bias` | Bias network | open | bias | tia/circuits/bias.js |
| `cg` | Common-gate input stage | open | cg | tia/circuits/cg.js |
| `ref` | Reference for the first pair | open | bias | tia/circuits/bias.js |
| `dp` | Differential gain stage | open | dp | tia/circuits/dp.js |
| `cas` | Cascade of six stages | open | cas | tia/circuits/dp.js |
| `fol` | Source followers | open | fol | tia/circuits/fol.js |

`sf`, `rf` and `cf` are three content blocks on ONE schematic (sheet `sf`): opening any of them shows the same drawing with that block's parts highlighted.

## Device ids (the contract for the circuit builders)
Draw every device not marked optional. Kinds are kit symbols, except `vsource` (a circle with plus on top, drawn in `bias.js`), which the kit does not have.
The open-loop sheets copy one real schematic, device for device and with its names: `tia/REPORT_SCHEMATIC.md` is the authority. Each open-loop device also has `op`, its DC operating point there.
Shared wires, used across sheets: `vdd` `gnd` `iin` `sf_out` `out` (shunt) · `pdin` (PD_in) `vcgb` (V_CG) `vnbias` (v_nbias) `cg_out` (output_CG) `vref` (diff_vbias) `s1p` `s1n` … `s6p` `s6n` (Vo+ Vo- … Vo6+ Vo6-) `outp` `outn` (Vo7+ Vo7-).
`cas` shows all six stages at transistor level, three over three; `dp` is stage 1 alone, larger. One function (`cell` in `dp.js`) draws every stage.
The `p` wire is always the LEFT drain (the schematic's + name). Stages invert, so it rises for a 1 only for odd stages; wire colour follows the direction, not the name.
`bias` and `ref` are two content blocks on ONE sheet (`bias`), like `sf`, `rf`, `cf`.

### pd: Photodiode as a source (sheet `pd`)

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `pd.bias` | Photodiode bias terminal | port | a → pd.vb |  | yes |
| `pd.i_sig` | Photocurrent | isource | a → pd.vb, b → iin |  | yes |
| `pd.c_d` | Junction capacitance | capacitor | a → iin, b → pd.vb |  | yes |
| `pd.c_par` | Pad and wiring capacitance | capacitor | a → iin, b → gnd |  | yes |

Local wires: `pd.vb` Photodiode bias (bias)

### sf: Core amplifier (sheet `sf`)

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `sf.m_amp` | Amplifier NMOS | nmos | d → sf_out, g → iin, s → gnd |  | yes |
| `sf.m_amp_p` | Amplifier PMOS | pmos | s → vdd, g → iin, d → sf_out |  | yes |

### rf: Feedback resistor (sheet `sf`)

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `sf.rf` | Feedback resistor | resistor | a → sf_out, b → iin |  | yes |

### cf: Feedback capacitor (sheet `sf`)

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `sf.cf` | Feedback capacitor | capacitor | a → sf_out, b → iin |  | optional |

### sfb: Output buffer (sheet `sfb`)

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `sfb.m1` | Buffer NMOS | nmos | d → out, g → sf_out, s → gnd |  | yes |
| `sfb.rl` | Buffer load resistor | resistor | a → vdd, b → out |  | yes |
| `sfb.c_l` | Load capacitance | capacitor | a → out, b → gnd |  | yes |

### pdm: Photodiode model (sheet `pdm`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `pdm.pd` | PD | isource | a → pdin, b → gnd |
| `pdm.cp` | CP | capacitor | a → pdin, b → gnd |
| `pdm.i30` | I30 | isource | a → pdm.in1, b → gnd |
| `pdm.c19` | C19 | capacitor | a → pdm.in1, b → gnd |

Local wires: `pdm.in1` PD_in1

### bias: Bias network (sheet `bias`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `bias.r0` | R0 | resistor | a → vdd, b → vcgb |
| `bias.r1` | R1 | resistor | a → vcgb, b → gnd |
| `bias.r23` | R23 | resistor | a → vdd, b → vnbias |
| `bias.nref` | Nref | nmos | d → vnbias, g → vnbias, s → gnd |
| `bias.vdc` | VDC | vsource | a → vdd, b → gnd |

### cg: Common-gate input stage (sheet `cg`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `cg.rl` | RL | resistor | a → vdd, b → cg_out |
| `cg.cg` | CG | nmos | d → cg_out, g → vcgb, s → pdin |
| `cg.sink` | sink | nmos | d → pdin, g → vnbias, s → gnd |

### ref: Reference for the first pair (sheet `bias`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `bias.r24` | R24 | resistor | a → vdd, b → vref |
| `bias.r22` | R22 | resistor | a → vref, b → gnd |

### dp: Differential gain stage (sheet `dp`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `dp.m1` | da1_+ | nmos | d → s1p, g → cg_out, s → dp.tail |
| `dp.m2` | da1_- | nmos | d → s1n, g → vref, s → dp.tail |
| `dp.r1` | da1_R1 | resistor | a → vdd, b → s1p |
| `dp.r2` | da1_R2 | resistor | a → vdd, b → s1n |
| `dp.sink` | da1_sink | nmos | d → dp.tail, g → vnbias, s → gnd |
| `dp.c1` | C1 | capacitor | a → vref, b → gnd |

Local wires: `dp.tail` Tail node

### cas: Cascade of six stages (sheet `cas`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `cas.s1_l` | da1_+ | nmos | d → s1p, g → cg_out, s → cas.t1 |
| `cas.s1_r` | da1_- | nmos | d → s1n, g → vref, s → cas.t1 |
| `cas.s1_rl` | da1_R1 | resistor | a → vdd, b → s1p |
| `cas.s1_rr` | da1_R2 | resistor | a → vdd, b → s1n |
| `cas.s1_s` | da1_sink | nmos | d → cas.t1, g → vnbias, s → gnd |
| `cas.c1` | C1 | capacitor | a → vref, b → gnd |
| `cas.s2_l` | da2_+ | nmos | d → s2p, g → s1p, s → cas.t2 |
| `cas.s2_r` | da2_- | nmos | d → s2n, g → s1n, s → cas.t2 |
| `cas.s2_rl` | da2_R1 | resistor | a → vdd, b → s2p |
| `cas.s2_rr` | da2_R2 | resistor | a → vdd, b → s2n |
| `cas.s2_s` | da2_sink | nmos | d → cas.t2, g → vnbias, s → gnd |
| `cas.s3_l` | da3_+ | nmos | d → s3p, g → s2p, s → cas.t3 |
| `cas.s3_r` | da3_- | nmos | d → s3n, g → s2n, s → cas.t3 |
| `cas.s3_rl` | da3_R1 | resistor | a → vdd, b → s3p |
| `cas.s3_rr` | da3_R2 | resistor | a → vdd, b → s3n |
| `cas.s3_s` | sink1 | nmos | d → cas.t3, g → vnbias, s → gnd |
| `cas.s4_l` | NM2 | nmos | d → s4p, g → s3p, s → cas.t4 |
| `cas.s4_r` | NM3 | nmos | d → s4n, g → s3n, s → cas.t4 |
| `cas.s4_rl` | R3 | resistor | a → vdd, b → s4p |
| `cas.s4_rr` | R2 | resistor | a → vdd, b → s4n |
| `cas.s4_s` | NM1 | nmos | d → cas.t4, g → vnbias, s → gnd |
| `cas.s5_l` | NM4 | nmos | d → s5p, g → s4p, s → cas.t5 |
| `cas.s5_r` | NM5 | nmos | d → s5n, g → s4n, s → cas.t5 |
| `cas.s5_rl` | R5 | resistor | a → vdd, b → s5p |
| `cas.s5_rr` | R4 | resistor | a → vdd, b → s5n |
| `cas.s5_s` | NM0 | nmos | d → cas.t5, g → vnbias, s → gnd |
| `cas.s6_l` | NM7 | nmos | d → s6p, g → s5p, s → cas.t6 |
| `cas.s6_r` | NM8 | nmos | d → s6n, g → s5n, s → cas.t6 |
| `cas.s6_rl` | R7 | resistor | a → vdd, b → s6p |
| `cas.s6_rr` | R6 | resistor | a → vdd, b → s6n |
| `cas.s6_s` | NM9 | nmos | d → cas.t6, g → vnbias, s → gnd |

Local wires: `cas.t1` Tail node 1 · `cas.t2` Tail node 2 · `cas.t3` Tail node 3 · `cas.t4` Tail node 4 · `cas.t5` Tail node 5 · `cas.t6` Tail node 6

### fol: Source followers (sheet `fol`)

| id | name | kind | pins → wires |
|---|---|---|---|
| `fol.m1` | 3+ | nmos | d → vdd, g → s6p, s → outp |
| `fol.m2` | 3- | nmos | d → vdd, g → s6n, s → outn |
| `fol.i1` | sink2 | nmos | d → outp, g → vnbias, s → gnd |
| `fol.i2` | sink3 | nmos | d → outn, g → vnbias, s → gnd |
| `fol.r1` | RL1 | resistor | a → outp, b → gnd |
| `fol.r2` | RL2 | resistor | a → outn, b → gnd |


## Physics the words rely on (the model must agree)
- Shunt feedback, one-pole amplifier A/(1 + s/ω_A): Z_T = −R_F·A / [ (1 + s/ω_A)(1 + sR_F(C_in + C_F)) + A(1 + sR_F·C_F) ].
  With C_F = 0: ω0² = (1 + A)ω_A/(R_F·C_in), Q = √((1 + A)·ω_A·R_F·C_in)/(1 + ω_A·R_F·C_in). Q = 1/√2 when ω_A·R_F·C_in = A + √(A² − 1) ≈ 2A, and then f3dB = f0 ≈ √2·A/(2πR_F·C_in).
  Limit: R_F ≤ A·f_A/(2π·C_in·f3dB²).
- Shunt noise, A²/Hz: 4kT/R_F + (4kTγ/g_m)·(1/R_F² + (ωC_in)²), γ = 1.
- Common gate: R_in ≈ 1/g_m, Z_T = R_D/(1 + sC_in/g_m) and it does not invert. Noise: 4kTγ·g_m,bias + 4kT/R_D + (first pair)/R_D² + (4kTγ/g_m)(ωC_in)².
  **Correction to SPEC section 12:** the common-gate device's own noise does NOT add directly at the input at low frequency. It circulates inside the transistor and appears only through C_in, growing as f². The bias source and R_D are the ones that add directly.
- Cascade: A^N and f_stage·√(2^(1/N) − 1). Follower: gain g_m/(g_m + g_mb + 1/R_load), about 0.8.
- C1 goes from diff_vbias to ground, as in the schematic. The words say what that costs: output_CG follows VDD through RL and the reference does not.
- Quoted together as a typical set: g_m 1 mS at 0.1 mA, R_D 3 kΩ, six stages of gain 2 (4 kΩ, 45 fF, 880 MHz), follower 0.8: about 154 kΩ and about 300 MHz with a 1.6 GHz input pole.
