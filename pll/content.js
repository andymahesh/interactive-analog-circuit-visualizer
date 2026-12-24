/* Every word of the "Inside the PLL" view. Data only: no DOM, no three.js.
   Loads in the browser (global PLLContent) and in node (module.exports).
   Strings may hold simple trusted HTML (<b>, <sub>, <sup>) and nothing else. They are written here, never taken from a user.
   Shapes, ids and the netlists the circuit builders must follow: pll/CONTENT.md.
   After any edit run: node pll/content.test.js   (fields, lengths, unique ids, netlists, and the arithmetic behind every quoted number). */
(function (root) {
  'use strict';
  const C = {};

  /* ---------- Page-level lines ---------- */
  C.meta = {
    title: "Inside the PLL",
    lead: "A clock that keeps correcting itself. Watch the loop run, then open any block to see how it is built.",
    // Say each of these once in the panel, nowhere else.
    model: "This is a behavioural model, slowed down enormously. Cause and effect are right. Do not read exact numbers off the pictures.",
    real: "Shown with N = 8 so you can see every edge. A real one for this link would be 100 MHz × 160 = 16 GHz.",
    typical: "Numbers marked typical are ordinary textbook values. They are not from any one chip."
  };

  /* ---------- Three levels of understanding ---------- */
  C.levels = {
    title: "Three levels of looking at a chip",
    intro: "Engineers describe the same circuit at three depths. Each one answers a different question.",
    items: [
      { id: "system", name: "System level", also: "",
        asks: "What does each box do?",
        text: "Boxes and the signals between them. You care what goes into a box and what comes out, not how it is built.",
        here: "The link view is system level: the PLL, ring, photodiode and TIA are boxes there. This view also starts at system level, with five blocks in a loop, plus the crystal and the output buffer outside it.",
        drawn: "Drawn as a block diagram. Checked with equations and simple models." },
      { id: "transistor", name: "Transistor level", also: "also called circuit level",
        asks: "How is the box built?",
        text: "The schematic inside one box: NMOS and PMOS transistors, resistors, capacitors, inductors and the wires that join them.",
        here: "This is where a block such as a TIA or a PLL is designed. Someone chooses the width, length and current of every transistor. Use <b>Open it up</b> on any block to see it.",
        drawn: "Drawn as a schematic. Checked with a circuit simulator." },
      { id: "physical", name: "Physical level", also: "also called layout",
        asks: "What is really on the silicon, and how big is it?",
        text: "The real shapes: silicon fins, metal gates and layers of copper wire, drawn to their true sizes.",
        here: "The <b>How small is it</b> view shows this level. A transistor is far too small to see. The inductor, about 0.1 mm across, is the only part of a PLL you could just make out by eye.",
        drawn: "Drawn as a layout. Checked against the schematic and the factory's rules." }
    ],
    example: {
      title: "One part at all three levels: the VCO",
      steps: [
        "<b>System:</b> a box. A voltage goes in, a frequency comes out.",
        "<b>Transistor:</b> one inductor, two varactors, two cross-coupled NMOS and a current source.",
        "<b>Physical:</b> a metal spiral about 0.1 mm across, with transistors beside it whose gates are thousands of times smaller."
      ]
    },
    note: "Logic blocks such as the PFD and the divider are often drawn one step above transistors, as gates. Each gate is a handful of transistors.",
    say: "System level says what each block does, transistor level says how it is built, physical level says what is on the silicon."
  };

  /* ---------- Colour key (side panel only, never on the 3D view). Hex values are fixed by SPEC section 4. ---------- */
  C.colours = [
    { id: "ref", name: "Reference clock", hex: "#7fe3f0", shade: "ice blue", means: "Edges from the crystal. The steady beat the loop follows." },
    { id: "vco", name: "VCO and output clock", hex: "#f4f1e4", shade: "cream white", means: "The fast clock the PLL makes and sends to the link." },
    { id: "div", name: "Divided clock", hex: "#b9a4ff", shade: "lavender", means: "One edge for every N fast edges, on its way back to the PFD." },
    { id: "up", name: "UP", hex: "#ff8a5c", shade: "coral", means: "The VCO is late. Speed it up." },
    { id: "dn", name: "DN", hex: "#5aa2ff", shade: "azure", means: "The VCO is early. Slow it down." },
    { id: "ctrl", name: "Charge and control voltage", hex: "#ffd27a", shade: "gold", means: "Charge moving into or out of the filter, and the voltage that steers the VCO." },
    { id: "bad", name: "Problem or out of lock", hex: "#ffcb1f", shade: "yellow, slowly pulsing", means: "The loop has lost lock or is being disturbed." }
  ];

  /* ---------- Wires shared by more than one block. Block-local wires are listed inside each block. ---------- */
  C.nets = [
    { id: "vdd", name: "Supply (VDD)", colour: "", one: "The positive supply rail. Current comes from here." },
    { id: "gnd", name: "Ground", colour: "", one: "The return rail, and the zero that every voltage is measured from." },
    { id: "clk_ref", name: "Reference clock (REF)", colour: "ref", one: "The squared-up crystal signal going to the PFD." },
    { id: "clk_div", name: "Divided clock (DIV)", colour: "div", one: "The VCO clock after the divider, going back to the PFD." },
    { id: "up", name: "UP", colour: "up", one: "High from a reference edge until the reset. Tells the pump to add charge." },
    { id: "dn", name: "DN", colour: "dn", one: "High from a divider edge until the reset. Tells the pump to remove charge." },
    { id: "ctrl", name: "Control voltage", colour: "ctrl", one: "The voltage on the loop filter. It is the charge pump output and the VCO tuning input: one node." },
    { id: "vco_p", name: "VCO output, plus side", colour: "vco", one: "One end of the tank. Swings opposite to the minus side." },
    { id: "vco_n", name: "VCO output, minus side", colour: "vco", one: "The other end of the tank. Swings opposite to the plus side." },
    { id: "clk_out", name: "Clock out", colour: "vco", one: "The buffered clock leaving for the link." }
  ];

  /* ---------- Clickable things in the system-level (loop) view that are not blocks ---------- */
  C.parts = [
    { id: "chip", name: "The chip", text: "A piece of silicon a few millimetres across. Everything inside this outline is made on it. A PLL takes one small corner." },
    { id: "board", name: "Circuit board", text: "What the chip is mounted on. It carries the crystal, the supply and the ground to the chip." },
    { id: "pad.ref", name: "Reference pad", text: "A metal square at the chip edge where the crystal's wire lands. Every signal that enters or leaves a chip crosses a pad." },
    { id: "pad.vdd", name: "Supply pad", text: "Where power comes in from the board. Every block draws its current from here, so noise on it reaches every block." },
    { id: "pad.gnd", name: "Ground pad", text: "Where current returns to the board. All voltages on the chip are measured against it." },
    { id: "wire.ref", name: "Reference clock", colour: "ref", text: "Evenly spaced edges from the crystal, on their way to the PFD. The loop treats them as correct time." },
    { id: "wire.div", name: "Divided clock", colour: "div", text: "One edge for every N VCO edges, coming back around to the PFD. This wire closes the loop." },
    { id: "wire.up", name: "UP", colour: "up", text: "Goes high when a reference edge arrives. While it is high alone, the pump adds charge and the VCO speeds up." },
    { id: "wire.dn", name: "DN", colour: "dn", text: "Goes high when a divider edge arrives. While it is high alone, the pump removes charge and the VCO slows down." },
    { id: "wire.ctrl", name: "Control voltage", colour: "ctrl", text: "The voltage stored on the loop filter. It steers the VCO: higher means faster. In lock it sits still." },
    { id: "wire.vco", name: "VCO output", colour: "vco", text: "The fast clock. In lock it has exactly N edges for each reference edge." },
    { id: "wire.fb", name: "Feedback tap", colour: "vco", text: "A copy of the fast clock taken to the divider. Without it nothing would measure the output." },
    { id: "wire.out", name: "Clock out", colour: "vco", text: "The buffered clock on its way off this block to the rest of the link." },
    { id: "door", name: "To the link", text: "The clock leaves here for the driver that launches each bit and for the receiver's clock recovery (CDR). Select it to return to the link view." },
    { id: "lock", name: "Lock light", text: "On when the reference and divider edges have stayed lined up for many cycles in a row." }
  ];

  /* ---------- Guided tour: "Follow one edge". One sentence per stop. at = a block id or a part id. ---------- */
  C.tour = {
    name: "Follow one edge",
    offer: "New here? Follow one clock edge all the way round the loop. It takes about a minute.",
    stops: [
      { at: "ref", colour: "ref", text: "A quartz crystal beside the chip makes a slow, very steady tick, and we follow one rising edge of it." },
      { at: "pad.ref", colour: "ref", text: "The edge crosses onto the chip through a pad, like every signal that comes from outside." },
      { at: "pfd", colour: "up", text: "The edge reaches the PFD, which raises UP at once and keeps it high until the matching edge from the divider has arrived too." },
      { at: "cp", colour: "ctrl", text: "While UP is high alone, the charge pump pushes a fixed current into the loop filter." },
      { at: "lf", colour: "ctrl", text: "The filter turns that charge into the control voltage: the resistor gives a quick step and the large capacitor keeps the total." },
      { at: "vco", colour: "vco", text: "A higher control voltage makes the VCO run a little faster, so its edges start to catch up." },
      { at: "buf", colour: "vco", text: "A buffer sends a strong copy of the fast clock out to the link without disturbing the VCO." },
      { at: "div", colour: "div", text: "The divider counts N fast edges and lets one through, back at the slow reference rate." },
      { at: "pfd", colour: "dn", text: "That edge raises DN at the PFD, both outputs are then cleared, and the time one of them was high alone was the timing gap." },
      { at: "pll", colour: "ref", text: "Each trip round shrinks the gap until both edges arrive together, which is lock: the output is now exactly N times the reference." }
    ],
    end: "That is the whole loop. Now select any block to go deeper."
  };

  /* ---------- Things the reader can do (side panel). see = what happens, why = the lesson.
     The first eight are the SPEC section 6 list. The last three are optional extras the simulation also supports. ---------- */
  C.controls = [
    { id: "restart", label: "Start out of lock", hint: "Starts the VCO at the wrong frequency.",
      see: "One of UP or DN is wide at first. The control voltage moves, overshoots a little and settles, and the pulses shrink to slivers.",
      why: "This is the loop doing its whole job once: first it fixes frequency, then phase." },
    { id: "kick", label: "Kick it", hint: "Knocks the VCO off frequency, as a sudden disturbance would.",
      see: "The phase error jumps, the pump answers with wider pulses, and the loop pulls the VCO back.",
      why: "Feedback corrects errors nobody planned for. How fast it recovers is set by the loop bandwidth." },
    { id: "n", label: "Divide ratio N", hint: "How many VCO edges are counted for each divider edge.",
      see: "The output frequency moves to the new N times the reference, and the control voltage settles at a new level.",
      why: "f<sub>out</sub> = N × f<sub>ref</sub>. N is the frequency dial." },
    { id: "speed", label: "Loop speed", hint: "How hard each correction pushes the VCO. This sets the loop bandwidth.",
      options: [{ id: "slow", label: "Slow" }, { id: "medium", label: "Medium" }, { id: "fast", label: "Fast" }],
      see: "Slow: smooth, but it takes long to lock. Fast: quick to lock, but each correction now shows as a step on the control voltage.",
      why: "Bandwidth is the main trade in a PLL. Fast here is one tenth of the reference rate, the usual upper limit (rule of thumb)." },
    { id: "damping", label: "Damping (filter resistor)", hint: "The size of R in the loop filter.",
      options: [{ id: "underdamped", label: "Too little" }, { id: "wellDamped", label: "About right" }, { id: "overdamped", label: "Too much" }],
      see: "Too little: the control voltage overshoots and rings. About right: one small overshoot. Too much: no ringing, but a slow final creep.",
      why: "R makes the zero that gives the loop its phase margin." },
    { id: "break", label: "Break the loop", hint: "Cuts the wire from the divider back to the PFD.",
      see: "The PFD never sees a divider edge, so UP stays high. The pump charges the filter until the control voltage hits its upper limit, and the VCO sits at its top frequency.",
      why: "Without feedback nothing measures the output, so nothing can correct it." },
    { id: "mismatch", label: "Charge pump mismatch", ends: ["Matched", "Unequal"], hint: "Makes the UP and DN currents unequal.",
      see: "It still locks, but with a small fixed gap between the two edges, and the control voltage gets a bump every cycle.",
      why: "The loop forces the net charge to zero, not the gap. The bump repeats at the reference rate, which is what makes a reference spur." },
    { id: "leak", label: "Filter leakage", ends: ["None", "Leaky"], hint: "Lets charge drain slowly off the loop filter.",
      see: "The control voltage sags between pulses and is topped up once per cycle, a sawtooth. UP becomes slightly wider than DN.",
      why: "The pump must replace the lost charge every cycle, so the loop locks with an offset and a ripple." },
    { id: "hold", label: "Disconnect the pump", optional: true, hint: "Leaves the filter holding its last voltage with nothing correcting it.",
      see: "The VCO keeps running at the frequency it last had. If it drifts, the edges slide apart and nothing pulls them back.",
      why: "An oscillator alone has no idea of correct time. Only the loop gives it one." },
    { id: "deadzone", label: "Slow pump switches", optional: true, hint: "Makes the pump switches slower than the reset delay.",
      see: "Small gaps now move no charge at all. The phase error drifts inside a small window before the loop reacts.",
      why: "This blind window is the dead zone. The reset delay exists to remove it." },
    { id: "wander", label: "VCO drift", optional: true, hint: "Lets the VCO's own frequency wander slowly, as heat or supply changes would.",
      see: "In lock the control voltage moves to cancel the drift and the output stays put. With the loop broken the output wanders.",
      why: "The loop removes slow errors of the VCO. That is the high-pass in the VCO noise transfer." }
  ];

  /* ---------- Live readouts in the side panel ---------- */
  C.traces = [
    { id: "err", name: "Phase error", one: "The gap between the reference edge and the divider edge. Zero means the edges line up." },
    { id: "vctrl", name: "Control voltage", one: "The voltage on the loop filter. It sets the VCO frequency." },
    { id: "fout", name: "Output frequency", one: "How fast the VCO is running. In lock it sits on N times the reference." }
  ];
  C.scope = {
    name: "Edges in time",
    one: "The classic whiteboard picture: REF, DIV, UP and DN on one time axis.",
    rows: [
      { id: "ref", name: "REF", one: "Reference edges, evenly spaced." },
      { id: "div", name: "DIV", one: "Divider edges. Early or late against REF until lock." },
      { id: "up", name: "UP", one: "Rises on a REF edge, falls at the reset." },
      { id: "dn", name: "DN", one: "Rises on a DIV edge, falls at the reset." }
    ],
    read: [
      "REF edge first: UP is wide and DN is a sliver. The VCO is late.",
      "DIV edge first: DN is wide and UP is a sliver. The VCO is early.",
      "Locked: UP and DN are equal slivers. Their width is the reset delay, not an error."
    ]
  };
  C.lock = {
    locked: { name: "Locked", one: "The edges line up. The output is exactly N times the reference." },
    pulling: { name: "Pulling in", one: "The loop is correcting. Watch the pulses shrink." },
    lost: { name: "Out of lock", one: "The edges are far apart. One of UP or DN is on most of the time." },
    open: { name: "Loop broken", one: "No feedback. Nothing is correcting the VCO." },
    slip: { name: "Cycle slip", one: "The gap grew past one whole cycle, so the PFD lost count of an edge and started again." },
    rail: { name: "At the limit", one: "The control voltage has reached a supply rail. The VCO cannot go any further that way." }
  };

  /* ---------- Button and heading text ---------- */
  C.ui = {
    tab: "Inside the PLL",
    openBlock: "Open it up",
    closeBlock: "Back to the loop",
    openGate: "Open one gate",
    openLatch: "Open one latch",
    closeInner: "Back to the gates",
    toLink: "Back to the link",
    fromLink: "Open the PLL",
    tourStart: "Follow one edge",
    tourNext: "Next stop",
    tourBack: "Back",
    tourStop: "Leave the tour",
    play: "Run",
    pause: "Pause",
    reset: "Reset everything",
    sections: {
      like: "Think of it as",
      system: "How it works",
      key: "The one formula",
      transistor: "How it is built",
      devices: "Every part in the schematic",
      role: "What it does here",
      bigger: "If you make it bigger",
      typical: "Typical numbers",
      watch: "What to watch",
      wrong: "What goes wrong, and the fix",
      qa: "Interview questions",
      deeper: "Harder follow-ups",
      say: "Say it in one line",
      tryIt: "Try it",
      see: "What you will see",
      why: "Why",
      levels: "Three levels",
      colours: "Colour key",
      glossary: "Words used here"
    },
    levelTag: { system: "System level", transistor: "Transistor level", gate: "Gate level" },
    selectHint: "Select any block or wire to see what it is.",
    deviceHint: "Select any part of the schematic to see what it is for."
  };

  /* ---------- Short definitions. Use one the first time its term appears. ---------- */
  C.glossary = [
    { id: "phase", term: "Phase", means: "Where a clock is in its cycle, as an angle. A full cycle is 360°, or 2π radians." },
    { id: "phase_error", term: "Phase error", means: "The time gap between two edges that should line up, written as an angle." },
    { id: "lock", term: "Lock", means: "The state where the reference and divider edges arrive together, cycle after cycle." },
    { id: "bandwidth", term: "Loop bandwidth", means: "How fast the loop can react. Slower disturbances than this are corrected, faster ones are not." },
    { id: "phase_margin", term: "Phase margin", means: "A stability reserve, in degrees. Little margin means ringing. About 60° is a typical target." },
    { id: "jitter", term: "Jitter", means: "How much clock edges arrive early or late, in seconds. Usually given as an rms value." },
    { id: "phase_noise", term: "Phase noise", means: "The same wander as jitter, sorted by frequency: noise power at an offset from the clock frequency, in dBc/Hz." },
    { id: "spur", term: "Spur", means: "An unwanted tone beside the clock frequency, made by a disturbance that repeats, such as ripple at the reference rate." },
    { id: "dbc", term: "dBc", means: "Decibels relative to the carrier, which is the wanted clock tone. −60 dBc is one millionth of its power." },
    { id: "rms", term: "rms", means: "Root mean square: the usual measure for the size of something random. For noise it is one standard deviation." },
    { id: "kvco", term: "K<sub>vco</sub>", means: "VCO gain: how many hertz the frequency moves per volt of control voltage." },
    { id: "gm", term: "g<sub>m</sub>", means: "Transconductance: how much a transistor's current changes per volt on its gate. Its strength as an amplifier." },
    { id: "saturation", term: "Saturation", means: "The operating region where the gate sets a transistor's current and the drain voltage hardly matters. There it acts as a current source." },
    { id: "overdrive", term: "Overdrive voltage", means: "How far the gate voltage is above the threshold where the transistor starts to conduct." },
    { id: "headroom", term: "Headroom", means: "The voltage a transistor needs across it to stay in saturation. Stacked transistors each need a share of the supply." },
    { id: "mirror", term: "Current mirror", means: "Two matched transistors sharing one gate voltage, so the second copies the current in the first." },
    { id: "diode_connected", term: "Diode-connected", means: "A transistor with its gate tied to its drain. Push a current through it and it settles at the gate voltage that goes with that current." },
    { id: "cascode", term: "Cascode", means: "A second transistor stacked on a current source to shield it from voltage changes, so its current stays steadier." },
    { id: "q", term: "Quality factor Q", means: "2π times energy stored over energy lost per cycle. A high-Q resonator rings for a long time and has a pure frequency." },
    { id: "tank", term: "Tank", means: "An inductor and a capacitor joined together. Energy swings between them at one natural frequency." },
    { id: "varactor", term: "Varactor", means: "A capacitor whose value changes with the voltage across it." },
    { id: "latch", term: "Latch", means: "A one-bit memory that follows its input while the clock is at one level and holds while it is at the other." },
    { id: "flipflop", term: "Flip-flop", means: "Two latches in a row. It copies its input to its output only at a clock edge." },
    { id: "cml", term: "CML", means: "Current-mode logic: a fixed current is steered left or right through resistors. Small swing, very fast, always drawing current." },
    { id: "cmos", term: "CMOS logic", means: "Gates built from PMOS and NMOS pairs. Outputs swing fully between ground and supply, and current flows only while switching." },
    { id: "thermal", term: "Thermal noise", means: "Random noise from the heat motion of electrons. The same strength at all frequencies." },
    { id: "flicker", term: "Flicker noise", means: "Slow random noise in transistors that grows toward low frequencies. Also called 1/f noise. Bigger transistors have less." },
    { id: "corner", term: "Corner", means: "A worst-case mix of manufacturing spread, supply voltage and temperature. A design must work at every corner." },
    { id: "ppm", term: "ppm", means: "Parts per million. 20 ppm of 16 GHz is 320 kHz." },
    { id: "decoupling", term: "Decoupling capacitor", means: "A capacitor between supply and ground, placed close to a circuit to feed its fast current spikes." },
    { id: "psrr", term: "PSRR", means: "Power supply rejection ratio: how much smaller supply ripple is at a regulator's output than at its input." },
    { id: "substrate", term: "Substrate", means: "The body of silicon that every transistor on the chip is built in. It conducts a little, so it carries noise between blocks." }
  ];

  /* ---------- The nine blocks ---------- */
  C.order = ["pll", "ref", "pfd", "cp", "lf", "vco", "div", "buf", "world"];
  // Other names a teammate might reasonably use for the same block.
  C.alias = { all: "pll", loop: "pll", crystal: "ref", xtal: "ref", reference: "ref", chargepump: "cp", pump: "cp", filter: "lf", loopfilter: "lf", divider: "div", buffer: "buf", output: "buf", supply: "world", outside: "world" };
  C.blocks = {};

  /* ===== 1. The whole PLL ===== */
  C.blocks.pll = {
    id: "pll", name: "The whole PLL", short: "PLL", role: "makes the fast clock", file: "",
    one: "Makes a fast clock that stays exactly N times a slow, steady reference.",
    like: "A drummer playing fast who checks every eighth beat against a slow, perfect metronome, and speeds up or eases off to stay with it.",
    system: [
      "An oscillator, the <b>VCO</b>, makes the fast clock. A voltage sets how fast it runs.",
      "A <b>divider</b> passes on one edge for every N fast edges, so its output should arrive at the reference rate.",
      "A detector, the <b>PFD</b>, compares that edge with an edge from the crystal <b>reference</b>: which came first, and by how much.",
      "A <b>charge pump</b> and a <b>loop filter</b> turn that timing gap into a small change of the control voltage, which nudges the VCO.",
      "Round and round. When the two edges arrive together every time the loop is <b>locked</b>, and the output is exactly N times the reference."
    ],
    key: { formula: "f<sub>out</sub> = N × f<sub>ref</sub>",
      reading: "In lock the output frequency is exactly N times the reference, with no error at all. Change N and the output follows." },
    transistor: [
      "Every block is a handful to a few dozen transistors, plus resistors, capacitors and one inductor. Open any block to see them.",
      "The <b>PFD</b> and most of the <b>divider</b> are logic: transistors used as switches, fully on or fully off.",
      "The <b>charge pump</b> and the <b>VCO</b> are analog: transistors used as current sources and amplifiers, each one sized with care.",
      "The <b>loop filter</b> has no transistors. It is one resistor and two capacitors, and after the inductor it takes the most area.",
      "Only the VCO, the first divider stage and the output buffer run at the full output frequency. Everything else runs slower, most of it at the reference rate."
    ],
    groups: [], nets: [], devices: [],
    typical: [
      ["Reference frequency", "tens to a few hundred MHz (100 MHz here)"],
      ["Divide ratio N", "tens to a few hundred (160 for this link, 8 in the animation)"],
      ["Loop bandwidth", "100 kHz to a few MHz, at most about f<sub>ref</sub>/10"],
      ["Phase margin", "55° to 65°"],
      ["Jitter", "a few hundred fs rms for a 32 Gb/s link"]
    ],
    watch: [
      "Ice blue pulses are reference edges. Lavender pulses are divider edges coming back around. Lock means they reach the PFD together.",
      "Coral and azure pulses between the PFD and the charge pump are UP and DN. Their widths show the timing gap.",
      "The gold level on the loop filter is the control voltage. It stops moving when the loop locks.",
      "Count the cream pulses leaving the VCO: N of them for each lavender pulse."
    ],
    wrong: [
      "<b>Rings or never settles:</b> too little damping. Designers set the filter for a <b>phase margin</b> (stability reserve) of about 60°, typical.",
      "<b>Jitter:</b> edges arrive a little early or late. Slow noise comes from the reference and charge pump, fast noise from the VCO. The loop bandwidth decides the mix.",
      "<b>Spurs:</b> a small bump on the control voltage every reference cycle makes the output wobble at that rate. Matched pump currents and low leakage keep it small.",
      "<b>Slow to lock:</b> a narrow loop filters more but takes longer to settle. A wide loop is quick but lets more reference noise through."
    ],
    qa: [
      { level: "system", q: "Walk me through a charge-pump PLL.",
        a: "A VCO makes the output. A divider brings it down by N. A phase-frequency detector compares the divided clock with the reference and makes UP or DN pulses as wide as the timing error. A charge pump turns the pulses into charge, a loop filter turns the charge into the control voltage, and that voltage steers the VCO until the error is zero." },
      { level: "system", q: "Why is it called a type-II loop, and why does that need a zero?",
        a: "Type counts the integrators in the loop. There are two: the charge pump filling the filter capacitor, and the VCO, because phase is the integral of frequency. Two integrators give zero steady phase error, but also 180° of lag, which is no phase margin at all. The filter resistor adds a zero that brings the margin back." },
      { level: "system", q: "What sets the loop bandwidth, and how do you choose it?",
        a: "Roughly I<sub>cp</sub> × R × K<sub>vco</sub> / (2π × N), with K<sub>vco</sub> in Hz per volt. Choose it near the offset where the reference and charge-pump noise, multiplied up by N, crosses the VCO's own noise. Keep it below about one tenth of the reference frequency (rule of thumb)." },
      { level: "system", q: "Why the limit of one tenth of the reference frequency?",
        a: "The charge pump corrects only once per reference cycle, so the loop is really a sampled system. The smooth continuous-time model holds only when the loop is much slower than that sampling. Near f<sub>ref</sub>/10 the sampling delay starts to eat phase margin. It is a rule of thumb, not a hard wall." },
      { level: "system", q: "How does noise from each block reach the output?",
        a: "Reference, divider and charge-pump noise see a low-pass: inside the loop bandwidth they pass, multiplied by N. VCO noise sees a high-pass: the loop corrects it inside the bandwidth and cannot outside. Filter resistor noise sees a band-pass that peaks near the bandwidth." },
      { level: "system", q: "What is phase margin here, and what does too little look like?",
        a: "It is how far the loop's phase lag is from 180° at the frequency where the loop gain is 1. Too little shows as ringing after a disturbance, and in the frequency domain as a bump of extra jitter near the loop bandwidth, called jitter peaking. Typical target: 55° to 65°." },
      { level: "system", q: "What are reference spurs?",
        a: "Unwanted tones at the output, offset from the clock by the reference frequency. Anything that disturbs the control voltage once per reference cycle makes them: charge-pump current mismatch, leakage, switch glitches. Fixes: a well matched pump, low leakage, more filtering, or a smaller K<sub>vco</sub>." },
      { level: "transistor", q: "Which blocks are hardest at transistor level, and why?",
        a: "The VCO, because its phase noise sets the jitter outside the loop bandwidth, where the loop cannot help. The charge pump, because any mismatch or leakage becomes spurs and a static phase error. And the first divider stage, because it must run at the full VCO frequency at every corner." }
    ],
    deeper: [
      { q: "Derive the closed-loop transfer function.",
        a: "Loop gain L(s) = (I<sub>cp</sub>/2π) × Z(s) × (K<sub>vco</sub>/s) / N. With Z = R + 1/(sC<sub>1</sub>): φ<sub>out</sub>/φ<sub>ref</sub> = N(2ζω<sub>n</sub>s + ω<sub>n</sub><sup>2</sup>) / (s<sup>2</sup> + 2ζω<sub>n</sub>s + ω<sub>n</sub><sup>2</sup>), where ω<sub>n</sub> = √(I<sub>cp</sub>K<sub>vco</sub>/(2πNC<sub>1</sub>)) and ζ = RC<sub>1</sub>ω<sub>n</sub>/2. K<sub>vco</sub> is in rad/s per volt here." },
      { q: "What is jitter peaking, and can you remove it?",
        a: "The response from reference to output rises slightly above its low-frequency value near the loop bandwidth, so reference jitter there is amplified a little. In this loop it can never be zero: the zero sits below the crossover, so the gain exceeds 1 for every offset below √2 × ω<sub>n</sub>. More damping makes the bump smaller." },
      { q: "How big is a reference spur for a given ripple?",
        a: "Treat it as narrow-band FM. A ripple of peak value V<sub>m</sub> at f<sub>ref</sub> gives sidebands at ±f<sub>ref</sub> of 20 log<sub>10</sub>(K<sub>vco</sub>V<sub>m</sub> / (2f<sub>ref</sub>)) dBc, with K<sub>vco</sub> in Hz per volt. Example: 100 µV of ripple, 500 MHz/V and 100 MHz give −72 dBc." },
      { q: "How long does it take to lock?",
        a: "Once the error is inside the linear range, a few time constants of 1/(ζω<sub>n</sub>), so it scales inversely with bandwidth. Example: with ζ = 1 and a 1 MHz crossover, four time constants are about 1.3 µs, which is 130 cycles of a 100 MHz reference. If the start frequency is far off, the PFD first slips cycles, which adds time." },
      { q: "How do you turn phase noise into jitter?",
        a: "Integrate the phase noise L(f) over the offsets that matter, double it to count both sidebands, and take the square root. That is the rms phase in radians. Divide by 2πf<sub>0</sub> for seconds. Example: 100 fs at 16 GHz is 0.01 rad, about 0.6°." },
      { q: "Integer-N or fractional-N?",
        a: "Integer-N can only step the output by f<sub>ref</sub>. Fractional-N switches the divide value between integers, steered by a delta-sigma modulator, so the average is a fraction. That allows fine steps with a high reference, but the modulator's noise must be filtered by the loop, and the PFD and charge pump must be very linear." },
      { q: "What changes in a digital PLL?",
        a: "A time-to-digital converter replaces the PFD and charge pump, a digital filter replaces R and the capacitors, and a digitally controlled oscillator replaces the VCO. There is no large capacitor and no leakage, but the converter's finite time step adds noise. The loop maths is the same." }
    ],
    say: "It keeps comparing its own divided clock with a steady reference and nudges the oscillator until the two edges line up."
  };

  /* ===== 2. Reference crystal ===== */
  C.blocks.ref = {
    id: "ref", name: "Reference crystal", short: "Crystal", role: "the steady beat", file: "pll/circuits/buffer.js",
    one: "A slow clock that hardly drifts. The PLL copies its steadiness onto the fast clock.",
    like: "A tuning fork made of quartz. Tap it and it rings at one note for a very long time.",
    system: [
      "A thin slice of quartz vibrates at one frequency, set by its thickness. It sits off the chip, because quartz cannot be made in a silicon process.",
      "An amplifier on the chip keeps it ringing and squares the sine wave into sharp edges. That is the <b>reference clock</b>.",
      "Those edges are the loop's only idea of correct time. In lock, the output follows every slow wobble of the reference.",
      "The same wobble in seconds is a bigger share of the short output cycle. In phase terms, reference noise grows by N at the output.",
      "So a good PLL starts with a clean reference, and with keeping N as small as the crystal allows."
    ],
    key: { formula: "Output noise inside the loop = reference noise + 20 log<sub>10</sub>(N) dB",
      reading: "With N = 160 that is 44 dB. The timing error in seconds is unchanged, but it is a much larger fraction of the short output cycle." },
    transistor: [
      "Draw an <b>inverter</b>: one PMOS over one NMOS. This is the amplifier.",
      "Put a large resistor from its output back to its input. That holds the inverter at mid-supply, where its gain is highest.",
      "Connect the crystal across the inverter too, with a small capacitor from each crystal pin to ground. This is the <b>Pierce oscillator</b>.",
      "Just above its natural frequency the crystal acts as an inductor. With the two capacitors it turns the phase by 180°, and the inverter adds the other 180°, so the loop rings.",
      "It starts only if the gain beats the crystal's loss resistance (<b>ESR</b>): g<sub>m</sub> must exceed ESR × ω<sup>2</sup> × C<sub>1</sub> × C<sub>2</sub>. Rule of thumb: design for 5 times that.",
      "A second inverter squares the sine wave into fast edges for the PFD. A slow edge would let noise move the moment it crosses the threshold."
    ],
    groups: [],
    nets: [
      { id: "ref.xi", name: "Crystal input pin", colour: "ref", one: "The inverter input and one side of the crystal. A small, clean sine wave." },
      { id: "ref.xo", name: "Crystal output pin", colour: "ref", one: "The inverter output and the other side of the crystal. A larger sine wave." }
    ],
    devices: [
      { id: "ref.xtal", name: "Quartz crystal", kind: "crystal", pins: { a: "ref.xi", b: "ref.xo" },
        role: "Off the chip. It vibrates mechanically at one frequency with very little loss (typical Q above 10,000), and that sets the reference frequency.",
        bigger: "A thicker slice vibrates slower: roughly 1.66 MHz for 1 mm of quartz, so 40 MHz needs a slice about 42 µm thick." },
      { id: "ref.mp", name: "Oscillator PMOS", kind: "pmos", pins: { s: "vdd", g: "ref.xi", d: "ref.xo" },
        role: "Top half of the inverter. With the NMOS it supplies the gain (g<sub>m</sub>) that replaces the energy the crystal loses each cycle.",
        bigger: "More gain, so it starts more surely. It also uses more current and can drive the crystal too hard, which ages it." },
      { id: "ref.mn", name: "Oscillator NMOS", kind: "nmos", pins: { d: "ref.xo", g: "ref.xi", s: "gnd" },
        role: "Bottom half of the inverter. Here both transistors conduct at once, because the inverter is held in the middle of its range as an amplifier.",
        bigger: "Same trade as the PMOS: more gain and surer start-up, for more current." },
      { id: "ref.r_fb", name: "Feedback resistor", kind: "resistor", pins: { a: "ref.xo", b: "ref.xi" },
        role: "Ties output to input at DC, so the inverter biases itself at its switching point. Large (typical: about 1 MΩ) so it does not load the crystal.",
        bigger: "Loads the crystal even less. Too large and leakage at the input pin starts to shift the bias point." },
      { id: "ref.c1", name: "Load capacitor, input side", kind: "capacitor", pins: { a: "ref.xi", b: "gnd" },
        role: "With its twin it sets the capacitance the crystal sees, which trims the exact frequency. Typical: 10 to 20 pF.",
        bigger: "Pulls the frequency slightly lower and needs more inverter gain to start, since the start-up condition grows with C<sub>1</sub> × C<sub>2</sub>." },
      { id: "ref.c2", name: "Load capacitor, output side", kind: "capacitor", pins: { a: "ref.xo", b: "gnd" },
        role: "The second half of the load. Together with the crystal and the other capacitor it forms the network that turns the phase by 180°.",
        bigger: "Same effect as its twin. The two are usually made equal." },
      { id: "ref.buf", name: "Squaring buffer", kind: "inverter", pins: { in: "ref.xo", out: "clk_ref" },
        role: "An inverter used as a switch. It turns the crystal's sine wave into a square wave with sharp edges, which is what the PFD needs.",
        bigger: "Sharper edges into a larger load. Noise on its supply goes straight onto the reference edges, so it gets a quiet supply." }
    ],
    typical: [
      ["Crystal frequency", "10 to 50 MHz in its basic mode"],
      ["Accuracy", "10 to 50 parts per million"],
      ["Quality factor Q", "10,000 to over 100,000 (an on-chip LC tank: 10 to 20)"],
      ["Load capacitors", "10 to 20 pF each"],
      ["Feedback resistor", "about 1 MΩ"]
    ],
    watch: [
      "The crystal sits on the board beside the chip, and its wire comes in through a pad.",
      "Each ice blue pulse is one rising edge of the reference. They are evenly spaced, and that evenness is the whole point.",
      "Open it to see the inverter that keeps the crystal ringing."
    ],
    wrong: [
      "<b>Noise on the reference:</b> inside the loop bandwidth it goes straight to the output, 20 log(N) dB larger in phase terms. Fix: a clean crystal, sharp edges, a quiet supply for the buffer.",
      "<b>Will not start:</b> too little inverter gain for the crystal's loss and load capacitors. Fix: more g<sub>m</sub>, checked at every <b>corner</b> (worst-case process, supply and temperature).",
      "<b>Frequency off by tens of ppm:</b> the load capacitance is not what the crystal was cut for. Fix: choose the two capacitors to match, counting stray capacitance.",
      "<b>Spurs:</b> the reference is a strong, sharp signal at exactly the frequency that makes reference spurs. Fix: keep its wire away from the VCO and the control voltage."
    ],
    qa: [
      { level: "system", q: "Why does a PLL need a crystal at all?",
        a: "An on-chip oscillator is fast but drifts with temperature, supply and age, and its tank has a Q of only 10 to 20. A quartz crystal has a Q in the tens of thousands, so its frequency is accurate to tens of parts per million and very clean. The PLL locks the fast oscillator to it." },
      { level: "system", q: "How does reference noise appear at the output?",
        a: "Low-pass. Inside the loop bandwidth the output tracks the reference, so the reference phase noise appears at the output raised by 20 log N, which is 44 dB for N = 160. Outside the bandwidth the loop cannot follow, so reference noise is filtered away." },
      { level: "system", q: "Does the PLL multiply reference jitter by N?",
        a: "Not in seconds. Inside the bandwidth the output edges move by the same time as the reference edges. But the output period is N times shorter, so the same time is N times more phase. That is why phase noise rises by 20 log N while jitter in seconds stays the same." },
      { level: "system", q: "Why not use a much higher reference frequency?",
        a: "You would like to: a smaller N means less multiplied noise and allows a wider loop. But a plain crystal stops near 50 MHz (typical), because the quartz becomes too thin to handle. Above that you use an overtone crystal, a ready-made oscillator module, or a frequency doubler on the chip." },
      { level: "transistor", q: "Draw a crystal oscillator and explain it.",
        a: "A Pierce oscillator: one inverter, a large feedback resistor across it for bias, the crystal across it as well, and a capacitor from each crystal pin to ground. The crystal acts as an inductor and, with the capacitors, turns the phase by 180°. The inverter gives the other 180° and the gain." },
      { level: "transistor", q: "What is its start-up condition?",
        a: "The inverter must present more negative resistance than the crystal's loss resistance. So g<sub>m</sub> must exceed ESR × ω<sup>2</sup> × C<sub>1</sub> × C<sub>2</sub>. Example: 30 Ω, 40 MHz and 16 pF each need about 0.5 mS. Rule of thumb: design for 5 times the minimum so it starts at every corner." },
      { level: "transistor", q: "Why square the reference up, and why does edge sharpness matter?",
        a: "The PFD responds to edges. On a slow edge a little voltage noise moves the crossing time a lot: time error = noise voltage ÷ slew rate. So the buffer after the crystal makes the edge steep as early as possible, and it runs from a quiet supply." }
    ],
    deeper: [
      { q: "What does a crystal look like electrically?",
        a: "A series inductor, capacitor and resistor, called the motional branch, with a small package capacitor in parallel. The inductor is huge and the capacitor tiny, which gives the high Q. There are two resonances very close together: series, and parallel just above it. A Pierce oscillator runs between them, where the crystal is inductive." },
      { q: "Would a reference doubler help?",
        a: "Often. It triggers on both edges, so N halves. The reference's own noise is no better after doubling, but charge-pump and divider noise count about 3 dB less (typical). The catch: if the duty cycle is not exactly 50%, alternate edges are early and late, which makes a spur at the original frequency." },
      { q: "Why does the load capacitance change the frequency?",
        a: "The crystal runs where its inductive reactance cancels the load capacitance, a point between its series and parallel resonance. More load capacitance moves that point down toward series resonance. Typical: 10 to 30 ppm per pF, which is how the frequency is trimmed." }
    ],
    say: "The crystal is slow but very steady, and the PLL transfers that steadiness to the fast clock."
  };

  /* ===== 3. Phase-frequency detector ===== */
  C.blocks.pfd = {
    id: "pfd", name: "Phase-frequency detector", short: "PFD", role: "compares the edges", file: "pll/circuits/pfd.js",
    one: "Compares two edges and reports which came first, and by how much.",
    like: "A photo-finish judge with two flags. One goes up when the first runner crosses, the other when the second crosses, then both drop. The time one flag is up alone is the gap.",
    system: [
      "A rising edge of the reference sets <b>UP</b> high. A rising edge of the divided clock sets <b>DN</b> high.",
      "As soon as both are high, both are cleared. So one of them is high alone for exactly the gap between the two edges.",
      "UP alone means the reference came first: the VCO is late, so speed it up. DN alone means the VCO is early, so slow it down.",
      "If the two <b>frequencies</b> differ, the faster input keeps coming first, so only its output gives wide pulses and the other gives slivers. That is why it senses frequency as well as phase.",
      "In lock both rise together and are cleared after a short, deliberate delay. You see two equal narrow pulses every cycle."
    ],
    key: { formula: "t<sub>pulse</sub> = (Δφ / 2π) × T<sub>ref</sub>",
      reading: "The lone UP or DN pulse is exactly as wide as the gap between the edges. Δφ is that gap as an angle, where a full reference cycle is 2π." },
    transistor: [
      "Gate level first. Draw two <b>D flip-flops</b> (one-bit memories that load on a clock edge) with D tied high. Clock one with REF, the other with DIV. Their outputs are UP and DN.",
      "Feed UP and DN into an <b>AND gate</b>. Send its output through a short <b>delay</b> to the reset pins of both flip-flops.",
      "The delay keeps both outputs high for a moment in every cycle (typical: tens to a few hundred ps), long enough for the charge-pump switches to turn on fully.",
      "Without it, a tiny gap makes a pulse too narrow to switch the pump, so small errors go uncorrected. That blind window is the <b>dead zone</b>.",
      "Now open one gate. A <b>NAND</b> is two PMOS in parallel up to VDD and two NMOS in series down to ground. Its output goes low only when both inputs are high.",
      "The whole PFD is a few dozen transistors (typical: 40 to 60), all in gates like that one, each transistor either fully on or fully off."
    ],
    groups: [
      { id: "pfd.nand", name: "One NAND gate, opened", one: "Every gate in the PFD is built this way: PMOS pull the output up, NMOS pull it down." }
    ],
    nets: [
      { id: "pfd.both", name: "Both high", colour: "", one: "Output of the AND gate. High only while UP and DN are both high." },
      { id: "pfd.rst", name: "Reset", colour: "", one: "The delayed AND output. It clears both flip-flops." },
      { id: "pfd.nand.a", name: "NAND input A", colour: "", one: "First input of the opened gate." },
      { id: "pfd.nand.b", name: "NAND input B", colour: "", one: "Second input of the opened gate." },
      { id: "pfd.nand.y", name: "NAND output", colour: "", one: "Low only when A and B are both high." },
      { id: "pfd.nand.x", name: "Stack node", colour: "", one: "The node between the two series NMOS. It carries current only when both are on." }
    ],
    devices: [
      { id: "pfd.ff_ref", name: "Reference flip-flop", kind: "dff", pins: { d: "vdd", clk: "clk_ref", q: "up", r: "pfd.rst" },
        role: "Its D input is tied high, so a rising REF edge sets its output, UP, to 1. It stays at 1 until the reset arrives.",
        bigger: "Larger transistors inside give sharper edges and add less jitter, for more power. Its delay must match the other flip-flop." },
      { id: "pfd.ff_div", name: "Divider flip-flop", kind: "dff", pins: { d: "vdd", clk: "clk_div", q: "dn", r: "pfd.rst" },
        role: "The same circuit, clocked by the divided clock. A rising DIV edge sets DN to 1.",
        bigger: "Same trade. Any difference in delay between the two flip-flops becomes a fixed phase offset when the loop locks." },
      { id: "pfd.and", name: "Reset gate (AND)", kind: "and", pins: { a: "up", b: "dn", out: "pfd.both" },
        role: "Watches UP and DN. The moment both are 1 it starts the reset that returns both flip-flops to 0.",
        bigger: "A faster decision. A slower gate simply adds to the reset delay." },
      { id: "pfd.delay", name: "Reset delay", kind: "delay", pins: { in: "pfd.both", out: "pfd.rst" },
        role: "A few inverters in a row. It holds both outputs high for a short fixed time so the pump switches always turn on. This removes the dead zone.",
        bigger: "A longer delay is safer against the dead zone, but both pump currents stay on longer: more noise and more mismatch charge every cycle." },
      { id: "pfd.nand.mp_a", name: "NAND pull-up A (PMOS)", kind: "pmos", group: "pfd.nand", pins: { s: "vdd", g: "pfd.nand.a", d: "pfd.nand.y" },
        role: "Connects the output to VDD when input A is low. It is in parallel with its twin, so either input low pulls the output high.",
        bigger: "A faster rising edge at the output, and more load on whatever drives input A." },
      { id: "pfd.nand.mp_b", name: "NAND pull-up B (PMOS)", kind: "pmos", group: "pfd.nand", pins: { s: "vdd", g: "pfd.nand.b", d: "pfd.nand.y" },
        role: "Connects the output to VDD when input B is low. One conducting PMOS is enough to hold the output high.",
        bigger: "A faster rising edge, and more load on whatever drives input B." },
      { id: "pfd.nand.mn_a", name: "NAND pull-down A (NMOS)", kind: "nmos", group: "pfd.nand", pins: { d: "pfd.nand.y", g: "pfd.nand.a", s: "pfd.nand.x" },
        role: "Top of the series stack. It conducts when A is high, but the output only goes low if the transistor below conducts too.",
        bigger: "A faster falling edge. Series transistors are made about twice as wide (rule of thumb) so the stack pulls as hard as a single one." },
      { id: "pfd.nand.mn_b", name: "NAND pull-down B (NMOS)", kind: "nmos", group: "pfd.nand", pins: { d: "pfd.nand.x", g: "pfd.nand.b", s: "gnd" },
        role: "Bottom of the stack, next to ground. With both NMOS on and both PMOS off, the output is pulled low.",
        bigger: "A faster falling edge, with more capacitance on the stack node and on input B." }
    ],
    typical: [
      ["Transistor count", "40 to 60 (the classic version is nine NAND gates)"],
      ["Reset delay", "tens to a few hundred ps"],
      ["Linear range", "one full cycle early to one full cycle late"],
      ["Runs at", "the reference frequency"]
    ],
    watch: [
      "A coral UP pulse starts when an ice blue reference edge arrives. An azure DN pulse starts when a lavender divider edge arrives.",
      "Out of lock one pulse is wide and the other is a sliver. The wide one tells you which way the loop is pushing.",
      "In lock both are the same narrow width. That width is the reset delay, not an error.",
      "It rests in one of three states: UP high, DN high, or both low. Both high lasts only for the reset delay.",
        'Opened up, the bottom strips show the same pulses with and without the reset delay. In lock, the ones without it vanish and the pump switch never closes.'
    ],
    wrong: [
      "<b>Dead zone:</b> tiny gaps move no charge, so the VCO drifts freely inside a small window and jitter rises. Fix: the reset delay.",
      "<b>Reset delay too long:</b> both pump currents are on longer each cycle, so more pump noise and more mismatch charge reach the filter. Fix: only as long as the switches need.",
      "<b>Unequal UP and DN delays:</b> the two pump currents do not overlap exactly, so the control voltage gets a bump each cycle even with perfect currents. Fix: matched paths.",
      "<b>Missed edges:</b> an edge that arrives during the reset is ignored. At large errors the PFD then pushes the wrong way for a while, which slows locking. Fix: a short reset path."
    ],
    qa: [
      { level: "system", q: "What does a PFD do that a simple phase detector does not?",
        a: "It also senses frequency. With an XOR gate or a mixer, if the two frequencies differ the average output is zero, so the loop may never pull in, and it can lock to a harmonic. A PFD gives wide pulses on only one side, UP or DN, until the frequencies match, so on average the loop always moves the right way." },
      { level: "system", q: "Describe its three states.",
        a: "Idle: both outputs low. UP high: the reference edge came first. DN high: the divider edge came first. Whichever edge comes second sends it back to idle, by way of a brief moment where both are high and the reset fires." },
      { level: "system", q: "What is the gain of a PFD with a charge pump?",
        a: "The average pump current is I<sub>cp</sub> × Δφ / 2π, so the gain is I<sub>cp</sub>/2π amps per radian. It is linear from −2π to +2π. An XOR is only linear over a range of π, and it locks with the two inputs 90° apart." },
      { level: "system", q: "What is the dead zone?",
        a: "For a very small phase error the UP or DN pulse is too narrow to turn the charge-pump switch on, so no charge flows. The loop gain collapses near zero error, the VCO wanders freely inside that window, and jitter goes up." },
      { level: "transistor", q: "How do you remove the dead zone, and what does the fix cost?",
        a: "Add a delay in the reset path so UP and DN are both high for a minimum time every cycle. Both switches then turn on fully, and the net charge is the difference. The cost: both current sources inject noise during the overlap, and any mismatch between them becomes a spur." },
      { level: "transistor", q: "Draw the PFD.",
        a: "Two D flip-flops with D tied to VDD, one clocked by REF and one by DIV. Their outputs are UP and DN. An AND gate on UP and DN, followed by a delay, drives the reset of both. The classic gate version is nine NAND gates, about 44 transistors." },
      { level: "transistor", q: "How is a NAND gate built, and why NAND and not NOR?",
        a: "Two PMOS in parallel from VDD to the output, and two NMOS in series from the output to ground. Any low input pulls the output high. Only both high pulls it low. NAND is usually preferred because its series devices are NMOS, which conduct better than PMOS in most processes." },
      { level: "transistor", q: "What limits how fast a PFD can run?",
        a: "The reset path. An edge that arrives while the flip-flops are being cleared is missed. So the reference period must be many times the reset delay, with a hard limit near f = 1/(2 × t<sub>reset</sub>). Example: a 100 ps reset limits it to about 5 GHz, far above a 100 MHz reference." }
    ],
    deeper: [
      { q: "How does noise in the PFD show up?",
        a: "Each edge leaves the PFD with a little random timing error from thermal and flicker noise in its gates. That adds directly to the measured phase error, so it behaves like reference noise: low-pass, multiplied by N. Sharp internal edges and a clean supply keep it small." },
      { q: "What is cycle slipping?",
        a: "With a large frequency error the phase gap grows past a whole cycle. The PFD output then wraps back to a small value and ramps again. The average still pushes the right way, but only at about half strength when the two frequencies are close, so pull-in is slower than the linear model predicts." },
      { q: "Why not make the reset delay long, to be safe?",
        a: "Three costs grow with it. Pump noise, because both sources are on for longer. Spurs, because mismatch charge is ΔI × t<sub>reset</sub>. And range: the usable phase range shrinks to ±2π × (1 − t<sub>reset</sub>/T<sub>ref</sub>). The usual choice is the shortest delay that still turns the switches fully on at the slow corner." },
      { q: "Does a delay mismatch between UP and DN matter if the currents match?",
        a: "Yes. If UP reaches the pump later than DN, the pump first pulls charge out, then pushes the same charge back. The net is zero, so there is no phase offset, but the control voltage dips and recovers every cycle. That ripple is a reference spur. So the DN path gets a dummy gate that matches the delay of the inverter in the UP path." }
    ],
    say: "It raises UP on a reference edge and DN on a divider edge, then clears both, so the lone pulse is exactly as wide as the timing error."
  };

  /* ===== 4. Charge pump ===== */
  C.blocks.cp = {
    id: "cp", name: "Charge pump", short: "Charge pump", role: "turns pulses into charge", file: "pll/circuits/cp.js",
    one: "Turns the UP and DN pulses into a little charge pushed into, or pulled out of, the loop filter.",
    like: "A tap and a drain on a water tank. UP opens the tap, DN opens the drain, and both flow at the same fixed rate.",
    system: [
      "While UP is high it pushes a fixed current into the loop filter. While DN is high it pulls the same current out.",
      "A fixed current for a set time is a set amount of charge. A wider pulse means more charge, so the charge follows the timing gap.",
      "When both are high, during the reset overlap, the current runs straight from the top source to the bottom one. If the two match, none of it reaches the filter.",
      "When both are low the output is cut off (<b>high impedance</b>). The filter just holds its voltage until the next edge.",
      "In lock the net charge per cycle is zero, so the control voltage stays where it is."
    ],
    key: { formula: "I<sub>avg</sub> = I<sub>cp</sub> × Δφ / 2π",
      reading: "Averaged over a cycle, the current into the filter is the pump current times the fraction of the cycle that the edges are apart. So the detector gain is I<sub>cp</sub>/2π amps per radian." },
    transistor: [
      "Draw a stack from top to bottom: VDD, a PMOS <b>current source</b>, a PMOS <b>switch</b>, the output node, an NMOS switch, an NMOS current source, ground.",
      "Each current source is a transistor kept in <b>saturation</b> (the region where the gate sets the current and the drain voltage hardly matters) by a fixed gate voltage.",
      "Those gate voltages come from <b>current mirrors</b>. A reference current flows through a transistor with gate tied to drain, and a matching transistor sharing that gate voltage copies the current.",
      "UP closes the top switch. It goes through an inverter first, because a PMOS turns on when its gate is low. DN closes the bottom switch directly.",
      "The output node is the control voltage. Only the filter and the VCO varactors hang on it, so almost no charge leaks away between pulses.",
      "The hard part is keeping the UP and DN currents equal at every output voltage. Long transistors, cascodes or a feedback amplifier are used for that."
    ],
    groups: [
      { id: "cp.bias", name: "Bias mirrors", one: "One reference current, copied to set both the UP and the DN current." }
    ],
    nets: [
      { id: "cp.upb", name: "UP, inverted", colour: "up", one: "Low while UP is high. This is what the PMOS switch gate needs." },
      { id: "cp.x", name: "Node behind the UP switch", colour: "ctrl", one: "Between the UP source and its switch. It drifts up to VDD while the switch is off, which causes charge sharing." },
      { id: "cp.y", name: "Node behind the DN switch", colour: "ctrl", one: "Between the DN switch and its source. It drifts down to ground while the switch is off." },
      { id: "cp.vbp", name: "PMOS bias voltage", colour: "", one: "The gate voltage that makes the UP source carry the right current." },
      { id: "cp.vbn", name: "NMOS bias voltage", colour: "", one: "The gate voltage that makes the DN source carry the right current." }
    ],
    devices: [
      { id: "cp.m_up_src", name: "UP current source (PMOS)", kind: "pmos", pins: { s: "vdd", g: "cp.vbp", d: "cp.x" },
        role: "Sets the UP current. Its gate sits at a fixed bias and it stays in saturation, so its current barely changes as the output voltage moves.",
        bigger: "Longer: a steadier current as the output moves, and better matching to the DN side. But more capacitance on the node behind the switch, which worsens charge sharing." },
      { id: "cp.m_up_sw", name: "UP switch (PMOS)", kind: "pmos", pins: { s: "cp.x", g: "cp.upb", d: "ctrl" },
        role: "Connects the UP current to the output while UP is high. Its gate gets UP inverted, because a PMOS conducts when its gate is low.",
        bigger: "Less resistance when on, so less headroom is lost. But its gate edge couples more charge onto the control voltage each time it switches." },
      { id: "cp.m_dn_sw", name: "DN switch (NMOS)", kind: "nmos", pins: { d: "ctrl", g: "dn", s: "cp.y" },
        role: "Connects the output to the DN current source while DN is high, so charge leaves the filter.",
        bigger: "Same trade as the UP switch: lower resistance, but a bigger kick on the control voltage at each edge." },
      { id: "cp.m_dn_src", name: "DN current source (NMOS)", kind: "nmos", pins: { d: "cp.y", g: "cp.vbn", s: "gnd" },
        role: "Sets the DN current by copying the bias transistor beside it. It must equal the UP current for the pump to be balanced.",
        bigger: "Longer: a steadier current and better matching. Wider at the same current: it needs less headroom, but has more g<sub>m</sub> and so more noise current." },
      { id: "cp.i_ref", name: "Reference current", kind: "isource", group: "cp.bias", pins: { a: "vdd", b: "cp.vbn" },
        role: "A small steady current from the chip's bias circuit (typical: 10 to 100 µA). Every current in the pump is a copy of it.",
        bigger: "More pump current lowers the pump's share of the output noise. The filter capacitors must then grow to keep the same loop bandwidth." },
      { id: "cp.m_bias_n", name: "NMOS bias transistor", kind: "nmos", group: "cp.bias", pins: { d: "cp.vbn", g: "cp.vbn", s: "gnd" },
        role: "Carries the reference current with its gate tied to its drain. It settles at the gate voltage that goes with that current, and the DN source copies it.",
        bigger: "It is sized as a fixed fraction of the DN source. That ratio sets how much the reference current is multiplied." },
      { id: "cp.m_bias_n2", name: "Mirror leg (NMOS)", kind: "nmos", group: "cp.bias", pins: { d: "cp.vbp", g: "cp.vbn", s: "gnd" },
        role: "A second copy of the reference current. It pulls that current down through the PMOS bias transistor above it.",
        bigger: "It must match the NMOS bias transistor. An error here makes the UP current differ from the DN current." },
      { id: "cp.m_bias_p", name: "PMOS bias transistor", kind: "pmos", group: "cp.bias", pins: { s: "vdd", g: "cp.vbp", d: "cp.vbp" },
        role: "Carries the copied current with its gate tied to its drain. That sets the gate voltage for the UP source.",
        bigger: "Same ratio rule: the UP current is this current times the size ratio between the two PMOS." }
    ],
    typical: [
      ["Pump current", "tens of µA to about 1 mA"],
      ["UP against DN mismatch", "a fraction of 1% to a few %"],
      ["Usable output range", "roughly the middle half of the supply"],
      ["On time in lock", "only the reset delay, once per reference cycle"]
    ],
    watch: [
      "Gold charge flows down into the filter while UP is high alone, and back up out of it while DN is high alone.",
      "During the overlap, when both are high, the charge runs straight from VDD to ground and misses the filter.",
      "A current source glows only while its switch is closed. With the switch open it has no path, so it carries nothing.",
      "Add mismatch: the overlap now leaves a little charge behind each cycle, and the loop settles with a small fixed gap between the edges."
    ],
    wrong: [
      "<b>Current mismatch:</b> UP and DN currents differ, so the overlap leaves net charge. The loop cancels it with a fixed timing offset, and the control voltage ripples every cycle. Fix: long devices, cascodes, a matching amplifier.",
      "<b>Leakage:</b> charge drains off the filter between pulses and is topped up once per cycle. Same result: an offset and a ripple. Fix: thick-oxide capacitors and low-leakage switches.",
      "<b>Charge sharing:</b> while a switch is off, the node behind it drifts to the rail. When the switch closes, that stored charge dumps onto the filter. Fix: steer the current to a dummy branch held at the control voltage.",
      "<b>Switch kick:</b> the gate edges of the switches couple through onto the output (clock feedthrough and charge injection). Fix: small switches, dummy switches, or switches on the rail side.",
      "<b>Headroom:</b> near either rail one current source drops out of saturation and its current falls. Fix: keep the control voltage in the middle of the supply (typical: the middle half)."
    ],
    qa: [
      { level: "system", q: "What does the charge pump do?",
        a: "It converts the width of the UP and DN pulses into charge. A fixed current flows into the filter for as long as UP is high, and out for as long as DN is high. So the net charge per cycle is proportional to the phase error." },
      { level: "system", q: "Why a charge pump, and not just a low-pass filter on the PFD output?",
        a: "The pump with a capacitor is an integrator, with a very large gain at DC. Any steady error keeps adding charge, so the loop drives the error to zero. A plain RC after a logic output has a finite gain, so the loop would need a standing phase offset to hold the control voltage." },
      { level: "system", q: "How does current mismatch become a spur?",
        a: "During the reset overlap both sources are on, so a mismatch ΔI leaves a charge ΔI × t<sub>reset</sub>. The loop cancels it by locking with a timing offset of t<sub>reset</sub> × ΔI / I<sub>cp</sub>. Now charge goes in and comes out every cycle, so the control voltage has a bump at f<sub>ref</sub>, which modulates the VCO." },
      { level: "system", q: "How do you choose the pump current?",
        a: "More current lowers the pump's noise at the output, about 3 dB per doubling, and lets you use a smaller filter resistor with less thermal noise. The price is larger filter capacitors for the same bandwidth, and more power. Typical: tens of µA to about 1 mA." },
      { level: "transistor", q: "Draw a charge pump.",
        a: "From the top: a PMOS current source from VDD, a PMOS switch, the output node, an NMOS switch, an NMOS current source to ground. The current-source gates are biased by current mirrors from one reference current. UP drives the PMOS switch through an inverter. DN drives the NMOS switch." },
      { level: "transistor", q: "What are its main non-idealities?",
        a: "Mismatch between the UP and DN currents, leakage, charge sharing from the nodes behind the switches, clock feedthrough and charge injection from the switch gates, and the finite output resistance of the current sources. Each one disturbs the control voltage once per reference cycle." },
      { level: "transistor", q: "How do you match the two currents over the whole control range?",
        a: "Raise the output resistance with long channels or cascodes. Then add a replica branch with an amplifier that adjusts the PMOS bias until the replica's UP current equals its DN current at the present control voltage. And keep the control voltage away from the rails." },
      { level: "transistor", q: "What is charge sharing, and how do you avoid it?",
        a: "With its switch off, a current source pulls the node at its drain all the way to the rail. When the switch closes, the capacitance on that node shares charge with the filter and kicks the control voltage. Fix: never turn the source off. Steer its current to a dummy node that a unity-gain buffer holds at the control voltage." }
    ],
    deeper: [
      { q: "How much noise does the charge pump add?",
        a: "Its current sources inject noise only while they are on, which in lock is the reset overlap. So the noise power is scaled by t<sub>reset</sub>/T<sub>ref</sub>. Referred to the output it is divided by the gain I<sub>cp</sub>/2π and multiplied by N. A short overlap and a large overdrive voltage keep it low." },
      { q: "Where would you put the switch: at the drain, the gate or the source?",
        a: "Drain switching, as drawn, is simplest but has the worst charge sharing. Gate switching is slow, because a bias node must settle each time. Source switching puts the switch next to the rail, so the current source shields the output from the switch's glitch. Source switching is a common choice." },
      { q: "What does leakage do, in numbers?",
        a: "A leak I<sub>leak</sub> drains I<sub>leak</sub> × T<sub>ref</sub> each cycle. The pump replaces it with a pulse of width T<sub>ref</sub> × I<sub>leak</sub>/I<sub>cp</sub>, and that width is the static timing offset. Example: 1 nA against 100 µA at 100 MHz is 0.1 ps. The sawtooth it leaves on the control voltage is what makes the spur." },
      { q: "Why does finite output resistance matter?",
        a: "As the control voltage rises, the PMOS source has less voltage across it and the NMOS source has more. So the UP current falls while the DN current rises (channel-length modulation). They match at only one control voltage, so the spur level and the phase offset change as the VCO is tuned." }
    ],
    say: "It pushes a fixed current into the filter for as long as UP is high, and pulls the same current out for as long as DN is high."
  };

  /* ===== 5. Loop filter ===== */
  C.blocks.lf = {
    id: "lf", name: "Loop filter", short: "Loop filter", role: "remembers and steadies", file: "pll/circuits/filter.js",
    one: "Turns bursts of charge into a smooth control voltage, and keeps the loop stable.",
    like: "A big water tank fed through a narrow pipe, with a small cup at the inlet. The tank level is the memory, the pipe gives a quick push of pressure, and the cup catches the splashes.",
    system: [
      "Charge from the pump collects on a large capacitor, <b>C<sub>1</sub></b>. Its voltage is the loop's memory: it holds the VCO at the right frequency between corrections.",
      "A resistor, <b>R</b>, sits in series with C<sub>1</sub>. While the pump is on, the current through R adds an instant step to the control voltage.",
      "That step speeds the VCO up only for the length of the pulse. It corrects phase at once without changing the stored frequency, and that is what damps the loop.",
      "A small capacitor, <b>C<sub>2</sub></b>, sits straight across the output. It rounds off the sharp steps so they do not shake the VCO every cycle.",
      "Without R the loop would overshoot and swing back and forth without ever settling. Without C<sub>2</sub> it would be stable but rough."
    ],
    key: { formula: "f<sub>z</sub> = 1 / (2π R C<sub>1</sub>) &nbsp; and &nbsp; f<sub>p</sub> ≈ 1 / (2π R C<sub>2</sub>)",
      reading: "Below f<sub>z</sub> the filter stores (C<sub>1</sub>). Between f<sub>z</sub> and f<sub>p</sub> it looks like R, and that is what makes the loop stable. Above f<sub>p</sub> it smooths (C<sub>2</sub>). The loop bandwidth belongs between the two." },
    transistor: [
      "There are no transistors here. Draw the control-voltage node, then R down to a middle node, then C<sub>1</sub> from there to ground.",
      "Add C<sub>2</sub> from the control-voltage node straight to ground. Typical: C<sub>2</sub> is one tenth to one twentieth of C<sub>1</sub>.",
      "The charge pump feeds the control node, and the VCO varactors hang on the same node. Nothing there draws a steady current, so the voltage holds between pulses.",
      "Its impedance is Z(s) = (1 + sRC<sub>1</sub>) / (s(C<sub>1</sub> + C<sub>2</sub>)(1 + sRC<sub>s</sub>)), where C<sub>s</sub> is C<sub>1</sub> and C<sub>2</sub> in series. One zero and two poles.",
      "On silicon, R is a strip of polysilicon and the capacitors are metal fingers or thick-oxide transistor gates. C<sub>1</sub> is often the largest part of the PLL after the inductor.",
      "Typical values for a 1 MHz loop with a 100 µA pump, 500 MHz/V and N = 160: R about 20 kΩ, C<sub>1</sub> about 32 pF, C<sub>2</sub> about 2 pF."
    ],
    groups: [],
    nets: [
      { id: "lf.mid", name: "Stored voltage", colour: "ctrl", one: "The node between R and C<sub>1</sub>. Its voltage is what C<sub>1</sub> remembers. It moves slowly." }
    ],
    devices: [
      { id: "lf.r", name: "Resistor R", kind: "resistor", pins: { a: "ctrl", b: "lf.mid" },
        role: "Turns pump current into an instant voltage step. With C<sub>1</sub> it makes the zero at 1/(RC<sub>1</sub>) that stabilises the loop.",
        bigger: "A wider bandwidth and more damping at first, but more thermal noise on the control voltage. Too big and the pole from C<sub>2</sub> moves in and takes phase margin away again." },
      { id: "lf.c1", name: "Main capacitor C1", kind: "capacitor", pins: { a: "lf.mid", b: "gnd" },
        role: "Stores the charge that sets the VCO frequency. It is the integrator: a steady error keeps changing its voltage until the error is gone.",
        bigger: "The zero moves lower, so more phase margin and a calmer loop. But settling gets a slow tail, and it takes a lot more chip area." },
      { id: "lf.c2", name: "Ripple capacitor C2", kind: "capacitor", pins: { a: "ctrl", b: "gnd" },
        role: "Absorbs the sharp current pulses, so the control voltage moves in small smooth ramps, not steps. It adds the third pole.",
        bigger: "Less ripple and lower spurs. But the third pole moves down toward the loop bandwidth and takes phase margin away." }
    ],
    typical: [
      ["R", "1 kΩ to a few tens of kΩ"],
      ["C<sub>1</sub>", "tens to a few hundred pF"],
      ["C<sub>2</sub>", "C<sub>1</sub>/10 to C<sub>1</sub>/20"],
      ["Zero and third pole", "about bandwidth ÷ 4 and bandwidth × 4"]
    ],
    watch: [
      "C<sub>1</sub> fills slowly, like a tank. Its level is the memory of the right frequency.",
      "When a pump pulse arrives, the control voltage jumps by current × R, then drops back when the pulse ends. That jump is the damping at work.",
      "C<sub>2</sub> turns each sharp jump into a rounded bump.",
      "Turn the damping down and watch the control voltage overshoot and ring before it settles."
    ],
    wrong: [
      "<b>Ringing:</b> the zero is too high or the third pole too low, so phase margin is small. Fix: put the zero about 4 times below the bandwidth and the pole about 4 times above, which gives about 62°.",
      "<b>Ripple:</b> what is left of the pump pulses shakes the VCO at the reference rate and makes spurs. Fix: a larger C<sub>2</sub>, an extra RC stage, or a narrower loop.",
      "<b>Resistor noise:</b> R makes thermal noise right on the most sensitive node in the PLL. Fix: a smaller R with a larger pump current and larger capacitors.",
      "<b>Leakage:</b> thin-oxide capacitors leak, so the voltage droops between pulses. Fix: metal or thick-oxide capacitors.",
      "<b>Area:</b> C<sub>1</sub> can be larger than everything else except the inductor. Fix: a two-path filter that multiplies a small capacitor, or a digital loop filter."
    ],
    qa: [
      { level: "system", q: "Why is there a resistor in the loop filter?",
        a: "With only a capacitor the loop has two pure integrators, the capacitor and the VCO. That is 180° of lag at every frequency: no phase margin. The resistor adds a zero at 1/(RC<sub>1</sub>). Above that frequency the filter looks resistive, the lag falls back toward 90°, and the loop is stable." },
      { level: "system", q: "What does each of the three components do physically?",
        a: "C<sub>1</sub> integrates the charge and remembers the frequency. R gives a voltage step in proportion to the present error, an immediate phase correction that damps the loop. C<sub>2</sub> takes the fast edges of the pump pulses, so each step is smoothed into a small ramp." },
      { level: "system", q: "Where do you put the zero and the third pole?",
        a: "Either side of the crossover frequency, evenly on a log scale. With the zero at one quarter of the bandwidth and the pole at four times it, phase margin is arctan(4) − arctan(1/4), about 62°. That needs C<sub>1</sub> to be about 15 times C<sub>2</sub>." },
      { level: "system", q: "Why add C<sub>2</sub> if it costs phase margin?",
        a: "Without it every pump pulse puts a step of I<sub>cp</sub> × R on the control voltage. That can be large, and it modulates the VCO at the reference frequency. C<sub>2</sub> limits the jump to the pulse's charge ÷ C<sub>2</sub>. You give up some phase margin for much lower spurs." },
      { level: "system", q: "What sets the loop bandwidth?",
        a: "Between the zero and the third pole the filter is just R. So the loop gain is I<sub>cp</sub>RK<sub>vco</sub>/(2πNf), which reaches 1 at f<sub>c</sub> ≈ I<sub>cp</sub>RK<sub>vco</sub>/(2πN), with K<sub>vco</sub> in Hz per volt. Example: 100 µA, 20 kΩ, 500 MHz/V and N = 160 give about 1 MHz." },
      { level: "system", q: "How does the resistor's noise reach the output?",
        a: "Its thermal noise, 4kTR, adds straight onto the control voltage, and the VCO turns it into phase. The loop corrects it at low offsets, and at high offsets the VCO's integration shrinks it, so it peaks near the loop bandwidth. A 20 kΩ resistor gives about 18 nV/√Hz." },
      { level: "transistor", q: "How are R and the capacitors built on a chip?",
        a: "R is polysilicon or a thin metal film. Capacitors are interleaved metal fingers, metal-insulator-metal plates, or transistor gates. Gates give the most capacitance per area, but thin gate oxide leaks and the value changes with voltage, so thick-oxide devices are used on this node." },
      { level: "transistor", q: "Passive or active loop filter?",
        a: "Passive is quieter and simpler, but the pump output must swing over the whole control range. An active filter wraps an op-amp around R and the capacitors. It holds the pump output at a fixed voltage, so the pump currents stay matched, and it can give a wider tuning voltage. It adds the op-amp's noise." }
    ],
    deeper: [
      { q: "Derive the filter impedance.",
        a: "R + 1/(sC<sub>1</sub>) in parallel with 1/(sC<sub>2</sub>): Z = (1 + sRC<sub>1</sub>) / (s(C<sub>1</sub> + C<sub>2</sub>)(1 + sRC<sub>1</sub>C<sub>2</sub>/(C<sub>1</sub> + C<sub>2</sub>))). A pole at zero frequency, a zero at 1/(RC<sub>1</sub>), and a pole at (C<sub>1</sub> + C<sub>2</sub>)/(RC<sub>1</sub>C<sub>2</sub>), which is close to 1/(RC<sub>2</sub>)." },
      { q: "What is the most phase margin you can get for a given C<sub>1</sub>/C<sub>2</sub>?",
        a: "Write b = 1 + C<sub>1</sub>/C<sub>2</sub>. The best case puts the crossover at the geometric mean of the zero and the pole, and then PM = arctan((b − 1)/(2√b)). A ratio C<sub>1</sub>/C<sub>2</sub> of 10 gives 56°, 15 gives 62°, 20 gives 65°." },
      { q: "How would you shrink C<sub>1</sub>?",
        a: "Split the pump into two paths. A small current charges a small integrating capacitor, and a larger current drives the proportional path through R. The ratio of the two currents multiplies the capacitor. The other route is a digital loop filter, where the integrator is a register." },
      { q: "What happens if you add a fourth pole?",
        a: "An extra RC after the filter cuts the ripple at f<sub>ref</sub> by a further 20 dB per decade. It also costs phase margin, so its pole sits well above the bandwidth: a pole at 10 times the bandwidth costs about 6°. Its resistor adds noise as well." }
    ],
    say: "The big capacitor remembers the frequency, the resistor makes the loop stable, and the small capacitor smooths the ripple."
  };

  /* ===== 6. VCO ===== */
  C.blocks.vco = {
    id: "vco", name: "Voltage-controlled oscillator", short: "VCO", role: "makes the fast clock", file: "pll/circuits/vco.js",
    one: "Makes the fast clock. The control voltage sets how fast it runs.",
    like: "A child on a swing. The swing has its own natural rhythm. A small push at the right moment each time keeps it going, and shorter ropes make it faster.",
    system: [
      "It turns a voltage into a frequency: f<sub>out</sub> = f<sub>0</sub> + K<sub>vco</sub> × V<sub>ctrl</sub>. K<sub>vco</sub> is the <b>VCO gain</b>, in hertz per volt.",
      "The loop compares phase, not frequency. Phase is the running total of frequency, so to the loop the VCO is an <b>integrator</b>.",
      "It has no idea of correct time. Left alone, its edges slowly wander. That wander is <b>phase noise</b>, and seen in time it is <b>jitter</b>.",
      "The loop keeps pulling the edges back, but only for wander slower than the loop bandwidth. Faster wander goes straight to the output.",
      "So the VCO alone sets the fast jitter, and it is usually the most carefully designed block in the PLL."
    ],
    key: { formula: "f = 1 / (2π√(LC))",
      reading: "An inductor L and a capacitor C pass energy back and forth at this rate. The control voltage changes part of C, and that moves the frequency. Example: 200 pH with 0.5 pF rings at 16 GHz." },
    transistor: [
      "Draw a coil, the <b>inductor</b>, with its middle tapped to VDD. Its two ends are the two outputs. They always swing in opposite directions.",
      "Hang a <b>varactor</b> (a capacitor whose value changes with voltage) from each output to the control voltage. L and the total C form the <b>tank</b>.",
      "Alone, the tank would ring and die away, because the coil has resistance. Picture that loss as a resistor R<sub>p</sub> from each output to VDD, so 2R<sub>p</sub> across the whole tank.",
      "Add two NMOS, each with its gate on the other one's drain: the <b>cross-coupled pair</b>. When one output rises it turns the opposite transistor on harder, which pushes the swing along. It acts as a negative resistance.",
      "It starts only if each transistor's gain g<sub>m</sub> is at least 1/R<sub>p</sub>, with R<sub>p</sub> counted per side. Rule of thumb: design for 2 to 3 times that.",
      "A <b>tail current source</b> under the pair sets how much current is steered left and right. That sets the swing: about (4/π) × I<sub>tail</sub> × R<sub>p</sub>, peak, between the two outputs."
    ],
    groups: [
      { id: "vco.ring", name: "The other kind: a ring oscillator", one: "Three inverters in a loop. No inductor, so it is tiny and tunes widely, but it is far noisier." }
    ],
    nets: [
      { id: "vco.tail", name: "Tail node", colour: "", one: "The shared source of the pair. It moves at twice the oscillation frequency." },
      { id: "vco.bias", name: "Tail bias voltage", colour: "", one: "A fixed gate voltage that sets the tail current." },
      { id: "vco.ring.a", name: "Ring node A", colour: "vco", one: "Output of the first ring inverter." },
      { id: "vco.ring.b", name: "Ring node B", colour: "vco", one: "Output of the second ring inverter." },
      { id: "vco.ring.c", name: "Ring node C", colour: "vco", one: "Output of the third ring inverter, fed back to the first." }
    ],
    devices: [
      { id: "vco.l", name: "Spiral inductor", kind: "spiral", pins: { a: "vco_p", b: "vco_n", ct: "vdd" },
        role: "A few turns of thick top metal, tapped at the centre to VDD. Half the time it holds the tank's energy as magnetic field. Its resistance is the main loss, so its Q (typical: 10 to 20) sets the phase noise.",
        bigger: "More inductance leaves less capacitance for the same frequency, so less tuning range. It needs less current for the same swing, but the tank stores less energy, so phase noise gets worse." },
      { id: "vco.var1", name: "Varactor, plus side", kind: "varactor", pins: { a: "vco_p", b: "ctrl" },
        role: "A MOS capacitor whose value depends on the voltage across it. One plate is on the tank and the other on the control voltage, so the control voltage tunes the frequency.",
        bigger: "More tuning range and a larger K<sub>vco</sub>. But every microvolt of noise on the control line now moves the frequency further, and varactor loss lowers the tank Q." },
      { id: "vco.var2", name: "Varactor, minus side", kind: "varactor", pins: { a: "vco_n", b: "ctrl" },
        role: "The twin of the other varactor, on the opposite output. In this drawing a higher control voltage means less capacitance, so a higher frequency.",
        bigger: "Same trade as its twin. The two must match, or the outputs stop being equal and opposite." },
      { id: "vco.m1", name: "Cross-coupled NMOS, plus side", kind: "nmos", pins: { d: "vco_p", g: "vco_n", s: "vco.tail" },
        role: "Drain on its own output, gate on the opposite one. It conducts during the half cycle when the other side is high, feeding current in step with the swing to replace the loss.",
        bigger: "More g<sub>m</sub>, so start-up is safer. Also more capacitance on the tank, which lowers the top frequency and eats tuning range." },
      { id: "vco.m2", name: "Cross-coupled NMOS, minus side", kind: "nmos", pins: { d: "vco_n", g: "vco_p", s: "vco.tail" },
        role: "The mirror image of the other one. The pair takes turns: each carries the tail current for half of every cycle.",
        bigger: "Same trade. Seen between the two outputs, the pair is a negative resistance of −2/g<sub>m</sub>, so more g<sub>m</sub> cancels more loss." },
      { id: "vco.m_tail", name: "Tail current source", kind: "nmos", pins: { d: "vco.tail", g: "vco.bias", s: "gnd" },
        role: "Sets the total current the pair steers, which sets the swing and the power. Its gate sits at a fixed bias voltage.",
        bigger: "More current gives more swing and lower phase noise, until the swing runs out of supply. After that, extra current only adds noise. A longer device has less flicker noise." },
      { id: "vco.c_bank", name: "Capacitor bank (coarse tuning)", kind: "capacitor", optional: true, pins: { a: "vco_p", b: "vco_n" },
        role: "Fixed capacitors that small switches connect to the tank. They pick a frequency band, so the varactor only has to cover a small range and K<sub>vco</sub> can stay low.",
        bigger: "More bands and a wider total range. The switches add loss when on and stray capacitance when off." },
      { id: "vco.ring.inv1", name: "Ring inverter 1", kind: "inverter", group: "vco.ring", optional: true, pins: { in: "vco.ring.c", out: "vco.ring.a" },
        role: "One of three inverters in a loop. Each delays the edge. After three the signal comes back inverted, so it chases itself round for ever.",
        bigger: "More drive, but equally more load for the stage before, so the speed hardly changes. A ring is tuned by its supply voltage or current." },
      { id: "vco.ring.inv2", name: "Ring inverter 2", kind: "inverter", group: "vco.ring", optional: true, pins: { in: "vco.ring.a", out: "vco.ring.b" },
        role: "The second stage, the same circuit. The frequency is 1/(2 × 3 × t<sub>d</sub>), where t<sub>d</sub> is the delay of one stage.",
        bigger: "No faster, for the same reason. More stages make it slower and give more output phases." },
      { id: "vco.ring.inv3", name: "Ring inverter 3", kind: "inverter", group: "vco.ring", optional: true, pins: { in: "vco.ring.b", out: "vco.ring.c" },
        role: "The third stage. Its output feeds the first. An odd number of inversions means the loop can never settle, which is the point.",
        bigger: "No faster. Supply noise changes every stage delay directly, which is why a ring needs a very clean supply." }
    ],
    typical: [
      ["Inductor", "100 to 500 pH at 10 to 20 GHz"],
      ["Tank Q", "10 to 20"],
      ["Total tank capacitance", "a few hundred fF"],
      ["K<sub>vco</sub>", "100 MHz/V to 1 GHz/V"],
      ["Phase noise", "about −105 to −115 dBc/Hz at 1 MHz offset"]
    ],
    watch: [
      "The two outputs swing in opposite directions around VDD, going above it and below it. That is normal with an inductor.",
      "Energy moves back and forth. At the voltage peaks it is all in the capacitors. A quarter cycle later it is all in the inductor, as current.",
      "The tail current flips from one transistor to the other every half cycle. Only the one that conducts glows.",
      "Raise the control voltage: the varactor capacitance drops and the swing visibly speeds up."
    ],
    wrong: [
      "<b>Phase noise:</b> thermal and flicker noise in the tank and the transistors nudge the edges at random. Fix: a higher Q inductor, more swing, a quiet tail and a quiet supply.",
      "<b>Will not start:</b> g<sub>m</sub> is too low for the tank loss at a slow, hot corner. Fix: design for 2 to 3 times the minimum g<sub>m</sub> (rule of thumb).",
      "<b>Supply pushing:</b> supply ripple changes the capacitances on the tank and so the frequency. Fix: a regulator just for the VCO.",
      "<b>K<sub>vco</sub> too large:</b> any noise or ripple on the control line becomes more jitter and bigger spurs. Fix: a capacitor bank for coarse tuning and a small varactor for fine tuning.",
      "<b>Pulling:</b> a strong signal near its frequency, such as the output driver, can drag the oscillator. Fix: buffers, distance, shielding."
    ],
    qa: [
      { level: "system", q: "Why is the VCO an integrator in the loop?",
        a: "The control voltage sets frequency, but the PFD compares phase, and phase is the integral of frequency. So the VCO's transfer function is K<sub>vco</sub>/s: a step in control voltage gives a phase ramp. It is one of the two integrators that make the loop type II." },
      { level: "system", q: "What sets the oscillation frequency and the tuning range?",
        a: "f = 1/(2π√(LC)). C is the varactors plus everything fixed: transistor, wiring and load capacitance. Only the varactor part changes, and frequency goes as 1/√C, so a 10% change in total C moves the frequency by about 5%. Fixed parasitics eat the range." },
      { level: "system", q: "What is phase noise, and what does Leeson's formula say?",
        a: "It is the random wander of the edges, seen as skirts around the clock tone. Leeson: the noise falls 20 dB per decade as you move away from the carrier, improves 6 dB when Q doubles and 3 dB when signal power doubles, and close in it steepens to 30 dB per decade because of flicker noise." },
      { level: "system", q: "LC or ring oscillator?",
        a: "LC has far lower phase noise for the same power, because the tank filters with a Q of 10 to 20. But the inductor is large and the tuning range narrow. A ring is tiny, tunes widely and gives several phases, but it is noisier and very sensitive to supply noise." },
      { level: "system", q: "Why keep K<sub>vco</sub> small, and how do you still cover the range?",
        a: "Noise on the control line is multiplied by K<sub>vco</sub>: resistor noise, pump ripple and coupled supply noise all become phase noise and spurs. So use a small varactor for fine tuning and a switched capacitor bank to choose the band. A calibration picks the band before the loop locks." },
      { level: "transistor", q: "Draw an LC VCO and explain each part.",
        a: "A centre-tapped inductor to VDD, a varactor from each output to the control voltage, a cross-coupled NMOS pair with drains on the outputs, and a tail current source. L and C set the frequency, the pair replaces the tank's loss, and the tail sets the swing." },
      { level: "transistor", q: "What is the start-up condition?",
        a: "Between the outputs, the cross-coupled pair looks like a negative resistance of −2/g<sub>m</sub>. It must outweigh the tank loss, which gives g<sub>m</sub> ≥ 1/R<sub>p</sub> with R<sub>p</sub> counted per side. Example: 120 Ω per side needs more than 8.3 mS. Design for 2 to 3 times that, so it starts at every corner." },
      { level: "transistor", q: "Why do the outputs swing above the supply?",
        a: "An inductor has no DC voltage across it, so each output averages VDD. The swing is centred there: above VDD for one half cycle, below for the other. That gives a large swing from a low supply, but the transistors must survive the peak voltage." }
    ],
    deeper: [
      { q: "What sets the amplitude?",
        a: "In the current-limited region the pair steers the tail current as a square wave and the tank keeps only the fundamental. Peak swing between the outputs ≈ (4/π) × I<sub>tail</sub> × R<sub>p</sub> per side. Example: 4 mA and 120 Ω give about 0.6 V. Raise the current further and the swing stops growing: the voltage-limited region." },
      { q: "How does tail current noise get to the output?",
        a: "The pair is a mixer switching at f<sub>0</sub>. Tail noise near 2f<sub>0</sub> is mixed down to around f<sub>0</sub>. Slow flicker noise changes the amplitude, and the varactors turn amplitude changes into frequency changes. Fixes: a large, long tail device, and a filter at the tail that blocks 2f<sub>0</sub>." },
      { q: "Write Leeson's formula.",
        a: "L(Δf) = 10 log<sub>10</sub>[(2FkT/P<sub>sig</sub>) × (1 + (f<sub>0</sub>/(2QΔf))<sup>2</sup>) × (1 + f<sub>c</sub>/Δf)]. F is a fitted noise factor, P<sub>sig</sub> the signal power in the tank, Q the loaded Q and f<sub>c</sub> the flicker corner. It is a model, not a law: F has to come from simulation." },
      { q: "What limits the inductor Q on silicon?",
        a: "Metal resistance, made worse by skin effect at these frequencies, and currents induced in the conductive substrate below. Fixes: thick top metal, a patterned ground shield under the coil, and keeping other metal away. Typical Q is 10 to 20 at 10 to 20 GHz." },
      { q: "How does a ring oscillator meet the oscillation condition?",
        a: "Three inverting stages give 180° at DC. Each stage must add a further 60° of lag at the oscillation frequency, and the loop gain must be at least 1 there. For simple single-pole stages that needs a low-frequency gain of at least 2 per stage. The frequency is 1/(6 × t<sub>d</sub>)." }
    ],
    say: "An inductor and a capacitor ring at a frequency set by the control voltage, and a cross-coupled pair replaces the energy they lose."
  };

  /* ===== 7. Divider ===== */
  C.blocks.div = {
    id: "div", name: "Divider", short: "Divider ÷N", role: "counts the fast edges", file: "pll/circuits/divider.js",
    one: "Counts fast clock edges and passes one on for every N.",
    like: "A turnstile that clicks once for every eighth person through. The clicks come at one eighth of the rate, and each click still lines up with a person.",
    system: [
      "It lets one edge through for every N edges of the VCO. Its output is the <b>divided clock</b>, at f<sub>vco</sub>/N.",
      "The PFD compares that with the reference. The loop can only rest when f<sub>vco</sub>/N equals f<sub>ref</sub>, which forces f<sub>vco</sub> = N × f<sub>ref</sub>.",
      "So N is the frequency dial. Change N and the loop moves the VCO to the new multiple.",
      "It divides phase by N too. A timing error at the VCO is N times smaller as an angle at the PFD, which is why the loop gain contains 1/N.",
      "Its first stage must work at the full VCO frequency. It is the fastest logic in the PLL."
    ],
    key: { formula: "f<sub>div</sub> = f<sub>vco</sub> / N",
      reading: "Divide by N in the feedback path and the output has to be N times the reference. A bigger N gives a higher output, but it also multiplies reference and pump noise by N." },
    transistor: [
      "Gate level first. Draw a <b>divide-by-2</b>: a D flip-flop whose inverted output feeds its own D input. Each clock edge flips it, so it toggles at half the clock rate.",
      "Chain them and each stage halves again: three stages divide by 8. Other values of N use stages that can also divide by 3 on command, or a counter.",
      "A flip-flop is two <b>latches</b> in a row on opposite clock phases. A latch follows its input for half of the clock cycle and holds for the other half.",
      "Now open one latch, built in <b>CML</b> (current-mode logic): a tail current, two clock transistors that steer it to either a sampling pair or a cross-coupled hold pair, and two load resistors.",
      "The outputs move by only I × R (typical: 0.3 to 0.4 V), not rail to rail, and no transistor has to switch fully off. That is why CML is fast enough for the first stage.",
      "After a stage or two the clock is slow enough for ordinary CMOS flip-flops, which draw current only when they switch."
    ],
    groups: [
      { id: "div.latch", name: "One CML latch, opened", one: "Half of a flip-flop. A fixed current is steered between a pair that samples and a pair that holds." }
    ],
    nets: [
      { id: "div.q1", name: "After stage 1", colour: "div", one: "The VCO clock divided by 2." },
      { id: "div.q2", name: "After stage 2", colour: "div", one: "The VCO clock divided by 4." },
      { id: "div.latch.ck", name: "Latch clock", colour: "vco", one: "High: the latch samples. Driven by the VCO clock." },
      { id: "div.latch.ckb", name: "Latch clock, inverted", colour: "vco", one: "High: the latch holds." },
      { id: "div.latch.d", name: "Latch input D", colour: "div", one: "The value to be stored." },
      { id: "div.latch.db", name: "Latch input D, inverted", colour: "div", one: "The opposite of D. CML always carries a signal and its inverse." },
      { id: "div.latch.q", name: "Latch output Q", colour: "div", one: "Follows D while sampling, keeps its value while holding." },
      { id: "div.latch.qb", name: "Latch output Q, inverted", colour: "div", one: "The opposite of Q." },
      { id: "div.latch.s", name: "Sampling pair source", colour: "", one: "Gets the tail current while the clock is high." },
      { id: "div.latch.h", name: "Hold pair source", colour: "", one: "Gets the tail current while the clock is low." },
      { id: "div.latch.tail", name: "Tail node", colour: "", one: "Where the tail current enters the two clock transistors." },
      { id: "div.latch.bias", name: "Tail bias voltage", colour: "", one: "A fixed gate voltage that sets the latch current." }
    ],
    devices: [
      { id: "div.s1", name: "First divide-by-2", kind: "div2", pins: { clk: "vco_p", q: "div.q1" },
        role: "Runs at the full VCO frequency and hands on half of it. It is drawn here in CML, the classic choice at this speed. In the newest processes a fast CMOS divider can also do it.",
        bigger: "More current makes it faster, up to a point, but it then loads the VCO more. It is the divider's main power cost." },
      { id: "div.s2", name: "Second divide-by-2", kind: "div2", pins: { clk: "div.q1", q: "div.q2" },
        role: "Clocked by stage 1, so it toggles at a quarter of the VCO rate. It can run on less current than stage 1.",
        bigger: "Rarely worth it. Each later stage runs at half the speed, so it can be smaller and use less power." },
      { id: "div.s3", name: "Third divide-by-2", kind: "div2", pins: { clk: "div.q2", q: "clk_div" },
        role: "Clocked by stage 2. Its output is the VCO divided by 8: the divided clock that goes back to the PFD.",
        bigger: "No gain in speed. What matters here is a clean edge, because this is the edge the PFD compares." },
      { id: "div.latch.m_tail", name: "Latch tail current source", kind: "nmos", group: "div.latch", pins: { d: "div.latch.tail", g: "div.latch.bias", s: "gnd" },
        role: "Sets the latch current I. All of it flows through one branch or another at all times, so the current drawn from the supply is constant.",
        bigger: "More current allows a larger swing or smaller resistors, so more speed. Power rises in step." },
      { id: "div.latch.m_ck", name: "Clock transistor, sample", kind: "nmos", group: "div.latch", pins: { d: "div.latch.s", g: "div.latch.ck", s: "div.latch.tail" },
        role: "On while the clock is high. It gives the tail current to the sampling pair, so the output follows the input.",
        bigger: "It steers fully with a smaller clock swing, but it loads the clock source, which here is the VCO." },
      { id: "div.latch.m_ckb", name: "Clock transistor, hold", kind: "nmos", group: "div.latch", pins: { d: "div.latch.h", g: "div.latch.ckb", s: "div.latch.tail" },
        role: "On while the clock is low. It gives the tail current to the cross-coupled pair, which then keeps the value.",
        bigger: "Same trade as the sample clock transistor. The two must match so sample and hold times are equal." },
      { id: "div.latch.m_d", name: "Sampling transistor, D side", kind: "nmos", group: "div.latch", pins: { d: "div.latch.qb", g: "div.latch.d", s: "div.latch.s" },
        role: "When D is high it takes the current and pulls the inverted output low through its resistor. That writes a 1 onto Q.",
        bigger: "More gain, so it overwrites the old value faster. But more capacitance on the output and on the stage that drives D." },
      { id: "div.latch.m_db", name: "Sampling transistor, inverted D side", kind: "nmos", group: "div.latch", pins: { d: "div.latch.q", g: "div.latch.db", s: "div.latch.s" },
        role: "When D is low, its gate is high. It takes the current and pulls Q low. The pair always steers the current to one side or the other.",
        bigger: "Same trade as its partner. The two must match, or the latch favours one value." },
      { id: "div.latch.m_h1", name: "Hold transistor 1", kind: "nmos", group: "div.latch", pins: { d: "div.latch.qb", g: "div.latch.q", s: "div.latch.h" },
        role: "Half of the cross-coupled pair. If Q is high it keeps the inverted output low. That is positive feedback, the same idea as in the VCO.",
        bigger: "A firmer hold and faster recovery of a weak value. But more capacitance on the outputs, which slows sampling." },
      { id: "div.latch.m_h2", name: "Hold transistor 2", kind: "nmos", group: "div.latch", pins: { d: "div.latch.q", g: "div.latch.qb", s: "div.latch.h" },
        role: "The other half. The pair needs g<sub>m</sub> × R above 1, or the stored difference fades and the bit is lost.",
        bigger: "Same trade as hold transistor 1." },
      { id: "div.latch.r1", name: "Load resistor, inverted output", kind: "resistor", group: "div.latch", pins: { a: "vdd", b: "div.latch.qb" },
        role: "Turns the steered current into a voltage. The side carrying the current sits I × R below VDD, the other side sits at VDD.",
        bigger: "More swing and more gain, but a longer RC time constant on the output, so a lower top speed." },
      { id: "div.latch.r2", name: "Load resistor, output", kind: "resistor", group: "div.latch", pins: { a: "vdd", b: "div.latch.q" },
        role: "The twin of the other load. The output signal is the difference between the two sides, so noise common to both cancels.",
        bigger: "Same trade. The two must match, or the output has an offset." }
    ],
    typical: [
      ["First stage", "runs at the full VCO frequency"],
      ["CML swing", "0.3 to 0.4 V"],
      ["CML stage current", "hundreds of µA to a few mA"],
      ["Built in CML", "only the first stage or two"]
    ],
    watch: [
      "Each stage toggles at half the rate of the one before. Three stages: 8 cream edges in, 1 lavender edge out.",
      "Change N and count again. The VCO speeds up or slows down until the lavender edges line up with the ice blue ones once more.",
      "Inside the latch, the tail current swaps between the sampling pair and the hold pair every half cycle of the clock.",
        'Opened up, a lit +1, +2 or +4 tells that stage to take one extra edge per output cycle, so N need not be 8. Below 8 the last stage is bypassed.'
    ],
    wrong: [
      "<b>Too slow:</b> if the first stage cannot keep up with the VCO it miscounts. The loop then sees the wrong frequency and never locks. Fix: CML with enough current, checked at the slow corner.",
      "<b>Clock too small:</b> a divider needs a minimum input swing, least near its natural frequency and more away from it. Fix: enough swing, and centre the divider on the VCO range.",
      "<b>Added jitter:</b> noise in each stage shifts its edges, and the PFD cannot tell that from a real error. Fix: re-time the final edge with the VCO clock.",
      "<b>Power:</b> a CML stage draws current all the time. Fix: use CML only for the first stage or two.",
      "<b>Supply spikes:</b> CMOS stages draw current in bursts at fractions of the VCO frequency, which can leak into the VCO as spurs. Fix: separate supplies and decoupling."
    ],
    qa: [
      { level: "system", q: "Why is there a divider in the feedback path?",
        a: "The PFD can only compare two signals at the same frequency. Dividing the VCO by N before the comparison means the loop is satisfied when f<sub>vco</sub>/N = f<sub>ref</sub>, so the output is N times the reference. N is how you programme the output frequency." },
      { level: "system", q: "How does N affect the loop?",
        a: "The loop gain contains 1/N, so a larger N lowers the bandwidth and the damping unless the pump current is raised to make up for it. And reference, PFD and pump noise appear at the output multiplied by N, which is 20 log N in dB." },
      { level: "system", q: "CML or CMOS dividers?",
        a: "CML is differential, with a small swing and a constant current. It is faster and puts little noise on the supply, but it draws power all the time. CMOS swings rail to rail and draws power only when switching, which is cheaper at lower speeds. A typical PLL uses CML for the first stage or two and CMOS after that." },
      { level: "system", q: "Does the divider add noise?",
        a: "Yes. Each stage adds a little jitter to its edges. At the PFD that looks like a phase error, so it is treated like reference noise: low-pass, and multiplied by N. Re-timing the last edge with a flip-flop clocked by the VCO removes the jitter of the stages in between." },
      { level: "system", q: "How do you divide by a number that is not a power of two?",
        a: "Use a chain of cells that divide by 2 or by 3, where control bits tell each cell when to swallow one extra input cycle. Or use a fast prescaler followed by programmable counters. Either way the idea is the same: choose how many VCO edges are counted for each output edge." },
      { level: "transistor", q: "Draw a divide-by-2.",
        a: "A D flip-flop with its inverted output connected back to D. On each rising clock edge the output takes the opposite value, so it completes one cycle for every two clock cycles. The flip-flop itself is two latches in series, clocked on opposite phases." },
      { level: "transistor", q: "Draw a CML latch and explain it.",
        a: "A tail current source, then two clock transistors that steer the current to one of two pairs. The sampling pair, driven by D, writes the input onto the load resistors while the clock is high. The cross-coupled pair holds the value by positive feedback while the clock is low." },
      { level: "transistor", q: "What limits the speed of a CML latch?",
        a: "The RC time constant on the output nodes, and how fast the hold pair regenerates. The outputs must move by about I × R within half a clock period. Smaller R with more current is faster, until the transistors' own capacitance dominates." }
    ],
    deeper: [
      { q: "What is the self-oscillation frequency of a divider?",
        a: "With no input, the two latches of a CML divide-by-2 form a loop that can oscillate by itself at some frequency f<sub>so</sub>. The divider needs the least input swing when the input is near 2 × f<sub>so</sub>, because it already wants to run at the right output rate. Its sensitivity curve is a V centred there." },
      { q: "Why does the hold pair need g<sub>m</sub> × R above 1?",
        a: "The cross-coupled pair with its load resistors is a positive feedback loop of gain g<sub>m</sub>R. Above 1, a small difference grows until the current is fully steered, so the latch keeps its state. Below 1 the difference decays and the stored bit is lost." },
      { q: "What is an injection-locked divider?",
        a: "An oscillator tuned near half the input frequency, which the input pulls into exact lock at f<sub>in</sub>/2. At very high frequencies it uses less power than a CML latch. But it only works over a narrow band, so it has to follow the VCO's tuning range." },
      { q: "What is a dual-modulus prescaler?",
        a: "A fast divider that divides by P or by P + 1 on command. Two slow counters decide when: for S of every M output cycles it divides by P + 1. The total is N = P × M + S, so a wide range of integers can be reached while only the prescaler runs at the full VCO frequency." }
    ],
    say: "It counts N fast edges and passes on one, so the loop can compare the fast clock with the slow reference."
  };

  /* ===== 8. Output buffer ===== */
  C.blocks.buf = {
    id: "buf", name: "Output buffer", short: "Buffer", role: "carries the clock out", file: "pll/circuits/buffer.js",
    one: "Copies the VCO clock and makes it strong enough to drive the link, without disturbing the VCO.",
    like: "Power steering. A light touch goes in, a strong push comes out, and bumps from the road do not come back to your hands.",
    system: [
      "The VCO's tank is delicate. Anything hung on it changes its frequency and wastes its energy, so it cannot drive long wires by itself.",
      "The buffer takes a small copy of the VCO signal and sharpens it into a full-size clock with fast edges.",
      "It then drives the wire out to the link: to the driver that launches each bit, and to the receiver's clock recovery (<b>CDR</b>).",
      "It also shields. Changes at the load do not reach back to the tank. That backwards protection is called <b>reverse isolation</b>.",
      "In this layout the divider taps the clock before the buffer, so the loop never sees the buffer. Any jitter the buffer adds goes straight out."
    ],
    key: { formula: "t<sub>error</sub> = v<sub>noise</sub> / (dV/dt)",
      reading: "Timing error is noise voltage divided by how fast the edge is moving. Sharper edges turn the same noise into less jitter. Example: 1 mV of noise on an edge moving at 1 V per ns shifts it by 1 ps." },
    transistor: [
      "Draw an <b>inverter</b>: a PMOS on top with its source at VDD, an NMOS below with its source at ground. The joined gates are the input, the joined drains are the output.",
      "Input low: the PMOS conducts and pulls the output up to VDD. Input high: the NMOS conducts and pulls it down to ground. One of the two is always off, so no steady current flows.",
      "Chain three, each about 3 to 4 times wider than the one before (rule of thumb). The first is small so it barely loads the VCO. The last is big enough for the long wire.",
      "Why not one big inverter? Its gate capacitance would land on the tank. Growing in steps also gives the shortest total delay for a given load.",
      "The VCO output is a sine wave centred near VDD. So a capacitor passes only the wiggle to the first inverter, and a large resistor from that inverter's output to its input sets its DC level at mid-supply.",
      "The VCO has two outputs, so a real buffer is two identical chains, one per side, to keep the tank balanced. One chain is drawn here."
    ],
    groups: [
      { id: "buf.inv1", name: "First inverter (smallest)", one: "Turns the VCO sine wave into a square wave. Small, so it hardly loads the tank." },
      { id: "buf.inv2", name: "Second inverter (about 4 times wider)", one: "The step between small and large. It sharpens the edges." },
      { id: "buf.inv3", name: "Last inverter (about 16 times wider)", one: "Strong enough to drive the long wire and everything on it." }
    ],
    nets: [
      { id: "buf.g1", name: "First inverter input", colour: "vco", one: "The VCO's wiggle, moved down to sit around mid-supply." },
      { id: "buf.n1", name: "After inverter 1", colour: "vco", one: "A rough square wave, inverted." },
      { id: "buf.n2", name: "After inverter 2", colour: "vco", one: "A sharper square wave, the right way up again." }
    ],
    devices: [
      { id: "buf.c_ac", name: "Coupling capacitor", kind: "capacitor", pins: { a: "vco_p", b: "buf.g1" },
        role: "Passes the VCO's fast swing and blocks its DC level. That level is near VDD and would hold a plain inverter stuck with its output low.",
        bigger: "More of the swing reaches the inverter. Too big, and its stray capacitance to ground loads the tank." },
      { id: "buf.r_fb", name: "Bias resistor", kind: "resistor", pins: { a: "buf.g1", b: "buf.n1" },
        role: "Joins the first inverter's output to its input. At DC that pins the input at the inverter's switching point, where it is most sensitive.",
        bigger: "It loads the signal less. The inverter's gain A makes it look like only R/(1 + A) at the input (the Miller effect), and that has to stay large next to the coupling capacitor's impedance." },
      { id: "buf.inv1.mp", name: "Inverter 1 PMOS", kind: "pmos", group: "buf.inv1", pins: { s: "vdd", g: "buf.g1", d: "buf.n1" },
        role: "Pulls the first stage's output up when the input swings low. Kept small so the VCO sees very little capacitance.",
        bigger: "A sharper edge at its output, but more capacitance on the tank: a lower VCO frequency and less tuning range." },
      { id: "buf.inv1.mn", name: "Inverter 1 NMOS", kind: "nmos", group: "buf.inv1", pins: { d: "buf.n1", g: "buf.g1", s: "gnd" },
        role: "Pulls the first stage's output down when the input swings high. With the PMOS it turns the sine wave into a square wave.",
        bigger: "Same trade as its PMOS. The two are sized so rising and falling edges are equally fast, which keeps the duty cycle at 50%." },
      { id: "buf.inv2.mp", name: "Inverter 2 PMOS", kind: "pmos", group: "buf.inv2", pins: { s: "vdd", g: "buf.n1", d: "buf.n2" },
        role: "Pulls the middle stage up. About 4 times wider than stage 1, so it can drive the big last stage quickly.",
        bigger: "It drives stage 3 faster but is slower to be driven by stage 1. The best ratio between stages is about 3 to 4 (rule of thumb)." },
      { id: "buf.inv2.mn", name: "Inverter 2 NMOS", kind: "nmos", group: "buf.inv2", pins: { d: "buf.n2", g: "buf.n1", s: "gnd" },
        role: "Pulls the middle stage down. Each stage inverts, so after three stages the clock is an inverted copy of the input.",
        bigger: "A faster falling edge. If rise and fall times differ, the duty cycle shifts, and that matters when both clock edges are used." },
      { id: "buf.inv3.mp", name: "Inverter 3 PMOS", kind: "pmos", group: "buf.inv3", pins: { s: "vdd", g: "buf.n2", d: "clk_out" },
        role: "Charges the long output wire and everything connected to it. It carries the largest current spikes in the clock path.",
        bigger: "Sharper edges on the output wire, so noise there causes less jitter. But bigger current spikes on VDD each time it switches." },
      { id: "buf.inv3.mn", name: "Inverter 3 NMOS", kind: "nmos", group: "buf.inv3", pins: { d: "clk_out", g: "buf.n2", s: "gnd" },
        role: "Discharges the output wire to ground. Its current spike flows in the ground connection, and that is why the chip's ground bounces.",
        bigger: "The same gain and cost as its PMOS, on the ground side." }
    ],
    typical: [
      ["Size step per stage", "3 to 4 times"],
      ["Number of stages", "2 to 4"],
      ["Clock period at 16 GHz", "62.5 ps, so edges take around 10 ps"],
      ["Delay change with supply", "roughly 1% per 1% of supply"]
    ],
    watch: [
      "Only one transistor of each inverter glows at a time: the PMOS while the output is high, the NMOS while it is low.",
      "The symbols grow from left to right. Bigger means wider transistors that can move more charge per tick.",
      "Follow the cream pulses out through the doorway. That wire is the clock the link uses to launch and to sample every bit."
    ],
    wrong: [
      "<b>Added jitter:</b> the buffer is outside the loop here, so noise on its supply moves its edges and nothing corrects it. Fix: sharp edges, a quiet supply, few stages.",
      "<b>Loading the VCO:</b> too large a first stage drags the frequency down and cuts the tuning range. Fix: a small first stage, then grow in steps.",
      "<b>Kickback:</b> the big switching currents couple back into the tank through the supply or the substrate. Fix: a separate supply for the VCO, distance, guard rings.",
      "<b>Duty cycle error:</b> unequal rise and fall times make the high and low halves unequal. Fix: balanced sizing, or a duty-cycle correction loop.",
      "<b>Slow edges on a long wire:</b> the wire's resistance and capacitance round the edges off. Fix: repeaters along the wire, or send the clock as a differential pair."
    ],
    qa: [
      { level: "system", q: "Why can't the VCO drive the load directly?",
        a: "Any capacitance on the output is part of the tank, so a big load lowers the frequency and shrinks the tuning range. A lossy load lowers Q and raises phase noise. And changes at the load would pull the frequency. A small buffer isolates the tank from all of that." },
      { level: "system", q: "How does the buffer add jitter?",
        a: "Its delay depends on the supply voltage, so supply noise moves the edges. And its own thermal noise shifts the instant each edge crosses the threshold, by noise voltage ÷ slew rate. Because this buffer is outside the loop, the PLL cannot correct either one." },
      { level: "system", q: "Where does a link care about this clock's quality?",
        a: "The transmitter launches each bit on a clock edge, so jitter moves the bit edges. The receiver samples on a clock edge, so jitter moves the sampling instant. Both close the eye sideways. At 32 Gb/s one bit lasts 31 ps, so a typical budget is about 1% of a bit: roughly 0.3 ps rms." },
      { level: "system", q: "Why is duty cycle important?",
        a: "Many links are half rate: one bit is launched on the rising edge and the next on the falling edge. If the clock is high for 52% and low for 48%, alternate bits are long and short. That is a fixed, repeating timing error that takes away eye width." },
      { level: "transistor", q: "Explain a CMOS inverter.",
        a: "A PMOS from VDD to the output and an NMOS from the output to ground, with their gates tied together. A low input turns the PMOS on and the output goes high. A high input turns the NMOS on and the output goes low. In steady state one of them is off, so it draws current only while switching." },
      { level: "transistor", q: "Why a chain of growing inverters?",
        a: "A small gate cannot charge a big load quickly, and a big gate is a big load for whatever drives it. Stepping up by a fixed ratio per stage gives the least total delay. The best ratio is about 3 to 4 (rule of thumb), often quoted as a fan-out of 4." },
      { level: "transistor", q: "How do you get from the VCO's sine wave to a full-swing clock?",
        a: "AC couple it. A capacitor blocks the VCO's DC level, and a feedback resistor around the first inverter biases it at its switching threshold, where its gain is highest. The inverter then amplifies the sine wave toward a square wave, and the later stages sharpen it." }
    ],
    deeper: [
      { q: "CML or CMOS for sending a clock across the chip?",
        a: "CMOS inverters are small and efficient, but their delay moves with the supply, roughly 1% of delay per 1% of supply (typical). CML buffers are differential and reject supply noise far better, but they draw current all the time and need a converter at the end. CMOS on a regulated supply is a common middle path." },
      { q: "How would you put the buffer inside the loop?",
        a: "Feed the divider from the far end of the clock wire, not from the VCO. The loop then corrects slow drift and low-frequency noise in the buffer. Noise above the loop bandwidth still gets through. The added delay costs almost no phase margin, because it is tiny next to the loop's time constant." },
      { q: "How much jitter does supply noise cause in a chain?",
        a: "The delay of each stage changes with supply. For a chain of total delay t<sub>d</sub>, a supply change ΔV moves the edge by about k × t<sub>d</sub> × ΔV/V<sub>DD</sub>, with k between 1 and 2 (typical). So a 50 ps chain with 1% supply noise gives about 0.5 to 1 ps. Shorter chains help." }
    ],
    say: "A chain of growing inverters copies the VCO clock out to the link and shields the VCO from the load."
  };

  /* ===== 9. Supply and the outside world ===== */
  C.blocks.world = {
    id: "world", name: "Supply and the outside world", short: "Outside world", role: "power, ground, in and out", file: "pll/circuits/buffer.js",
    one: "Everything that crosses the chip edge: power in, ground, the reference in, and the clock out.",
    like: "A recording studio. The music is only as clean as the mains power, the cables coming in, and the noise through the wall from next door.",
    system: [
      "Four things join the PLL to the outside: the supply <b>VDD</b>, <b>ground</b>, the reference clock coming in, and the fast clock going out.",
      "Supply and ground reach the chip through the package, by thin bond wires or solder bumps. Those have inductance, so fast changes in current make the on-chip supply bounce.",
      "The VCO turns supply movement into frequency movement. This is <b>supply pushing</b>, and it is a major source of jitter in real chips.",
      "So the sensitive blocks get their own filtered supply from an on-chip <b>regulator</b>, with <b>decoupling capacitors</b> close by to feed fast current locally.",
      "Noise also arrives through the shared silicon underneath, the <b>substrate</b>, from busy logic nearby."
    ],
    key: { formula: "V = L × dI/dt",
      reading: "A changing current through wire inductance makes a voltage. Example: 10 mA switching in 100 ps through 1 nH gives 0.1 V of bounce. A decoupling capacitor supplies that current locally, so it never crosses the inductance." },
    transistor: [
      "Draw the VDD pin, then an inductor for the package and bond wire (rule of thumb: about 1 nH per mm of bond wire, far less for a bump), then the on-chip supply rail.",
      "Do the same for ground. The chip's ground is not the board's ground: it sits on the far side of its own inductance.",
      "Put a <b>decoupling capacitor</b> between the on-chip rail and the on-chip ground. It is a local store of charge for fast current, built from large transistor gates or metal fingers.",
      "For the VCO, add a <b>regulator</b>: a pass transistor between the noisy rail and a clean rail, and an amplifier that moves its gate to hold the clean rail at a fixed voltage.",
      "Mark where noise gets in: the supply pin, the ground pin, and the silicon under every transistor."
    ],
    groups: [
      { id: "world.reg", name: "Regulator for the VCO", one: "Makes a clean supply from a noisy one. This kind is called a low-dropout regulator, or LDO." }
    ],
    nets: [
      { id: "world.vdd_board", name: "Board supply", colour: "", one: "The supply on the circuit board, before the package." },
      { id: "world.gnd_board", name: "Board ground", colour: "", one: "The ground on the circuit board. The true zero volts." },
      { id: "world.vdd_clean", name: "Clean VCO supply", colour: "", one: "The regulator's output. Only the VCO draws from it." },
      { id: "world.vref", name: "Reference voltage", colour: "", one: "A steady voltage from the chip's bias circuit. The regulator copies it onto the clean supply." },
      { id: "world.gate", name: "Pass gate", colour: "", one: "The amplifier's output. It sets how much current the pass transistor lets through." }
    ],
    devices: [
      { id: "world.vdd", name: "Supply pin (VDD)", kind: "port", pins: { a: "world.vdd_board" },
        role: "Brings power from the board. Typical: about 0.75 to 1 V for the core transistors of a modern process, higher for input and output circuits.",
        bigger: "More pins in parallel mean less inductance and resistance, so less bounce. Sensitive blocks get pins of their own." },
      { id: "world.gnd", name: "Ground pin", kind: "port", pins: { a: "world.gnd_board" },
        role: "The return path for all current, and the level every signal is measured against. Noise on it does as much harm as noise on the supply.",
        bigger: "More ground pins lower the inductance. Quiet analog ground and noisy digital ground are kept apart on the chip and joined at one point outside it." },
      { id: "world.l_vdd", name: "Package inductance, supply side", kind: "inductor", pins: { a: "world.vdd_board", b: "vdd" },
        role: "Nobody adds this part. It is the inductance of the bond wire or bump and the package trace. It turns fast current changes into supply bounce.",
        bigger: "A longer or thinner connection means more bounce. Rule of thumb: about 1 nH per mm of bond wire." },
      { id: "world.l_gnd", name: "Package inductance, ground side", kind: "inductor", pins: { a: "gnd", b: "world.gnd_board" },
        role: "The same effect in the return path. When the output buffer dumps current into ground, the on-chip ground lifts for a moment. That is ground bounce.",
        bigger: "More bounce. It also resonates with the decoupling capacitor, and that resonance has to be damped." },
      { id: "world.c_dec", name: "Decoupling capacitor", kind: "capacitor", pins: { a: "vdd", b: "gnd" },
        role: "A local store of charge between the on-chip supply and ground. It feeds the fast current spikes, so they do not have to come through the package inductance.",
        bigger: "Less ripple, and a lower resonance frequency with the package. It costs area and, if made from thin-oxide gates, leakage." },
      { id: "world.reg_pass", name: "Regulator pass transistor", kind: "pmos", group: "world.reg", pins: { s: "vdd", g: "world.gate", d: "world.vdd_clean" },
        role: "Sits between the noisy supply and the clean VCO supply. The amplifier controls its gate so that it passes just the current the VCO needs.",
        bigger: "It can deliver more current with less voltage lost across it. Its larger gate is slower to drive, so the regulator reacts more slowly." },
      { id: "world.reg_amp", name: "Regulator amplifier", kind: "amp", group: "world.reg", pins: { plus: "world.vdd_clean", minus: "world.vref", out: "world.gate" },
        role: "Compares the clean supply with a steady reference voltage and moves the pass transistor's gate to cancel any difference.",
        bigger: "More gain and speed reject supply ripple up to higher frequencies, for more current. Its own noise appears directly on the VCO supply." },
      { id: "world.esd", name: "Protection diodes", kind: "diode", optional: true, pins: { a: "gnd", b: "vdd" },
        role: "A diode from each pad to each rail. They stay off in normal use and conduct only when static electricity hits the pin.",
        bigger: "They survive a bigger discharge, but add capacitance to the pin and a little leakage." }
    ],
    typical: [
      ["Core supply", "0.75 to 1 V"],
      ["Bond wire inductance", "about 1 nH per mm"],
      ["Regulator rejection", "30 to 60 dB at low frequency, much less above a few MHz"],
      ["Resonance of package and decoupling", "tens to hundreds of MHz"]
    ],
    watch: [
      "The crystal sits on the board, off the chip. Its signal comes in through a pad at the chip edge.",
      "VDD and ground also come in through pads. Every block draws from them, which is how noise is shared between blocks.",
      "The cream clock leaves through the doorway to the link. Select the doorway to go back to the link view.",
      "Open this block to see where noise gets in: the supply pin, the ground pin and the silicon underneath.",
        'Opened up, the ripple on the supply is drawn for illustration and exaggerated. The simulation itself has no supply noise.'
    ],
    wrong: [
      "<b>Supply noise into the VCO:</b> ripple changes the oscillator's frequency directly. Fix: a regulator with good rejection, and a VCO designed for low supply sensitivity.",
      "<b>Bounce from the output buffer:</b> its current spikes shake supply and ground at the clock rate. Fix: separate supply pins for the buffer and the VCO, and decoupling right at the buffer.",
      "<b>Substrate noise:</b> logic injects current into the shared silicon, and it reaches the VCO's transistors and inductor. Fix: guard rings, deep wells, distance.",
      "<b>Reference feedthrough:</b> the sharp reference edges couple onto the control line or the VCO and add spurs at the reference frequency. Fix: keep those wires apart and shield the control line.",
      "<b>Resonance:</b> package inductance and decoupling capacitance ring together at their own frequency (typical: tens to hundreds of MHz). Fix: a little series resistance to damp it."
    ],
    qa: [
      { level: "system", q: "Where does noise get into a PLL from outside?",
        a: "Four doors. The supply and ground, which modulate the VCO and the buffers. The substrate, shared with noisy logic. The reference input, whose noise passes inside the loop bandwidth. And coupling from strong signals nearby, such as the output driver, into the VCO's inductor." },
      { level: "system", q: "What is supply pushing?",
        a: "The change in VCO frequency per volt of supply change, in hertz per volt. The supply shifts the transistor capacitances and the voltage across the varactors. It acts like a second, unwanted control input: supply ripple becomes spurs and supply noise becomes jitter." },
      { level: "system", q: "Does the loop help against supply noise on the VCO?",
        a: "Only for slow noise. Supply noise on the VCO is shaped like VCO noise: high-pass. Inside the loop bandwidth the loop corrects it. Above the bandwidth it passes straight to the output, and there only the regulator and the decoupling capacitors help." },
      { level: "system", q: "Why separate analog and digital supplies?",
        a: "Logic draws sharp current spikes on every clock edge. On a shared supply wire those spikes become voltage noise for everyone. With separate pins, rails and regulators, the spikes return through their own path, and the VCO and charge pump see a quiet supply." },
      { level: "transistor", q: "How does a regulator protect the VCO?",
        a: "A low-dropout regulator: a pass transistor between the noisy and the clean supply, and an amplifier that compares the clean supply with a reference and drives the pass gate. Feedback holds the output steady. How well it rejects supply ripple is its PSRR, which falls at high frequency as the amplifier runs out of gain." },
      { level: "transistor", q: "What does a decoupling capacitor do, and what can go wrong with it?",
        a: "It supplies fast current locally, so that current does not flow through the package inductance and cause bounce. But the capacitor and that inductance form a resonant circuit. At the resonance the supply impedance peaks, so designers add series resistance to damp it." },
      { level: "transistor", q: "What is on a pad besides the wire?",
        a: "Protection diodes to both rails, to carry a static discharge away safely, plus a clamp between the rails. They add capacitance (typical: 100 fF or more) and some leakage. On a fast clock pin that capacitance has to be counted in the bandwidth." }
    ],
    deeper: [
      { q: "Why does regulator PSRR fall at high frequency, and what covers the gap?",
        a: "The feedback that holds the output only works within the amplifier's bandwidth. Above it, the pass transistor's capacitances couple ripple straight through. The decoupling capacitor on the clean side takes over there, and an RC filter or a cascode ahead of the regulator helps further." },
      { q: "How does substrate noise reach the VCO?",
        a: "Through the body of each transistor, which shifts its threshold. Through junction capacitances. And through the capacitance under the inductor and the wires. Guard rings collect the noise current near its source, deep n-wells isolate the NMOS bodies, and a shield under the inductor blocks it." },
      { q: "What is pulling, as opposed to pushing?",
        a: "Pushing is sensitivity to the supply. Pulling is the oscillator being dragged by a signal near its own frequency or a harmonic, for example an output driver coupling into the inductor. If it is strong enough the VCO locks to it. Fixes: isolation, or run the VCO at twice the wanted frequency and divide by 2." }
    ],
    say: "Power, ground, the reference and the output are where the PLL meets the world, and each one is a door for noise."
  };

  /* ---------- Small helpers ---------- */
  // Block by id or by any alias. Returns null when unknown.
  C.block = function (id) { return C.blocks[C.alias[id] || id] || null; };
  // Device, group or wire by id, searched over every block. Returns { kind: 'device' | 'group' | 'net', block, item } or null.
  C.find = function (id) {
    for (const n of C.nets) if (n.id === id) return { kind: "net", block: "", item: n };
    for (const b of C.order) {
      const k = C.blocks[b];
      for (const d of k.devices) if (d.id === id) return { kind: "device", block: b, item: d };
      for (const g of k.groups) if (g.id === id) return { kind: "group", block: b, item: g };
      for (const n of k.nets) if (n.id === id) return { kind: "net", block: b, item: n };
    }
    return null;
  };
  // Text without the tags, for aria-labels, tooltips and length checks.
  C.plain = function (html) {
    return String(html).replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  };

  root.PLLContent = C;
  if (typeof module !== "undefined" && module.exports) module.exports = C;
})(typeof window !== "undefined" ? window : globalThis);
