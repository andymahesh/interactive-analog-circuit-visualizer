# Build spec: "Inside the PLL" and "How small is it"

Folder: this one (`link_3d/`). It is a plain HTML/JS page (no build step) shown as a claude.ai artifact.
Read this whole file before writing anything. It is the shared contract for every agent on this build.

## 1. Who it is for
A student or engineer learning high-speed analog design (optical links, PLLs, TIAs) who wants to understand each block at system level
and at transistor level. Deep and correct, but revealed a layer at a time, in plain words, with the 3D view kept clear of text.
The size view answers a common question: are a TIA's NMOS and PMOS big enough for the human eye to see?

## 2. What exists now (do not break it)
`index.html`, `style.css`, `model.js` (link signal model), `steps.js` (text for 7 blocks + clickable parts), `scene.js` (three.js r128 scene:
two chips joined by a fiber), `app.js` (panel, labels, picking, ride). It is the SYSTEM-LEVEL view of an optical link:
PLL, micro-ring, photodiode, TIA, equalizer, latch, CDR. `window.__lab` and `Scene3D` are its debug hooks.
Colour meaning there: cream = electrical signal, red = light, ice blue = clock and timing, yellow = a wrong bit.

### What the first link view looked like and why it was restyled
It works, and the layout is good (sending chip at the back, receiving chip in front, a red fiber looping between them, a 0/1 badge riding on
every bit). But it does not meet "beautiful, almost magical": flat teal shapes like a plastic toy; signals drawn as chunky solid cream walls
that read as objects, not signals; 27 badges on the fiber crowd the picture and collide with the block labels; in a zoomed view (for example
the TIA) the other chip, its badges and the big foreground pads fill the frame and the subject sits in the top half with empty floor below.
The link view is being rebuilt on the shared kit in the same visual language as the new views (section 4), keeping its behaviour.

## 3. What we are building
One page, three views, switched by a top tab row and by `location.hash` (`#link`, `#pll`, `#scale`; plain names only, no query strings):
1. **The link** (exists): system level. Its PLL block gets an "Open the PLL" button that goes to `#pll`.
2. **Inside the PLL** (new, the main work): the PLL opened into its real blocks, running live, each block openable down to transistors.
3. **How small is it** (new): a continuous zoom from a fingernail to an atom that shows how big a chip, a PLL, a TIA, an inductor,
   a transistor and a fin really are, next to a hair, a blood cell and a wavelength of light.

Three levels of understanding, named the same way everywhere:
- **System level**: boxes and the signals between them. What each box does.
- **Transistor level** (circuit level): the schematic inside one box. How it is built from NMOS, PMOS, R, C, L.
- **Physical level**: the real devices on silicon and their true sizes.

### Files and owners
| File | What | Owner |
|---|---|---|
| `pll/sim.js` (+ `pll/sim.test.js`, `pll/SIM.md`) | Behavioural PLL simulation, runs in node and browser | sim agent |
| `pll/content.js` (+ `pll/CONTENT.md`) | All words for the PLL view | content agent |
| `fx/kit.js` (+ `fx/KIT.md`, `fx/kit.css`) | Shared 3D kit: renderer + bloom, camera, wires, pulses, particles, schematic symbols, labels, picking | kit agent |
| `scale/scale.js`, `scale/scale.css`, `scale/data.js` | The size view | scale agent |
| `pll/scene.js`, `pll/app.js`, `pll/pll.css`, `pll/circuits/cp.js` (+ `pll/CIRCUITS.md`) | Block-level PLL scene, UI, and the first transistor-level circuit as the exemplar | PLL scene agent |
| `pll/circuits/vco.js`, `pll/circuits/filter.js` | Transistor level: VCO, loop filter | circuits agent 1 |
| `pll/circuits/pfd.js`, `pll/circuits/divider.js`, `pll/circuits/buffer.js` | Transistor level: PFD, divider, output buffer and the outside world | circuits agent 2 |
| `scene.js` (link scene), link parts of `app.js`, `steps.js` box positions | The link view restyled on the kit | link restyle agent |
| `index.html`, `style.css`, `shell.js`, remaining glue | Tabs, routing, loading order | integrator |
Only edit files you own, unless your brief says otherwise. If you need a change in someone else's file, say so in your result.

## 4. Art direction ("almost magical")
Think of a dark room with a glowing glass model, not a dashboard.
- Background: near-black blue-green (`#03090f`), a faint floor grid that fades with distance, slow drifting dust motes.
- Everything that carries a signal glows. Use real bloom (three.js r128 `UnrealBloomPass`) so bright things halo softly. Things that do not
  carry signal are dark glass or brushed metal, so the glow reads against them.
- Signals are streams of small bright pulses or particles that visibly travel along thin luminous wires at the true timing of the simulation.
  Nothing is decorative motion: if it moves, it is showing real simulated behaviour.
- Colour meaning in the PLL view (keep it strict, and show the key in the side panel, never on the 3D view):
  reference clock `#7fe3f0` (ice blue) · VCO/output clock `#f4f1e4` (cream-white) · divided clock `#b9a4ff` (lavender) ·
  UP `#ff8a5c` (coral) · DN `#5aa2ff` (azure) · charge and control voltage `#ffd27a` (gold) · problem/out of lock `#ffcb1f` with a slow pulse.
- Camera moves are eased (about 1.2 s), never jump cuts. Opening a block: its lid lifts, the casing turns to glass, and the schematic rises
  out of it as a glowing hologram drawn with standard schematic symbols (the symbols an interviewer draws on a whiteboard).
- Type: Overpass (already loaded). Dark theme only, same in light and dark OS settings.
- Respect `prefers-reduced-motion`: start paused, no auto camera moves.
- 60 fps on a laptop with integrated graphics: pixel ratio at most 2, bloom at half resolution, at most about 4000 particles, no per-frame allocation.
  If the bloom scripts fail to load, render without bloom and carry on.

Allowed script hosts (the page's content security policy blocks all others): `cdnjs.cloudflare.com`, `cdn.jsdelivr.net/npm/`, `unpkg.com`.
three.js stays r128 from cdnjs (already used). Bloom passes: `https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/…`
and `…/examples/js/shaders/…`. No images from other hosts (canvas textures and data URIs only). No `fetch` to other hosts.
Sandbox: no `alert/confirm/prompt`, no downloads, `localStorage` may throw (wrap in try/catch).

## 5. Screen rules (learned the hard way)
- The 3D view holds the model, short block names (one or two words), and a small row of camera buttons. Nothing else. No titles, legends,
  sentences or live readouts on top of the 3D view. Part names appear only on hover or when selected.
- All explanation lives in the side panel (right on wide screens, below on narrow ones), in short sentences, one idea each.
- Progressive disclosure: one line first, then "How it works", then deeper sections the reader opens. Never a wall of text.
- Every object in the scene is clickable and says what it is. Hover shows an outline and the name.
- Must work at 1440, 720 and 500 px wide with no sideways scroll and no overlapping labels. Touch targets 44 px (in-scene labels may be 30 px).
- Text rules: plain words; define a term the first time it appears; no em dashes or en dashes used as punctuation; sentence case;
  no emoji. Numbers are "typical" values and say so. Never state anything about the reader's own projects or employer.
- Honest about limits: this is a behavioural model, slowed down enormously. Say so once, in the panel.

## 6. Inside the PLL: system level (the default state of the `#pll` view)
A charge-pump PLL laid out as a visible LOOP on a chip, so feedback is something you can see:

  crystal (off chip) → **PFD** → **charge pump** → **loop filter** → **VCO** → output buffer → out to the link (driver, CDR)
                         ↑                                                │
                         └──────────────── **divider ÷N** ←───────────────┘

- Reference crystal sits OFF the chip edge on a bit of circuit board, with its wire coming in through a pad. The supply (VDD) and ground also
  come in from outside. The output leaves through a buffer toward a doorway labelled as the link ("to the driver and the receiver's CDR");
  clicking it returns to `#link`. This is the "connect it to the outside world" requirement.
- Live signals, all taken from `pll/sim.js`: reference pulses into the PFD; divided pulses coming back around; UP and DN pulses on two wires
  from PFD to charge pump, their widths equal to the real phase error; charge flowing into or out of the filter; the control voltage as a
  glowing level; the VCO visibly running faster or slower; N fast VCO cycles for each divided pulse.
- Shown with a small divide ratio (default N = 8) so edges are visible. Say once in the panel: a real one here would be 100 MHz × 160 = 16 GHz.
- Things the reader can do (side panel, a few at a time): start out of lock and watch it lock; "Kick it" (frequency jump);
  change N and watch the output frequency follow; loop speed (slow / medium / fast) and damping (resistor) to see ringing or sluggish lock;
  break the loop (cut the feedback) to see why feedback is needed; add charge-pump mismatch or leakage to see a static phase offset and ripple.
- A lock indicator and three small live traces in the side panel: phase error, control voltage, output frequency. Plus a tiny "scope" strip of
  REF, DIV, UP, DN aligned in time, because that picture is the classic interview drawing.
- "Follow one edge" mode: the camera follows a single reference edge around the loop, pausing at each block with one sentence. This is the
  guided tour and should be the first thing a new reader is offered.

## 7. Inside the PLL: transistor level
Clicking a block shows its system-level explanation. "Open it up" then flies in and raises its schematic, still running on the same live signals.
Each device in the schematic is clickable: name, what it does in this circuit, what happens if you make it bigger.
| Block | What the schematic shows | Must animate |
|---|---|---|
| PFD | Gate level first: two D flip-flops (D tied high) clocked by REF and DIV, an AND gate and a delay that resets both. Then "open one gate": a NAND2 as 2 PMOS in parallel + 2 NMOS in series. Say plainly that the whole PFD is a few dozen transistors, all gates like that one. | UP rises on a REF edge, DN on a DIV edge, both reset after the delay; the three states; the narrow overlap pulses in lock (why the reset delay exists: no dead zone) |
| Charge pump | PMOS current source + PMOS switch from VDD (UP), NMOS switch + NMOS current source to ground (DN), the bias mirrors that set the current, output node to the filter. | Charge particles flowing in on UP, out on DN, straight through during the overlap; what mismatch between the two currents does |
| Loop filter | R in series with C1, C2 across; where the control voltage is measured. | C1 slowly filling (the memory), R producing an instant step (the damping), C2 smoothing the ripple |
| VCO | LC oscillator: spiral inductor, varactors, cross-coupled NMOS pair, tail current source. Mention a ring oscillator (3 inverters) as the other common kind, in text plus a small secondary schematic if space allows. | The two tank nodes swinging in antiphase, energy moving between inductor and capacitor, the cross-coupled pair steering current alternately to top up the loss, control voltage changing the varactor and so the frequency |
| Divider | Chain of divide-by-2 stages (a flip-flop feeding its inverted output back), each halving. Then "open one latch": a CML latch (clocked tail pair, sampling pair, cross-coupled hold pair, load resistors). | Each stage toggling at half the rate of the one before |
| Output buffer and outside world | Inverter chain (PMOS over NMOS) growing in size toward the load; the crystal oscillator inverter; supply and ground entering; where noise gets in. | Inverter switching; the wire to the link |
Schematic symbols must be the standard ones (MOSFET with gate, drain, source, arrow or bubble for PMOS; resistor zigzag; capacitor plates;
inductor coil; ground; VDD rail; current-source circle with arrow). A conducting transistor's channel glows; a switched-off one is dim.

## 8. How small is it (`#scale` view)
A continuous, smooth "powers of ten" zoom, 2D canvas is fine, as beautiful as the 3D views. Log scale from about 2 cm down to 0.1 nm.
Objects at true relative size, each with a one-line note; typical values, clearly marked as typical:
fingernail (~1 cm) · a chip package (~1–2 cm) · the silicon die (~5 mm) · crystal can on the board (~3 mm) · grain of salt (~0.3 mm) ·
a PLL block on the die (~0.1–0.3 mm on a side, mostly inductor and capacitors) · spiral inductor (~0.1 mm) · human hair (~70 µm) ·
a TIA (tens of µm on a side) · red blood cell (~7 µm) · a wide analog transistor with many fingers (~1–10 µm) ·
wavelength of visible light (~0.5 µm) · a single gate finger, gate length ~20 nm on a modern FinFET process · a fin (~7 nm wide) ·
gate oxide (~1 nm) · silicon atom spacing (0.54 nm lattice, 0.24 nm between neighbours).
Three marked limits: the naked eye (about 50–100 µm), an optical microscope (about 200 nm), beyond that an electron microscope.
It must answer in one clear sentence near the top: no, you cannot see a transistor with your eye or even with a light microscope;
the inductor and the chip are the only parts of a PLL you can see unaided.
Also a small 3D or drawn FinFET (fins, gate wrapping them, source, drain) showing what an NMOS/PMOS physically is and where current flows.
Verify every size against what you know; if unsure, widen the range and say "roughly".

## 9. Content for the PLL view (`pll/content.js`)
For each of: the whole PLL, reference/crystal, PFD, charge pump, loop filter, VCO, divider, output buffer, supply and the outside world:
- `one`: what it does, one line. `like`: an everyday picture of it.
- `system`: 3 to 5 short steps of how it behaves at system level. `key`: the one formula worth knowing, with a plain reading of it.
- `transistor`: 3 to 6 short steps of how it is built and why, matching the schematic in section 7; plus per-device notes
  (`devices`: id, name, role, "if you make it bigger").
- `watch`: what to look at in the 3D view. `wrong`: what goes wrong and how designers fix it.
- `qa`: 5 to 8 likely interview questions with crisp, correct, spoken-length answers, mixing system-level and transistor-level ones.
- `say`: one line to say out loud.
Plus the tour script (one sentence per stop), the colour key, and a short "three levels" explainer (system, transistor, physical).
Must be right. Typical topics the answers must get right: type-II loop and the stabilising zero, phase margin, loop bandwidth against f_ref/10,
noise transfer (reference and charge pump low-pass, VCO high-pass), reference spurs from mismatch/leakage, dead zone and the reset delay,
Kvco, LC tank f = 1/(2π√(LC)), start-up condition gm ≥ 1/Rp, phase noise and Leeson's idea in words, CML vs CMOS dividers, jitter.

## 10. Checking your work: look at it, and measure it
Check the page both ways:
- **Look.** `bash tools/shot.sh <out.png> [width] [height] [hash] [setup.js]` writes a picture of the page; open the PNG with your image-reading
  tool and judge it the way an art director would. `PAGE=fx/demo.html bash tools/shot.sh …` pictures a demo page. `setup.js` puts the page in a
  state first (open a block, move a slider). `SETTLE=9000` waits longer. Write pictures to your scratch/temp folder, never into this folder.
  Look early and often while building anything visual: after first render, after each visual change, and at 1440x900, 720x900 and 500x850
  before you finish. Ask of every picture: is it beautiful? is it clear what I am looking at? is anything cut off, overlapping, muddy or toy-like?
- **Measure.** `[PAGE=…] bash tools/check.sh <probe.js> [width] [height] [hash]` runs the page with a harness (`tools/harness.js`) that gives probes
  `T.wait`, `T.ascii(gl, cols, rows, renderNow, 'lum'|'hue')`, `T.overlaps(selector, box)`, `T.done(lines)`. `tools/probe_link.js` is a working example.
  A check passes only with `ERRORS []`, `BAD_TEXT []`, `OVERFLOW_X <= 0` and no label overlaps. Use probes for behaviour and numbers
  (does it lock, do states agree with the simulation, do labels overlap); use pictures for how it looks.
Every view must expose `window.__views[id] = { gl, renderNow(), ... }` plus whatever state hooks its probes and setup scripts need.
Run the three widths in parallel in one command. Keep each check under about a minute. Pure logic (the simulation) is tested in node.
State plainly in your result what you verified, what you looked at, and what you could not check.

## 11. Hard limits
- Work only inside this folder. Do not publish the artifact, do not commit, do not push, do not touch files outside this folder.
- No frameworks, no bundler, no minified code of your own. Small readable files; comment the non-obvious physics.
- Do not start servers that keep running. Stop only processes you started.
- If something in this spec is physically wrong, do the right thing and say what you changed and why.

## 12. Inside the TIA (added 2026-12-23, fourth view, `#tia`)
The reader's own course project was a TIA, and it is the block they are most likely to be questioned on. They asked for the TIA to open down
to transistors like the PLL does, **with two topologies side by side**, so they can answer "why this one and not the other?".
Tab name "Inside the TIA", after "Inside the PLL". Same look, same panel layout, same open-a-block mechanism and kit as the PLL view.
Files: `tia/model.js` (+ test), `tia/content.js`, `tia/scene.js`, `tia/app.js`, `tia/tia.css`, `tia/circuits/*.js`, `tia/probe.js`.

A topology switch (two buttons in the side panel, never on the 3D view) swaps the chain on the chip, with an eased transition:
- **Shunt feedback** (the textbook one, and what the link view draws): photodiode (current source + capacitance C_in) → a voltage amplifier
  with feedback resistor R_F from output to input (drawn at transistor level as a CMOS inverter or common-source stage with R_F, plus the
  optional feedback capacitor C_F) → output buffer. Gain ≈ R_F. Input resistance ≈ R_F/(1+A). Bandwidth set by R_F, C_in and A; second-order
  response, peaking if the amplifier's own pole is too close (the reason for C_F).
- **Open loop, common-gate input** (the kind the reader built): photodiode → common-gate input transistor (input resistance ≈ 1/g_m, so the
  big photodiode capacitance sees a small resistance without any feedback loop; its load resistor does the first current-to-voltage step)
  → a chain of resistively loaded differential pairs for voltage gain (shown as six stages; teach bandwidth shrinkage of a cascade: N
  identical stages give overall bandwidth f_stage·sqrt(2^(1/N) − 1), and the gain-per-stage against stage-count trade) → source followers to
  drive the load. Include how the single-ended input becomes differential (a reference voltage on the other side of the first pair) and why
  that reference matters (offset, supply noise). No stability problem to solve, but gain depends on g_m·R products, so it moves with process
  and temperature, and noise of the common-gate device and its bias current source adds directly at the input.
Do NOT state the reader's own results, numbers, course or employer. Describe both as general topologies with typical values marked typical.
Use the design targets below only as an anonymous "example target" for the sliders' default readouts:
transimpedance ~150 kΩ, bandwidth ≥ 300 MHz, input-referred noise ≤ 125 nA rms, power < 10 mW from 1 V, C_in 100 fF, 0.4 Vpp output.

System level (default): the signal is visible end to end: small current pulses from the photodiode (bits), the voltage growing stage by stage,
noise visibly riding on it. Live read-outs in the side panel only: transimpedance, bandwidth, input-referred noise, power, and a small eye
or pulse trace. A few controls per topology (for example R_F, amplifier gain, C_in; or g_m of the input device, number of stages, load
resistor), each making a real trade-off visible (gain against bandwidth, noise against R_F, peaking against stability).
Transistor level: every block opens to its schematic with live conduction, as in the PLL view; every device clickable with role and
"if you make it bigger". A compare panel: one table, the two topologies against gain, bandwidth, noise, stability, power, process sensitivity,
and when a designer picks each. Interview questions with spoken-length answers for each block and for the comparison, including "why not
shunt feedback?" and "why not common gate?", answered fairly both ways.
The model must be real small-signal maths (poles, noise integrals), tested in node, and the formulas shown must match what the model computes.
