/* scale/data.js : every size and every word used by the "How small is it" view.
   Lengths are in metres. All values are TYPICAL: real parts vary, and a range is given where it is wide.
   `size` is the value the picture is drawn at. The comment on each entry says what kind of number it is
   (a standard, a measured constant, common knowledge, or an order of magnitude from published designs). */
window.SCALE_DATA = (function () {
  const mm = 1e-3, um = 1e-6, nm = 1e-9;

  /* A typical modern FinFET process (roughly the 7 nm to 5 nm class). Published figures, rounded; they differ between
     foundries and nodes, and the page says so. The 3D transistor is drawn from exactly these numbers. */
  const process = {
    finPitch: 28 * nm,    // published fin pitch for this class is about 25 to 30 nm
    finWidth: 7 * nm,     // published fin width is about 5 to 8 nm
    finHeight: 50 * nm,   // fin height above the isolation oxide, about 42 to 55 nm
    gatePitch: 54 * nm,   // contacted gate pitch, about 48 to 57 nm
    gateLength: 18 * nm,  // physical gate length of the shortest device, about 16 to 20 nm
    gateHeight: 78 * nm,  // top of the metal gate above the isolation oxide: illustrative, not a published figure
    oxide: 1.6 * nm,      // physical thickness of the gate insulator stack; electrically equal to about 0.8 to 1 nm of SiO2
    lattice: 0.5431 * nm, // silicon lattice constant: measured physical constant
    bond: 0.2352 * nm,    // nearest-neighbour distance = lattice * sqrt(3) / 4: follows from the constant above
    // The wide NMOS drawn in the TIA. W per fin crossing = 2 * finHeight + finWidth = 107 nm.
    nFins: 4, nFingers: 24, nStrips: 6, pStrips: 9, stripPitch: 250 * nm
  };

  /* The three limit lines, in the order they are crossed on the way down. `at` is where the line is drawn. */
  const limits = [
    { id: 'eye', name: 'Naked eye', at: 60 * um, // physiology: about 1 arc minute at reading distance gives 0.05 to 0.1 mm
      range: 'about 0.05 to 0.1 mm', title: 'Limit crossed: the naked eye',
      text: 'Below about 0.05 to 0.1 mm, roughly the thickness of a hair, nothing can be made out without a microscope.' },
    { id: 'light', name: 'Light microscope', at: 200 * nm, // optics: Abbe limit, wavelength / (2 x numerical aperture), about 0.2 um for green light
      range: 'about 0.2 µm', title: 'Limit crossed: the light microscope',
      text: 'Light cannot show detail finer than about half its own wavelength, around 0.2 µm. From here down it takes a beam of electrons.' },
    { id: 'sem', name: 'Electron microscope', at: 2 * nm, // instrument class: scanning electron microscopes resolve roughly 1 to 2 nm in practice
      range: 'roughly 1 to 2 nm', title: 'Limit crossed: the scanning electron microscope',
      text: 'The ordinary (scanning) electron microscope runs out at roughly 1 to 2 nm. To see atoms, a slice thinner than 0.1 µm is cut out and electrons are shot through it. That is a transmission electron microscope, good to about 0.1 nm.' }
  ];
  /* What it takes to see something, by size. The first three end at the limits above. */
  const tools = [
    { id: 'eye', name: 'Your eyes', text: 'Big enough to see with your own eyes.' },
    { id: 'light', name: 'Light microscope', text: 'Too small for the eye. A light microscope shows it.' },
    { id: 'sem', name: 'Electron microscope', text: 'Too small for light itself. Only an electron microscope shows it.' },
    { id: 'tem', name: 'Electrons through a slice', text: 'Only an electron beam shot through a thin slice shows this.' }
  ];

  /* The objects, in the order the zoom meets them. label = the short name on the picture. */
  const objects = [
    { id: 'nail', label: 'Fingernail', name: 'Fingernail',
      size: 10 * mm, // common knowledge: adult fingernail width, 0.8 to 1.6 cm
      typical: 'about 1 cm across (0.8 to 1.6 cm)',
      text: ['The trip starts with something you can measure with a school ruler.',
        'Everything on the way down is drawn at its true size compared with this nail.'] },
    { id: 'crystal', label: 'Crystal', name: 'Quartz crystal',
      size: 3.2 * mm, depth: 2.5 * mm, // part standard: the common "3225" surface-mount crystal package is 3.2 x 2.5 mm
      typical: 'about 3.2 by 2.5 mm, a common size (others run from 1.6 mm to 11 mm long)',
      text: ['This small metal can holds a slice of quartz that rings at one exact frequency.',
        'It gives the PLL (the loop that makes the chip\'s clock) its steady reference beat.',
        'It sits on the circuit board, not on the chip, because a chip process has no way to make quartz.'] },
    { id: 'package', label: 'Chip package', name: 'Chip package',
      size: 12 * mm, // order of magnitude: ball-grid packages for link chips are commonly 1 to 2 cm; small ones 3 mm, large ones over 5 cm
      typical: 'typically 1 to 2 cm on a side (from 3 mm to over 5 cm)',
      text: ['The black square you see on a circuit board is only the case.',
        'The silicon inside is much smaller. The rest is plastic and a tiny circuit board that spreads the chip\'s connections out to the solder joints underneath.',
        'It is drawn here as glass so the silicon shows through.'] },
    { id: 'die', see: 'Big enough to see with your own eyes, once the package is opened.', label: 'Silicon die', name: 'Silicon die',
      size: 5 * mm, // order of magnitude: dies run from about 1 mm to 25 mm on a side; 5 mm is a modest link chip
      typical: 'about 5 mm on a side here (1 to 25 mm in real products)',
      text: ['This is the chip itself, called the die: one sliver of silicon, thinner than a millimetre.',
        'A link chip holds many transmitters and receivers.',
        'One PLL and one TIA (the receiver\'s first amplifier) are two small patches on it.'] },
    { id: 'salt', label: 'Salt grain', name: 'Grain of salt',
      size: 0.3 * mm, // common knowledge: table salt crystals are about 0.1 to 0.5 mm cubes
      typical: 'about 0.3 mm (0.1 to 0.5 mm)',
      text: ['A grain of table salt, set on the die for scale.',
        'It is about as big as the whole PLL beside it.'] },
    { id: 'pll', see: 'On a bare die you could see it with your own eyes, as a speck.', label: 'PLL', name: 'The whole PLL',
      size: 0.3 * mm, depth: 0.22 * mm, // order of magnitude from published LC-oscillator PLLs: about 0.02 to 0.15 square mm
      typical: 'roughly 0.1 to 0.4 mm on a side when it uses an inductor',
      text: ['The whole clock loop fits in this patch, the size of a salt grain.',
        'Nearly all of the area is the oscillator\'s inductor and the loop filter\'s capacitors.',
        'The phase detector, charge pump and divider, where almost all the transistors are, fit in one corner.'] },
    { id: 'inductor', see: 'Just big enough to see with your own eyes, as a dot on a bare die.', label: 'Inductor', name: 'Spiral inductor',
      size: 0.12 * mm, // order of magnitude: an inductor of a few hundred picohenries for an oscillator near 16 GHz is about 0.1 to 0.2 mm across
      typical: 'roughly 0.1 to 0.2 mm across for a clock near 16 GHz',
      text: ['A flat coil in the thick top metal: the L of the LC oscillator.',
        'It is the biggest single part of the PLL, and it does not shrink when transistors shrink, because its size is set by the frequency it must ring at.',
        'On a bare die it is the one part of the PLL circuit you could still spot by eye, as a dot.'] },
    { id: 'hair', see: 'Just visible to your own eyes.', label: 'Human hair', name: 'Human hair',
      size: 70 * um, // common knowledge: scalp hair is about 20 to 180 um thick, 70 um is a usual middle value
      typical: 'about 70 µm thick (20 to 180 µm). A micrometre (µm) is a thousandth of a millimetre.',
      text: ['A hair laid across the die for scale.',
        'Its thickness is about the finest detail an eye can make out.',
        'Zoom on and it stops being a strand and becomes a wall beside you.'] },
    { id: 'tia', label: 'TIA', name: 'The TIA',
      size: 40 * um, depth: 30 * um, // order of magnitude: the amplifier core of a FinFET receiver front end is tens of um on a side
      typical: 'tens of µm on a side for the amplifier itself (drawn 40 by 30 µm)',
      text: ['The receiver\'s first amplifier is about half a hair wide, so it is already invisible to the eye.',
        'Most of this patch is wiring, a feedback resistor and capacitors.',
        'The two transistors that do the amplifying, one NMOS and one PMOS, are the two bright specks.'] },
    { id: 'rbc', label: 'Blood cell', name: 'Red blood cell',
      size: 7.5 * um, // biology: human red blood cells are 6 to 8 um across and about 2 um thick
      typical: '7 to 8 µm across, about 2 µm thick',
      text: ['A red blood cell, for scale: the classic thing you need a light microscope to see.',
        'Either of the TIA\'s transistors, with all its fingers, would hide behind it.'] },
    { id: 'transistor', label: 'NMOS', name: 'One wide transistor',
      size: 1.42 * um, // computed from the process numbers above: 6 strips at 250 nm pitch by 24 gates at 54 nm pitch
      typical: 'roughly 1 to 10 µm on a side (this one is drawn 1.4 µm)',
      text: ['Each patch is one transistor symbol on a schematic: the NMOS below, the PMOS above.',
        'To carry enough current it is built as many narrow strips side by side, wired together to act as one wide transistor.',
        'So a TIA\'s NMOS and PMOS are about 40 times too small for the eye. A light microscope shows each as a dot with no detail inside.'] },
    { id: 'light', see: 'This is light itself: the thing a light microscope sees with.', label: 'Light wave', name: 'A wave of visible light',
      size: 0.55 * um, // physics: visible light spans 0.38 to 0.75 um; 0.55 um is green
      typical: '0.4 to 0.7 µm from crest to crest (green is about 0.55 µm)',
      text: ['One wave of green light, drawn at its true length.',
        'A light microscope cannot separate things closer together than about half a wave, 0.2 µm.',
        'The stripes under it are ten times finer than the wave is long, so light washes over them without showing them.'] },
    { id: 'finger', label: 'Gate finger', name: 'Gate fingers and fins',
      size: 18 * nm, // = process.gateLength
      typical: 'gate about 20 nm long, repeated every 50 to 60 nm. A nanometre (nm) is a millionth of a millimetre.',
      text: ['The view tilts, because a modern transistor is not flat.',
        'The ridges are fins of silicon. The glass walls crossing them are gate fingers. Every crossing is one small transistor.',
        'Electrons, the gold dots, run along a fin from source to drain, and only while the gate is switched on.'] },
    { id: 'fin', label: 'Fin', name: 'One fin, cut through the gate',
      size: 7 * nm, // = process.finWidth
      typical: 'about 7 nm wide (5 to 8 nm) and about 50 nm tall',
      text: ['A slice straight through one gate, the way a fab looks at its own work.',
        'Each fin is a blade of silicon standing on edge, a few dozen atoms wide, and the gate wraps it on three sides.',
        'The current runs in a thin skin on those three faces, shown in gold. Gripping the fin from three sides is what lets such a short gate shut the current off.'] },
    { id: 'oxide', label: 'Gate oxide', name: 'Gate oxide',
      size: 1.6 * nm, // = process.oxide
      typical: '1 to 2 nm thick (it acts like about 1 nm of ordinary glass)',
      text: ['The bright line between gate and fin is an insulator only a few atoms thick.',
        'The gate never touches the silicon. It pulls charge to the fin\'s surface through this layer, the way one plate of a capacitor pulls on the other.',
        'Thinner means a stronger grip, but plain glass this thin leaks, so a hafnium oxide is used: it can be thicker for the same grip.'] },
    { id: 'atoms', label: 'Silicon atoms', name: 'Silicon atoms',
      size: 0.2352 * nm, // = process.bond
      typical: '0.235 nm between neighbours. The crystal\'s repeating cube is 0.543 nm.',
      text: ['Each dot is a silicon atom, in a perfectly regular crystal.',
        'The fin is only a few dozen of these wide. The gate oxide beside it has no such order.',
        'This is the bottom: a transistor is a countable number of atoms.'] }
  ];

  const text = {
    title: 'How small is it',
    answer: 'No. You cannot see a transistor with your eye. A light microscope shows even a TIA\'s wide NMOS and PMOS only as specks: seeing their gates and fins takes an electron microscope.',
    answer2: 'Of a whole PLL, only the chip and, just barely, the oscillator\'s inductor are big enough to see unaided.',
    how: 'Drag, pinch, scroll or use the slider to zoom. Everything is drawn at its true relative size.',
    howNarrow: 'Drag sideways, pinch or use the slider to zoom. Everything is drawn at its true relative size.',
    note: 'Every size here is a typical value, not taken from any one product. The fin and gate numbers are for a typical modern FinFET process and differ between foundries. Shapes are simplified, and the electrons are slowed down enormously.',
    finfet: {
      title: 'What a transistor physically is',
      parts: [
        ['Fin', 'a blade of silicon standing on edge.'],
        ['Gate', 'a strip of metal that crosses over the fin.'],
        ['Source and drain', 'the two ends of the fin, either side of the gate.'],
        ['Channel', 'the part of the fin hidden under the gate. Gate on: charge gathers on the fin\'s surface there and joins source to drain. Gate off: no path, no current.']
      ],
      nmos: 'NMOS: source and drain are n-type silicon (extra electrons). The moving charges are electrons. It conducts when its gate voltage is high.',
      pmos: 'PMOS: source and drain are p-type (missing electrons, called holes). The moving charges are holes. It conducts when its gate voltage is low.',
      wider: 'Why the PMOS is usually drawn wider: holes move more slowly than electrons, so a PMOS needs more width to carry the same current. In textbook flat transistors that is 2 to 3 times wider. In FinFET processes the two are nearly matched, because the fin\'s side walls and built-in strain favour holes, so the ratio is close to 1.',
      gateOn: 'Switch the gate off', gateOff: 'Switch the gate on'
    },
    wl: {
      title: 'What W and L mean on a schematic',
      items: [
        'L, the length, is how far the current travels under the gate, from source to drain. It is the width of one gate strip: about 20 nm at the smallest. Analog designers often draw L longer, trading speed for gain.',
        'W, the width, is how wide the path is, across the current. On a fin the current uses both side walls and the top, so one crossing counts as about 2 × 50 + 7 = 107 nm of W.',
        'You cannot pick any W. You pick whole numbers: fins × fingers × strips. The NMOS drawn here is 4 × 24 × 6 = 576 crossings, about 60 µm of W, in a patch 1.4 µm across.',
        'So one transistor symbol in the charge pump or the TIA is this whole patch, and W/L = 60 µm / 20 nm is that count of crossings, not one big device.'
      ]
    },
    ladder: 'All the sizes, top to bottom'
  };

  return { process, limits, tools, objects, text };
})();
