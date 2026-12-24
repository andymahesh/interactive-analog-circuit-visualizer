# FX kit: the shared 3D look

`fx/kit.js` + `fx/kit.css` give every 3D view the same look: a dark room with a glowing glass model.
Scene builders read this file, not the source. Everything hangs off one global, `FX`.

Files: `kit.js` (the kit), `kit.css` (canvas, labels, camera buttons), `demo.html` (every symbol and effect at once, for
checking only, not a shipped view), `probe_demo.js` (the demo's checks), `bench.sh` (frame cost on a real clock).

## 1. Loading it

```html
<link rel="stylesheet" href="fx/kit.css">
<div id="view" style="position: relative; height: 60vh; overflow: hidden">   <!-- positioned and sized by you -->
  <canvas id="c" tabindex="0" aria-label="The PLL. Drag to turn it."></canvas>
  <div id="names"></div>                                                    <!-- label layer -->
  <div id="cam"></div>                                                      <!-- camera buttons -->
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="fx/kit.js"></script>
```

three.js r128 must load first. The kit loads the six r128 bloom scripts itself from
`https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/`, one after another. If any fails, or they take more than 8 s,
it draws without bloom and carries on; nothing else changes. Do not add those script tags yourself.

Optional, before `kit.js`: `window.FX_CONFIG = { bloom: false }` (never load bloom), `bloomBase` (another folder),
`bloomTimeout` (ms). If three.js itself is missing, `FX.ok` is false and `FX.stage()` returns `null`.

## 2. A whole view

This runs as written (it was tested as a page, at 1440 and 500 wide, closed and open).

```js
const PAL = FX.PAL, stage = FX.stage(document.getElementById('c'), { id: 'example' });
const labels = FX.labels(stage, document.getElementById('names'));
FX.zoomButtons(stage, document.getElementById('cam'));

// a block on the floor, with a schematic inside it
const block = FX.block({ w: 4, h: 1, d: 2.6 }); stage.scene.add(block.group);
const sh = FX.sheet({ w: 8, h: 6, stage }); sh.group.scale.setScalar(0.6); block.setSheet(sh);
const inv = sh.put(FX.sym.inverter({ color: PAL.vco }), 0, 0, { id: 'inv' });
const pin = sh.put(FX.sym.port({ name: 'in', color: PAL.ref }), -3, 0), pout = sh.put(FX.sym.port({ name: 'out', color: PAL.vco }), 3, 0);
const wIn = sh.wire([pin.p.a, inv.p.in], { color: PAL.ref }), wOut = sh.wire([inv.p.out, pout.p.a], { color: PAL.vco });
stage.pick.add('block', block.body);
labels.add({ id: 'block', text: 'Inverter', at: [0, 1.2, 1.3] });
labels.add({ id: 'inv', text: 'Inverter: output is the opposite of the input', kind: 'pill', at: out => sh.world(0, 1, out) });

// the signal: one clock, and everything shown is a function of it
const F = 0.5, SPEED = 4; let t = 0, playing = !FX.reduced, open = false;
const clock = x => (x * F - Math.floor(x * F)) < 0.5 ? 1 : 0;
const atIn = s => clock(t - s / SPEED), atOut = s => 1 - clock(t - (wIn.length + s) / SPEED);     // made once, not per frame
stage.loop(dt => {
  if (playing) t += dt;
  wIn.paint(atIn); wOut.paint(atOut);
  inv.set(1 - clock(t - wIn.length / SPEED)); pin.set(clock(t)); pout.set(atOut(wOut.length));
});

// camera and clicks
const MARGIN = { top: 20, left: 20, right: 20, bottom: 70 };
const frame = fly => stage.fit(block.points(), { yaw: 0.3, pitch: 0.4, margin: MARGIN, fly });
frame(false); stage.onResize(() => frame(false));
stage.pick.onClick = id => { stage.pick.select(id); labels.setActive(id); };
document.getElementById('open').onclick = e => { open = !open; e.currentTarget.setAttribute('aria-pressed', open); block.to(stage, open ? 1 : 0); };
```

## 3. Conventions

- **World.** y is up, the floor is y = 0, x is to the right, z comes toward the viewer. No fixed unit, but every default
  (line width 0.05, symbol grid 1, particles 0.1, floor grid cell 1, lit floor radius 26, camera distance 1.5 to 160)
  assumes a model 10 to 30 units across. Build at that size.
- **Camera.** It orbits a target: `yaw` 0 looks from +z, positive yaw moves the camera toward +x; `pitch` 0 is level,
  1.5 is nearly top down (limits 0.05 to 1.5); `dist` is the distance to the target. All angles are radians.
  The one exception: `sheet.put(..., { rot })` is in degrees, anticlockwise.
- **Sheet.** A schematic sheet has its origin at its centre, x right, y up, 1 unit per grid step; its front faces +z.
  Symbols are drawn on that grid with pins on grid or half-grid points.
- **Screen.** `stage.project()` and the label layer use CSS pixels from the top-left of the canvas. `stage.w`, `stage.h`
  are the canvas size in CSS pixels.
- **Colours** are hex numbers (`0x7fe3f0`). `FX.css(hex)` gives the `#rrggbb` string for CSS.
- **Levels** are 0..1 everywhere (brightness, conduction, charge, progress) and are clamped for you.
- **Time.** The kit has no clock of its own for signals. You pass time in: brightness functions read your simulation
  time, `flow.update(dt, rate)` takes your current, `pulses.set(shift)` takes speed x your time. If it moves, it shows
  your numbers.
- **Returned objects** carry the three.js object as `.object` (wires, particles, meter, lines) or `.group` (symbols,
  sheet, block). Add it to `stage.scene` or to a parent yourself, unless noted.

### Palette `FX.PAL`

| name | hex | meaning |
|---|---|---|
| `bg` | `#03090f` | the room |
| `ref` | `#7fe3f0` | reference clock |
| `vco` | `#f4f1e4` | VCO / output clock |
| `div` | `#b9a4ff` | divided clock |
| `up` | `#ff8a5c` | UP |
| `dn` | `#5aa2ff` | DN |
| `charge` | `#ffd27a` | charge and control voltage |
| `bad` | `#ffcb1f` | problem / out of lock |
| `light` | `#ff5a44` | light in the fiber (link view) |
| `ink`, `inkDim` | `#5f97a2`, `#2c4d56` | line art that carries no signal |
| `wire` | `#1d3f49` | an unlit wire |
| `glass`, `edge`, `metal`, `chip` | `#0a2531`, `#3f93a6`, `#8fa2a8`, `#061820` | materials |
| `grid`, `dust`, `text` | `#2f8ea3`, `#9fdcff`, `'#7fb0ba'` | floor grid, dust, small text (a CSS string) |

Only the signal colours are bright enough to bloom strongly (the bloom threshold is 0.5 of full brightness). Keep
surfaces dark and let the signals be the only bright things; do not invent new bright colours.

Small helpers: `FX.clamp(v, a, b)`, `FX.lerp(a, b, k)`, `FX.ease(k)` (cubic in-out, 0..1), `FX.seg(p, a, b)` (eased
part of a 0..1 progress, between a and b), `FX.reduced` (true when the reader asked for reduced motion; it follows the
OS setting live).

## 4. Stage: `FX.stage(canvas, opts)`

Makes the renderer, room, lights, reflections, camera, picking and frame loop on one canvas. Returns the stage, or
`null` if WebGL cannot start (show a plain message then). The canvas fills its parent; the parent must be positioned
and have a size.

| option | default | |
|---|---|---|
| `id` | none | registers `window.__views[id] = { gl, renderNow, stage, renderer, setBloom, stats, bloom }` for the test harness |
| `fov`, `near`, `far` | 34, 0.3, 400 | camera |
| `bg` | `PAL.bg` | clear colour |
| `bloom` | on | `false`, or `{ strength: 0.85, radius: 0.5, threshold: 0.5 }` |
| `atmosphere` | all on | `false`, or `{ grid, dust, vignette, floorY: 0, cell: 1, radius: 26, motes: 240 }`; `vignette` may be a strength (0.62) |
| `maxPixels` | 4.2e6 | the pixel ratio is at most 2, and lower on a canvas so large that width x height x ratio x ratio would pass this |
| `minDist`, `maxDist` | 1.5, 160 | zoom limits |
| `wheelMin` | 1000 | below this window width a plain wheel scrolls the page instead of zooming |

The dust drifts slowly: it is the one thing in the room that moves without carrying data. `atmosphere: { dust: false }`
removes it, and it stands still with reduced motion.

What the stage gives you:

| member | |
|---|---|
| `scene`, `camera`, `renderer`, `canvas` | the three.js objects. Add your model to `scene`. Do not call `renderer.render` yourself. |
| `w`, `h`, `time`, `frames` | canvas size in CSS px, seconds of animation time, frames drawn |
| `ready` | promise, resolves to the stage once the bloom scripts have loaded or failed. You never need to wait for it. |
| `loop(fn)` | starts the frame loop; `fn(dt, seconds)` runs before each draw. `dt` is never above 1/16 s: if frames come slower, `fn` runs several times per drawn frame so your simulation keeps up with the clock. Nothing runs while the canvas is hidden (`display: none`, hidden tab) or scrolled off screen. |
| `render(dt)` | one frame by hand: moves time on by `dt` and draws. Probes use it to step time exactly. |
| `renderNow()` | draws the current state synchronously, without moving time. |
| `settle()` | finishes every camera move and tween at once and draws. For tests and picture setup scripts. |
| `visible` | false while hidden or off screen |
| `setBloom(on)`, `bloomActive`, `bloomParams({ strength, radius, threshold })` | bloom on/off, whether it is really running, tuning |
| `onResize(fn)`, `onFrame(fn)` | `fn(w, h)` after the canvas changes size; `fn(dt)` every time step |
| `stats()` | `{ calls, triangles, points, pixelRatio, buffer, bloom, bloomBuffer, multisample }` of the last frame |
| `tween(seconds, fn, done)`, `stopTween(tw)` | `fn(k)` with eased k from 0 to 1. Instant with reduced motion. |
| `project(vec3, out)` | world point to `{ x, y }` in CSS px; `out.z > 1` means not in view |
| `resize()`, `dispose()` | rarely needed: the stage watches its own size; `dispose` stops everything |

### Camera

Drag turns the model, two fingers or ctrl-wheel (trackpad pinch) zoom, arrow keys and + / - work when the canvas has
focus. A plain wheel zooms only when the window is at least `wheelMin` wide, so narrow layouts keep scrolling.
One finger moving up or down scrolls the page (`touch-action: pan-y`).

```js
stage.flyTo({ yaw: 0.4, pitch: 0.5, dist: 18, target: [2, 0, 1] });          // eased, 1.2 s
stage.flyTo({ pos: [0, 10, 14], target: [0, 0, 0] }, { dur: 0.8, done: () => {} });
stage.jumpTo(view);                                                           // no animation
stage.zoom(0.8); stage.orbit(0.2, 0);                                         // closer by 20 %; turn
const v = stage.view();                                                       // { yaw, pitch, dist, target } to come back to
stage.fit(points, { yaw: 0.3, pitch: 0.5, margin: { top: 16, left: 14, right: 14, bottom: 66 } });
```

- `flyTo(view, { dur, done, force })`: missing numbers keep their current value. With reduced motion it jumps, unless
  `force` is set. `stage.flying` is true during a move. A drag or zoom by the reader cancels the move.
- `fit(points, { yaw, pitch, margin, fly, dur, zoom, apply, done })` finds the nearest camera, for that direction, that
  keeps every point inside the canvas less the margins (a number or `{ top, right, bottom, left }`, CSS px), and flies
  there. `fly: false` jumps. `apply: false` only returns the view. `zoom: 1.2` goes 20 % closer than the fit.
  Points are `[x, y, z]`, `{x, y, z}` or `Vector3`. Leave about 66 px at the bottom for the camera buttons.
- `stage.cam` is where the camera is now, `stage.goal` where it is heading (both `{ yaw, pitch, dist, x, y, z }`);
  `stage.limits` is `{ minDist, maxDist, minPitch, maxPitch }`.

**Fit again when the canvas changes size**: `stage.onResize(() => frame(false))`. A view fitted for 1440 px is wrong at
500 px, and the screenshot tool resizes the page just before it takes the picture.

### Picking and outline

```js
stage.pick.add('vco', vcoGroup);                              // any Object3D; its children count too
stage.pick.box('cp', parent, [x, y, z], [w, h, d]);           // an invisible box, in parent's coordinates
stage.pick.onHover = id => { /* id or null */ };
stage.pick.onClick = id => { stage.pick.select(id); labels.setActive(id); };   // id or null (empty space)
```

`pick.select(id)` draws the outline (corner ticks plus faint edges) around the target's own box; the hovered target
gets lighter ticks and a pointer cursor. Also: `pick.remove(id)`, `pick.has(id)`, `pick.refresh(id)` (after the
target's shape changed), `pick.at(clientX, clientY)`, `pick.hovered`, `pick.selected`. Hidden targets cannot be picked.
`sheet.put(sym, x, y, { id })` registers a symbol for you.

## 5. Labels: `FX.labels(stage, el, { bottom: 58, top: 2, onClick })`

The only text on a 3D view apart from pin names. `el` is an empty box laid over the canvas. Labels are real buttons
(30 px tall, keyboard reachable). The kit places them every frame with the rule the link view has always used: a
label sits just above its anchor; if that spot is taken it tries up and down in 13 px steps; if nothing is free it is
hidden. Labels never overlap and never enter the bottom `bottom` pixels (the camera buttons).

```js
labels.add({ id: 'vco', text: 'VCO', at: [4, 1.6, 0] });                              // a block name: shown whenever there is room
labels.add({ id: 'm1', text: 'M1: tail current', kind: 'pill', at: out => sh.world(0, 1, out) });   // a part name
```

- `kind: 'tag'` (default) is a block name: one or two words. `kind: 'pill'` is a part name: it shows only while its
  id is hovered or selected (`pick.hovered`, `pick.selected`, or `labels.setActive(id)`).
- `at` is `[x, y, z]`, a `Vector3`, an `Object3D` (its world position), or `out => ...` filling and returning `out`.
- `lift` (px above the anchor, default 6), `cls` (extra class).
- Clicking a label calls `onClick(id)` if you gave one, else `stage.pick.onClick(id)`. Hovering a label hovers its part.
- `labels.setActive(id)` (cream highlight, and forces a pill visible), `setText(id, text)`, `show(id, bool)`,
  `names(bool)` (all part names at once, where they fit), `get(id)`, `remove(id)`, `clear()`.
- Under 560 px of canvas width the labels shrink a little (class `fx-small`).

`FX.zoomButtons(stage, el)` adds + and - (44 px) to your button row and gives `el` the class `fx-cam`; put your own
buttons in the same row. `aria-pressed="true"` gives a button the cream "on" look.

## 6. Materials and text

```js
FX.mat.glass({ clear: 0.8 })     // dark glass: see-through body, bright reflections, a lit rim. clear 0 solid .. 1 nearly gone
FX.mat.metal()                   // brushed metal
FX.mat.dark()                    // dark body for things that carry no signal (a chip, a board)
FX.mat.glow(PAL.charge, 1)       // a surface that is its own light; FX.setGlow(mat, 0..1) dims it to an ember, never black
FX.boxEdges(w, h, d)             // luminous edges for a box standing on y = 0: the house look for a glass block
FX.text('Q', { size: 0.3 })      // small camera-facing text sprite, for pin names only. '~Q' draws Q with a bar over it
```

Options: `glass({ color, clear, roughness, env, rim, rimStrength })`, `metal({ color, roughness, env })`,
`dark({ color, roughness, env })`. Glass is transparent and does not write depth, so glowing things inside it
show through, and kit line art always draws over it. Share one material between parts that look the same. `FX.boxEdges` returns an `FX.lines`
object (`.object`, `set(0..1)`).

`FX.lines(segments, { color, off, level, width, minPx, core })` is free line art in 3D from a flat array
`[ax, ay, az, bx, by, bz, ...]`; `set(v)`, `setColor(hex)`, `setFade(v)`. Width is in world units but never thinner than
`minPx` screen pixels, so lines stay crisp from far away.

## 7. Wires and signals

```js
const w = FX.wire([[0, 0.05, 0], [6, 0.05, 0], [6, 0.05, 3]], { color: PAL.ref, round: 0.4 });
stage.scene.add(w.object);
const at = s => clock(t - s / SPEED);        // made once. s = distance from the start of the wire
// every frame:
w.paint(at);                                  // brightness at each point = your function of distance
```

`FX.wire(points, { color, off, level, width: 0.06, minPx: 1.5, core, dash, step: 0.1, round: 0, closed })`: a thin
luminous line through the points (or along a `THREE.Curve`). `round` rounds corners with that radius; `step` is the
sample spacing; `dash` (world units) makes it dashed. A wire is unlit (its `off` colour) until you light it.

| member | |
|---|---|
| `paint(f, arg)` | brightness along the wire = `f(s, arg)`, 0..1, where `s` is the distance from the start. A signal that travels at speed v is `s => signal(t - s / v)`. |
| `setLevel(v)` | the whole wire at one brightness |
| `S`, `L`, `n`, `commit()` | the loop form of `paint`: `S[i]` is the distance of sample i, write `L[i]`, then `commit()` (see section 10) |
| `at(s, out)` | point at distance `s` (a `Vector3` you pass in), in the wire's own coordinates |
| `length`, `setColor(hex)`, `setFade(v)`, `object` | |

```js
const dots = FX.pulses(w, { spacing: 0.3 });            // bright dots riding the wire (they add themselves to it)
dots.set(t * SPEED, at);                                // every frame: dots move with the signal, lit by the same function

const q = FX.flow(w, { full: 2 });                      // charge moving along a wire or a list of points
q.update(dt, current);                                  // every frame: signed speed in units/s. + runs start to end

const m = FX.meter({ height: 2, radius: 0.16 });        // a glowing level in a glass tube
stage.scene.add(m.object); m.set(0.6);
```

- `FX.pulses(wire, { spacing | count, size, color, minPx, fade })`; `set(shift, f, arg)`: dot i sits at
  `i * gap + shift` (wrapping round), with brightness `f(s, arg)` (or full when `f` is null). Pass
  `shift = speed x simulation time` so a dot rides one point of the waveform. `dots.gap` is the spacing actually used.
- `FX.flow(wireOrPoints, { density: 5 per unit | count, full, size, spread, color })`; `update(dt, rate)`: particles move
  at `rate`, brightness follows `|rate| / full`: no current, no particles. Given a wire the particles join it; given
  points, add `flow.object` to a parent yourself (on a sheet: `sh.add(flow.object)`).
- `FX.meter({ height, radius, color, value })`; `set(0..1)`, `value`.
- `FX.path(points, { step, round, closed })` is the geometry under wires and flows (`n`, `P`, `S`, `length`,
  `at(s, out)`), if you need a path without a visible wire.

## 8. Schematic symbols: `FX.sym.<kind>(opts)`

Glowing line art, the shapes an interviewer draws on a whiteboard. Each call returns
`{ group, pins, p, bounds, set(v), setColor(hex), kind }`. `pins` are the terminals in the symbol's own grid;
after `sheet.put` use `p` (the same pins in sheet coordinates) to wire to. `set(v)` is the live state, 0..1.
Options for all: `color` (lit colour, default gold), `ink` (unlit colour), `width` (0.05), `level` (starting state).

| kind | pins (own grid) | `set(v)` shows | notes |
|---|---|---|---|
| `nmos` | g (-1, 0), d (0, 1), s (0, -1) | how hard it conducts: channel and leads light | `setGate(v)` lights the gate; arrow on the source, pointing out |
| `pmos` | g (-1, 0), s (0, 1), d (0, -1) | same | source on top. `style: 'both'` (default: arrow pointing in and a gate bubble), `'arrow'`, `'bubble'` |
| `resistor` | a (0, 1), b (0, -1) | current through it | zigzag |
| `capacitor` | a, b | stored charge: plates light and a fill rises between them | |
| `inductor` | a, b | current | four humps |
| `spiral` | a (-0.5, -1.5), b (0.5, -1.5) | current | on-chip spiral seen from above, with its dashed underpass |
| `varactor` | a, b | tuning | capacitor with an arrow through it |
| `isource` | a, b | current | circle with an arrow from a to b |
| `crystal` | a, b | drive | |
| `switch` | a, b | 0 open, 1 closed: the arm swings | |
| `ground` | a (0, 0) | | hangs below its pin |
| `vdd` | a (0, 0) | | bar above its pin; `name: 'VDD'` adds the text |
| `inverter`, `buffer` | in (-1, 0), out (1, 0) | output level | |
| `nand`, `and` | a (-1.5, 0.5), b (-1.5, -0.5), out (1.5, 0) | output level | |
| `dff` | d (-1.5, 0.5), clk (-1.5, -0.5), q (1.5, 0.5), qb (1.5, -0.5), r (0, -1.5) | state: the lamp and Q light | pin names drawn; `reset: false` drops R, `names: false` drops the text |
| `delay` | in (-1, 0), out (1, 0) | output level | box with the delay mark |
| `node` | a (0, 0) | level | junction dot |
| `port` | a (0, 0) | level | open terminal; `name: 'out'` adds the text |

Two-terminal parts stand upright (a on top). Lay one down with `rot: 90` when placing it.
MOS extras: `names: true` draws G, D, S; `gateColor`; `setGate(v)`, `setGateColor(hex)`. A MOS gate and its channel
are separate on purpose: light the gate with the gate voltage and the channel with the current.

## 9. Sheet, router, and a block that opens

```js
const sh = FX.sheet({ w: 10, h: 6, stage });                    // pass stage if symbols should be pickable
const m1 = sh.put(FX.sym.nmos({ names: true }), 0, -1, { id: 'm1' });
const r1 = sh.put(FX.sym.resistor(), 0, 1.5), rail = sh.put(FX.sym.vdd({ name: 'VDD' }), 0, 2.5);
const wg = sh.wire([[-3, -1], m1.p.g], { color: PAL.ref });      // straight
const wd = sh.wire([m1.p.d, r1.p.b]), wo = sh.wire([[0, 0.25], [2, 0.25]], { color: PAL.vco });
sh.wire([[-3, 2], 'v', m1.p.g]);                                 // not in line: an elbow is added, leaving the first point vertically
sh.dot([0, 0.25]);                                               // junction dot (a node symbol)
```

- `FX.sheet({ w, h, stage, backing, frame, color, alpha })`: a flat drawing surface with a faint dotted backing and
  corner marks. `sh.group` is the three.js group: scale it, stand it up, tilt it, add it to the scene or to a block.
- `sh.put(sym, x, y, { rot, mirror, scale, id })`: places a symbol and fills `sym.p`. `mirror` flips left-right before
  turning. `id` registers it for picking (clicks, hover, outline).
- `sh.wire(list, opts)`: an `FX.wire` through pins (`sym.p.x`) and points `[x, y]`, with right-angle elbows where two
  neighbours are not in line. `'h'` (default) or `'v'` before a point says how to leave the point before it. Returns
  the wire: `paint` it, ride `FX.pulses` on it. `FX.route(list)` is the router alone (returns the corner points).
- `sh.dot(at, opts)`, `sh.text(str, x, y, { size })` (small text on the sheet), `sh.add(object)` (anything else that
  should fade with the sheet), `sh.setOpacity(0..1)`, `sh.world(x, y, out)` (sheet point to world point, for labels),
  `sh.corners()` (four world points, for `stage.fit`).

```js
const block = FX.block({ w: 4, h: 1, d: 2.6 });      // dark glass casing, brushed metal lid, stands on y = 0
block.group.position.set(-6, 0.25, 2); stage.scene.add(block.group);
block.setSheet(sh);                                   // the sheet becomes the hologram inside
block.open(stage);                                    // lid lifts off, casing clears to glass, hologram rises: eased, 1.2 s
stage.fit(block.points(), { yaw: 0.25, pitch: 0.42, margin: MARGIN });   // fly to it while it opens
```

- `FX.block({ w, h, d, rise: 0.5, tilt: 0.42, lift: 0.9, color, lidColor, edge })`. `rise` is how far the hologram
  floats above the block; `tilt` how far it leans back from upright (radians).
- `block.set(p)`: the whole opening as one number, 0 closed to 1 open. `open(stage, dur)`, `close(stage, dur)`,
  `to(stage, target, dur)` run it with easing; `block.progress` is where it is now.
- `block.points()`: world points that frame the block as it will be when open (whatever its state now).
- `block.body` (pick target for the casing), `block.lid`, `block.edges`, `block.holo` (the group the hologram lives
  in; add other things that should rise with it), `block.group`.
- Size the sheet to the block with `sh.group.scale.setScalar(k)` before `setSheet`. A sheet in a closed block is
  hidden and cannot be picked.

## 10. Performance

The budget (SPEC): 60 fps on integrated graphics, pixel ratio at most 2, bloom at half resolution, at most about
4000 particles in all, nothing created per frame. The kit holds the first three for you (the scene is drawn once into a
multisampled buffer; bloom runs on a buffer half as wide and half as tall).

Yours to hold:

- Build everything once. Per frame only call `set`, `paint`, `setLevel`, `update`, `set(shift)`.
- Make brightness functions once, outside the loop. `w.paint(s => ...)` inside the loop creates a function every frame.
- Keep changing numbers in one object or a typed array, not in `let` variables that inner functions capture.
- `paint(f)` is fine for a few wires. For many long wires use the loop form; the engine then compiles your formula
  straight into the loop and nothing at all is created:
  ```js
  for (let i = 0; i < w.n; i++) w.L[i] = clock(t - w.S[i] / SPEED);
  w.commit();
  ```
- One symbol is 1 to 3 draw calls plus one per pin name, a wire 1, a particle set 1. A few hundred draw calls in view is fine.
- Dust is 240 points and the demo's wires add about 125: count your own particles against the 4000.

Measured on the demo (169 draw calls, 4191 triangles, 365 particles; `bash fx/bench.sh`, Chrome on an Apple M1 Max):

| canvas buffer | with bloom | without bloom |
|---|---|---|
| 2100 x 1626 (pixel ratio 2) | 5.4 to 6.0 ms per frame | 3.1 to 3.4 ms |
| 1050 x 813 (pixel ratio 1) | 2.7 to 2.9 ms | 1.5 to 1.6 ms |
| 970 x 854 (500 px layout, ratio 2) | 2.8 ms | 1.6 ms |

That is update + draw + waiting for the graphics card to finish, the mean of 60 frames, over several runs. The script
side of a frame is about 0.35 ms, of which the
demo's whole update through the kit plus label placement is 0.01 ms. New memory per frame, after warm-up: demo update 54 bytes,
label placement 0, and three.js itself about 4.5 kB per `renderer.render` (8 kB with bloom); the kit's own frame code
adds nothing measurable to that. Not measured: integrated graphics.

## 11. Dos and don'ts

Do
- Drive every lit thing from the simulation. A dot that moves must be riding a real edge.
- Put wires a little above surfaces (0.03 to 0.05) so they do not fight with them.
- Start paused when `FX.reduced` is true (`let playing = !FX.reduced`). The kit already makes camera moves and tweens
  instant then.
- Refit the camera in `stage.onResize`.
- Give the canvas `tabindex="0"` and an `aria-label`.
- Check the no-bloom look too: it must still read (`window.FX_CONFIG = { bloom: false }`).

Don't
- Don't put titles, legends, sentences or readouts on the 3D view. Block names are tags, part names are pills, pin
  names are `FX.text` or the `name` / `names` options. Everything else goes in the side panel.
- Don't call `renderer.render`, `setSize` or `setPixelRatio`, or set `scene.background`: the stage owns them.
- Don't make bright surfaces. Bodies are `glass`, `metal` or `dark`; only signals glow.
- Don't animate with `setTimeout` or your own `requestAnimationFrame`: use `stage.loop`, `stage.tween`, `flyTo`, so
  everything pauses together when the view is hidden.
- Don't scale a symbol unevenly, and don't rotate symbols by hand: use `put(..., { rot, mirror, scale })` so `p` stays right.
- Don't keep more than a few stages on one page: each is a WebGL context (browsers allow about 16).

`stage.wake()`: call it when a stage that was `display: none` is shown again, so its loop resumes at once.

## 12. Checking

The demo page shows everything at once: `fx/demo.html` (add `#failbloom` to make the bloom loader fail on purpose).
It exposes `window.__demo` and `__views.demo`.

```sh
# measure: 39 checks, at three widths in parallel, plus the no-bloom fallback (about 20 s in all)
PAGE=fx/demo.html bash tools/check.sh fx/probe_demo.js 1440 900 & PAGE=fx/demo.html bash tools/check.sh fx/probe_demo.js 720 900 &
PAGE=fx/demo.html bash tools/check.sh fx/probe_demo.js 500 850 & PAGE=fx/demo.html bash tools/check.sh fx/probe_demo.js 1440 900 failbloom & wait
# look
PAGE=fx/demo.html bash tools/shot.sh /tmp/somewhere/demo.png 1440 900
# frame cost and memory per frame, on the real clock and the real graphics card
bash fx/bench.sh 1440 900            # DPR=1, GPU=0 (software), PAGE=..., PROBE=... are optional
```

How the probe reaches the demo: `tools/check.sh` copies this whole folder to a temp folder, writes
`fx/demo__t.html` (the demo with `../tools/harness.js` injected after `<meta charset="utf-8">` and the probe, copied
to `__probe.js`, injected before `</body>`), opens it in headless Chrome and prints the `<pre id="rep">` that
`T.done()` writes. Any page in a subfolder works the same way through `PAGE=`.

Things worth knowing when you write your own probe or setup script:

- The harness runs on virtual time: one animation frame is 50 ms, and the clock stands still inside a frame. Step time
  exactly with `stage.render(0.1)`; jump to the end of moves with `stage.settle()`.
- Frame cost cannot be measured there (and the renderer is software). `fx/bench.sh` runs the same probe on the real
  clock: `PAGE=pll/demo.html PROBE=pll/probe.js bash fx/bench.sh`.
- After `T.done(...)` call `stage.dispose()`. The harness keeps the page alive for the rest of its time budget, and a
  view that keeps drawing on the software renderer turns a 15 s check into a minute.
- `tools/shot.sh` starves `requestAnimationFrame` (measured: no callbacks at all in 4 s of page time after the setup
  script). `stage.loop` notices and drives itself from a timer, so a picture shows the scene as it is after the settle
  time, with camera moves and block openings finished. Code that animates on its own `requestAnimationFrame` will look
  frozen in pictures.
- `T.overlaps('.fx-labels > button', viewElement)` checks the labels.
