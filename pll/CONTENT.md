# pll/content.js: every word of the "Inside the PLL" view

Data only. Browser: global `PLLContent`. Node: `require("./pll/content.js")`. Check after any edit: `node pll/content.test.js` (must end `FAILURES 0`).

## Rules for whoever renders it
- Strings may contain `<b>`, `<sub>`, `<sup>` and `&nbsp;` only. Insert them with `innerHTML`; they are written in the file, never user input. `PLLContent.plain(s)` strips tags for aria-labels and canvas text.
- Plain text only (safe for `textContent` and in-scene labels): every `id`, `name`, `short`, `label`, block `role`, `hint`, `shade`, `hex`. Exception: `glossary[].term` and `typical` labels may carry `<sub>`.
- Nothing here goes on top of the 3D view except `blocks[id].short` (block label) and a device or wire `name` on hover or select. Everything else belongs in the side panel.
- Progressive disclosure, in this order: `one` → `like` → `system` + `key` → `watch` → (after Open it up) `transistor` + `devices` → `wrong` → `qa` → `deeper` → `say`. `deeper`, `typical`, `glossary` are closed by default.
- Show `meta.model`, `meta.real` and `meta.typical` once each in the panel, nowhere else.

## Shape
```
PLLContent = {
  meta      { title, lead, model, real, typical }
  levels    { title, intro, items[3]{ id: system|transistor|physical, name, also, asks, text, here, drawn }, example{ title, steps[3] }, note, say }
  colours   [7]{ id, name, hex, shade, means }            // ids: ref vco div up dn ctrl bad (hex from SPEC section 4)
  nets      [ ]{ id, name, colour, one }                  // wires shared between blocks
  parts     [ ]{ id, name, colour?, text }                // clickable things in the loop view that are not blocks
  tour      { name, offer, stops[ ]{ at, colour, text }, end }   // at = block id or part id; one sentence per stop
  controls  [ ]{ id, label, hint, see, why, options?[{id,label}], ends?[2], optional? }
  traces    [3]{ id, name, one }      scope { name, one, rows[4]{ id, name, one }, read[3] }      lock { locked, pulling, lost, open, slip, rail }{ name, one }
  ui        { button texts, sections{ heading for each field }, levelTag, selectHint, deviceHint }
  glossary  [ ]{ id, term, means }
  order     [9 block ids]      alias { other name: block id }
  blocks[id] {
    id, name, short, role, file,            // file = the circuit file that draws its schematic
    one, like,
    system[3..5], key{ formula, reading },
    transistor[3..6],                       // written in drawing order: follow it and you have drawn the schematic
    groups[ ]{ id, name, one },             // a sub-schematic or a set of devices (an opened gate, one inverter)
    nets[ ]{ id, name, colour, one },       // wires local to the block
    devices[ ]{ id, name, kind, pins{ pin: net id }, group?, optional?, role, bigger },
    typical[ ][label, value],
    watch[2..5], wrong[3..5],
    qa[5..8]{ level: system|transistor, q, a },   deeper[ ]{ q, a },   // deeper = harder follow-ups, extra to SPEC section 9
    say
  }
  block(idOrAlias) → block | null
  find(id) → { kind: device|group|net, block, item } | null
  plain(html) → text
}
```
Extras beyond SPEC section 9, all optional to show: `deeper`, `typical`, `groups`, `nets`, `pins`, `parts`, `controls`, `traces`, `scope`, `lock`, `ui`, `glossary`.

## Block ids
| id | Block | Schematic drawn by | Also answers to |
|---|---|---|---|
| `pll` | The whole PLL | none (loop view) | all, loop |
| `ref` | Reference crystal | `pll/circuits/buffer.js` | crystal, xtal, reference |
| `pfd` | Phase-frequency detector | `pll/circuits/pfd.js` |  |
| `cp` | Charge pump | `pll/circuits/cp.js` | chargepump, pump |
| `lf` | Loop filter | `pll/circuits/filter.js` | filter, loopfilter |
| `vco` | Voltage-controlled oscillator | `pll/circuits/vco.js` |  |
| `div` | Divider | `pll/circuits/divider.js` | divider |
| `buf` | Output buffer | `pll/circuits/buffer.js` | buffer, output |
| `world` | Supply and the outside world | `pll/circuits/buffer.js` | supply, outside |

`ref`, `buf` and `world` are three content blocks drawn in one file (`pll/circuits/buffer.js`, SPEC section 7 last row): three areas of one sheet.

## Controls and the simulation
`controls[].id` → `pll/sim.js`: `restart` reset() · `kick` kick("freq", x) · `n` setN · `speed` preset({speed}) with option ids `slow medium fast` · `damping` preset({damping}) with option ids `underdamped wellDamped overdamped` · `break` loop "cut" · `mismatch` set({mismatch}) · `leak` set({leak}) · optional: `hold` loop "hold", `deadzone` tOn above tReset, `wander` set({wander}).
The `break` text describes loop "cut" (UP stuck high, control voltage to the top rail). If the UI wires that button to "hold", use the `hold` text.

## Device ids (the contract for the circuit builders)
Use these ids for picking and for `PLLContent.find(id)`. `kind` is the symbol name in `fx/kit.js` (`FX.sym`) and `pins` use the kit's pin names, except `div2` (draw a `dff` with its inverted output wired to D), `amp` (op-amp triangle: plus, minus, out) and `diode`, which the kit does not have. `spiral` has an extra pin `ct`, the centre tap. Wires named without a dot are shared (`vdd gnd clk_ref clk_div up dn ctrl vco_p vco_n clk_out`). Draw every device not marked optional; the text in `transistor` describes exactly those.

### ref: Reference crystal

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `ref.xtal` | Quartz crystal | crystal | a → ref.xi, b → ref.xo |  | yes |
| `ref.mp` | Oscillator PMOS | pmos | s → vdd, g → ref.xi, d → ref.xo |  | yes |
| `ref.mn` | Oscillator NMOS | nmos | d → ref.xo, g → ref.xi, s → gnd |  | yes |
| `ref.r_fb` | Feedback resistor | resistor | a → ref.xo, b → ref.xi |  | yes |
| `ref.c1` | Load capacitor, input side | capacitor | a → ref.xi, b → gnd |  | yes |
| `ref.c2` | Load capacitor, output side | capacitor | a → ref.xo, b → gnd |  | yes |
| `ref.buf` | Squaring buffer | inverter | in → ref.xo, out → clk_ref |  | yes |

Local wires: `ref.xi` Crystal input pin (ref) · `ref.xo` Crystal output pin (ref)

### pfd: Phase-frequency detector
Groups: `pfd.nand` One NAND gate, opened

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `pfd.ff_ref` | Reference flip-flop | dff | d → vdd, clk → clk_ref, q → up, r → pfd.rst |  | yes |
| `pfd.ff_div` | Divider flip-flop | dff | d → vdd, clk → clk_div, q → dn, r → pfd.rst |  | yes |
| `pfd.and` | Reset gate (AND) | and | a → up, b → dn, out → pfd.both |  | yes |
| `pfd.delay` | Reset delay | delay | in → pfd.both, out → pfd.rst |  | yes |
| `pfd.nand.mp_a` | NAND pull-up A (PMOS) | pmos | s → vdd, g → pfd.nand.a, d → pfd.nand.y | pfd.nand | yes |
| `pfd.nand.mp_b` | NAND pull-up B (PMOS) | pmos | s → vdd, g → pfd.nand.b, d → pfd.nand.y | pfd.nand | yes |
| `pfd.nand.mn_a` | NAND pull-down A (NMOS) | nmos | d → pfd.nand.y, g → pfd.nand.a, s → pfd.nand.x | pfd.nand | yes |
| `pfd.nand.mn_b` | NAND pull-down B (NMOS) | nmos | d → pfd.nand.x, g → pfd.nand.b, s → gnd | pfd.nand | yes |

Local wires: `pfd.both` Both high · `pfd.rst` Reset · `pfd.nand.a` NAND input A · `pfd.nand.b` NAND input B · `pfd.nand.y` NAND output · `pfd.nand.x` Stack node

### cp: Charge pump
Groups: `cp.bias` Bias mirrors

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `cp.m_up_src` | UP current source (PMOS) | pmos | s → vdd, g → cp.vbp, d → cp.x |  | yes |
| `cp.m_up_sw` | UP switch (PMOS) | pmos | s → cp.x, g → cp.upb, d → ctrl |  | yes |
| `cp.m_dn_sw` | DN switch (NMOS) | nmos | d → ctrl, g → dn, s → cp.y |  | yes |
| `cp.m_dn_src` | DN current source (NMOS) | nmos | d → cp.y, g → cp.vbn, s → gnd |  | yes |
| `cp.i_ref` | Reference current | isource | a → vdd, b → cp.vbn | cp.bias | yes |
| `cp.m_bias_n` | NMOS bias transistor | nmos | d → cp.vbn, g → cp.vbn, s → gnd | cp.bias | yes |
| `cp.m_bias_n2` | Mirror leg (NMOS) | nmos | d → cp.vbp, g → cp.vbn, s → gnd | cp.bias | yes |
| `cp.m_bias_p` | PMOS bias transistor | pmos | s → vdd, g → cp.vbp, d → cp.vbp | cp.bias | yes |

Local wires: `cp.upb` UP, inverted (up) · `cp.x` Node behind the UP switch (ctrl) · `cp.y` Node behind the DN switch (ctrl) · `cp.vbp` PMOS bias voltage · `cp.vbn` NMOS bias voltage

### lf: Loop filter

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `lf.r` | Resistor R | resistor | a → ctrl, b → lf.mid |  | yes |
| `lf.c1` | Main capacitor C1 | capacitor | a → lf.mid, b → gnd |  | yes |
| `lf.c2` | Ripple capacitor C2 | capacitor | a → ctrl, b → gnd |  | yes |

Local wires: `lf.mid` Stored voltage (ctrl)

### vco: Voltage-controlled oscillator
Groups: `vco.ring` The other kind: a ring oscillator

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `vco.l` | Spiral inductor | spiral | a → vco_p, b → vco_n, ct → vdd |  | yes |
| `vco.var1` | Varactor, plus side | varactor | a → vco_p, b → ctrl |  | yes |
| `vco.var2` | Varactor, minus side | varactor | a → vco_n, b → ctrl |  | yes |
| `vco.m1` | Cross-coupled NMOS, plus side | nmos | d → vco_p, g → vco_n, s → vco.tail |  | yes |
| `vco.m2` | Cross-coupled NMOS, minus side | nmos | d → vco_n, g → vco_p, s → vco.tail |  | yes |
| `vco.m_tail` | Tail current source | nmos | d → vco.tail, g → vco.bias, s → gnd |  | yes |
| `vco.c_bank` | Capacitor bank (coarse tuning) | capacitor | a → vco_p, b → vco_n |  | optional |
| `vco.ring.inv1` | Ring inverter 1 | inverter | in → vco.ring.c, out → vco.ring.a | vco.ring | optional |
| `vco.ring.inv2` | Ring inverter 2 | inverter | in → vco.ring.a, out → vco.ring.b | vco.ring | optional |
| `vco.ring.inv3` | Ring inverter 3 | inverter | in → vco.ring.b, out → vco.ring.c | vco.ring | optional |

Local wires: `vco.tail` Tail node · `vco.bias` Tail bias voltage · `vco.ring.a` Ring node A (vco) · `vco.ring.b` Ring node B (vco) · `vco.ring.c` Ring node C (vco)

### div: Divider
Groups: `div.latch` One CML latch, opened

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `div.s1` | First divide-by-2 | div2 | clk → vco_p, q → div.q1 |  | yes |
| `div.s2` | Second divide-by-2 | div2 | clk → div.q1, q → div.q2 |  | yes |
| `div.s3` | Third divide-by-2 | div2 | clk → div.q2, q → clk_div |  | yes |
| `div.latch.m_tail` | Latch tail current source | nmos | d → div.latch.tail, g → div.latch.bias, s → gnd | div.latch | yes |
| `div.latch.m_ck` | Clock transistor, sample | nmos | d → div.latch.s, g → div.latch.ck, s → div.latch.tail | div.latch | yes |
| `div.latch.m_ckb` | Clock transistor, hold | nmos | d → div.latch.h, g → div.latch.ckb, s → div.latch.tail | div.latch | yes |
| `div.latch.m_d` | Sampling transistor, D side | nmos | d → div.latch.qb, g → div.latch.d, s → div.latch.s | div.latch | yes |
| `div.latch.m_db` | Sampling transistor, inverted D side | nmos | d → div.latch.q, g → div.latch.db, s → div.latch.s | div.latch | yes |
| `div.latch.m_h1` | Hold transistor 1 | nmos | d → div.latch.qb, g → div.latch.q, s → div.latch.h | div.latch | yes |
| `div.latch.m_h2` | Hold transistor 2 | nmos | d → div.latch.q, g → div.latch.qb, s → div.latch.h | div.latch | yes |
| `div.latch.r1` | Load resistor, inverted output | resistor | a → vdd, b → div.latch.qb | div.latch | yes |
| `div.latch.r2` | Load resistor, output | resistor | a → vdd, b → div.latch.q | div.latch | yes |

Local wires: `div.q1` After stage 1 (div) · `div.q2` After stage 2 (div) · `div.latch.ck` Latch clock (vco) · `div.latch.ckb` Latch clock, inverted (vco) · `div.latch.d` Latch input D (div) · `div.latch.db` Latch input D, inverted (div) · `div.latch.q` Latch output Q (div) · `div.latch.qb` Latch output Q, inverted (div) · `div.latch.s` Sampling pair source · `div.latch.h` Hold pair source · `div.latch.tail` Tail node · `div.latch.bias` Tail bias voltage

### buf: Output buffer
Groups: `buf.inv1` First inverter (smallest) · `buf.inv2` Second inverter (about 4 times wider) · `buf.inv3` Last inverter (about 16 times wider)

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `buf.c_ac` | Coupling capacitor | capacitor | a → vco_p, b → buf.g1 |  | yes |
| `buf.r_fb` | Bias resistor | resistor | a → buf.g1, b → buf.n1 |  | yes |
| `buf.inv1.mp` | Inverter 1 PMOS | pmos | s → vdd, g → buf.g1, d → buf.n1 | buf.inv1 | yes |
| `buf.inv1.mn` | Inverter 1 NMOS | nmos | d → buf.n1, g → buf.g1, s → gnd | buf.inv1 | yes |
| `buf.inv2.mp` | Inverter 2 PMOS | pmos | s → vdd, g → buf.n1, d → buf.n2 | buf.inv2 | yes |
| `buf.inv2.mn` | Inverter 2 NMOS | nmos | d → buf.n2, g → buf.n1, s → gnd | buf.inv2 | yes |
| `buf.inv3.mp` | Inverter 3 PMOS | pmos | s → vdd, g → buf.n2, d → clk_out | buf.inv3 | yes |
| `buf.inv3.mn` | Inverter 3 NMOS | nmos | d → clk_out, g → buf.n2, s → gnd | buf.inv3 | yes |

Local wires: `buf.g1` First inverter input (vco) · `buf.n1` After inverter 1 (vco) · `buf.n2` After inverter 2 (vco)

### world: Supply and the outside world
Groups: `world.reg` Regulator for the VCO

| id | name | kind | pins → wires | group | must draw |
|---|---|---|---|---|---|
| `world.vdd` | Supply pin (VDD) | port | a → world.vdd_board |  | yes |
| `world.gnd` | Ground pin | port | a → world.gnd_board |  | yes |
| `world.l_vdd` | Package inductance, supply side | inductor | a → world.vdd_board, b → vdd |  | yes |
| `world.l_gnd` | Package inductance, ground side | inductor | a → gnd, b → world.gnd_board |  | yes |
| `world.c_dec` | Decoupling capacitor | capacitor | a → vdd, b → gnd |  | yes |
| `world.reg_pass` | Regulator pass transistor | pmos | s → vdd, g → world.gate, d → world.vdd_clean | world.reg | yes |
| `world.reg_amp` | Regulator amplifier | amp | plus → world.vdd_clean, minus → world.vref, out → world.gate | world.reg | yes |
| `world.esd` | Protection diodes | diode | a → gnd, b → vdd |  | optional |

Local wires: `world.vdd_board` Board supply · `world.gnd_board` Board ground · `world.vdd_clean` Clean VCO supply · `world.vref` Reference voltage · `world.gate` Pass gate

## Schematic notes (what the drawings must show to agree with the text)
- **cp**: drain-switched stack, top to bottom: VDD, `cp.m_up_src`, `cp.m_up_sw`, `ctrl`, `cp.m_dn_sw`, `cp.m_dn_src`, ground. The PMOS switch gate is `cp.upb` (UP inverted; the inverter itself is not a listed device, a small bubble or inverter mark is enough). A current source carries current only while its switch is closed (glow follows the switch). In the overlap, charge runs VDD to ground past the output.
- **lf**: `ctrl` → R → `lf.mid` → C1 → ground, and C2 from `ctrl` to ground. No transistors.
- **vco**: NMOS-only cross-coupled pair, tail source at the bottom, spiral centre tap to VDD, so the outputs swing around VDD and go above it. Varactors from each output to `ctrl`; higher `ctrl` = less capacitance = faster. Ring oscillator and capacitor bank are optional.
- **pfd**: gate level `pfd.ff_ref`, `pfd.ff_div` (D tied to VDD), `pfd.and`, `pfd.delay`; then the opened NAND2 `pfd.nand.*`: two PMOS in parallel, two NMOS in series with `pfd.nand.mn_b` next to ground.
- **div**: three divide-by-2 stages, then one opened CML latch `div.latch.*`: D high pulls QB low through `div.latch.r1`; hold pair gates cross to the opposite output.
- **buf**: `vco_p` → `buf.c_ac` → `buf.g1`; `buf.r_fb` from `buf.n1` back to `buf.g1`; three inverters sized about 1, 4, 16.
- **ref**: Pierce oscillator: inverter `ref.mp`/`ref.mn`, `ref.r_fb` and `ref.xtal` both across it, `ref.c1`/`ref.c2` to ground, then `ref.buf` to `clk_ref`. The crystal is off the chip.
- **world**: board supply → `world.l_vdd` → on-chip `vdd`; on-chip `gnd` → `world.l_gnd` → board ground; `world.c_dec` across the on-chip rails; regulator (`world.reg_amp` + `world.reg_pass`) makes `world.vdd_clean` for the VCO. Mark noise entering at the supply pin, the ground pin and the substrate.

## Where this departs from SPEC, and why
- **Buffer needs AC coupling (SPEC section 7, last row).** The LC VCO drawn in the same section has its outputs centred on VDD. A plain inverter connected there would sit with its output stuck low. So `buf.c_ac` and `buf.r_fb` (coupling capacitor and self-bias resistor) are required devices.
- **Crystal oscillator is more than an inverter.** A correct Pierce oscillator also needs the feedback resistor, two load capacitors and the crystal, so they are listed as required.
- **Regulator added to the outside world.** SPEC lists "supply and ground entering; where noise gets in". The regulator and decoupling capacitor are how the noise is kept out, so they are drawn too.
- **Divider for N other than a power of two.** A chain of divide-by-2 stages only gives 2, 4, 8... The text says so and names the real method (divide-by-2-or-3 cells, or a counter). The drawing shows three stages for N = 8.
- **Start-up condition.** SPEC writes gm ≥ 1/Rp. That is right when Rp is the loss per side; the text says "per side" every time and also gives the equivalent −2/gm seen between the outputs.
- **The buffer is outside the loop** in the SPEC section 6 drawing (the divider taps the VCO before the buffer). The buffer text depends on that. If the scene taps after the buffer, `buf.system[4]`, `buf.wrong[0]` and two answers need rewording.
- **One sentence per tour stop**, written so each is true whichever edge arrives first.

## Worked example used throughout (typical values, recomputed by the test)
100 MHz reference, N = 160, 16 GHz out. Pump 100 µA, Kvco 500 MHz/V, R 20 kΩ, C1 32 pF, C2 2.1 pF: crossover about 1 MHz, zero 250 kHz, third pole 4 MHz, phase margin 62°, ζ = 1. Tank: 200 pH with 0.5 pF, Q 12, Rp 120 Ω per side, minimum gm 8.3 mS, 4 mA gives 0.6 V peak between outputs.
