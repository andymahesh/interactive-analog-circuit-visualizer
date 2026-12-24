# Circuit modules: one block at transistor level

A circuit module draws the schematic that rises out of a block when the reader presses "Open it up", and keeps it running on the
live simulation. `pll/circuits/cp.js` (the charge pump) is the worked example: copy its shape. The mechanism (fly in, lid lifts,
casing clears, schematic rises, clicks, names, camera, the second "open one gate" schematic) lives once in `pll/scene.js`. A module
only places symbols and wires and updates them each frame.

Read first: `fx/KIT.md` sections 8 and 9 (symbols, sheet, router) and the device tables in `pll/CONTENT.md`.

## 1. The whole interface

```js
(function () {
  'use strict';
  // the same first line in every circuit file: the registry exists whichever file loads first
  const reg = window.PLLCircuits = window.PLLCircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };

  reg.register('vco', {                 // the id of the block in the scene: ref pfd cp lf vco div buf world
    block: 'vco',                       // content block the device ids belong to (default: the same id)
    size: { w: 16, h: 12 },             // sheet size in grid units, origin at the centre. Default 16 x 12
    view: { yaw: 0, pitch: 0.3 },       // camera direction for the open schematic (radians). Default yaw 0, pitch 0.3
    build(ctx) {                        // called once, the first time the block is opened
      // place symbols and wires on ctx.sheet ...
      return {
        update(env) { /* every frame while this schematic is the one showing */ },
        live: {}                        // optional: plain numbers the schematic is showing now, for probes
      };
    },
    inner: {                            // optional second schematic ("open one gate", "open one latch")
      button: 'openGate',               // which text of PLLContent.ui the button carries: 'openGate' or 'openLatch'
      size: { w: 10, h: 10 }, view: { yaw: 0, pitch: 0.3 },
      build(ctx) { return { update(env) {} }; }      // same contract as above, on its own sheet
    }
  });
})();
```

A module is built lazily and only once. A block with no module registered still opens: the scene lays the block's required
devices out as a tray of unwired symbols, each clickable, and the panel says the wiring is still being drawn. So a missing or
half-finished file never breaks the page. To replace the tray, register a module under the block's id: nothing else changes.

Three content blocks share one file (`buffer.js`): register three modules in it, `'ref'`, `'buf'` and `'world'`.

### `ctx` (given to `build`)

| member | |
|---|---|
| `FX`, `PAL` | the kit and its palette |
| `sheet` | an `FX.sheet` of the size you asked for, already inside the block's hologram. `sheet.put`, `sheet.wire`, `sheet.dot`, `sheet.text`, `sheet.add` |
| `dev(id, symbol, x, y, opts)` | place a symbol as a device. `id` is the content device id (`'cp.m_up_sw'`). It becomes clickable, gets its name from the content on hover, and its text in the panel. `opts` as `sheet.put` (`rot`, `mirror`, `scale`) plus `top` (how far above the origin the name sits, default 1.15). Returns the symbol |
| `net(id, wire or [wires])` | make wires clickable as a named net (`'cp.vbn'`, or a shared one: `'up'`, `'ctrl'`). Returns what you passed |
| `node(id, x, y, opts)` | a junction dot that is clickable as a net, for nets that are only a point. Returns the node symbol |
| `color(netId)` | the palette colour of a net, from the content's colour ids (plain ink when it has none) |
| `content` | the content block (`PLLContent.blocks[...]`): `devices`, `nets`, `groups` |
| `sim`, `stage`, `id`, `V` | the simulation, the stage, the block id, the wire speed of the loop view (units per reference period) |

Use `ctx.dev` for every device in the content that is not marked optional: the probe checks that the charge pump draws all of
its own. Symbols that are not devices (rails, ports, helper inverters) go on with plain `sheet.put`.

### `env` (given to `update`)

| member | |
|---|---|
| `sim` | the `PLLSim` object. Read past values with `sim.at(name, env.t)` (`pll/SIM.md` section 6) |
| `t` | **this block's local time**, in reference periods. Use it for everything, not `sim.state.t` |
| `s` | `sim.state` (the live state, at "now": use only for things without edges, such as `N`, `loop`, `locked`) |
| `dt`, `wdt` | simulation time and wall-clock seconds since the last frame |
| `playing` | false while paused: pass `env.playing ? env.wdt : 0` to `flow.update` so particles stand still |

Why local time: in the loop view a signal takes distance / V to run along a wire, so each block shows a slightly different
moment. The VCO shows now, the divider shows the VCO as it was one wire earlier, the PFD one more wire earlier, the charge pump
and filter a little after the PFD. `env.t` is that moment for your block, so the UP pulse that reaches the block on the loop
view's wire is the same pulse your schematic reacts to. `sim.at` reads exact UP and DN edges and interpolated phases and
voltages at any past time.

## 2. Rules (the charge pump follows all of them)

1. **Standard symbols, standard layout.** Supply at the top, ground at the bottom, signal left to right, inputs as named ports
   on the left, outputs as named ports on the right. Draw it the way the `transistor` steps in the content describe, in order.
2. **Ids from the content, never invented.** Device ids, net ids and pins are in `pll/CONTENT.md`. A click finds its text by id.
3. **Colour is meaning.** `PAL.ref`, `vco`, `div`, `up`, `dn`, `charge` only for those signals. Bias voltages, rails and anything
   without a signal use `PAL.ink` at a low level (the charge pump's bias nets: `setLevel(0.42)`).
4. **If it moves or glows, the simulation says so.** A transistor's channel (`set`) follows its current, its gate (`setGate`)
   follows its gate voltage, a wire's level follows its voltage, `FX.flow` particles follow a current with the right sign.
   A steady bias current may flow steadily, because it really does.
5. **No words on the sheet** beyond pin and port names (`name:` options, at most two short words).
6. **Build once, allocate nothing per frame.** Create every symbol, wire, flow and function in `build`; `update` only calls
   `set`, `setGate`, `setLevel`, `paint`, `update`. Keep numbers in one object (see `live` in `cp.js`).
7. **Wires do not cross if a tidier layout avoids it.** In `cp.js` the input ports sit between the mirrors and the stack so
   nothing crosses; the long bias bus runs under the ground symbols.
8. **Leave a margin**: keep symbols one grid unit inside the sheet edge; the frame marks sit on the edge.

## 3. How the charge pump is drawn (the pattern)

- Constants first: column x positions and row y positions, so the layout reads as a table.
- Devices with `ctx.dev`, top to bottom, exactly the content's stack: `cp.m_up_src`, `cp.m_up_sw`, output node, `cp.m_dn_sw`,
  `cp.m_dn_src`. Then the bias group `cp.i_ref`, `cp.m_bias_n`, `cp.m_bias_n2`, `cp.m_bias_p`.
- Nets with `ctx.net` / `ctx.node`: `up`, `cp.upb`, `dn`, `ctrl`, `cp.x`, `cp.y`, `cp.vbn`, `cp.vbp`.
- Flows: one `FX.flow` per current path (VDD to the output node, node to ground, node to the filter, and the two bias legs).
- `update`: read `up` and `dn` at `env.t`; currents `Iup = Icp (1 + mismatch/2)`, `Idn = Icp (1 - mismatch/2)`; a source glows
  only while its switch is closed; the PMOS switch gate is lit while UP is low (it is driven by UP inverted); flow to the filter
  is `Iup - Idn`, so in the overlap matched currents send nothing to the filter and mismatched ones send the difference;
  the output node's brightness is the control voltage. With the loop on "hold" nothing reaches the filter.

## 4. Checking a module

- Add your file to `pll/demo.html` (the tags for all six files are already there) and run
  `for w in 1440 720 500; do PAGE=pll/demo.html bash tools/check.sh pll/probe.js $w 900 & done; wait`.
  "every block opens and closes" lists each block as `(circuit n)` or `(tray n)`.
- Add your own lines to `pll/probe.js` after section 6, in its style: open the block with
  `v.select(id); v.setLevel('transistor'); stg.settle();`, step with `stg.render(dt)`, read `sc.handle().live` and compare with
  `sim.at(..., sc.localTime(id))`.
- Look at it: `echo "__views.pll.run(9); __views.pll.select('vco'); __views.pll.setLevel('transistor');" > /tmp/x/s.js` then
  `PAGE=pll/demo.html bash tools/shot.sh /tmp/x/vco.png 1440 900 "" /tmp/x/s.js`. Check 500 wide too.

## 5. Hooks on `window.__views.pll` (probes and picture setup scripts)

`gl`, `renderNow()`, `stage` (from the kit), `sim`, `scene`, `state`, `select(id)`, `setLevel('system' | 'transistor')`,
`inner(true | false)`, `control(id, value)` (ids of `PLLContent.controls`), `more()` (show every control), `run(periods)` (jump the
simulation ahead and draw), `tourGo(k)`, `leaveTour()`, `lockState()`, `setPlaying(bool)`, `resetAll()`.
On `scene`: `opened`, `inner`, `blocks[id]`, `info(id)` (`{ coming, inner, devices }`), `handle()` (what `build` returned for the
schematic now showing), `localTime(id)`, `lag`, `wires`, `meter`, `lockLight`, `marker`, `open(id)`, `close()`, `frame()`, `focus(id)`.
