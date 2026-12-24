/* Every word of the "Inside the TIA" view. Data only: no DOM, no three.js.
   Loads in the browser (global TIAContent) and in node (module.exports). Same shape as pll/content.js, plus topologies, compare and views.
   Strings may hold simple trusted HTML (<b>, <sub>, <sup>) and nothing else. They are written here, never taken from a user.
   Shapes, ids and the netlists the circuit builders must follow: tia/CONTENT.md.
   After any edit run: node tia/content.test.js   (fields, lengths, unique ids, netlists, and the arithmetic behind the quoted numbers). */
(function (root) {
  'use strict';
  const C = {};
  // Short makers, so each entry below reads as one line of content.
  const dev = (id, name, kind, pins, role, bigger, extra) => Object.assign({ id, name, kind, pins, role, bigger }, extra || {});
  // an operating point as printed in the schematic: transistor (current, V_GS, V_DS, g_m) and resistor (voltage, current)
  const mop = (i, vgs, vds, gm, more) => `I<sub>D</sub> ${i}, V<sub>GS</sub> ${vgs}, V<sub>DS</sub> ${vds}, g<sub>m</sub> ${gm}.` + (more ? ' ' + more : '');
  const rop = (v, i, r) => `${v} across it, ${i} through it. That makes it ${r}.`;
  const net = (id, name, colour, one) => ({ id, name, colour, one });
  const sys = (q, a) => ({ level: "system", q, a });
  const tr = (q, a) => ({ level: "transistor", q, a });
  const more = (q, a) => ({ q, a });

  /* ---------- Page-level lines ---------- */
  C.meta = {
    title: "Inside the TIA",
    lead: "A tiny current goes in, a usable voltage comes out. Compare two ways to build it, then open any block.",
    model: "The curves come from small-signal equations: poles, gains and noise added up over frequency. A real chip also has layout parasitics and overload.",
    real: "Pulses are slowed down enormously. Noise is drawn at its true size unless you enlarge it. The noise figure covers the circuit only: the photodiode's own shot noise, roughly 10 to 15 nA here, is left out.",
    typical: "Numbers marked typical are ordinary textbook values. The open-loop sheets follow one drawn schematic, and each part's note gives its DC operating point there. The moving curves use the sliders' values, not that schematic's."
  };

  // How this view ties to the other two. Three lines, shown once.
  C.views = [
    "In the link view the TIA is one box with a resistor over it: that is the shunt-feedback version seen here.",
    "This view opens that box and adds a second way to do the same job, with no feedback loop.",
    "The size view shows how small these transistors really are on silicon."
  ];

  /* ---------- The two topologies ---------- */
  C.topologies = {
    shunt: {
      id: "shunt", name: "Textbook comparison: shunt feedback", short: "Shunt", blocks: ["pd", "sf", "rf", "cf", "sfb"],
      one: "An amplifier holds its input still, so the current must flow through the feedback resistor.",
      how: ["The photocurrent has one easy way out: through R<sub>F</sub>.",
        "The amplifier moves its output until R<sub>F</sub> carries that current. So the output is about I × R<sub>F</sub>.",
        "The price is a loop. Two poles inside it can make the response ring."],
      say: "Gain from a resistor, speed from an amplifier, and a loop to keep stable."
    },
    open: {
      id: "open", name: "The report design: open loop, common gate", short: "Open loop", blocks: ["pdm", "bias", "cg", "ref", "dp", "cas", "fol"],
      one: "A transistor takes the current in at low resistance, a load resistor makes a voltage, then stages amplify it.",
      how: ["The <b>common-gate</b> transistor accepts the current at its source, where the resistance is only about 1/g<sub>m</sub>.",
        "The same current flows on into a load resistor R<sub>D</sub>, which makes the first small voltage.",
        "Six differential stages multiply that voltage, and source followers drive the load. Nothing is fed back.",
        "One bias voltage, v_nbias, sets the current of every sink in the design. All transistors are NMOS."],
      say: "Low input resistance from a transistor, gain from a chain, and no loop to stabilize."
    }
  };

  /* ---------- Colour key ---------- */
  C.colours = [
    { id: "cur", name: "Signal current", hex: "#ffd27a", shade: "gold", means: "The photocurrent on its way in. Each pulse is a 1." },
    { id: "sig", name: "Signal voltage", hex: "#f4f1e4", shade: "cream white", means: "The voltage made from that current, before it is split in two." },
    { id: "pos", name: "Positive side", hex: "#ff8a5c", shade: "coral", means: "The side of a differential pair of wires that rises for a 1." },
    { id: "neg", name: "Negative side", hex: "#5aa2ff", shade: "azure", means: "The side that falls for a 1." },
    { id: "ref", name: "Reference voltage", hex: "#b9a4ff", shade: "lavender", means: "The steady voltage the first pair compares the signal with." },
    { id: "bias", name: "Bias", hex: "#7fe3f0", shade: "ice blue", means: "Steady voltages and currents that hold each transistor at its working point." },
    { id: "bad", name: "Problem", hex: "#ffcb1f", shade: "yellow, slowly pulsing", means: "Ringing, clipping, or noise as large as the signal." }
  ];

  /* ---------- Wires shared between blocks ---------- */
  C.nets = [
    net("vdd", "Supply (VDD)", "", "The positive supply rail, 1 V here (typical)."),
    net("gnd", "Ground", "", "The return rail, and the zero every voltage is measured from."),
    net("iin", "TIA input", "cur", "The photodiode current arrives here. All of the input capacitance hangs on this wire."),
    net("sf_out", "Core amplifier output", "sig", "About I × R<sub>F</sub>, upside down: it falls when light arrives."),
    net("out", "Buffered output", "sig", "The shunt-feedback TIA's output, after the buffer."),
net("pdin", "PD_in", "cur", "The input node: source of CG, drain of its sink, and the photodiode. 205.0 mV at rest."),
    net("vcgb", "V_CG", "bias", "The still gate voltage of CG, from the divider R0 and R1. 800 mV."),
    net("vnbias", "v_nbias", "bias", "One voltage for the gate of every NMOS sink in the design. 609.6 mV, made by Nref."),
    net("cg_out", "output_CG", "sig", "The first voltage, at the drain of CG. 584.9 mV at rest. It falls when light arrives."),
    net("vref", "diff_vbias", "ref", "The reference for the first pair, from the divider R24 and R22. 584.8 mV."),
    net("s1p", "Vo+", "pos", "Left drain of stage 1. 894.3 mV at rest. Rises for a 1."), net("s1n", "Vo-", "neg", "Right drain of stage 1. 894.3 mV at rest. Falls for a 1."),
    net("s2p", "Vo2+", "neg", "Left drain of stage 2. 842.6 mV at rest. Falls for a 1."), net("s2n", "Vo2-", "pos", "Right drain of stage 2. 842.5 mV at rest. Rises for a 1."),
    net("s3p", "Vo3+", "pos", "Left drain of stage 3. 859.4 mV at rest. Rises for a 1."), net("s3n", "Vo3-", "neg", "Right drain of stage 3. 859.5 mV at rest. Falls for a 1."),
    net("s4p", "Vo4+", "neg", "Left drain of stage 4. 855.2 mV at rest. Falls for a 1."), net("s4n", "Vo4-", "pos", "Right drain of stage 4. 854.9 mV at rest. Rises for a 1."),
    net("s5p", "Vo5+", "pos", "Left drain of stage 5. 855.2 mV at rest. Rises for a 1."), net("s5n", "Vo5-", "neg", "Right drain of stage 5. 855.9 mV at rest. Falls for a 1."),
    net("s6p", "Vo6+", "neg", "Left drain of stage 6. 810.5 mV at rest. Falls for a 1."), net("s6n", "Vo6-", "pos", "Right drain of stage 6. 808.3 mV at rest. Rises for a 1."),
    net("outp", "Vo7+", "neg", "Output of follower 3+. 207.6 mV at rest. Falls for a 1."), net("outn", "Vo7-", "pos", "Output of follower 3-. 206.1 mV at rest. Rises for a 1.")
  ];

  /* ---------- Clickable things that are not blocks ---------- */
  C.parts = [
    { id: "light", name: "Arriving light", colour: "cur", text: "Light from the fibre or waveguide, bright for a 1 and dim for a 0. Everything after it exists to read those two levels." },
    { id: "chip", name: "The chip", text: "The silicon the TIA is built on. The photodiode may be on it too, or on a second chip joined by a bump or a wire." },
    { id: "load", name: "The load", colour: "sig", text: "The next circuit, usually an equalizer or a comparator. To the TIA it looks like a capacitor, or a small resistor if the signal leaves the chip." },
    { id: "noise", name: "Noise", text: "The fuzz on the signal. It comes from random motion of charge in resistors and transistors, and it sets the faintest light you can read." }
  ];

  /* ---------- Blocks ---------- */
  C.order = ["tia", "pd", "sf", "rf", "cf", "sfb", "pdm", "bias", "cg", "ref", "dp", "cas", "fol"];
  C.alias = { all: "tia", diode: "pd", photodiode: "pd", amp: "sf", core: "sf", feedback: "rf", sfbuf: "sfb", input: "cg", commongate: "cg", mirror: "bias", divider: "bias", reference: "ref", stage: "dp", pair: "dp", cascade: "cas", chain: "cas", follower: "fol", followers: "fol" };
  C.blocks = {};

  C.blocks.tia = {
    id: "tia", name: "The whole TIA", short: "TIA", role: "current to voltage", topology: "both", sheet: "", file: "",
    one: "Turns the photodiode's microamps into a voltage the rest of the receiver can use.",
    like: "A microphone preamp. The sound is there but far too faint, so the first stage must make it bigger without adding hiss.",
    system: [
      "<b>Transimpedance</b> is the gain: volts out per amp in, so its unit is ohms. At 150 kΩ, 1 µA becomes 150 mV.",
      "<b>Bandwidth</b> is how fast it can follow. Too little and each bit smears into the next. Rule of thumb: 0.6 to 0.7 times the bit rate.",
      "<b>Input-referred noise</b> is all the noise in the circuit, stated as if it were one current at the input. Compare it directly with the signal.",
      "<b>Power</b> buys the other three. More current gives more g<sub>m</sub> (current change per volt), which gives speed and lowers an amplifier's voltage noise.",
      "They trade. More bandwidth lets in more noise and forces less gain per stage. More gain needs a larger resistance, which is slower."
    ],
    key: { formula: "Z<sub>T</sub> = v<sub>out</sub> ÷ i<sub>in</sub>", reading: "Volts out for each amp in. 150 kΩ is about 104 dB relative to 1 Ω. For a chain, multiply the first current-to-voltage step by every voltage gain after it." },
    transistor: [
      "Both versions start with the same problem: a current source with a capacitor across it.",
      "<b>Shunt feedback:</b> draw an amplifier, then a resistor from its output back to its input.",
      "<b>Open loop:</b> draw one transistor with its gate held still. The current enters at the source and leaves at the drain into a resistor.",
      "Both then need stages to reach full swing and a buffer to drive the load."
    ],
    groups: [], nets: [], devices: [],
    typical: [["Example target: transimpedance", "about 150 kΩ"], ["Example target: bandwidth", "300 MHz or more"], ["Example target: input noise", "125 nA rms or less"], ["Example target: power", "under 10 mW from 1 V"], ["Example target: input capacitance", "100 fF"], ["Example target: output swing", "0.4 V peak to peak"]],
    watch: [
      "Follow one gold pulse from the photodiode until it becomes a tall voltage step.",
      "Height is gain, rounded edges are limited bandwidth, and fuzz is noise.",
      "Switch the topology and look at where the gain happens: in one resistor, or spread along a chain."
    ],
    wrong: [
      "<b>Too slow:</b> the input capacitance meets too much input resistance. Fix: lower the input resistance with g<sub>m</sub> or loop gain.",
      "<b>Too noisy:</b> weak first stage. Fix: more gain at the front. More current there helps an amplifier, but in a common-gate input it also brings more bias noise.",
      "<b>Overload:</b> strong light drives the output into a supply rail. Fix: automatic gain control, or a path that removes the average photocurrent."
    ],
    qa: [
      sys("Why not just use a resistor?", "A resistor does convert current to voltage, but it sees the whole photodiode capacitance. For 150 kΩ and 100 fF the bandwidth is only about 11 MHz. A smaller resistor is faster but gives less signal and more noise current. A TIA breaks that link by making the input resistance much smaller than the gain resistance."),
      sys("What four numbers define a TIA?", "Transimpedance in ohms, bandwidth, input-referred noise current, and power, all for a stated input capacitance. Quoting any one alone means little, because each can be improved by giving up another. Output swing, overload and supply rejection come next."),
      sys("Why refer noise to the input?", "Because then you can compare it with the signal current directly, whatever the gain is. Divide the total output noise by the midband transimpedance. For a bit error rate of 1 in a trillion the signal must be about 14 times the rms noise, peak to peak. So 100 nA rms needs about 1.4 µA."),
      sys("Why does the first stage dominate the noise?", "Noise added later is divided by the gain in front of it when you refer it back to the input. So the first stage counts in full, and a stage after a gain of 10 counts one tenth in voltage. If the first gain is small, the second stage still matters a lot."),
      tr("What are the two common ways to get a low input resistance?", "Feedback or a source input. An amplifier with a resistor around it shows R<sub>F</sub> ÷ (1 + A). A common-gate transistor shows about 1/g<sub>m</sub> with no loop. Feedback is usually quieter. The common gate has no loop to stabilize but pays in bias noise."),
      tr("How would you choose a topology from a specification?", "Start with input capacitance, bandwidth and noise. Find the largest R<sub>F</sub> the technology's gain-bandwidth allows and check its noise. If that works and the loop is stable, shunt feedback is the default. If the capacitance is large, the noise target is loose or loop stability is the worry, I look at a common-gate input.")
    ],
    deeper: [
      more("What is the transimpedance limit?", "For one shunt-feedback stage in a given technology, the largest possible gain falls with the square of the bandwidth. Double the speed and you keep only a quarter of the resistance. One factor of two comes from the input pole, the other from needing a faster amplifier."),
      more("How do you turn noise density into rms noise?", "Integrate the squared density over frequency, shaped by the response, then take the square root. For flat noise, multiply the density by the square root of the noise bandwidth: 1.57 times the 3 dB bandwidth for one pole, 1.11 times for a two-pole Butterworth.")
    ],
    say: "A TIA is judged on gain, bandwidth, input noise and power, always for a given input capacitance."
  };

  C.blocks.pd = {
    id: "pd", name: "Photodiode as a source", short: "Photodiode", role: "the signal source", topology: "shunt", sheet: "pd", file: "tia/circuits/pd.js",
    one: "To the circuit it is a current source with a capacitor across it.",
    like: "A dripping tap over a wide bucket. The drops are the signal. A wide bucket needs a lot of water before its level moves.",
    system: [
      "Light frees electrons, and a reverse voltage sweeps them out. The current follows the brightness: I = R × P, with R the <b>responsivity</b> in amps per watt.",
      "It behaves as a current source: the current hardly depends on the voltage across it.",
      "The diode, its pad and the wiring store charge. Together with the transistor at the input they form <b>C<sub>in</sub></b>.",
      "C<sub>in</sub> steals fast changes. The lower the TIA's input resistance, the less it steals. Every TIA design starts here."
    ],
    key: { formula: "f<sub>in</sub> = 1 ÷ (2π × R<sub>in</sub> × C<sub>in</sub>)", reading: "The speed limit at the input. With 100 fF, an input resistance of 1 kΩ gives about 1.6 GHz, and 10 kΩ gives about 160 MHz." },
    transistor: [
      "Draw a current source from the diode bias down to the TIA input.",
      "Draw a capacitor across that source. This is the <b>junction capacitance</b> of the reverse-biased diode.",
      "Add a second capacitor from the input wire to ground for the pad and the wiring.",
      "For small signals the bias is a still voltage, so both capacitors act as one from the input to ground."
    ],
    groups: [],
    nets: [net("pd.vb", "Photodiode bias", "bias", "A steady voltage above the input. It keeps the diode reverse biased.")],
    devices: [
      dev("pd.bias", "Photodiode bias terminal", "port", { a: "pd.vb" }, "Supplies the reverse voltage. It may be VDD or a separate, higher supply.", "A higher voltage widens the empty region in the diode: less capacitance and faster collection, until breakdown or leakage limits it."),
      dev("pd.i_sig", "Photocurrent", "isource", { a: "pd.vb", b: "iin" }, "The signal. It flows into the TIA input, more for a 1 and less for a 0.", "More light gives more signal over the same noise, so fewer errors, until the TIA overloads."),
      dev("pd.c_d", "Junction capacitance", "capacitor", { a: "iin", b: "pd.vb" }, "Charge stored in the diode itself. Part of C<sub>in</sub>.", "A larger diode is easier to line up with the light but has more capacitance: a slower input and more high-frequency noise."),
      dev("pd.c_par", "Pad and wiring capacitance", "capacitor", { a: "iin", b: "gnd" }, "Everything else hanging on the input wire: bond pad, bump, wire and protection devices.", "Pure loss. Designers shrink it with small pads and short wires.")
    ],
    typical: [["Signal current", "1 to 100 µA"], ["Responsivity", "0.5 to 1 A/W"], ["Capacitance, built into the chip", "10 to 100 fF"], ["Capacitance, separate diode", "0.1 to 1 pF"]],
    watch: [
      "Gold pulses leave the diode only while the light is bright.",
      "Raise the input capacitance: the edges round off, because more of each fast change goes into the capacitor.",
      "The open-loop design uses a simpler model: one source and one capacitor, both to ground. The job is the same."
    ],
    wrong: [
      "<b>Capacitance underestimated:</b> the input pole lands too low, and a feedback TIA changes its damping. Fix: extract pad and wiring early and leave margin.",
      "<b>Too little reverse bias:</b> capacitance rises and collection slows. Fix: a higher diode supply, or a TIA input that sits lower.",
      "<b>Average current shifts the bias:</b> the DC part of the photocurrent moves the operating point. Fix: a slow loop that draws it off at the input."
    ],
    qa: [
      sys("How do you model a photodiode for circuit design?", "A current source, equal to responsivity times optical power, in parallel with the junction capacitance. Add a small series resistance if the frequency is high, pad and wiring capacitance, and shot noise. A signal of a few microamps and around 100 fF is a typical starting point."),
      sys("Why does the capacitance matter so much?", "It forms a pole with the TIA's input resistance, and it raises noise. The amplifier's voltage noise drives a current through this capacitance that grows with frequency. So more capacitance costs bandwidth and sensitivity together."),
      sys("What noise does the photodiode add?", "Shot noise, because charge arrives in separate electrons. Its density is the square root of 2qI. At 10 µA that is about 1.8 pA per root hertz. Dark current adds the same kind of noise but is usually tiny."),
      tr("What sets the photodiode's reverse bias in each topology?", "The diode supply minus the DC level of the input. A self-biased inverter sits near half the supply. A common-gate input sits lower, one bias-source voltage above ground, perhaps 0.2 V. So on a 1 V diode supply the common gate leaves more reverse bias."),
      tr("Which end of the diode goes to the TIA?", "Usually the anode, with the cathode tied to the higher bias, so photocurrent flows into the input. In shunt feedback the output then falls. In a common-gate stage the photocurrent replaces part of the transistor's current, so the drain voltage rises.")
    ],
    deeper: [more("Can the transistor's own capacitance be ignored?", "No. The amplifier's gate capacitance adds to C<sub>in</sub>. For the high-frequency noise of a feedback TIA there is a best size: rule of thumb, gate capacitance equal to the diode plus wiring capacitance, if power allows. Smaller lacks g<sub>m</sub>, larger loads the input.")],
    say: "A photodiode is a current source with a capacitor across it, and the capacitor is the hard part."
  };

  /* ---------- Shunt feedback ---------- */
  C.blocks.sf = {
    id: "sf", name: "Core amplifier", short: "Amplifier", role: "holds the input still", topology: "shunt", sheet: "sf", file: "tia/circuits/sf.js",
    one: "An inverting amplifier whose gain makes the feedback resistor look small from the input.",
    like: "Balancing a broom on your hand. You react to every small tilt, so the top hardly moves, but react late and it sways.",
    system: [
      "The amplifier inverts: a small rise at the input makes a fall A times larger at the output.",
      "So the voltage across R<sub>F</sub> is (1 + A) times the input's movement. The input sees <b>R<sub>F</sub> ÷ (1 + A)</b>.",
      "That small resistance drains C<sub>in</sub> quickly, so the TIA is about 1 + A times faster than R<sub>F</sub> alone.",
      "The amplifier has a pole of its own, f<sub>A</sub>. With the input pole that makes two poles in a loop, so the response can peak and ring.",
      "The flattest case, called <b>Butterworth</b>, needs f<sub>A</sub> about 2A times higher than 1 ÷ (2π R<sub>F</sub> C<sub>in</sub>)."
    ],
    key: { formula: "f<sub>0</sub> = √( (1 + A) × f<sub>A</sub> ÷ (2π R<sub>F</sub> C<sub>in</sub>) )", reading: "The loop's natural frequency. In the Butterworth case (Q = 0.71) it equals the 3 dB bandwidth and is about √2 × A ÷ (2π R<sub>F</sub> C<sub>in</sub>)." },
    transistor: [
      "Draw an NMOS with its source at ground, and a PMOS above it with its source at VDD.",
      "Join the two gates: that is the input. Join the two drains: that is the output. It is a <b>CMOS inverter</b> used as an amplifier.",
      "Connect R<sub>F</sub> from output to input. No DC current flows in a gate, so with no light both settle at the same voltage, near half the supply.",
      "Both transistors now conduct and both amplify, so the gain is <b>A = (g<sub>mn</sub> + g<sub>mp</sub>) × (r<sub>on</sub> ∥ r<sub>op</sub>)</b>.",
      "The output resistance and the capacitance at the output set the amplifier's pole f<sub>A</sub>."
    ],
    groups: [], nets: [],
    devices: [
      dev("sf.m_amp", "Amplifier NMOS", "nmos", { d: "sf_out", g: "iin", s: "gnd" }, "Pulls the output down when the input rises. Its g<sub>m</sub> supplies about half of the gain or more.", "More g<sub>m</sub> and less voltage noise, for more current. It also adds capacitance at the input and output, so past a point it gets slower."),
      dev("sf.m_amp_p", "Amplifier PMOS", "pmos", { s: "vdd", g: "iin", d: "sf_out" }, "Pushes the output up when the input falls. It reuses the NMOS current, so its g<sub>m</sub> comes for no extra power.", "More g<sub>m</sub>, and the resting voltage moves up. Holes are slower, so it adds more capacitance than an NMOS for the same g<sub>m</sub>.")
    ],
    typical: [["Gain A of one inverter", "5 to 25, more with a cascode"], ["Current", "0.05 to 5 mA"], ["Resting voltage", "about half the supply"], ["Butterworth Q", "0.71"]],
    watch: [
      "The input wire barely moves while the output swings. That stillness is the feedback working.",
      "Weaken the amplifier: the step slows and starts to overshoot.",
      "Raise the gain A: the input moves less and the bandwidth grows, but the step rings unless f<sub>A</sub> rises too."
    ],
    wrong: [
      "<b>Peaking and ringing:</b> f<sub>A</sub> is too close to the input pole. Fix: a faster amplifier, less gain, or a small C<sub>F</sub>. A larger R<sub>F</sub> also calms it, but costs bandwidth.",
      "<b>Too little gain:</b> input resistance stays high and R<sub>F</sub> is not fully used. Fix: longer channels, a cascode, or three stages with care for stability.",
      "<b>Supply noise:</b> an inverter passes supply noise to its output. Fix: a quiet regulated supply, or a differential version."
    ],
    qa: [
      sys("Derive the input resistance of a shunt-feedback TIA.", "Move the input up by v. The output moves down by A times v. So R<sub>F</sub> has (1 + A) v across it and carries (1 + A) v ÷ R<sub>F</sub>. Input resistance is v over that current: R<sub>F</sub> ÷ (1 + A). With 10 kΩ and a gain of 9 that is 1 kΩ."),
      sys("What is the gain at low frequency?", "R<sub>F</sub> × A ÷ (1 + A), with a minus sign. With A = 10 you get 91% of R<sub>F</sub>. That is why the gain depends mostly on a resistor and only weakly on the transistors."),
      sys("Derive the bandwidth with a one-pole amplifier.", "The denominator is 1 + A + s(R<sub>F</sub>C<sub>in</sub> + 1/ω<sub>A</sub>) + s<sup>2</sup>R<sub>F</sub>C<sub>in</sub>/ω<sub>A</sub>. So ω<sub>0</sub><sup>2</sup> = (1 + A)ω<sub>A</sub> ÷ (R<sub>F</sub>C<sub>in</sub>). For Q = 1/√2, ω<sub>A</sub> must be about 2A ÷ (R<sub>F</sub>C<sub>in</sub>). The bandwidth is then about √2 A ÷ (R<sub>F</sub>C<sub>in</sub>)."),
      sys("Why is the bandwidth better than the one-pole estimate?", "With an infinitely fast amplifier you get one pole at (1 + A) ÷ (2π R<sub>F</sub> C<sub>in</sub>). A finite amplifier pole placed at the Butterworth spot turns the pair complex, which holds the response up for longer. That gives about √2 times more bandwidth with no peaking."),
      tr("Why use an inverter as the amplifier?", "The PMOS and NMOS share one current, so you get both g<sub>m</sub> values for one bias. It biases itself through R<sub>F</sub>, works on a low supply, and scales well. The weak points are poor supply rejection and a bias current that moves with process."),
      tr("What noise does the amplifier add?", "Its voltage noise, squared, is about 4kTγ ÷ g<sub>m</sub> per hertz. At the input that voltage drives a current through C<sub>in</sub>, so the squared noise current grows with frequency: 4kTγ (ωC<sub>in</sub>)<sup>2</sup> ÷ g<sub>m</sub>. More g<sub>m</sub> lowers it, less capacitance lowers it faster.")
    ],
    deeper: [
      more("Why not cascade three inverters for more gain?", "People do. The gain is the product, so R<sub>in</sub> falls and noise improves. But each stage adds a pole inside the loop, and three poles can oscillate. Designers keep each inner stage wideband with low gain, and check phase margin over process corners and input capacitance."),
      more("Does R<sub>F</sub> load the amplifier?", "Yes. The exact input resistance is (R<sub>F</sub> + r<sub>o</sub>) ÷ (1 + g<sub>m</sub>r<sub>o</sub>). The simple form holds when R<sub>F</sub> is much larger than r<sub>o</sub>. If R<sub>F</sub> is small, the input resistance stops falling and levels off near 1/g<sub>m</sub>.")
    ],
    say: "The amplifier's gain divides R<sub>F</sub> down at the input, and its own pole decides whether the loop rings."
  };

  C.blocks.rf = {
    id: "rf", name: "Feedback resistor", short: "Feedback R", role: "sets the gain", topology: "shunt", sheet: "sf", file: "tia/circuits/sf.js",
    one: "One resistor that sets the gain, much of the noise, and the hardest speed limit.",
    like: "The zoom on a camera. More zoom makes a faint thing big, but you follow fast motion less well.",
    system: [
      "Almost all of the photocurrent flows through R<sub>F</sub>, so the output moves by about I × R<sub>F</sub>.",
      "Its thermal noise acts straight at the input, with squared density 4kT ÷ R<sub>F</sub>. A larger R<sub>F</sub> is quieter.",
      "So a larger R<sub>F</sub> gives more gain and less noise. Only speed stops you making it huge.",
      "It carries no bias current, only photocurrent. So it can be large without using up supply voltage. This is the big advantage over a load resistor."
    ],
    key: { formula: "R<sub>F</sub> ≤ A × f<sub>A</sub> ÷ (2π × C<sub>in</sub> × f<sub>3dB</sub><sup>2</sup>)", reading: "The transimpedance limit. A × f<sub>A</sub> is the amplifier's gain-bandwidth, fixed by technology and power. Double the bandwidth and R<sub>F</sub> must fall to a quarter." },
    transistor: [
      "Draw it from the amplifier's output back to its input.",
      "It does two jobs: it feeds the signal back, and it sets the resting voltage of both transistors.",
      "On silicon it is a strip of high-resistance polysilicon, or a transistor held partly on so the gain can be adjusted.",
      "The strip has capacitance along its length. For a very large R<sub>F</sub> that alone can limit the speed."
    ],
    groups: [], nets: [],
    devices: [dev("sf.rf", "Feedback resistor", "resistor", { a: "sf_out", b: "iin" }, "Turns the photocurrent into voltage, sets the low-frequency gain, and biases the amplifier.", "More gain and less noise. Bandwidth falls as 1/√R<sub>F</sub> for a fixed amplifier, and strong light overloads it sooner.")],
    typical: [["Value at tens of Gb/s", "0.3 to 5 kΩ"], ["Value at hundreds of MHz", "10 kΩ to 200 kΩ"], ["Noise of 10 kΩ", "about 1.3 pA per root hertz"], ["Spread of an on-chip resistor", "±15% or so before trimming"]],
    watch: [
      "Raise R<sub>F</sub>: the output grows and the edges round off.",
      "Watch the noise read-out fall as R<sub>F</sub> rises. Gain and noise improve together, and bandwidth pays.",
      "Make R<sub>F</sub> small: the TIA gets faster and noisier, and the amplifier's own pole starts to matter more."
    ],
    wrong: [
      "<b>Too large:</b> bandwidth is lost and bits smear. Fix: a smaller R<sub>F</sub> followed by a voltage gain stage.",
      "<b>Too small:</b> its own noise current buries weak signals. Fix: the largest R<sub>F</sub> that still meets the bandwidth.",
      "<b>Overload:</b> 100 µA through 10 kΩ would be 1 V, the whole supply. Fix: shunt R<sub>F</sub> with a transistor when light is strong."
    ],
    qa: [
      sys("Why does a bigger R<sub>F</sub> give less noise?", "A resistor's voltage noise grows as the square root of R, but the signal grows as R. As a current at the input, the squared density is 4kT ÷ R<sub>F</sub>, so it falls. 10 kΩ gives about 1.3 pA per root hertz, and 150 kΩ about 0.33."),
      sys("Explain the transimpedance limit in words.", "For a flat response, doubling the bandwidth needs the amplifier pole to move out and the input pole to move out as well. With a fixed gain-bandwidth amplifier the only way is to cut R<sub>F</sub> by four. So gain falls with the square of bandwidth for one stage in a given technology."),
      sys("How would you pick R<sub>F</sub>?", "Take the bandwidth and the input capacitance, estimate the gain-bandwidth I can afford, and find the largest R<sub>F</sub> from the limit. Check its noise and the swing at maximum light. If the total gain is still short, I add voltage gain after the TIA instead of raising R<sub>F</sub>."),
      tr("Why can R<sub>F</sub> be larger than a common-gate load resistor?", "Because R<sub>F</sub> carries only the photocurrent. A common-gate load carries the transistor's bias current too, so its voltage drop eats the supply. At 0.1 mA and 0.3 V of room the load is only 3 kΩ. R<sub>F</sub> can be tens of kilohms at the same supply."),
      tr("How is an adjustable R<sub>F</sub> built?", "Fixed resistor segments with switches, or a transistor in its linear region in parallel with the resistor. The transistor gives smooth gain control but its resistance moves with signal swing, so it adds distortion. When R<sub>F</sub> changes, the damping changes, so the loop must be checked at every setting.")
    ],
    deeper: [more("What does an ideal single stage need for 150 kΩ, 300 MHz and 100 fF?", "The limit gives a gain-bandwidth of about 8.5 GHz: a gain near 20 with a pole near 420 MHz. That sounds easy, but only about 3.5 fF across R<sub>F</sub> already puts a pole at 300 MHz. The amplifier's own gate-drain capacitance can exceed that. So a smaller R<sub>F</sub> plus gain is common. This page starts at 82 kΩ with a buffer gain of 2.")],
    say: "R<sub>F</sub> is the gain and the noise. Make it as large as the bandwidth allows."
  };

  C.blocks.cf = {
    id: "cf", name: "Feedback capacitor", short: "Feedback C", role: "calms the ringing", topology: "shunt", sheet: "sf", file: "tia/circuits/sf.js",
    one: "A tiny capacitor across the feedback resistor that stops the response from ringing.",
    like: "The damper on a door closer. Without it the door swings past the frame and back.",
    system: [
      "Two poles in a loop can overshoot. <b>Q</b> measures it: 0.71 is flat, and higher peaks.",
      "At high frequency C<sub>F</sub> passes the output's change to the input early, before the loop's delay can build up.",
      "In the equations it adds A × R<sub>F</sub> × C<sub>F</sub> to the damping term. The gain multiplies it, so a very small capacitor is enough.",
      "Too much of it makes its own pole at 1 ÷ (2π R<sub>F</sub> C<sub>F</sub>), and the TIA becomes slow."
    ],
    key: { formula: "Q = √((1 + A) R<sub>F</sub>C<sub>t</sub> ÷ ω<sub>A</sub>) ÷ (1/ω<sub>A</sub> + R<sub>F</sub>C<sub>t</sub> + A R<sub>F</sub>C<sub>F</sub>)", reading: "C<sub>t</sub> is C<sub>in</sub> + C<sub>F</sub>, and ω<sub>A</sub> is 2π × f<sub>A</sub>. C<sub>F</sub> appears mostly in the last term, so raising it lowers Q, the ringing." },
    transistor: [
      "Draw it in parallel with R<sub>F</sub>, output to input.",
      "On silicon it is a few metal fingers side by side. Values are often only a few femtofarads.",
      "Some of it is there already: the gate-drain capacitance of both transistors sits in exactly this place.",
      "So first count what the layout gives you. Then add more only if the response still peaks."
    ],
    groups: [], nets: [],
    devices: [dev("sf.cf", "Feedback capacitor", "capacitor", { a: "sf_out", b: "iin" }, "Adds damping to the loop at high frequency. Drawn as optional, because parasitics may already do the job.", "Less peaking, then less bandwidth. Past the flat point it only slows the TIA.", { optional: true })],
    typical: [["Value", "0 to 20 fF"], ["Q without it", "0.7 to 1.5"], ["Peaking at Q = 1", "about 1.25 dB"], ["Q to aim for", "0.6 to 0.71"]],
    watch: [
      "Raise the amplifier gain until the pulse rings, then add C<sub>F</sub> slowly. The overshoot shrinks first.",
      "Keep going and the edges get slow. The best point is just before that.",
      "The noise read-out drops a little too, because the peak at the band edge was letting extra noise through."
    ],
    wrong: [
      "<b>Too small:</b> overshoot, ringing and extra noise near the band edge. Fix: a little more C<sub>F</sub>, or a faster amplifier.",
      "<b>Too large:</b> the bandwidth collapses to 1 ÷ (2π R<sub>F</sub> C<sub>F</sub>). Fix: less, or a smaller R<sub>F</sub>.",
      "<b>Varies between chips:</b> a few femtofarads is hard to control. Fix: leave margin in Q, or make it switchable."
    ],
    qa: [
      sys("Why does a feedback TIA ring?", "The loop has two poles: one at the input from R<sub>F</sub> and C<sub>in</sub>, one inside the amplifier. Together they can bring the phase close to 180° while loop gain remains. The correction arrives late, so the output overshoots, comes back and rings."),
      sys("What does Butterworth mean and why aim for it?", "It is the two-pole response that is as flat as possible, with Q of 0.707. There is no peaking in frequency and about 4% overshoot in time. If you care more about clean pulses than bandwidth, a lower Q near 0.58, called Bessel, gives almost no overshoot."),
      sys("How does C<sub>F</sub> help?", "It gives a direct path from output to input at high frequency, which puts a zero in the loop gain and adds phase lead. In the closed-loop equation it adds A R<sub>F</sub> C<sub>F</sub> to the damping term, so Q falls."),
      tr("Where does C<sub>F</sub> come from if you do not draw it?", "From the gate-drain capacitance of the amplifier's transistors and the capacitance along the resistor. They sit between input and output just like C<sub>F</sub>. In a wide inverter that can be more than you want, and then a cascode is used to hide it."),
      tr("Give an example of the size of C<sub>F</sub>.", "Take 150 kΩ, a gain of 20, 100 fF and an amplifier pole at 200 MHz. Q is about 1.0, which peaks by 1.25 dB. Adding only 2 fF brings Q to about 0.72. That is why parasitics matter so much with a large R<sub>F</sub>.")
    ],
    deeper: [more("Does C<sub>F</sub> change the high-frequency noise?", "It adds slightly to the capacitance at the input, which raises noise a little. But it removes the peak in the response, which was amplifying noise at the band edge. If the TIA was ringing, the total integrated noise usually falls.")],
    say: "A few femtofarads across R<sub>F</sub> trade a little bandwidth for a response that does not ring."
  };

  C.blocks.sfb = {
    id: "sfb", name: "Output buffer", short: "Buffer", role: "drives the load", topology: "shunt", sheet: "sfb", file: "tia/circuits/sf.js",
    one: "A separate stage that drives the load, so the load cannot disturb the feedback loop.",
    like: "A waiter between the kitchen and a crowded room. The cook never has to stop and deal with the crowd.",
    system: [
      "Whatever hangs on the core amplifier's output slows it, lowers f<sub>A</sub> and makes the loop ring.",
      "The buffer shows the core only its small gate capacitance and takes on the real load itself.",
      "It sits <b>outside the loop</b>. Its pole costs a little bandwidth but cannot cause instability.",
      "It can also add gain. Here it doubles the signal, so R<sub>F</sub> can be half as large, which buys speed. It inverts, so the final output rises with light."
    ],
    key: { formula: "A<sub>buf</sub> = −g<sub>m</sub> × R<sub>L</sub>", reading: "Example: 1.5 mS and 1.35 kΩ give a gain of 2. The output resistance is about R<sub>L</sub>, so with load C<sub>L</sub> its pole is 1 ÷ (2π R<sub>L</sub> C<sub>L</sub>)." },
    transistor: [
      "Draw an NMOS with its gate on the core amplifier's output and its source at ground. This is a <b>common-source</b> stage.",
      "Draw a resistor from its drain up to VDD. The drain is the output.",
      "The core output rests near half the supply, which is enough to turn this transistor on directly.",
      "Draw the load as a capacitor from the output to ground."
    ],
    groups: [], nets: [],
    devices: [
      dev("sfb.m1", "Buffer NMOS", "nmos", { d: "out", g: "sf_out", s: "gnd" }, "Turns the core's output voltage into a current for the load resistor.", "Drives harder, but its gate loads the core amplifier more. That lowers f<sub>A</sub> and brings back peaking."),
      dev("sfb.rl", "Buffer load resistor", "resistor", { a: "vdd", b: "out" }, "Turns that current back into a voltage and sets the output resistance.", "More gain, a slower output, and a lower resting voltage."),
      dev("sfb.c_l", "Load capacitance", "capacitor", { a: "out", b: "gnd" }, "The next circuit's input and the wire to it.", "A slower output edge. The buffer needs more current to keep up.")
    ],
    typical: [["Gain", "1 to 2"], ["Load resistor", "50 Ω to 2 kΩ"], ["Load on the chip", "10 to 50 fF"], ["Current", "0.1 to 8 mA, most for a 50 Ω load"]],
    watch: [
      "Compare the wire before and after: the picture flips over, because this stage inverts.",
      "The input side of the loop does not react when the load changes. That is the point of a buffer.",
      "With a heavy load the output edge slows, but it does not ring."
    ],
    wrong: [
      "<b>Buffer too big:</b> its gate slows the core amplifier. Fix: grow the size in steps over two stages.",
      "<b>Buffer too weak:</b> the output pole eats the bandwidth. Fix: a smaller R<sub>L</sub> and more current.",
      "<b>Clipping:</b> a large signal pushes the transistor out of saturation. Fix: less gain or a smaller resting drop across R<sub>L</sub>."
    ],
    qa: [
      sys("Why add a buffer at all?", "The core amplifier's pole sets the damping of the loop. Extra load capacitance lowers that pole, raises Q and makes the TIA ring. A buffer isolates the loop, so I can design stability and load driving separately."),
      sys("Does the buffer's noise matter?", "Usually little. Its voltage noise is divided by R<sub>F</sub> when referred to the input. With 10 kΩ in front, 2 nV per root hertz becomes only 0.2 pA per root hertz. With a small R<sub>F</sub> of a few hundred ohms it starts to count."),
      sys("Can the buffer make the TIA unstable?", "Not through the main loop, because it is outside it. It can load the core and lower f<sub>A</sub>, and its current steps can shake the shared supply. So its size and its supply wiring still need checking."),
      tr("Why not use a source follower here?", "On a 1 V supply it lacks room. The core output rests near 0.5 V, and an NMOS follower drops a gate-source voltage of 0.4 to 0.5 V, leaving nothing for its current source. A common-source stage works from that level. With a higher supply a follower is a fine choice."),
      tr("How would you make the output differential?", "Feed a differential pair instead: one gate takes the TIA output, the other a copy of its resting level. That level comes from a dummy TIA with no light, or from a low-pass filtered version of the signal. Later stages then reject supply noise.")
    ],
    deeper: [more("How would you drive 50 Ω off the chip?", "Use a differential pair with 50 Ω loads, so the output is matched to the line. Swing is current times the parallel value: 8 mA into 50 Ω in parallel with 50 Ω gives 200 mV on each side. That stage can use more power than the TIA itself.")],
    say: "The buffer takes the load off the core amplifier, so the loop's damping stays where you put it."
  };

  /* ---------- Open loop ---------- */
  C.blocks.pdm = {
    id: "pdm", name: "Photodiode model", short: "Photodiode", role: "the signal source", topology: "open", sheet: "pdm", file: "tia/circuits/pd.js",
    one: "In the schematic the photodiode is a current source, PD, with a 100 fF capacitor, CP, beside it.",
    like: "A test dummy in a car. It is not a person, but it loads the seat the same way, and that is what the test needs.",
    system: [
      "A simulator needs a stand-in for the diode. A current source gives the photocurrent and a capacitor gives its stored charge.",
      "PD's arrow points from PD_in to ground, so light pulls current <b>out</b> of the input node.",
      "CP is 100 fF. Every fast change in the light has to charge or discharge it as well.",
      "A second pair, I30 and C19, sits on its own wire PD_in1. It is a pulse source kept for time tests, and nothing else connects to that wire."
    ],
    key: { formula: "i<sub>C</sub> = C × dv/dt", reading: "The current CP takes away from the signal. The less PD_in moves, the less it takes, which is why a low input resistance helps." },
    transistor: [
      "Draw a current source PD from PD_in down to ground.",
      "Draw the capacitor CP, 100 fF, beside it on the same two wires.",
      "Name the top wire PD_in. It joins the source of CG in the next sheet.",
      "Draw the same pair again as I30 and C19 on a wire called PD_in1. It is the spare pulse source."
    ],
    groups: [],
    nets: [net("pdm.in1", "PD_in1", "", "The spare source's own wire. It joins nothing else in the drawing and rests at 0 V.")],
    devices: [
      dev("pdm.pd", "PD", "isource", { a: "pdin", b: "gnd" }, "The photocurrent, as a sine source for small-signal tests. It pulls current out of PD_in.", "More light means a larger signal over the same noise, until the stages clip.", { op: "205.0 mV across it, the resting level of PD_in." }),
      dev("pdm.cp", "CP", "capacitor", { a: "pdin", b: "gnd" }, "The photodiode's capacitance, with whatever pad and wiring is counted in.", "A slower input, and more noise at high frequency.", { op: "100 fF, with 205.0 mV across it." }),
      dev("pdm.i30", "I30", "isource", { a: "pdm.in1", b: "gnd" }, "A pulse source for time tests. In this drawing it is parked on its own wire.", "Larger pulses, once it is wired to the input in place of PD.", { op: "0 V across it. It is not connected to the amplifier here." }),
      dev("pdm.c19", "C19", "capacitor", { a: "pdm.in1", b: "gnd" }, "The same 100 fF model capacitor for the spare source.", "The same effect as a larger CP, when this pair is in use.", { op: "100 fF, with 0 V across it." })
    ],
    typical: [["Signal current", "1 to 100 µA"], ["Capacitance, built into the chip", "10 to 100 fF"], ["Capacitance, separate diode", "0.1 to 1 pF"]],
    watch: [
      "Gold charge moves from PD_in down through PD only while the light is on.",
      "The spare pair on the right stays dark, because nothing drives it.",
      "Raise the input capacitance: the edges round off."
    ],
    wrong: [
      "<b>Only the diode is counted:</b> the pad, the wire and the transistor add capacitance. Fix: include them early.",
      "<b>Wrong arrow:</b> turning the source round flips the output's sign. Fix: decide which end of the diode meets the input, and draw it that way.",
      "<b>No DC light:</b> a small-signal source has no average current. Fix: also test with the average photocurrent on, since it shifts the bias."
    ],
    qa: [
      sys("Why is a current source a fair model of a photodiode?", "Under reverse bias the current depends on the light and hardly on the voltage. So a source with a capacitor beside it captures what the amplifier sees. I would add shot noise, series resistance and the average current when those matter."),
      sys("Why does the arrow point to ground here?", "It means the photocurrent leaves the input node, as when the diode's cathode is at the input. The input transistor then has to carry more current, so its drain falls when light arrives. Turning the diode round only flips the sign."),
      sys("Why have two different sources for the diode?", "They serve different tests. A sine source gives the small-signal response against frequency. A pulse source shows edges, settling and the eye against time. Only one should drive the input at once."),
      tr("What DC voltage sits across the photodiode model?", "The resting level of PD_in, 205 mV here. It is set by the common gate: its 800 mV gate minus a 595 mV gate-source voltage. For a real diode with its anode at ground, that would be the reverse bias, which is small."),
      tr("What does the 100 fF capacitor do in the circuit?", "It hangs from PD_in to ground, in parallel with the input resistance of CG. Fast photocurrent splits between the two. The lower the resistance looking into CG, the more of the signal goes through the transistor.")
    ],
    deeper: [more("Is ground the right end for the capacitor?", "For a small signal, any still voltage is as good as ground. A real diode's capacitance goes to its other terminal, so if that is a supply, noise on the supply couples through the capacitor into the input. This simple model cannot show that.")],
    say: "A current source and a capacitor to ground are enough to stand in for the photodiode."
  };

  C.blocks.bias = {
    id: "bias", name: "Bias network", short: "Bias", role: "sets every resting point", topology: "open", sheet: "bias", file: "tia/circuits/bias.js",
    one: "Two resistor dividers and one diode-connected transistor make the three still voltages the design needs.",
    like: "The conductor's downbeat. One signal, and every player keeps the same time from it.",
    system: [
      "<b>V_CG</b>, 800 mV, holds the gate of the common-gate transistor still.",
      "<b>v_nbias</b>, 609.6 mV, drives the gate of every current sink: the input stage, all six gain stages and both followers.",
      "<b>diff_vbias</b>, 584.8 mV, is the reference for the first gain stage. Its own block explains why it matters.",
      "None of them carries signal. What matters is how still they stand and how well they follow process and temperature."
    ],
    key: { formula: "I<sub>sink</sub> ≈ I<sub>ref</sub> × (W/L)<sub>sink</sub> ÷ (W/L)<sub>ref</sub>", reading: "A current mirror. Transistors with the same gate-source voltage carry currents in the ratio of their sizes, as long as each has enough drain voltage." },
    transistor: [
      "Draw R0 over R1 from VDD to ground. The middle is V_CG: 200 mV below the supply.",
      "Draw R23 from VDD into the drain of an NMOS called Nref, with its source at ground.",
      "Join Nref's gate to its own drain. That wire is v_nbias. The transistor settles at the voltage its current needs.",
      "Run v_nbias to the gate of every sink. Each one copies Nref's current, scaled by its size.",
      "Draw R24 over R22 from VDD to ground. The middle is diff_vbias.",
      "VDC is the 1 V supply that feeds everything."
    ],
    groups: [], nets: [],
    devices: [
      dev("bias.r0", "R0", "resistor", { a: "vdd", b: "vcgb" }, "Upper half of the divider that makes V_CG.", "V_CG falls, so PD_in falls too and the input stage's sink loses voltage.", { op: rop("200.0 mV", "40.0 µA", "5 kΩ") }),
      dev("bias.r1", "R1", "resistor", { a: "vcgb", b: "gnd" }, "Lower half of the divider that makes V_CG.", "V_CG rises. PD_in follows it, which leaves less voltage for CG and RL.", { op: rop("800.0 mV", "40.0 µA", "20 kΩ") }),
      dev("bias.r23", "R23", "resistor", { a: "vdd", b: "vnbias" }, "Sets the reference current: the supply minus v_nbias, divided by this resistor.", "Less reference current, so every sink in the design carries less.", { op: rop("390.4 mV", "195.2 µA", "2 kΩ") }),
      dev("bias.nref", "Nref", "nmos", { d: "vnbias", g: "vnbias", s: "gnd" }, "The mirror's reference. Gate and drain are joined, so it finds the gate voltage that carries R23's current.", "v_nbias falls a little, and each sink copies a smaller share of the current.", { op: mop("195.2 µA", "609.6 mV", "609.6 mV", "2.360 mS") }),
      dev("bias.vdc", "VDC", "vsource", { a: "vdd", b: "gnd" }, "The 1 V supply. Its current is the total of the whole design.", "A higher supply gives every stack more room and costs more power.", { op: "It delivers 3.580 mA in all, equal to the sum of the branch currents." })
    ],
    typical: [["Reference current", "10 to 200 µA"], ["Diode-connected NMOS voltage", "0.4 to 0.7 V"], ["Current mirror error", "1 to 10%"]],
    watch: [
      "Nothing here blinks with the data. The charge flows at a steady rate in all three columns.",
      "On the chip, follow the ice-blue v_nbias wire: it reaches the input stage, the six stages and the followers.",
      "Click v_nbias on any sheet. It is the same wire everywhere."
    ],
    wrong: [
      "<b>Supply moves everything:</b> R23's current follows the supply almost directly. Fix: a bandgap or a constant-g<sub>m</sub> bias.",
      "<b>Sinks do not match:</b> a sink with little drain voltage carries less than its share. Fix: longer transistors, more headroom, or a cascode.",
      "<b>Shared wire, shared noise:</b> one stage can disturb v_nbias and every other stage hears it. Fix: a capacitor on the wire, or separate mirror branches."
    ],
    qa: [
      sys("What does the bias network do?", "It gives each transistor its resting point. Here one divider holds the common gate's gate, one mirror reference sets all the sink currents, and one divider gives the first pair its comparison voltage. If any of them drifts, gain, headroom and offset drift with it."),
      sys("Why share one bias voltage among all the sinks?", "It is small, simple and makes the currents track each other over process and temperature. The cost is coupling: noise or a disturbance on that wire reaches every stage. In a sensitive design I would filter it or give the input stage its own branch."),
      tr("How does the current mirror work?", "Nref has its gate joined to its drain, so it settles at the gate voltage that carries the reference current. Every sink gets the same gate-source voltage, so in saturation it carries the same current density. The current then scales with width."),
      tr("Why do equal sinks carry slightly different currents?", "Their drain voltages differ. In stages 2 to 6 the sinks sit between 366 and 413 mV and carry 108 to 112 µA, rising with drain voltage. That is finite output resistance: channel-length modulation. Longer channels or a cascode reduce it."),
      tr("What is weak about a resistor-fed mirror reference?", "The current is supply minus gate-source voltage, divided by R23. So it moves with the supply, the resistor's process spread and temperature. It is fine for a first design. A product would use a supply-independent reference and perhaps make g<sub>m</sub> track 1/R."),
      tr("Why bias the common gate from a divider?", "Its gate draws no DC current, so a light divider holds it. 800 mV leaves about 205 mV at PD_in after the gate-source drop, enough for the sink below. The divider moves with the supply but not with threshold voltage, so PD_in moves when the threshold does.")
    ],
    deeper: [more("How much output resistance do the sinks show?", "Compare two that look alike in the drawing: 366.0 mV gives 108.1 µA and 413.4 mV gives 112.5 µA. That is 47 mV for 4.4 µA, so roughly 11 kΩ. It assumes both have the same size, which the drawing does not print.")],
    say: "Two dividers and one mirror reference set every resting point, and one wire drives all the sinks."
  };

  C.blocks.cg = {
    id: "cg", name: "Common-gate input stage", short: "Common gate", role: "takes the current in", topology: "open", sheet: "cg", file: "tia/circuits/cg.js",
    one: "A transistor that accepts the current at its source, where the resistance is low, and passes it to a load.",
    like: "An open door in a crowded corridor. People walk straight through into the next room, so nobody piles up outside.",
    system: [
      "Hold a transistor's gate still and pull current out of its source. The source hardly moves: its resistance is only about <b>1/g<sub>m</sub></b>.",
      "So C<sub>in</sub> sees a small resistance with no feedback loop. With 1 mS that is 1 kΩ, and 100 fF gives a pole near 1.6 GHz.",
      "The current has no other path, so all of it is drawn through the drain. The <b>current gain is 1</b>.",
      "The load resistor R<sub>D</sub> turns it into the first voltage. The first gain step is simply R<sub>D</sub>.",
      "With a current gain of 1, noise current from the bias source and from R<sub>D</sub> competes directly with the photocurrent."
    ],
    key: { formula: "R<sub>in</sub> ≈ 1/g<sub>m</sub> and Z<sub>T</sub> ≈ R<sub>D</sub>", reading: "Input speed and gain are set by two separate things: the transistor and the resistor. The catch is that both share one bias current and one supply." },
    transistor: [
      "Draw an NMOS called CG with its gate on V_CG. The photodiode connects to its <b>source</b>, PD_in.",
      "Draw a second NMOS, sink, from PD_in to ground with its gate on v_nbias. It is the <b>bias current source</b>.",
      "Draw a resistor RL from CG's drain up to VDD. The drain is output_CG. The formulas here call this resistor R<sub>D</sub>.",
      "Light pulls extra current out of PD_in, so CG carries more. The drop across RL grows and output_CG falls.",
      "Tie CG's body to its own source, so it has no body effect. Every other transistor has its body at ground.",
      "Stack the voltages: 415 mV across RL, 380 mV across CG, 205 mV across the sink. That is the whole 1 V."
    ],
    groups: [],
    nets: [],
    devices: [
      dev("cg.rl", "RL", "resistor", { a: "vdd", b: "cg_out" }, "The load, R<sub>D</sub> in the formulas. It turns the current into the first voltage. Its noise counts in full at the input: 4kT ÷ R<sub>D</sub>.", "More gain and less noise, but it uses more of the supply and slows the drain node.", { op: rop("415.1 mV", "138.4 µA", "3 kΩ") }),
      dev("cg.cg", "CG", "nmos", { d: "cg_out", g: "vcgb", s: "pdin" }, "The input transistor. It takes the photocurrent at its source and hands it to RL. Its g<sub>m</sub> sets the input resistance.", "At the same current g<sub>m</sub> rises, so the input resistance falls. It also adds capacitance at the input and at the output.", { op: mop("138.4 µA", "595.0 mV", "379.8 mV", "1.816 mS", "Body tied to its source.") }),
      dev("cg.sink", "sink", "nmos", { d: "pdin", g: "vnbias", s: "gnd" }, "Draws a steady current so CG is always on. Its noise current lands right on the input wire.", "At the same current it needs less voltage but has more g<sub>m</sub>, so it is noisier. With v_nbias fixed, a wider one also draws more current.", { op: mop("138.4 µA", "609.6 mV", "205.0 mV", "1.760 mS") })
    ],
    typical: [["Bias current", "0.05 to 1 mA"], ["Input resistance", "100 Ω to 2 kΩ"], ["Load resistor", "0.5 to 10 kΩ"], ["Bias source noise at 1 mS", "about 4 pA per root hertz"], ["Load noise at 3 kΩ", "about 2.3 pA per root hertz"]],
    watch: [
      "The gold pulses pass straight through the transistor and into R<sub>D</sub>. None are lost.",
      "Raise g<sub>m</sub>: the input edge sharpens, but the noise read-out climbs because the bias source grows too.",
      "Raise R<sub>D</sub>: more height and less noise, until the transistor runs out of voltage."
    ],
    wrong: [
      "<b>Bias source noise:</b> often the largest term. Fix: give that transistor more voltage and less g<sub>m</sub>, or replace it with a resistor or inductor.",
      "<b>No headroom:</b> R<sub>D</sub>, the input transistor and the current source share the supply. Fix: a smaller R<sub>D</sub>, or bring some bias current in beside R<sub>D</sub>.",
      "<b>Strong light uses up the voltage:</b> extra current through RL pulls the drain down until CG leaves saturation. Fix: a smaller RL, or remove the average photocurrent."
    ],
    qa: [
      sys("Why use a common-gate input?", "It gives a low input resistance, about 1/g<sub>m</sub>, without a feedback loop. So a large photodiode capacitance no longer sets the bandwidth, and there is no loop stability to worry about. The costs are bias current noise at the input and limited headroom."),
      tr("Derive the input resistance.", "Raise the source by v with the gate fixed. The gate-source voltage falls by v, so the drain current falls by g<sub>m</sub>v. That missing current must come from whatever drives the source, so resistance is v ÷ (g<sub>m</sub>v) = 1/g<sub>m</sub>. The body effect lowers it further, to 1 ÷ (g<sub>m</sub> + g<sub>mb</sub>)."),
      tr("Which noise sources matter at the input?", "The bias source adds 4kTγg<sub>m,bias</sub> directly on the input wire. The load adds 4kT ÷ R<sub>D</sub>, which refers to the input unchanged because the current gain is 1. The next stage's voltage noise is divided by R<sub>D</sub>, and since R<sub>D</sub> is small it matters too."),
      tr("Does the input transistor's own noise count?", "Little at low frequency. Its channel noise current has to return through the source, and with an ideal bias source there is no other path, so it circulates inside the transistor. At high frequency C<sub>in</sub> opens a path, and the term becomes 4kTγ(ωC<sub>in</sub>)<sup>2</sup> ÷ g<sub>m</sub>."),
      tr("Why can you not just raise R<sub>D</sub>?", "It carries the bias current. At 0.1 mA, 3 kΩ already drops 0.3 V of a 1 V supply. More resistance pushes the input transistor out of saturation. Less current allows a larger resistor, but then g<sub>m</sub> falls and the input slows. That triangle is the design problem."),
      sys("Is a common gate always faster than shunt feedback?", "No. Both make a low input resistance out of g<sub>m</sub>. The common gate avoids loop dynamics, so it is simpler to make well behaved with a large or uncertain capacitance. For the same power a good feedback design can match its speed with less noise.")
    ],
    deeper: [
      more("Is the input resistance really 1/g<sub>m</sub>?", "Only if r<sub>o</sub> is large. With a load, it is (r<sub>o</sub> + R<sub>D</sub>) ÷ (1 + g<sub>m</sub>r<sub>o</sub>). With g<sub>m</sub>r<sub>o</sub> of 20 and R<sub>D</sub> a fifth of r<sub>o</sub>, that is about 14% above 1/g<sub>m</sub>. A cascode or a current-source load makes it much worse."),
      more("What is a regulated cascode?", "A small amplifier senses the source and drives the gate the opposite way. The effective g<sub>m</sub> grows by 1 + A, so the input resistance falls to 1 ÷ (g<sub>m</sub>(1 + A)). It handles larger capacitance, but the local loop adds noise, needs headroom and can peak."),
      more("Why might a resistor beat a transistor as the bias source?", "At 0.1 mA and 0.2 V, a resistor is 2 kΩ with noise 4kT ÷ 2 kΩ. A transistor with 0.2 V of overdrive has g<sub>m</sub> of 1 mS, so noise 4kTγ ÷ 1 kΩ: twice the power for γ = 1. But the resistor steals signal current unless it is much larger than 1/g<sub>m</sub>.")
    ],
    say: "The common gate shows the photodiode only 1/g<sub>m</sub>, with no loop, but its bias noise lands on the signal."
  };

  C.blocks.ref = {
    id: "ref", name: "Reference for the first pair", short: "Reference", role: "what to compare with", topology: "open", sheet: "bias", file: "tia/circuits/bias.js",
    one: "A steady voltage equal to the signal's resting level, so the first pair amplifies only the change.",
    like: "The zero mark on a kitchen scale. If it is off by a little, every reading is off by the same amount.",
    system: [
      "The common-gate stage has one output wire. A differential pair needs two inputs. The second one gets a <b>reference</b>.",
      "The pair amplifies the difference. If the reference equals the resting level, no light gives zero output.",
      "If it is wrong by a little, the whole chain amplifies the error. With a gain of 64, 5 mV becomes 320 mV.",
      "Supply noise matters too. If the signal wire follows the supply and the reference does not, the pair sees that noise as signal."
    ],
    key: { formula: "V<sub>offset,out</sub> = A<sub>total</sub> × (V<sub>cg</sub> − V<sub>ref</sub>)", reading: "V<sub>cg</sub> is the common-gate output at rest. Any mismatch between the two is multiplied by the full gain of the chain." },
    transistor: [
      "Draw R24 over R22 from VDD to ground. The middle point is diff_vbias.",
      "Match the resting level: output_CG sits 415 mV below the supply, so R24 must drop 415 mV too. The two levels agree to about 0.01 mV.",
      "Run diff_vbias to the right gate of the first pair. No later stage uses it.",
      "At that gate, draw C1, 50 pF, down to ground. It is on the gain stage's sheet, beside the transistor it steadies.",
      "The divider shares the bias sheet with the mirror reference and the V_CG divider."
    ],
    groups: [], nets: [],
    devices: [
      dev("bias.r24", "R24", "resistor", { a: "vdd", b: "vref" }, "Sets how far the reference sits below the supply.", "Lowers the reference. Scale both up together and you save power but add noise.", { op: rop("415.2 mV", "51.89 µA", "8 kΩ") }),
      dev("bias.r22", "R22", "resistor", { a: "vref", b: "gnd" }, "Completes the divider. The ratio sets the voltage, the total sets the current.", "Raises the reference.", { op: rop("584.8 mV", "51.89 µA", "about 11.3 kΩ") })
    ],
    typical: [["Reference level", "0.5 to 0.8 V on a 1 V supply"], ["Random offset of a small pair", "a few mV"], ["Divider current", "10 to 100 µA"], ["Filter capacitor", "1 to 50 pF"]],
    watch: [
      "The lavender line should sit in the middle between the 0 and 1 levels at the first pair, or at the no-light level.",
      "When it is off, one side of the chain saturates and the pulses disappear, although every stage is healthy.",
      "Only the difference between the two inputs travels on."
    ],
    wrong: [
      "<b>Offset:</b> process moves R<sub>D</sub> × current but not the divider. Fix: a replica (a copy of the input stage with no light), or a slow loop that senses the output average and corrects the reference.",
      "<b>Supply noise becomes signal:</b> the two inputs follow the supply differently. Fix: tie the capacitor to the same rail as the signal, or use a replica.",
      "<b>Noisy reference:</b> its noise adds straight to the signal at the first pair. Fix: filter it, except in a replica that needs to track fast."
    ],
    qa: [
      sys("How does a single-ended signal become differential?", "Put the signal on one gate of a differential pair and a steady reference on the other. The tail current splits according to the difference, so the two drains move in opposite directions. The pair's shared source moves by about half the input, which is how the second transistor gets its share."),
      sys("Why does the reference matter so much?", "It sits at the front of the chain, so an error there gets the full gain. Millivolts of offset can saturate the last stages. It also decides supply rejection: the pair rejects only what both inputs share, so the reference must move with the supply the way the signal wire does."),
      sys("Where should the reference sit relative to the data?", "Ideally midway between the 1 and 0 levels, so the output is balanced. The no-light level is easier but makes the signal one-sided, which wastes half of the swing. Many receivers filter the signal's average, or use a correction loop, to find the middle."),
      tr("Divider or replica?", "A divider is small and simple but holds a fraction of the supply, while the signal level is supply minus current times R<sub>D</sub>. They drift apart. A replica makes the same drop with the same kinds of parts, so it tracks. It costs power and area and adds noise of its own."),
      tr("Should the reference capacitor go to ground or to VDD?", "Here C1 goes to ground. That filters the divider's noise and holds the gate still. The weak point is supply noise: output_CG hangs from VDD through RL and follows it, while the reference stays put, so the pair sees a difference. A capacitor to VDD would make both move together.")
    ],
    deeper: [more("How does an offset correction loop work?", "Low-pass filter the final outputs, amplify their average difference, and steer the reference or a small current at the input until it is zero. The cost is a high-pass corner: long runs of equal bits drift. So the corner is set very low, often tens of kilohertz or less.")],
    say: "The first pair amplifies signal minus reference, so a reference error gets the full gain."
  };

  C.blocks.dp = {
    id: "dp", name: "Differential gain stage", short: "Gain stage", role: "voltage gain", topology: "open", sheet: "dp", file: "tia/circuits/dp.js",
    one: "Two matched transistors share one current. A small input difference steers it from side to side.",
    like: "Two people on a seesaw. Only the difference in weight moves it. If both get heavier together, nothing happens.",
    system: [
      "A fixed <b>tail current</b> splits between two transistors. Equal inputs share it equally.",
      "A small difference moves current from one side to the other. The load resistors turn that into two opposite voltages.",
      "The voltage gain is <b>g<sub>m</sub> × R<sub>L</sub></b>. Small gains such as 2 keep the stage fast.",
      "Anything common to both inputs, such as supply noise, mostly cancels. That is why the signal goes differential early."
    ],
    key: { formula: "A = g<sub>m</sub> × R<sub>L</sub> = (g<sub>m</sub> ÷ I) × V<sub>RL</sub>", reading: "I is the current in one side and V<sub>RL</sub> the resting drop across its resistor. With g<sub>m</sub>/I = 10 per volt and 0.2 V of drop, the gain is 2. A low supply limits the drop, so it limits the gain." },
    transistor: [
      "Draw two NMOS side by side with their sources joined: da1_+ on the left, da1_- on the right. Their bodies go to ground.",
      "Below the joined sources draw da1_sink with its gate on v_nbias. It is the <b>tail current source</b>.",
      "Draw da1_R1 and da1_R2 from the two drains up to VDD.",
      "The left gate takes output_CG and the right gate takes diff_vbias, with C1 from that gate to ground.",
      "When light arrives output_CG falls, so the left drain, Vo+, rises and Vo- falls.",
      "This is stage 1. Stages 2 to 6 are the same five parts, but both gates carry signal and there is no C1."
    ],
    groups: [],
    nets: [net("dp.tail", "Tail node", "", "The joined sources, 159.6 mV at rest. With balanced inputs it stays still.")],
    devices: [
      dev("dp.m1", "da1_+", "nmos", { d: "s1p", g: "cg_out", s: "dp.tail" }, "The signal side. It turns output_CG into a current: when light pulls its gate down, it gives up some of the tail current.", "More g<sub>m</sub>, so more gain and less offset and noise. Its gate loads the stage before it.", { op: mop("42.30 µA", "425.3 mV", "734.7 mV", "898.6 µS") }),
      dev("dp.m2", "da1_-", "nmos", { d: "s1n", g: "vref", s: "dp.tail" }, "The reference side, the matched partner. It takes whatever current the other side gives up.", "Must stay equal to its partner. Any difference is offset.", { op: mop("42.29 µA", "425.3 mV", "734.7 mV", "898.5 µS") }),
      dev("dp.r1", "da1_R1", "resistor", { a: "vdd", b: "s1p" }, "Load of the signal side. It turns the current change into voltage. With the capacitance on this wire it sets the stage's pole.", "More gain, less bandwidth, and more of the supply used up.", { op: rop("105.7 mV", "42.30 µA", "2.5 kΩ") }),
      dev("dp.r2", "da1_R2", "resistor", { a: "vdd", b: "s1n" }, "Load of the reference side. Matching it keeps the outputs balanced.", "Same trade. Unequal loads create offset.", { op: rop("105.7 mV", "42.29 µA", "2.5 kΩ") }),
      dev("dp.sink", "da1_sink", "nmos", { d: "dp.tail", g: "vnbias", s: "gnd" }, "The tail source. It fixes the total current, so it sets the power, the g<sub>m</sub> and the largest output swing.", "With v_nbias fixed it draws more current: more g<sub>m</sub> and swing, more power, and more capacitance on the tail node.", { op: mop("84.59 µA", "609.6 mV", "159.6 mV", "1.022 mS", "It has the least drain voltage of all the sinks.") }),
      dev("dp.c1", "C1", "capacitor", { a: "vref", b: "gnd" }, "Holds the reference gate still and filters the noise of the divider R24 and R22. Only stage 1 has it.", "Steadier at lower frequencies, for more area. 50 pF is already large on a chip.", { op: "50 pF, with 584.8 mV across it." })
    ],
    typical: [["Gain", "1.5 to 3"], ["Tail current", "30 µA to 1 mA"], ["Load resistor", "0.5 to 15 kΩ"], ["Largest differential swing", "tail current × R<sub>L</sub>, each way"]],
    watch: [
      "Coral and azure mirror each other. When one rises the other falls by the same amount.",
      "The tail current never changes. Only the split moves.",
      "Raise R<sub>L</sub>: the steps grow taller and their edges get slower together."
    ],
    wrong: [
      "<b>Input level too low:</b> the tail source loses its voltage and the current drops. Fix: raise the input level or widen the tail transistor.",
      "<b>Offset:</b> two transistors never match exactly. Fix: larger area, or an offset correction loop.",
      "<b>Gain moves with temperature and process:</b> both g<sub>m</sub> and R<sub>L</sub> change. Fix: a bias current that makes g<sub>m</sub> track 1/R."
    ],
    qa: [
      tr("Derive the gain of a resistively loaded pair.", "Apply +v/2 and −v/2. The tail node stays still, so each side is a common-source stage. Each drain moves by g<sub>m</sub>R<sub>L</sub>v/2 in opposite directions, so the difference is g<sub>m</sub>R<sub>L</sub>v. Gain is g<sub>m</sub>R<sub>L</sub>, or R<sub>L</sub> in parallel with r<sub>o</sub> if r<sub>o</sub> is not large."),
      tr("What sets the bandwidth of one stage?", "The output pole: 1 ÷ (2π R<sub>L</sub> C), where C is the drain capacitance, the wire and the next stage's gate with its Miller part. With 4 kΩ and 45 fF that is about 880 MHz. R<sub>L</sub> cancels in gain times bandwidth, leaving g<sub>m</sub> ÷ (2πC)."),
      sys("Why resistor loads and not transistor loads?", "Resistors are fast, linear and set the output level without extra circuits. Transistor loads give more gain but add capacitance and usually need common-mode feedback. In a wideband chain I want low gain per stage anyway, so resistors fit."),
      sys("Why go differential?", "It rejects supply and ground noise that reaches both sides equally, doubles the available swing, and cancels even-order distortion. It costs about twice the current for the same noise. In a high-gain chain on a shared supply it is usually worth it."),
      tr("What limits the gain on a 1 V supply?", "Gain is g<sub>m</sub>/I times the voltage across the load. With g<sub>m</sub>/I about 10 per volt and 0.2 V to spare, that is 2. A larger drop leaves too little room for the pair and the tail source. So low supply pushes you to many low-gain stages."),
      tr("How large an input can it handle?", "In the square-law model the pair is fully switched when the difference reaches √2 times the overdrive voltage. Past that all of the tail current is on one side and the output stops at tail current times R<sub>L</sub>. For digital data that limiting is often acceptable.")
    ],
    deeper: [more("How would you extend the bandwidth without more power?", "Add a small inductor in series with each load resistor, which delays the current into R<sub>L</sub> and speeds the edge. One pole becomes up to about 1.85 times wider with some peaking, about 1.7 times when flat. Other options: capacitive degeneration, or feedback between stages.")],
    say: "A differential pair steers a fixed current. Its gain is g<sub>m</sub> times R<sub>L</sub>, and it ignores what both sides share."
  };

  /* The six stages as drawn, one row each: part names (left, right, left load, right load, sink) and their DC operating points.
     Left and right: drain current, V_GS, V_DS, g_m. Loads: voltage, current. Source: tia/REPORT_SCHEMATIC.md. */
  const STAGES = [
    { n: ["da1_+", "da1_-", "da1_R1", "da1_R2", "da1_sink"], l: ["42.30 µA", "425.3 mV", "734.7 mV", "898.6 µS"], r: ["42.29 µA", "425.3 mV", "734.7 mV", "898.5 µS"], rl: ["105.7 mV", "42.30 µA"], rr: ["105.7 mV", "42.29 µA"], ohm: "2.5 kΩ", s: ["84.59 µA", "609.6 mV", "159.6 mV", "1.022 mS"], tail: "159.6 mV", out: "894 mV" },
    { n: ["da2_+", "da2_-", "da2_R1", "da2_R2", "da2_sink"], l: ["56.22 µA", "480.8 mV", "429.1 mV", "1.043 mS"], r: ["56.23 µA", "480.8 mV", "429.1 mV", "1.043 mS"], rl: ["157.4 mV", "56.22 µA"], rr: ["157.5 mV", "56.23 µA"], ohm: "2.8 kΩ", s: ["112.5 µA", "609.6 mV", "413.4 mV", "1.325 mS"], tail: "413.4 mV", out: "843 mV" },
    { n: ["da3_+", "da3_-", "da3_R1", "da3_R2", "sink1"], l: ["54.07 µA", "476.6 mV", "493.4 mV", "1.091 mS"], r: ["54.03 µA", "476.5 mV", "493.5 mV", "1.091 mS"], rl: ["140.6 mV", "54.07 µA"], rr: ["140.5 mV", "54.03 µA"], ohm: "2.6 kΩ", s: ["108.1 µA", "609.6 mV", "366.0 mV", "1.282 mS"], tail: "366.0 mV", out: "859 mV" },
    { n: ["NM2", "NM3", "R3", "R2", "NM1"], l: ["54.64 µA", "479.8 mV", "475.6 mV", "1.100 mS"], r: ["54.74 µA", "479.9 mV", "475.4 mV", "1.102 mS"], rl: ["144.8 mV", "54.64 µA"], rr: ["145.1 mV", "54.74 µA"], ohm: "2.65 kΩ", s: ["109.4 µA", "609.6 mV", "379.6 mV", "1.294 mS"], tail: "379.6 mV", out: "855 mV" },
    { n: ["NM4", "NM5", "R5", "R4", "NM0"], l: ["54.65 µA", "479.2 mV", "479.1 mV", "1.101 mS"], r: ["54.39 µA", "478.9 mV", "479.8 mV", "1.096 mS"], rl: ["144.8 mV", "54.65 µA"], rr: ["144.1 mV", "54.39 µA"], ohm: "2.65 kΩ", s: ["109.0 µA", "609.6 mV", "376.0 mV", "1.291 mS"], tail: "376.0 mV", out: "855 to 856 mV" },
    { n: ["NM7", "NM8", "R7", "R6", "NM9"], l: ["54.14 µA", "480.7 mV", "436.0 mV", "1.089 mS"], r: ["54.76 µA", "481.3 mV", "433.8 mV", "1.100 mS"], rl: ["189.5 mV", "54.14 µA"], rr: ["191.7 mV", "54.76 µA"], ohm: "3.5 kΩ", s: ["108.9 µA", "609.6 mV", "374.5 mV", "1.290 mS"], tail: "374.5 mV", out: "808 to 811 mV" }
  ];
  const stageParts = (q, i) => {
    const k = i + 1, id = "cas.s" + k, tail = "cas.t" + k, p = "s" + k + "p", n = "s" + k + "n", first = i === 0;
    const note = ["Stage 1 compares the signal with the reference. Its noise and offset matter most.", "First stage with signal on both gates.", "By here the noise it adds counts for little.", "Offset from the front has grown through three stages before it.", "Strong signals may start to clip here.", "It must give the full swing and drive the followers."][i];
    return [
      dev(id + "_l", q.n[0], "nmos", { d: p, g: first ? "cg_out" : "s" + i + "p", s: tail }, "Left transistor of stage " + k + ". " + note, first ? "Less noise and offset, but its gate loads output_CG." : "More g<sub>m</sub> and gain, but its gate loads stage " + i + ".", { op: mop(...q.l) }),
      dev(id + "_r", q.n[1], "nmos", { d: n, g: first ? "vref" : "s" + i + "n", s: tail }, "Right transistor of stage " + k + ". " + (first ? "Its gate sits on the still reference, diff_vbias." : "It carries the opposite half of the signal."), "Keep it equal to its partner. Any difference is offset.", { op: mop(...q.r) }),
      dev(id + "_rl", q.n[2], "resistor", { a: "vdd", b: p }, "Left load of stage " + k + ". Its drop sets the resting level that the next gate sees.", "More gain, less bandwidth, and a lower resting level.", { op: rop(...q.rl, q.ohm) }),
      dev(id + "_rr", q.n[3], "resistor", { a: "vdd", b: n }, "Right load of stage " + k + ", matched to the left one.", "Same trade. Unequal loads create offset.", { op: rop(...q.rr, q.ohm) }),
      dev(id + "_s", q.n[4], "nmos", { d: tail, g: "vnbias", s: "gnd" }, "Tail source of stage " + k + ". Its gate is on v_nbias, like every other sink.", "More tail current: more g<sub>m</sub> and swing, for more power.", { op: mop(...q.s) })
    ].concat(first ? [dev("cas.c1", "C1", "capacitor", { a: "vref", b: "gnd" }, "Holds the reference gate of stage 1 still. No other stage has one.", "Steadier at lower frequencies, for more area.", { op: "50 pF, with 584.8 mV across it." })] : []);
  };

  C.blocks.cas = {
    id: "cas", name: "Cascade of six stages", short: "Six stages", role: "builds up the gain", topology: "open", sheet: "cas", file: "tia/circuits/dp.js",
    one: "Six small gains in a row multiply to a large one, and each stage trims a little bandwidth.",
    like: "Photocopying a photocopy. Each copy softens the edges a little, so after six the original must have been very sharp.",
    system: [
      "Gains multiply: six stages of 2 give 64. So 3 kΩ at the input stage becomes 192 kΩ before the followers.",
      "Bandwidths shrink. At the frequency where one stage is 3 dB down, six are 18 dB down.",
      "For six identical one-pole stages the overall bandwidth is only <b>0.35</b> of one stage's. For 300 MHz overall, each stage needs about 860 MHz.",
      "Few stages need a lot of gain each and are slow. Many stages need little gain each but shrink more. The best count lies between.",
      "Rule of thumb: best speed at N = 2 × ln(total gain), about 8 for 64. The peak is broad, so six is nearly as fast with less power."
    ],
    key: { formula: "f<sub>total</sub> = f<sub>stage</sub> × √(2<sup>1/N</sup> − 1)", reading: "For N identical one-pole stages. N = 2 gives 0.64, N = 4 gives 0.43 and N = 6 gives 0.35 of one stage's bandwidth." },
    transistor: [
      "Draw the same cell six times: two NMOS, two load resistors to VDD, one sink. Left drain to the next left gate, right to right.",
      "<b>Stage 1 differs:</b> it has the signal on one gate only. The other gate sits on diff_vbias, with C1 to ground.",
      "Stages 2 to 6 have signal on both gates. Each output rests 140 to 190 mV below VDD, a good level for the next gate, so they connect directly.",
      "Every sink's gate is on v_nbias, one wire for all six.",
      "Each stage inverts. So the wire marked + rises for a 1 after stages 1, 3 and 5, and falls after stages 2, 4 and 6.",
      "Stage 1 runs on less current than the others, and stage 6 has the largest loads and drops."
    ],
    groups: [],
    nets: [1, 2, 3, 4, 5, 6].map(k => net("cas.t" + k, "Tail node " + k, "", "The joined sources of stage " + k + ". " + STAGES[k - 1].tail + " at rest.")),
    devices: [].concat(...STAGES.map(stageParts)),
    dc: { head: ["Stage", "Each side", "Load drop", "Outputs", "Sink"], rows: STAGES.map((q, i) => [String(i + 1), q.l[0], q.rl[0], q.out, q.s[0]]),
      note: "Stage 1 compares output_CG with the still diff_vbias. Stages 2 to 6 take both inputs from the stage before. Left side shown; the right side is within 1.2%." },
    typical: [["Gain of each stage", "1.5 to 2.5"], ["Bandwidth left with six stages", "35% of one stage"], ["Bandwidth each stage needs", "2.9 times the total"], ["Current per stage", "30 µA to 1 mA"]],
    watch: [
      "The pulses get taller stage by stage, and the edges a little rounder each time.",
      "Add stages with the gain of each one kept the same: the total gain climbs and the bandwidth read-out falls.",
      "Noise grows along with the signal. After the third stage the ratio between them hardly changes."
    ],
    wrong: [
      "<b>Offset builds up:</b> 5 mV at the front times 64 is 320 mV. Fix: a slow offset correction loop around the chain.",
      "<b>Gain spreads:</b> if each stage is 5% high, six give 34% more. Fix: bias that tracks, or automatic gain control.",
      "<b>Hidden feedback:</b> last-stage current shakes the supply and reaches the first stage, so an open-loop chain can still oscillate. Fix: separate, filtered supplies."
    ],
    qa: [
      sys("Derive the bandwidth shrinkage formula.", "Each stage has magnitude 1 ÷ √(1 + (f/f<sub>s</sub>)<sup>2</sup>). For N in a row, set the product to 1/√2, so (1 + (f/f<sub>s</sub>)<sup>2</sup>)<sup>N</sup> = 2. Solve: f = f<sub>s</sub>√(2<sup>1/N</sup> − 1). For six stages the root is 0.35."),
      sys("Why six stages and not one?", "One stage with a gain of 64 and 300 MHz needs a gain-bandwidth of 19 GHz and far more voltage across its load than 1 V allows. Six stages of 2 need about 860 MHz each, so 1.7 GHz of gain-bandwidth. That is easy, and each needs only 0.2 V across its load."),
      sys("What is the best number of stages?", "With fixed gain-bandwidth per stage and one pole each, maximum speed is near N = 2 ln(A), with a gain of about 1.65 each. For 64 that is about 8. The peak is flat: six reaches about 98% of the best speed. So I take fewer stages for less power, noise and offset."),
      tr("What sets the noise of the chain?", "Mostly the first pair. Its voltage noise is divided by R<sub>D</sub> when referred to the input current. The second pair is divided by a further gain of 2, so a quarter in power, the third by a sixteenth. With a gain of only 2 the first two or three all deserve attention."),
      tr("Can an open-loop chain oscillate?", "There is no intended loop, but there can be an accidental one. The output current returns through shared supply, ground and bias wires. With a gain of 64, a leak of 1 part in 64 with the wrong phase is enough. Differential stages, filtered supplies and separate bias lines prevent it."),
      sys("What happens to large signals?", "The last stages limit: all of the tail current goes to one side and the output stops growing. For on-off data that is fine, even useful. It is a problem for multi-level signals, where the spacing of levels must be kept, so those need gain control.")
    ],
    deeper: [more("Are identical real poles the best choice?", "No. Spreading the poles as complex pairs, for example a Butterworth set made with inductors or local feedback, avoids most of the shrinkage. Identical resistive stages are simply robust and easy. The formula is a baseline to beat.")],
    say: "Gain multiplies along the chain, but six equal stages keep only 35% of one stage's bandwidth."
  };

  C.blocks.fol = {
    id: "fol", name: "Source followers", short: "Followers", role: "drive the load", topology: "open", sheet: "fol", file: "tia/circuits/fol.js",
    one: "Two transistors that copy the voltage without gain but with the strength to drive a load.",
    like: "Power steering. The wheel turns as far as your hand does, but with much more force behind it.",
    system: [
      "Drive the gate, take the output at the source. The source follows the gate, one threshold and a bit lower.",
      "The voltage gain is a little under 1, about 0.8 (typical).",
      "The output resistance is low, about <b>1/g<sub>m</sub></b>, so a load capacitor charges quickly.",
      "The gate takes almost no current, so stage six hardly notices the load."
    ],
    key: { formula: "Gain = g<sub>m</sub> ÷ (g<sub>m</sub> + g<sub>mb</sub> + 1/R<sub>load</sub>) and R<sub>out</sub> = 1 ÷ (g<sub>m</sub> + g<sub>mb</sub>)", reading: "g<sub>mb</sub> is the body effect: the substrate acts as a weak second gate. At 20% of g<sub>m</sub> the gain is 0.83 before any resistive load." },
    transistor: [
      "Draw an NMOS, 3+, with its drain at VDD and its gate on Vo6+. Its source is the output Vo7+.",
      "Draw sink2 from Vo7+ to ground, with its gate on v_nbias.",
      "Draw the load RL1, 300 Ω, from Vo7+ to ground.",
      "Draw the mirror image for the other side: 3-, sink3 and RL2, with output Vo7-. The followers' bodies go to ground.",
      "Check the levels: gate at 810.5 mV, minus a gate-source voltage of 602.9 mV, leaves 207.6 mV at the output.",
      "Check the current: 1.264 mA down the follower, 0.572 mA into the sink and 0.692 mA into the resistor."
    ],
    groups: [],
    nets: [],
    devices: [
      dev("fol.m1", "3+", "nmos", { d: "vdd", g: "s6p", s: "outp" }, "The follower of the plus side. It copies Vo6+ onto Vo7+ with a low output resistance.", "At more current, a lower output resistance. Its gate loads stage six a little more.", { op: mop("1.264 mA", "602.9 mV", "792.4 mV", "16.22 mS", "Body at ground.") }),
      dev("fol.m2", "3-", "nmos", { d: "vdd", g: "s6n", s: "outn" }, "The follower of the minus side. It copies Vo6- onto Vo7-.", "Same trade. Keep the pair equal.", { op: mop("1.258 mA", "602.2 mV", "793.9 mV", "16.16 mS", "Body at ground.") }),
      dev("fol.i1", "sink2", "nmos", { d: "outp", g: "vnbias", s: "gnd" }, "Pulls a steady current from Vo7+, beside the load resistor, so the follower stays strongly on.", "With v_nbias fixed it draws more current: more g<sub>m</sub> in the follower, for more power.", { op: mop("571.9 µA", "609.6 mV", "207.6 mV", "6.89 mS") }),
      dev("fol.i2", "sink3", "nmos", { d: "outn", g: "vnbias", s: "gnd" }, "The same for Vo7-.", "Same trade.", { op: mop("570.7 µA", "609.6 mV", "206.1 mV", "6.88 mS") }),
      dev("fol.r1", "RL1", "resistor", { a: "outp", b: "gnd" }, "The load the TIA must drive on the plus side. It also carries more than half of the follower's current.", "Easier to drive: less gain lost and less current drawn.", { op: rop("207.6 mV", "692.1 µA", "300 Ω") }),
      dev("fol.r2", "RL2", "resistor", { a: "outn", b: "gnd" }, "The load on the minus side.", "Same effect. The two must match to keep the outputs balanced.", { op: rop("206.1 mV", "687.1 µA", "300 Ω") })
    ],
    typical: [["Voltage gain", "0.7 to 0.9"], ["Output resistance", "50 to 600 Ω"], ["Level drop", "0.4 to 0.7 V"], ["Current per side", "0.1 to 2 mA"]],
    watch: [
      "The output has the same shape as stage six, a little smaller and sitting lower.",
      "The outputs stay mirror images. Vo7- rises for a 1 and Vo7+ falls, because light pulls output_CG down and six stages keep that sign.",
      "The total gain read-out includes this loss of about 20%."
    ],
    wrong: [
      "<b>Level drop:</b> 0.5 V is half of a 1 V supply. Fix: low-threshold transistors, or a differential pair as the driver.",
      "<b>Slow falling edge:</b> only the sink and the load resistor pull the output down. Fix: more current; it must exceed C × dV/dt.",
      "<b>Ringing:</b> driven from a high resistance into a capacitor, a follower's output can look inductive. Fix: a lower driving resistance or a small series resistor."
    ],
    qa: [
      tr("Derive the output resistance of a source follower.", "Hold the gate still and push the source up by v. The gate-source voltage falls by v, so the transistor delivers g<sub>m</sub>v less, and the body effect takes away g<sub>mb</sub>v more. The resistance is 1 ÷ (g<sub>m</sub> + g<sub>mb</sub>). It is the same view as a common-gate input."),
      tr("Why is the gain less than one?", "The gate-source voltage must change a little to change the current, and the body effect works against the output. So gain is g<sub>m</sub> ÷ (g<sub>m</sub> + g<sub>mb</sub>), about 0.8, less with a resistive load. A separate well tied to the source removes the body effect but adds capacitance."),
      sys("Why have a follower if it loses gain?", "Because the load would cost more. Suppose stage six has 4 kΩ at its output and the load is 200 fF. Directly, the pole is at 200 MHz. Through a follower with 200 Ω it is at 4 GHz. Giving up 20% of the gain is a good trade."),
      tr("What is the headroom problem at 1 V?", "The output sits one gate-source voltage below the gate. From 0.8 V, a 0.5 V drop leaves 0.3 V, and the current source needs 0.1 to 0.2 V of that. So the swing on each side is limited to about 0.1 to 0.2 V below rest. Differential operation doubles what you get."),
      sys("How would you drive 50 Ω instead?", "A follower needs 1/g<sub>m</sub> near 50 Ω, so 20 mS and roughly 2 mA per side at least. The gain halves at the matched load. Most designs use a differential pair with 50 Ω load resistors for this, because it does not lose half a volt of headroom.")
    ],
    deeper: [more("When does a follower ring?", "Its output resistance is low at low frequency but rises toward the driving resistance at high frequency, because the gate-source capacitance lets go of the gate. A resistance rising with frequency looks inductive. With a capacitive load it forms a resonance. Keep the driving resistance low.")],
    say: "A follower gives up a little voltage to get a low output resistance, about 1/g<sub>m</sub>."
  };

  /* ---------- The comparison ---------- */
  C.compare = {
    title: "The two side by side",
    one: "Same job, two bargains. Shunt feedback buys low noise with a loop. The common gate buys simplicity with bias noise.",
    columns: ["shunt", "open"],
    rows: [
      { id: "gain", name: "Gain", shunt: "About R<sub>F</sub>, set by one resistor, times any gain after it (2 here).", open: "R<sub>D</sub> times the gain of every stage. Small at first, large at the end.", edge: "shunt" },
      { id: "bw", name: "Bandwidth", shunt: "√((1 + A) f<sub>A</sub> ÷ (2π R<sub>F</sub> C<sub>in</sub>)). Falls fast as C<sub>in</sub> grows.", open: "Input pole g<sub>m</sub> ÷ (2π C<sub>in</sub>) is usually high, so C<sub>in</sub> matters less. The chain's shrinkage often sets the limit.", edge: "even" },
      { id: "noise", name: "Noise", shunt: "4kT ÷ R<sub>F</sub> plus the amplifier's term that rises with frequency. Usually the quieter one.", open: "Bias source, R<sub>D</sub> and the first pair all count at the input. Often several times higher.", edge: "shunt" },
      { id: "stability", name: "Stability", shunt: "Two or more poles in a loop. Must be damped at every corner and every C<sub>in</sub>.", open: "No intended loop. Watch for leaks through supply and bias wires.", edge: "open" },
      { id: "power", name: "Power", shunt: "One amplifier needs high gain-bandwidth. Few branches of current.", open: "Many small branches: input, six pairs, two followers.", edge: "even" },
      { id: "pvt", name: "Process and temperature", shunt: "The core's gain moves with R<sub>F</sub>. The buffer adds one g<sub>m</sub> × R. Damping moves with the transistors.", open: "Gain follows g<sub>m</sub> × R to the sixth power. 5% a stage is 34% in all.", edge: "shunt" },
      { id: "headroom", name: "Headroom at 1 V", shunt: "Good. An inverter stacks two transistors, and R<sub>F</sub> carries no bias current.", open: "Tight. Resistor, input transistor and current source share the supply.", edge: "shunt" },
      { id: "pick", name: "When a designer picks it", shunt: "Weak light, a tight noise target, a known C<sub>in</sub>, and enough gain-bandwidth.", open: "Large or uncertain C<sub>in</sub>, a relaxed noise target, or no wish to design a loop.", edge: "even" }
    ],
    note: "Edge marks the usual winner of each row for a similar speed and power. A careful design can turn most rows around.",
    qa: [
      sys("Why not shunt feedback?", "I need a real reason, because it is usually quieter with a steadier gain. Good ones: a large or uncertain input capacitance, which costs it speed and moves its damping; a large R<sub>F</sub>, where femtofarads matter; or loop checks at every corner. With a small, known capacitance I would choose it."),
      sys("Why not a common-gate input?", "Its bias source and load resistor add noise directly at the input, and the load carries bias current, so on 1 V it stays small and gives little gain. If the noise target is tight, that rules it out. It wins when the capacitance is large or uncertain and the noise target leaves room."),
      sys("Which is quieter, and why?", "Usually shunt feedback. R<sub>F</sub> carries no bias current, so it can be large: 10 kΩ is 1.3 pA per root hertz. A common gate at 0.1 mA has about 4 from its bias source and 2.3 from a 3 kΩ load. Both share the term that rises with frequency, 4kTγ(ωC<sub>in</sub>)<sup>2</sup> ÷ g<sub>m</sub>."),
      sys("Which one handles a large photodiode capacitance better?", "The common gate is easier. Its input pole slides down and nothing else changes. In shunt feedback the bandwidth falls faster and the damping moves. In this model, going from 100 to 200 fF costs feedback about half its bandwidth, the open loop about a quarter. Noise is not rescued in either: the rising term grows with C<sub>in</sub> squared in both."),
      tr("Can shunt feedback meet 150 kΩ and 300 MHz at 100 fF?", "Not easily with all of the gain in R<sub>F</sub>: one inverter with a gain of 25 stops near 260 MHz in this model. Halve R<sub>F</sub>, let the buffer supply a gain of 2, and it passes with far less noise than the open-loop chain. So at 100 fF, noise and speed alone do not rule it out."),
      sys("If the gain must stay accurate, which do you choose?", "Shunt feedback. Its core gain is close to R<sub>F</sub>, so it moves with one resistor, perhaps 15%, and that can be trimmed. Gain added after it moves with g<sub>m</sub>R once. The open-loop chain multiplies six g<sub>m</sub>R products, so small changes compound. You can fix that with tracking bias or automatic gain control, at a cost."),
      sys("Can you combine them?", "Yes. A common-gate stage can shield a shunt-feedback amplifier from the photodiode, so C<sub>in</sub> no longer sets the loop's damping. A regulated cascode is a common gate with a small local loop. Both gain tolerance to capacitance and pay with extra noise and headroom."),
      sys("Defend an open-loop choice to a skeptical reviewer.", "I would start with the target: if the noise limit leaves room for the bias noise, the common gate removes loop stability from the problem and tolerates changes in capacitance. Then I would name the costs: offset, gain spread and noise. With a noise limit several times lower I would switch to shunt feedback.")
    ],
    say: "Shunt feedback for low noise and steady gain. Common gate for large capacitance and no loop."
  };

  /* ---------- Guided tours: one sentence per stop ---------- */
  C.tours = {
    shunt: { id: "shunt", name: "Follow one bit: shunt feedback", offer: "New here? Follow one bit through the feedback TIA.",
      stops: [
        { at: "light", colour: "cur", text: "A bright moment arrives, and that is a 1." },
        { at: "pd", colour: "cur", text: "The photodiode turns it into a few microamps, with a capacitor waiting to swallow the fast part." },
        { at: "sf", colour: "sig", text: "The input tries to rise, and the amplifier answers at once by pulling its output down." },
        { at: "rf", colour: "sig", text: "That pull draws the current through the feedback resistor, which turns it into a voltage." },
        { at: "cf", colour: "bad", text: "If the loop rings, a tiny capacitor here calms it, though this design starts without one." },
        { at: "sfb", colour: "sig", text: "The buffer flips the signal upright and drives the load, safely outside the loop." },
        { at: "tia", colour: "sig", text: "What comes out is about current times resistor, doubled by the buffer, with a little noise riding on it." }
      ], end: "Now switch the topology and follow the same bit without a loop." },
    open: { id: "open", name: "Follow one bit: open loop", offer: "New here? Follow one bit through the open-loop TIA.",
      stops: [
        { at: "light", colour: "cur", text: "The same bright moment arrives, and that is a 1." },
        { at: "pdm", colour: "cur", text: "The photodiode gives the same small current and has the same capacitance." },
        { at: "bias", colour: "bias", text: "Before any signal, the bias network sets the resting point of every transistor in the chain." },
        { at: "cg", colour: "cur", text: "The common-gate transistor lets the current straight in, and its load resistor makes the first small voltage." },
        { at: "ref", colour: "ref", text: "A steady reference marks where that voltage rests when there is no light." },
        { at: "dp", colour: "pos", text: "The first pair amplifies only the difference and sends it out on two opposite wires." },
        { at: "cas", colour: "pos", text: "Six such stages build the signal up, and each one softens the edges a little." },
        { at: "fol", colour: "neg", text: "Source followers copy the result onto the load with a low output resistance." },
        { at: "tia", colour: "sig", text: "The gain is large and nothing was fed back, but noise from the first transistors came along for the ride." }
      ], end: "Now open the comparison to see when each one wins." }
  };

  /* ---------- Controls ---------- */
  // topology: both | shunt | open. param = the key in tia/model.js. The words in see were checked against that model.
  C.controls = [
    { id: "cin", topology: "both", param: "Cin", label: "Input capacitance", hint: "Photodiode, pad and wiring together.", ends: ["Small", "Large"], see: "Edges round off. The total noise barely moves, because less bandwidth lets less of it in.", why: "More charge is needed to move the input. Winning the speed back is what costs noise and power." },
    { id: "light", topology: "both", param: "Ipp", label: "Light level", hint: "How strong the photocurrent is.", ends: ["Dim", "Bright"], see: "Dim light: the eye closes into the noise, which stays the same size.", why: "Errors depend on signal over noise, not on signal alone." },
    { id: "rf", topology: "shunt", param: "RF", label: "Feedback resistor", hint: "Sets gain, noise and speed at once.", ends: ["Small", "Large"], see: "Larger: a taller, quieter and slower output.", why: "Gain is R<sub>F</sub>, squared noise density is 4kT ÷ R<sub>F</sub>, and bandwidth falls as 1/√R<sub>F</sub>." },
    { id: "gain", topology: "shunt", param: "A", label: "Amplifier gain", hint: "How much it amplifies, at the same transistor strength.", ends: ["Low", "High"], see: "The input resistance falls and the bandwidth grows, then the response starts to peak.", why: "Input resistance is R<sub>F</sub> ÷ (1 + A). But more gain from the same g<sub>m</sub> means a slower amplifier inside the loop." },
    { id: "amp", topology: "shunt", param: "gm", label: "Amplifier strength", hint: "Its transconductance, bought with current, at the same gain.", ends: ["Weak", "Strong"], see: "Weak: slow, and it may ring. Stronger: faster and calmer, until its own capacitance slows it again.", why: "More g<sub>m</sub> moves f<sub>A</sub> up. The flattest response needs f<sub>A</sub> about 2A times 1 ÷ (2π R<sub>F</sub>C<sub>in</sub>)." },
    { id: "cf", topology: "shunt", param: "CF", label: "Feedback capacitor", hint: "Damping, in femtofarads.", ends: ["None", "Too much"], see: "If the pulse rings, the ringing fades first. After that, or if it never rang, the edges only slow down.", why: "It adds A R<sub>F</sub>C<sub>F</sub> to the damping term." },
    { id: "gm", topology: "open", param: "gm1", label: "Input transistor strength", hint: "Its transconductance, raised with bias current, so the bias source grows too.", ends: ["Low", "High"], see: "A faster input and, at a fixed load resistor, more noise and more voltage used up.", why: "Input resistance is 1/g<sub>m</sub>, but bias noise rises with the bias current." },
    { id: "rd", topology: "open", param: "RL", label: "First load resistor", hint: "The first current-to-voltage step.", ends: ["Small", "Large"], see: "Larger: more gain and less noise, until the voltage runs out.", why: "Its noise is 4kT ÷ R<sub>D</sub>, and it also divides the noise of the first pair." },
    { id: "stages", topology: "open", param: "N", label: "Number of stages", hint: "Same gain and speed in every stage.", ends: ["1", "10"], see: "The total gain climbs, the bandwidth shrinks and the power grows.", why: "Bandwidth is f<sub>stage</sub> × √(2<sup>1/N</sup> − 1)." },
    { id: "rl", topology: "open", param: "RS", label: "Stage load resistor", hint: "The resistors in every gain stage.", ends: ["Small", "Large"], see: "Taller steps with slower edges.", why: "Gain is g<sub>m</sub>R<sub>L</sub> and the pole is 1 ÷ (2π R<sub>L</sub>C), so their product stays fixed." }
  ];

  /* ---------- Read-outs ---------- */
  C.readouts = [
    { id: "zt", name: "Transimpedance", unit: "Ω", one: "Volts out per amp in, at low frequency." },
    { id: "bw", name: "Bandwidth", unit: "Hz", one: "Where the gain has fallen by 3 dB, to 71%." },
    { id: "noise", name: "Input-referred noise", unit: "A rms", one: "All output noise, divided by the transimpedance." },
    { id: "power", name: "Power", unit: "W", one: "Supply voltage times total current. An estimate." },
    { id: "peak", name: "Peaking", unit: "dB", one: "How far the response rises above its flat level. Zero is flat." },
    { id: "eye", name: "Eye", unit: "", one: "Many bits drawn on top of each other. A clear opening in the middle means they can be read." },
    { id: "pulse", name: "Pulse", unit: "", one: "One bit at the output. Look for height, rounding and ringing." }
  ];

  /* ---------- UI strings ---------- */
  C.ui = {
    tab: "Inside the TIA", openBlock: "Open it up", closeBlock: "Back to the TIA", openStage: "Open one stage", closeInner: "Back to the six stages",
    toLink: "Back to the link", fromLink: "Open the TIA", toSize: "See its true size",
    topology: "Which design", compareOpen: "Compare the two", compareClose: "Close the comparison", edge: "Usual winner", even: "Depends",
    tourStart: "Follow one bit", tourNext: "Next stop", tourBack: "Back", tourStop: "Leave the tour",
    play: "Run", pause: "Pause", reset: "Reset everything", target: "Example target", met: "Met", missed: "Not met", noise: "Show the noise",
    sections: { like: "Think of it as", system: "How it works", key: "The one formula", transistor: "How it is built", devices: "Every part in the schematic", op: "DC operating point in the schematic", dc: "DC operating point, stage by stage", role: "What it does here", bigger: "If you make it bigger", typical: "Typical numbers", watch: "What to watch", wrong: "What goes wrong, and the fix", qa: "Interview questions", deeper: "Harder follow-ups", say: "Say it in one line", tryIt: "Try it", see: "What you will see", why: "Why", colours: "Colour key", glossary: "Words used here", compare: "Shunt feedback or common gate?", views: "How this fits the other views", readouts: "Read-outs" },
    levelTag: { system: "System level", transistor: "Transistor level" },
    selectHint: "Select any block or wire to see what it is.", deviceHint: "Select any part of the schematic to see what it is for."
  };

  // Anonymous example target, plain SI units, for "met / not met" marks.
  C.target = { zt: 150e3, bw: 300e6, noise: 125e-9, power: 10e-3, vdd: 1, cin: 100e-15, swing: 0.4 };

  /* ---------- Glossary ---------- */
  C.glossary = [
    { id: "tia", term: "TIA", means: "Transimpedance amplifier: current in, voltage out." },
    { id: "zt", term: "Transimpedance", means: "Output voltage divided by input current. Its unit is the ohm." },
    { id: "gm", term: "g<sub>m</sub>", means: "Transconductance: how much a transistor's current changes per volt at its gate, in siemens." },
    { id: "ro", term: "r<sub>o</sub>", means: "A transistor's own output resistance. With g<sub>m</sub> it limits the gain of one stage." },
    { id: "pole", term: "Pole", means: "A frequency above which a circuit's response starts to fall, set by a resistance and a capacitance." },
    { id: "bandwidth", term: "Bandwidth", means: "The frequency where the gain has dropped by 3 dB, to 71% of its low-frequency value." },
    { id: "gbw", term: "Gain-bandwidth", means: "Gain times bandwidth of an amplifier. For a given technology and power it is roughly fixed." },
    { id: "q", term: "Q", means: "How strongly a two-pole system rings. 0.71 is the flattest response, higher overshoots." },
    { id: "loopgain", term: "Loop gain", means: "How much a signal is amplified going once round a feedback loop." },
    { id: "irn", term: "Input-referred noise", means: "The circuit's total noise, stated as if it were one current at the input." },
    { id: "density", term: "Noise density", means: "Noise in each hertz of bandwidth. The unit is amps per root hertz, because noise powers add." },
    { id: "thermal", term: "Thermal noise", means: "Noise from the random motion of charge in any resistance. As a current its density squared is 4kT ÷ R." },
    { id: "gamma", term: "γ (gamma)", means: "The noise factor of a transistor channel. 2/3 for long channels, about 1 or more for short ones." },
    { id: "bias", term: "Bias", means: "The steady voltages and currents that put a transistor at its working point." },
    { id: "headroom", term: "Headroom", means: "The supply voltage left for signal swing after every stacked device gets what it needs." },
    { id: "offset", term: "Offset", means: "A small DC error between two inputs that should be equal, caused by mismatch." },
    { id: "body", term: "Body effect", means: "The silicon under a transistor acts as a weak second gate. Its strength is g<sub>mb</sub>." },
    { id: "corner", term: "Corner", means: "A worst-case mix of process, supply and temperature that the design must survive." }
  ];

  /* ---------- Helpers ---------- */
  C.block = function (id) { return C.blocks[C.alias[id] || id] || null; };
  C.find = function (id) {
    for (const n of C.nets) if (n.id === id) return { kind: "net", block: null, item: n };
    for (const b of C.order.map(k => C.blocks[k])) {
      for (const d of b.devices) if (d.id === id) return { kind: "device", block: b, item: d };
      for (const g of b.groups) if (g.id === id) return { kind: "group", block: b, item: g };
      for (const n of b.nets) if (n.id === id) return { kind: "net", block: b, item: n };
    }
    return null;
  };
  // Text without the tags, for aria-labels, tooltips and length checks.
  C.plain = function (html) {
    return String(html).replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  };

  root.TIAContent = C;
  if (typeof module !== "undefined" && module.exports) module.exports = C;
})(typeof window !== "undefined" ? window : globalThis);
