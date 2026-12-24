# The open-loop schematic, transcribed

Source: one Cadence schematic picture, annotated with its DC operating point (27 °C). This file is the authority for the open-loop sheets
(`tia/circuits/pd.js` sheet `pdm`, `bias.js`, `cg.js`, `dp.js`, `fol.js`) and for the operating points in `tia/content.js`.
Values are as printed. The print is tiny (0, 6 and 8 look alike), so every value was also checked by arithmetic: V = VG − VS, VD − VS,
P = V × I, side currents = sink current. `(~)` marks a digit that stays unclear; nothing was filled in by guessing.
All transistors are `nmos1v`. No PMOS, no feedback path. Widths, lengths and resistor values are **not printed**; resistances below are V ÷ I.
Whole-design check: the twelve branch currents (three bias columns, CG, six tails, two followers) add to 3.5797 mA, the same as VDC.

## Named nets

| net | DC voltage | where |
|---|---|---|
| VDD | 1 V | VDC |
| V_CG | 800 mV | middle of R0, R1; gate of CG |
| v_nbias | 609.58 mV | gate and drain of Nref; gate of all nine sinks |
| diff_vbias | 584.847 mV | middle of R24, R22; gate of da1_-; top of C1 |
| PD_in | 205.042 mV | PD, CP, source and body of CG, drain of sink |
| PD_in1 | 0 (I30 shows v=0) | I30, C19 only. No other wire with this name |
| output_CG | 584.855 mV | drain of CG, bottom of RL, gate of da1_+ |
| Vo+ / Vo- | 894.255 / 894.273 mV | stage 1 left / right drain |
| Vo2+ / Vo2- | 842.588 / 842.547 mV | stage 2 |
| Vo3+ / Vo3- | 859.42 / 859.523 mV | stage 3 |
| Vo4+ / Vo4- | 855.209 / 854.944 mV | stage 4 |
| Vo5+ / Vo5- | 855.179 / 855.855 mV | stage 5 |
| Vo6+ / Vo6- | 810.5 / 808.338 mV | stage 6 |
| Vo7+ / Vo7- | 207.618 / 206.116 mV | outputs |

The + net is always the LEFT drain, and the + net drives the next LEFT gate. Each stage inverts, so + and - swap meaning every stage.

## Two-terminal parts

| name | type | from → to | V | I | power | V ÷ I |
|---|---|---|---|---|---|---|
| R0 | resistor | VDD → V_CG | 200 mV | 40 µA | 8.00002 µW | 5 kΩ |
| R1 | resistor | V_CG → gnd | 800 mV | 40 µA | 32 µW | 20 kΩ |
| R23 | resistor | VDD → v_nbias | 390.42 mV | 195.21 µA | 76.2138 µW | 2 kΩ |
| R24 | resistor | VDD → diff_vbias | 415.153 mV | 51.8942 µA | 21.544 µW | 8 kΩ |
| R22 | resistor | diff_vbias → gnd | 584.847 mV | 51.8941 µA | 30.3501 µW | 11.27 kΩ |
| VDC | DC source | VDD → gnd | | −3.57972 mA | | |
| PD | current source, sine mark, arrow down | PD_in → gnd | 205.042 mV | not shown | | |
| CP | capacitor, 100 fF | PD_in → gnd | | | | |
| I30 | current source, pulse mark, arrow down | PD_in1 → gnd | 0 | not shown | | |
| C19 | capacitor, 100 fF | PD_in1 → gnd | | | | |
| RL | resistor | VDD → output_CG | 415.145 mV | 138.382 µA | 57.4484 µW | 3 kΩ |
| C1 | capacitor, 50 pF | diff_vbias → gnd | | | | |
| da1_R1 / da1_R2 | resistors | VDD → Vo+ / Vo- | 105.745 / 105.727 mV | 42.298 / 42.2907 µA | 4.4728 / 4.47125 µW | 2.5 kΩ |
| da2_R1 / da2_R2 | resistors | VDD → Vo2+ / Vo2- | 157.412 / 157.453 mV | 56.2185 / 56.2332 µA | 8.84944 / 8.85409 µW | 2.8 kΩ |
| da3_R1 / da3_R2 | resistors | VDD → Vo3+ / Vo3- | 140.58 / 140.477 mV | 54.0693 / 54.0295 µA | 7.60108 / 7.58989 µW | 2.6 kΩ |
| R3 / R2 | resistors | VDD → Vo4+ / Vo4- | 144.791 / 145.056 mV | 54.638 / 54.7379 µA | 7.91108 / 7.94004 µW | 2.65 kΩ |
| R5 / R4 | resistors | VDD → Vo5+ / Vo5- | 144.821 / 144.145 mV | 54.6496 / 54.3942 µA | 7.91444 / 7.84064 µW | 2.65 kΩ |
| R7 / R6 | resistors | VDD → Vo6+ / Vo6- | 189.5 / 191.662 mV | 54.1428 / 54.7605 µA | 10.2601 / 10.4955 µW | 3.5 kΩ |
| RL1 / RL2 | resistors | Vo7+ / Vo7- → gnd | 207.618 / 206.116 mV | 692.061 / 687.054 µA | 143.685 / 141.613 µW | 300 Ω |

## Transistors (all NMOS)

| name | drain | gate | source | body | I_D | V_GS | V_DS | g_m |
|---|---|---|---|---|---|---|---|---|
| Nref | v_nbias | v_nbias | gnd | gnd | 195.209 µA | 609.58 mV | 609.58 mV | 2.3596 mS |
| CG | output_CG | V_CG | PD_in | PD_in | 138.381 µA | 594.958 mV | 379.813 mV | 1.81551 mS |
| sink | PD_in | v_nbias | gnd | gnd | 138.382 µA | 609.58 mV | 205.042 mV | 1.75975 mS |
| da1_+ | Vo+ | output_CG | tail 1 | gnd | 42.2979 µA | 425.275 mV | 734.674 mV | 898.591 µS (~, the 8s print like 6s; it agrees with the matched right side) |
| da1_- | Vo- | diff_vbias | tail 1 | gnd | 42.2906 µA | 425.266 mV | 734.693 mV | 898.459 µS |
| da1_sink | tail 1 (159.581 mV) | v_nbias | gnd | gnd | 84.5886 µA | 609.58 mV | 159.581 mV | 1.02249 mS |
| da2_+ | Vo2+ | Vo+ | tail 2 | gnd | 56.2183 µA | 480.81 mV | 429.143 mV | 1.04275 mS |
| da2_- | Vo2- | Vo- | tail 2 | gnd | 56.2331 µA | 480.828 mV | 429.102 mV | 1.04298 mS |
| da2_sink | tail 2 (413.445 mV) | v_nbias | gnd | gnd | 112.452 µA | 609.58 mV | 413.445 mV | 1.32506 mS |
| da3_+ | Vo3+ | Vo2+ | tail 3 | gnd | 54.0692 µA | 476.584 mV | 493.416 mV | 1.09147 mS |
| da3_- | Vo3- | Vo2- | tail 3 | gnd | 54.0294 µA | 476.543 mV | 493.519 mV | 1.09078 mS |
| sink1 | tail 3 (366.004 mV) | v_nbias | gnd | gnd | 108.099 µA | 609.58 mV | 366.004 mV | 1.28159 mS |
| NM2 | Vo4+ | Vo3+ | tail 4 | gnd | 54.6379 µA | 479.83 mV | 475.619 mV | 1.10008 mS |
| NM3 | Vo4- | Vo3- | tail 4 | gnd | 54.7378 µA | 479.933 mV | 475.354 mV | 1.10181 mS (~) |
| NM1 | tail 4 (379.59 mV) | v_nbias | gnd | gnd | 109.376 µA | 609.58 mV | 379.59 mV | 1.2944 mS |
| NM4 | Vo5+ | Vo4+ | tail 5 | gnd | 54.6495 µA | 479.178 mV | 479.148 mV | 1.10055 mS |
| NM5 | Vo5- | Vo4- | tail 5 | gnd | 54.3941 µA | 478.914 mV | 479.825 mV | 1.09615 mS |
| NM0 | tail 5 (376.031 mV) | v_nbias | gnd | gnd | 109.044 µA | 609.58 mV | 376.031 mV | 1.29107 mS |
| NM7 | Vo6+ | Vo5+ | tail 6 | gnd | 54.1425 µA | 480.653 mV | 435.975 mV | 1.08891 mS |
| NM8 | Vo6- | Vo5- | tail 6 | gnd | 54.7601 µA | 481.33 mV | 433.813 mV | 1.0995 mS |
| NM9 | tail 6 (374.525 mV) | v_nbias | gnd | gnd | 108.903 µA | 609.58 mV | 374.525 mV | 1.2896 mS, fifth decimal unreadable |
| 3+ | VDD | Vo6+ | Vo7+ | gnd | 1.26398 mA | 602.881 mV (~) | 792.382 mV | 16.2159 mS |
| 3- | VDD | Vo6- | Vo7- | gnd | 1.25779 mA | 602.222 mV | 793.884 mV | 16.1601 mS |
| sink2 | Vo7+ | v_nbias | gnd | gnd | 571.921 µA | 609.58 mV | 207.618 mV | 6.8896 mS, last digit hidden by a pin |
| sink3 | Vo7- | v_nbias | gnd | gnd | 570.732 µA | 609.58 mV | 206.116 mV | 6.87?28 mS, fourth digit half hidden by a wire (5 or 6), so the page says 6.88 |

Stage names change half way in the print: stages 1 to 3 use da1, da2, da3 (stage 3's sink is `sink1`), stages 4 to 6 keep default names.

## How the page differs from the picture, on purpose
- Device names appear on hover, on selection and in the panel, not printed on the sheets (screen rule, SPEC section 5).
- v_nbias is drawn as a real wire between the sinks on the `cas` and `fol` sheets; the picture joins them by name only.
- Tail nodes have no name in the picture. The page calls them "tail node".
- The moving signals and read-outs come from `tia/model.js`, whose parameters are the sliders' own, not this operating point.
