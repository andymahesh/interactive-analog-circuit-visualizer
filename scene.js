/* The link in 3D, built on fx/kit.js. Two dark glass chips joined by a looping fiber. Every object is built in its
   chip's own coordinates (sender x < 0, receiver x > 0). Position along the path is a delay in bits, so shapes really travel. */
const Scene3D = (() => {
  const X0 = -15.5, UB = 1.25, GA = [8.9, -5.2], GB = [-9.3, 5];
  let st = null, P, LAG = 0, FL = 1, fv = 1, fiber, gA, gB, cur = 0, shade, T0 = 0;
  const parts = {}, delay = x => (x - X0) / UB + (x > 0 ? LAG : 0), off = x => x < 0 ? GA : GB, sOf = x => x + (x > 0 ? LAG * UB : 0);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function init(canvas) {
    if (typeof FX === 'undefined' || !FX.ok) return false;
    st = FX.stage(canvas, { id: 'link', atmosphere: { floorY: -1.1, radius: 24 }, bloom: { strength: 0.7, radius: 0.45, threshold: 0.5 }, minDist: 5, maxDist: 80 });
    if (!st) return false;
    const PAL = FX.PAL, C = { sig: PAL.vco, light: PAL.light, clock: PAL.ref, bad: PAL.bad };
    let glass, clear, metal, pad, dark, slab;
    const mats = () => { glass = FX.mat.glass({ clear: 0.72 }), clear = FX.mat.glass({ clear: 0.9, rimStrength: 0.4 }), metal = FX.mat.metal({ color: 0x5d7078, env: 0.7 }), pad = FX.mat.metal({ color: 0x4a6a76, env: 0.45 }), dark = FX.mat.dark(), slab = FX.mat.dark({ color: 0x07202a, roughness: 0.65, env: 0.45 }); }; mats();      // one set per chip, so each chip can fade on its own
    gA = new THREE.Group(); gB = new THREE.Group(); gA.position.set(GA[0], 0, GA[1]); gB.position.set(GB[0], 0, GB[1]); st.scene.add(gA, gB);
    const put = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); P.add(o); return o; };
    const box = (w, h, d, m, x, y, z) => put(new THREE.BoxGeometry(w, h, d), m, x, y, z);
    const cyl = (r, h, m, x, y, z, along) => { const o = put(new THREE.CylinderGeometry(r, r, h, 40), m, x, y, z); if (along) o.rotation.z = Math.PI / 2; return o; };
    const add = o => { P.add(o.object || o); return o; };
    const lines = (seg, color, level, width) => add(FX.lines(seg, { color, level, width: width || 0.03, minPx: 1 }));
    const edges = (w, h, d, x, y, z, level) => { const e = FX.boxEdges(w, h, d); e.object.position.set(x, y, z); e.set(level); return add(e); };
    const circle = (r, y, n) => { const s = []; for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1) / n * 6.28319; s.push(r * Math.cos(a), y, r * Math.sin(a), r * Math.cos(b), y, r * Math.sin(b)); } return s; };
    const trace = pts => add(FX.wire(pts.map(p => [p[0], 0.03, p[1]]), { width: 0.05, minPx: 1.2, off: PAL.wire }));

    /* A signal as a bright line whose height is the value, with a soft curtain of light under it. along = 'x' or 'z'. */
    const curtain = c => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) }, uFade: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float k; varying float vK; void main() { vK = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; uniform float uFade; varying float vK; void main() { gl_FragColor = vec4(c, uFade * (0.05 + 0.34 * vK * vK)); }' });
    function wave(from, to, at, along, color, width) {
      const w = FX.wire([along === 'x' ? [from, 0, at] : [at, 0.09, from], along === 'x' ? [to, 0, at] : [at, 0.09, to]], { color, step: 0.045, width: width || 0.05, minPx: 2, core: 0.35, level: 1 });
      const flat = along === 'z', n = w.n, y = new Float32Array(n), A = w.mesh.geometry.attributes.position, B = w.mesh.geometry.attributes.other, F = new Float32Array(n * 6), K = new Float32Array(n * 2), I = [], sg = Math.sign(to - from);
      for (let i = 0; i < n; i++) { for (let j = 0; j < 2; j++) { F[i * 6 + j * 3] = w.P[i * 3]; F[i * 6 + j * 3 + 2] = w.P[i * 3 + 2]; } F[i * 6 + 1] = flat ? 0.08 : 0.05; if (flat) { F[i * 6 + 4] = 0.08; F[i * 6] = at - 0.25; } K[i * 2 + 1] = 1; if (i) I.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.setAttribute('k', new THREE.BufferAttribute(K, 1)); g.setIndex(I);
      const m = new THREE.Mesh(g, curtain(color)); m.frustumCulled = w.mesh.frustumCulled = false; m.renderOrder = 1; P.add(m, w.object);
      return { set(h) {
        for (let i = 0; i < n; i++) { const v = h(from + sg * w.S[i]); if (flat) F[i * 6 + 3] = y[i] = at - 0.25 + v; else F[i * 6 + 4] = y[i] = 0.12 + Math.max(0.02, v); }
        for (let i = 0, q = flat ? -1 : 0; i < n - 1; i++, q += 12) { const a = y[i], b = y[i + 1]; A.array[q + 1] = A.array[q + 4] = B.array[q + 7] = B.array[q + 10] = a; A.array[q + 7] = A.array[q + 10] = B.array[q + 1] = B.array[q + 4] = b; }
        A.needsUpdate = B.needsUpdate = g.attributes.position.needsUpdate = true;
      } };
    }
    // Light: a thin filament that blooms. f gets the distance from the start.
    const beam = (path, width) => add(FX.wire(path, { color: C.light, off: 0x2b0b0c, width, minPx: 2.5, core: 0.55, step: 0.1 }));

    /* sprites: a small numeral, and a rounded sign that can turn yellow */
    const tex = f => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; const t = new THREE.CanvasTexture(c), d = () => { x.clearRect(0, 0, 128, 128); f(x); t.needsUpdate = true; }; d(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(d); return t; };
    const num = (ch, col, px) => x => { x.fillStyle = col; x.font = `800 ${px}px Overpass, "Segoe UI", sans-serif`; x.fillText(ch, 64, 70); };
    const rr = (x, a, r) => { const b = 128 - a; x.beginPath(); x.moveTo(a + r, a); x.arcTo(b, a, b, b, r); x.arcTo(b, b, a, b, r); x.arcTo(a, b, a, a, r); x.arcTo(a, a, b, a, r); x.closePath(); };
    const sign = (ch, fill, line, ink) => tex(x => { rr(x, 8, 26); x.fillStyle = fill; x.fill(); x.lineWidth = 6; x.strokeStyle = line; x.stroke(); num(ch, ink, 84)(x); });
    const spr = (map, o) => new THREE.SpriteMaterial(Object.assign({ map, transparent: true, depthWrite: false }, o));
    const sprite = (m, k) => { const s = new THREE.Sprite(m); s.scale.set(k, k, 1); s.renderOrder = 4; P.add(s); return s; };

    /* A desk clock on a glass case: glowing rim, twelve ticks and a hand with a fading trail. One turn is one bit. */
    function clock(x, z) {
      const g = new THREE.Group(), keep = P; g.position.set(x, 0, z); P.add(g); P = g;
      box(2, 0.62, 1.8, clear, 0, 0.33, 0); edges(2, 0.62, 1.8, 0, 0.02, 0, 0.6);
      const loop = add(FX.wire([[-0.72, 0.2, -0.55], [0.72, 0.2, -0.55], [0.72, 0.2, 0.6], [-0.72, 0.2, 0.6]], { color: C.clock, width: 0.045, closed: true, round: 0.25 }));   // the feedback loop inside
      cyl(0.09, 0.75, metal, 0, 0.75, -0.32);
      const dial = new THREE.Group(); dial.position.set(0, 1.3, 0); dial.rotation.x = 0.86; g.add(dial); P = dial;
      cyl(0.94, 0.09, dark, 0, -0.05, 0); const rim = put(new THREE.TorusGeometry(0.93, 0.05, 12, 72), metal, 0, 0, 0); rim.rotation.x = Math.PI / 2;
      lines(circle(0.82, 0.02, 72), C.clock, 0.8, 0.045);
      const tk = []; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r = i % 3 ? 0.68 : 0.58; tk.push(r * Math.cos(a), 0.02, r * Math.sin(a), 0.75 * Math.cos(a), 0.02, 0.75 * Math.sin(a)); } lines(tk, C.clock, 0.55, 0.04);
      const hand = new THREE.Group(); hand.position.y = 0.05; dial.add(hand); P = hand;
      lines([0, 0, 0, 0.62, 0, 0], 0xffffff, 1, 0.09); cyl(0.09, 0.08, FX.mat.glow(C.clock), 0, 0, 0);
      const arc = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * 2.2; arc.push([0.46 * Math.cos(a), 0, 0.46 * Math.sin(a)]); }          // trail behind the hand
      const tail = add(FX.wire(arc, { color: C.clock, off: 0x0a2733, width: 0.1, step: 0.05 })); tail.paint(s => 0.55 * Math.pow(1 - s / tail.length, 2));
      P = keep; return { hand, loop };
    }
    function chip(x0, x1, zc) {
      const w = x1 - x0, xm = (x0 + x1) / 2, b = box(w, 0.4, 7.6, slab, xm, -0.2, zc), seg = [], N = Math.floor((w - 1) / 0.8) + 1;
      edges(w, 0.4, 7.6, xm, -0.4, zc, 0.5);
      const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.04, 0.34), pad, N * 2), m = new THREE.Matrix4(); P.add(pads);
      const r = i => { const v = Math.sin(i * 91.7 + x0) * 4375.5; return v - Math.floor(v); };
      for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {                       // pads along both edges, each with a hair-thin trace going in
        const d = k ? 1 : -1, x = x0 + 0.5 + i * 0.8, z = zc + d * 3.5; pads.setMatrixAt(i * 2 + k, m.makeTranslation(x, 0.02, z));
        const l = 0.25 + 0.5 * r(i * 2 + k), j = (r(i * 3 + k) - 0.5) * 0.7, z1 = z - d * (0.2 + l), z2 = z1 - d * Math.abs(j); seg.push(x, 0.015, z - d * 0.17, x, 0.015, z1, x, 0.015, z1, x + j, 0.015, z2, x + j, 0.015, z2, x + j, 0.015, z2 - d * 0.18);
      }
      lines(seg, PAL.inkDim, 0.8, 0.02); return b;
    }
    const tri = new THREE.Shape(); tri.moveTo(-0.8, -1); tri.lineTo(0.9, 0); tri.lineTo(-0.8, 1); tri.closePath();
    function prism(x, z, sx, sz, h) {                                                // amplifier: the triangle symbol as a block of glass
      const o = put(new THREE.ExtrudeGeometry(tri, { depth: h, bevelEnabled: false }), glass, x, 0.02, z); o.rotation.x = -Math.PI / 2; o.scale.set(sx, sz, 1);
      const c = [[x - 0.8 * sx, z + sz], [x + 0.9 * sx, z], [x - 0.8 * sx, z - sz]], s = [], t = [];
      for (let i = 0; i < 3; i++) { const a = c[i], b = c[(i + 1) % 3]; t.push(a[0], h + 0.02, a[1], b[0], h + 0.02, b[1]); s.push(a[0], 0.03, a[1], b[0], 0.03, b[1], a[0], 0.03, a[1], a[0], h, a[1]); }
      lines(s, PAL.edge, 0.7, 0.025); return lines(t, C.sig, 0.75, 0.035);
    }

    function mux(x, z, flip) {                                                       // serializer / deserializer: the multiplexer trapezoid; wide side = many slow wires
      const a = flip ? 0.32 : 0.8, b = flip ? 0.8 : 0.32, h = 0.62, w = 0.3, sh = new THREE.Shape(); sh.moveTo(-w, -a); sh.lineTo(w, -b); sh.lineTo(w, b); sh.lineTo(-w, a); sh.closePath();
      const o = put(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }), glass, x, 0.02, z); o.rotation.x = -Math.PI / 2;
      const c = [[x - w, z - a], [x + w, z - b], [x + w, z + b], [x - w, z + a]], s = [], t = [];
      for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; t.push(p[0], h + 0.02, p[1], q[0], h + 0.02, q[1]); s.push(p[0], 0.03, p[1], q[0], 0.03, q[1], p[0], 0.03, p[1], p[0], h, p[1]); }
      lines(s, PAL.edge, 0.7, 0.025); const xs = flip ? [x + w, x + w + 0.5] : [x - w - 0.5, x - w];
      for (const dz of [-0.6, -0.2, 0.2, 0.6]) trace([[xs[0], z + dz], [xs[1], z + dz]]).setLevel(0.45);
      return lines(t, C.sig, 0.75, 0.035);
    }

    // ---- sending chip
    P = gA; parts.chipA = chip(-15.5, -2.3, -1);
    const can = cyl(0.24, 0.85, metal, -12.7, 0.3, -3.4, true); can.scale.z = 1.3; box(1.1, 0.08, 0.8, dark, -12.7, 0.05, -3.4);
    trace([[-12.2, -3.4], [-11.5, -3.4]]).setLevel(0.6);
    parts.pll = clock(-10.5, -3.4); trace([[-10.5, -2.5], [-10.5, -0.7]]);
    parts.pllLine = wave(-2.45, -0.7, -10.5, 'z', C.clock, 0.06);
    trace([[-14.3, 0], [-11, 0]]); parts.ser = mux(-14.6, 0, false); trace([[-10.5, -1.3], [-14.6, -1.3], [-14.6, -0.6]]).setLevel(0.5); parts.drv = prism(-10.45, 0, 0.8, 0.62, 0.72); trace([[-9.7, 0.1], [-7.1, 0.1]]);
    parts.tx = wave(-9.7, -7.2, 0.1, 'x', C.sig);
    box(1.9, 0.12, 1, dark, -10.85, 0.08, 2.05); cyl(0.34, 1.3, clear, -10.85, 0.55, 2.05, true); cyl(0.13, 1.1, FX.mat.glow(C.light, 0.75), -10.85, 0.55, 2.05, true);
    for (const x of [-11.5, -11.15, -10.8, -10.45]) cyl(0.43, 0.07, metal, x, 0.55, 2.05, true); cyl(0.3, 0.12, metal, -10.15, 0.55, 2.05, true);
    box(7.4, 0.14, 0.4, clear, -6.05, 0.1, 2.05); edges(7.4, 0.14, 0.4, -6.05, 0.03, 2.05, 0.35); box(0.5, 0.62, 0.7, metal, -2.55, 0.35, 2.05);
    parts.before = beam([[-10.1, 0.4, 2.05], [-6, 0.4, 2.05]], 0.15); parts.before.setLevel(1);
    parts.bus = beam([[-6, 0.4, 2.05], [-2.3, 0.4, 2.05]], 0.15);
    const rp = []; for (let i = 0; i <= 90; i++) { const a = Math.PI / 2 + i / 90 * 6.28319; rp.push([-6 + 1.05 * Math.cos(a), 0.4, 0.75 + 1.05 * Math.sin(a)]); }
    parts.ring = beam(rp, 0.17); parts.spin = FX.pulses(parts.ring, { count: 14, size: 0.2, fade: 0.01 });
    const tube = put(new THREE.TorusGeometry(1.05, 0.2, 14, 72), clear, -6, 0.4, 0.75); tube.rotation.x = Math.PI / 2; st.pick.add('ring', tube);
    parts.plate = cyl(0.7, 0.06, dark, -6, 0.06, 0.75); st.pick.add('heat', parts.plate);
    const co = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * 6.28319 * 2.6, r = 0.14 + 0.44 * i / 80; co.push([-6 + r * Math.cos(a), 0.13, 0.75 + r * Math.sin(a)]); }
    parts.heat = add(FX.wire(co, { color: 0xff8a3c, off: 0x3a3230, width: 0.07 }));

    // ---- fiber between the chips (world coordinates)
    mats(); P = st.scene;
    fiber = new THREE.CatmullRomCurve3([[6.6, 0.4, -3.15], [8.3, 0.4, -3.15], [10, 0.42, -2.3], [10.5, 0.45, -0.9], [9.4, 0.4, -0.1], [4, 0.3, 0], [-4, 0.3, 0], [-9.6, 0.4, 0.1], [-11, 0.5, 1.3], [-11.3, 0.6, 3.3], [-10.3, 0.75, 4.7], [-8.6, 0.8, 5], [-7.1, 0.8, 5]].map(a => V(...a)));
    FL = fiber.getLength(); LAG = (FL - 4.5) / UB;
    parts.fiber = beam(fiber, 0.16); parts.fly = FX.pulses(parts.fiber, { spacing: UB / 4, size: 0.2, minPx: 2 });
    put(new THREE.TubeGeometry(fiber, 160, 0.21, 10, false), clear, 0, 0, 0);
    const fg = new THREE.TubeGeometry(fiber, 60, 0.45, 6, false), ft = put(fg, new THREE.MeshBasicMaterial({ visible: false }), 0, 0, 0);
    fg.boundingBox = new THREE.Box3(V(-3, 0, -0.35), V(3, 0.65, 0.35)); st.pick.add('fiber', ft); fg.computeBoundingBox();      // outline a stretch of it, not the whole loop
    // the numerals that let you follow a bit
    const nm = [tex(num('0', '#a9c3c6', 74)), tex(num('1', '#f4f1e4', 74))];
    parts.dm = nm.map(t => spr(t, { opacity: 0.85 })); parts.dig = Array.from({ length: 40 }, () => sprite(parts.dm[0], 0.7));

    // ---- receiving chip
    mats(); P = gB; parts.chipB = chip(1, 17.6, 1);
    box(0.5, 0.75, 0.7, metal, 1.35, 0.45, 0); parts.gap = beam([[1.6, 0.8, 0], [2.5, 0.8, 0]], 0.16);
    box(0.7, 0.12, 1.6, dark, 2.75, 0.08, 0); const bz = put(new THREE.TorusGeometry(0.66, 0.07, 12, 56), metal, 2.68, 0.85, 0); bz.rotation.y = Math.PI / 2; cyl(0.62, 0.16, clear, 2.72, 0.85, 0, true);
    parts.face = FX.mat.glow(C.light); cyl(0.5, 0.04, parts.face, 2.6, 0.85, 0, true); parts.pd = lines(circle(0.55, 0, 56), C.light, 1, 0.05); parts.pd.object.position.set(2.56, 0.85, 0); parts.pd.object.rotation.z = Math.PI / 2;
    trace([[2.85, 0], [5.2, 0]]); parts.cur = wave(2.95, 5.15, 0, 'x', C.sig, 0.055);
    parts.amp = prism(6, 0, 1, 1, 0.95);
    parts.loopR = add(FX.wire([[5.25, 1, 0], [5.25, 2, 0], [5.42, 2, 0]], { color: C.sig, width: 0.032 })); parts.loopR2 = add(FX.wire([[6.58, 2, 0], [6.75, 2, 0], [6.75, 1, 0]], { color: C.sig, width: 0.032 }));
    parts.res = new THREE.Group(); parts.res.position.set(6, 2, 0); gB.add(parts.res); P = parts.res;
    cyl(0.24, 1, clear, 0, 0, 0, true); for (const x of [-0.52, 0.52]) cyl(0.26, 0.09, metal, x, 0, 0, true);
    const zz = []; for (let i = 0; i < 8; i++) { const y = k => k === 0 || k === 8 ? 0 : k % 2 ? 0.17 : -0.17; zz.push(-0.48 + i * 0.12, y(i), 0, -0.36 + i * 0.12, y(i + 1), 0); } parts.zig = lines(zz, C.sig, 1, 0.035); P = gB;
    trace([[6.9, 0], [8.8, 0]]); parts.v = wave(6.95, 8.75, 0, 'x', C.sig);
    box(1.6, 0.35, 1.5, glass, 9.6, 0.2, 0); edges(1.6, 0.35, 1.5, 9.6, 0.02, 0, 0.7);
    parts.bars = [0, 1, 2, 3].map(i => { const m = FX.meter({ height: 2, radius: 0.15, color: i === 3 ? C.clock : C.sig }); m.object.position.set(9.6 + (i - 1.5) * 0.4, 0.38, 0); return add(m); });
    trace([[10.4, 0], [13, 0]]); parts.y = wave(10.45, 13.15, 0, 'x', C.sig);
    parts.line = new THREE.Group(); gB.add(parts.line); P = parts.line;
    const pl = put(new THREE.PlaneGeometry(2.75, 0.9), new THREE.MeshBasicMaterial({ color: C.clock, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }), 11.8, 0, 0); pl.rotation.x = Math.PI / 2; lines([10.42, 0, 0.45, 13.17, 0, 0.45, 10.42, 0, -0.45, 13.17, 0, -0.45], C.clock, 0.8, 0.035); P = gB; st.pick.add('line', parts.line);
    for (const z of [1.05, -1.05]) { box(0.3, 2.75, 0.2, clear, 13.2, 1.4, z); edges(0.3, 2.75, 0.2, 13.2, 0.03, z, 0.6); }
    box(0.36, 0.2, 2.4, metal, 13.2, 2.88, 0); parts.frame = lines([13.2, 0.05, 0.93, 13.2, 2.76, 0.93, 13.2, 2.76, 0.93, 13.2, 2.76, -0.93, 13.2, 2.76, -0.93, 13.2, 0.05, -0.93], C.clock, 0.5, 0.045);
    parts.ball = put(new THREE.SphereGeometry(0.15, 20, 14), FX.mat.glow(C.clock), 13.2, 1, 0);
    const sm = { 0: sign('0', '#08222c', '#5f97a2', '#cfe3e6'), 1: sign('1', '#2b3638', '#f4f1e4', '#f4f1e4'), b0: sign('0', '#d9a900', '#ffcb1f', '#1a1200'), b1: sign('1', '#d9a900', '#ffcb1f', '#1a1200') };
    parts.sm = {}; for (const k in sm) parts.sm[k] = spr(sm[k]);
    parts.sign = sprite(parts.sm[0], 1.1); parts.sign.position.set(13.2, 3.7, 0);
    parts.cdr = clock(13.2, 3.4); trace([[13.2, 2.5], [13.2, 1.1]]); trace([[13.4, 0], [16.3, 0]]); parts.des = mux(16.6, 0, true); trace([[13.2, 1.6], [16.6, 1.6], [16.6, 0.6]]).setLevel(0.5);
    parts.cdrLine = wave(2.45, 1.2, 13.2, 'z', C.clock, 0.06);
    parts.pegs = new THREE.Group(); gB.add(parts.pegs); P = parts.pegs;
    const hit = new THREE.BoxGeometry(0.28, 2.4, 0.15);
    parts.peg = Array.from({ length: 5 }, () => { const l = lines([0, 0.08, 0.55, 0, 2.5, 0.55], C.clock, 0.85, 0.05), h = new THREE.Mesh(hit, new THREE.MeshBasicMaterial({ visible: false })); h.position.set(0, 1.3, 0.55); l.object.add(h); return l; }); st.pick.add('pegs', parts.pegs);
    // bits as small glass cubes with their value inside
    const cg = new THREE.BoxGeometry(0.66, 0.66, 0.66), cube = () => { const g = new THREE.Group(), keep = P; P.add(g); P = g; put(cg, clear, 0, 0.42, 0); const e = edges(0.66, 0.66, 0.66, 0, 0.09, 0, 0.6), s = sprite(parts.sm[0], 0.52); s.position.y = 0.42; P = keep; return { g, e, s }; };
    P = gB; parts.out = Array.from({ length: 6 }, cube); P = gA; mats(); parts.in = Array.from({ length: 6 }, cube);
    // the bit you ride with: a bright marker on a stalk
    P = st.scene; parts.rider = new THREE.Group(); st.scene.add(parts.rider); P = parts.rider; parts.rs = sprite(parts.sm[1], 0.8); parts.rs.position.y = 0.45; parts.stalk = lines([0, 0, 0, 0, -1, 0], C.sig, 0.8, 0.04);

    PARTS.forEach(q => { if (!q.box || q.real) return; const b = q.box; st.pick.box(q.id, b[0] < 0 ? gA : gB, b.slice(0, 3), b.slice(3)); });

    st.scene.updateMatrixWorld(); parts.fa = fader(gA); parts.fb = fader(gB);
    // Everything outside the subject sinks into the dark: one screen-wide shade with a soft oval hole around the block in view.
    shade = { c: { value: new THREE.Vector2() }, r: { value: new THREE.Vector2(1, 1) }, k: { value: 0 }, col: { value: new THREE.Color(PAL.bg) } };
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: shade, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = vec4(q, 0.0, 1.0); }',
      fragmentShader: 'uniform vec2 c, r; uniform vec3 col; uniform float k; varying vec2 q; void main() { gl_FragColor = vec4(col, k * smoothstep(0.85, 1.75, length((q - c) / r))); }' }));
    sh.frustumCulled = false; sh.renderOrder = 5; st.scene.add(sh);
    return true;
  }

  // Fades a whole chip: every material in it gets its own strength times v. Cubes go once the chip is mostly gone.
  function fader(g) {
    const all = new Set(), L = []; g.traverse(o => { if (o.material && o.material.visible && !o.isSprite) all.add(o.material); });
    all.forEach(m => { const u = m.uniforms && m.uniforms.uFade, rim = m.userData.fxRim; if (u) { const b = u.value; L.push(v => { u.value = b * v; }); } else if (!m.uniforms) { const b = m.opacity, t = m.transparent, k = rim && rim.k.value; L.push(v => { m.opacity = b * v; if (!t) m.transparent = v < 0.99; if (rim) rim.k.value = k * v; }); } });
    const f = { v: 1, set(v) { if (Math.abs(v - f.v) < 0.002) return; f.v = v; L.forEach(h => h(v)); } }; return f;
  }
  const hy = s => Math.max(0.05, 1 + 0.75 * s), hv = (v, res) => Math.max(0.04, Math.min(1.9, 0.8 * res ** 0.35) * (1 + 0.8 * v) * 0.75);
  function where(s) {
    const tc = (s - X0) / UB, a = delay(-2.3);
    if (tc <= a) return { x: s + GA[0], y: 0, z: GA[1] + (s > -6.6 ? 2.05 : 0.1) };
    if (tc < a + FL / UB) { const q = fiber.getPointAt((tc - a) * UB / FL); return { x: q.x, y: q.y, z: q.z, fiber: true }; }
    return { x: s - LAG * UB + GB[0], y: 0, z: GB[1] };
  }

  const pv = typeof THREE === 'undefined' ? null : V(0, 0, 0), pp = {};
  function clearOfLabels(x, y, z) {                                                  // numerals give way to labels
    st.project(pv.set(x, y, z), pp); const L = st.labels; if (!L) return true;
    for (let i = 0; i < L.items.length; i++) { const q = L.items[i]; if (q.vis && pp.x > q.l - 11 && pp.x < q.l + q.w + 11 && pp.y > q.t - 11 && pp.y < q.t + q.h + 11) return false; }
    return true;
  }
  function draw(T, p, s, phase, ride) {
    const q = u => u - Math.floor(u), jit = u => Link.edge(Math.round(u), p) - Math.round(u), lp = x => Link.power(T - delay(x), p), dt = Math.max(0, st.time - T0); T0 = st.time;
    // clocks
    parts.pllLine.set(z => { const u = T - delay(-10.5) + (-0.7 - z) / UB; return q(u - jit(u)) < 0.5 ? 0.5 : 0.03; });
    const tp = T - delay(-10.5), tj = tp - jit(tp), look = T - delay(13.2) - phase;
    parts.pll.hand.rotation.y = -6.2831853 * tj; parts.cdr.hand.rotation.y = -6.2831853 * look;
    for (const [c, u] of [[parts.pll, tj], [parts.cdr, look]]) c.loop.paint(x => { const d = q(u - x / c.loop.length); return 0.12 + 0.88 * Math.exp(-d * 7); });     // once round the loop per tick
    parts.cdrLine.set(z => q(look + (z - 1.2) / UB) < 0.5 ? 0.5 : 0.03);
    // electricity and light
    parts.tx.set(x => 0.12 + 1.05 * Link.drive(T - delay(x), p)); parts.drv.set(0.35 + 0.65 * Link.drive(T - delay(-9.7), p));
    parts.bus.paint(x => lp(-6 + x));
    const a = delay(-2.3), fk = FL / parts.fiber.length, fb = x => Link.power(T - a - x * fk / UB, p) * (1 + (p.light - 1) * x / parts.fiber.length);
    parts.fiber.paint(fb); parts.fly.set(T * UB, x => 0.3 * fb(x));
    const trapped = 1 - lp(-6); parts.ring.setLevel(trapped); parts.spin.set(T * 3, () => 0.7 * trapped);       // light that is trapped keeps circling
    parts.heat.setLevel(p.heat / 3);
    const rx = lp(2.6) * p.light; parts.gap.setLevel(rx); parts.pd.set(rx); FX.setGlow(parts.face, 0.85 * rx);
    parts.cur.set(x => 0.04 + 0.34 * lp(x) * p.light);
    const z = 0.65 + 0.35 * Math.log10(p.res), va = s.v(T - delay(6.9)), vl = clamp(0.5 + 0.45 * va, 0.1, 1); parts.res.scale.set(0.75 + 0.45 * z, 0.5 + 1.3 * z, 0.5 + 1.3 * z);
    parts.zig.set(0.3 + 0.7 * vl); parts.loopR.setLevel(vl); parts.loopR2.setLevel(vl); parts.amp.set(0.35 + 0.65 * vl);
    parts.v.set(x => hv(s.v(T - delay(x)), p.res));
    // the equalizer's cream tubes hold the signal as it is now and at two earlier moments; the blue tube is the share taken away
    for (let i = 0; i < 3; i++) parts.bars[i].set(0.5 + 0.38 * s.v(T - delay(9.6) - (2 - i) * 0.5)); parts.bars[3].set(p.eq);
    parts.y.set(x => Math.min(2.7, hy(s.y(T - delay(x)))));
    parts.line.position.y = 0.12 + hy(p.offset);
    // where the latch looks, what it saw, what it decided
    const tl = T - delay(13.2), n0 = Math.floor(tl - phase), dec = n => s.y(n + phase) > p.offset ? 1 : 0, key = n => (dec(n) !== Link.bit(n) ? 'b' : '') + dec(n);
    parts.peg.forEach((m, i) => { const n = n0 + 1 + i, x = X0 + (T - (n + phase) - LAG) * UB; m.object.visible = x > 10.5 && x < 13.2; m.object.position.x = m.object.visible ? x : 11.8; if (m.object.visible) m.setColor(key(n)[0] === 'b' ? FX.PAL.bad : FX.PAL.ref); });
    const fresh = Math.max(0, 1 - (tl - phase - n0) * 3), bad = key(n0)[0] === 'b';
    parts.ball.position.y = 0.12 + Math.min(2.6, hy(s.y(n0 + phase))); parts.ball.scale.setScalar(1 + 0.8 * fresh); FX.setGlow(parts.ball.material, 1, bad ? FX.PAL.bad : FX.PAL.ref);
    parts.frame.setColor(bad ? FX.PAL.bad : FX.PAL.ref); parts.frame.set(bad ? 1 : 0.35 + 0.5 * fresh);
    parts.sign.material = parts.sm[key(n0)]; parts.sign.scale.setScalar((bad ? 1.3 : 1.05) + 0.25 * fresh);
    const cube = (m, x, k, on) => { m.g.visible = on; if (!on) return; m.g.position.x = x; m.s.material = parts.sm[k]; const b = k[0] === 'b'; m.e.setColor(b ? FX.PAL.bad : k === '1' ? FX.PAL.vco : FX.PAL.edge); m.e.set(b ? 1 : k === '1' ? 0.75 : 0.5); m.s.scale.setScalar(b ? 0.62 : 0.52); };
    const nb = Math.floor(T - delay(-11.4)); parts.in.forEach((m, i) => { const n = nb + 1 + i, x = X0 + (T - n - 0.5) * UB; cube(m, x, '' + Link.bit(n), x > -14.0 && x < -11.4 && parts.fa.v > 0.5); });
    parts.out.forEach((m, i) => { const n = n0 - i, x = 13.9 + (tl - phase - n) * UB; cube(m, x, key(n), x < 16.0 && parts.fb.v > 0.5); });
    // Numerals: in the overview and along the fiber every fourth bit is numbered, so you can follow it all the way.
    // With one block in view, each bit passing through that block is numbered.
    let k = 0; const nk = cur ? 0.026 * st.cam.dist : 0.7, near = (lo, hi) => cur && FOCUS[cur][0] < hi && FOCUS[cur][1] > lo;
    const show = (x, y, zz, n, all) => { if (k >= parts.dig.length || (!all && (cur || n & 3)) || !clearOfLabels(x, y, zz)) return; const m = parts.dig[k++]; m.position.set(x, y, zz); m.material = parts.dm[Link.bit(n)]; m.scale.set(nk, nk, 1); m.visible = true; };
    if (ride === null) for (let n = Math.floor(T - delay(13.2)) - 1; n <= Math.ceil(T - delay(-9.9)); n++) {
      const tc = T - n - 0.5, x = X0 + tc * UB;
      if (tc < a) { if (x > -9.6 && x < -7.3) show(x + GA[0], 1.65, GA[1] + 0.1, n, near(-9.6, -7.3)); else if (x > -4.9 && x < -3) show(x + GA[0], 0.95, GA[1] + 2.05, n, near(-5, -3)); }
      else if (tc < a + FL / UB) { if (cur) continue; const f = fiber.getPointAt((tc - a) * UB / FL); show(f.x, f.y + 0.55, f.z, n); }
      else { const xr = x - LAG * UB, xv = xr - (phase - 0.5) * UB; if (xr > 3.1 && xr < 5.1) show(xr + GB[0], 0.95, GB[1], n, near(3.1, 5.1)); else if (xv > 7 && xv < 8.8 || xv > 10.6 && xv < 12.8) show(xv + GB[0], 2.75, GB[1], n, near(xv, xv)); }
    }
    for (; k < parts.dig.length; k++) parts.dig[k].visible = false;
    parts.rider.visible = ride !== null;
    if (ride !== null) { const w = where(ride), n = Math.floor(T - (ride - X0) / UB), y = w.fiber ? 1.7 : 3; parts.rider.position.set(w.x, y, w.z); parts.stalk.object.scale.y = y - (w.fiber ? w.y : 0.1); parts.rs.material = parts.sm[Link.bit(n)]; }
    focus(ride, dt);
    if (st.pick.hovered === 'pegs' || st.pick.selected === 'pegs') st.pick.refresh('pegs');
  }

  /* What each view frames, in chip coordinates: x from, x to, height, z from, z to. */
  const FOCUS = [null, [-13.3, -8.6, 2.4, -4.4, 0.4], [-15.3, -2.6, 1.5, -1.4, 2.8], [1, 5.6, 1.8, -1, 1], [4, 9, 2.6, -1, 1], [7.4, 13.4, 2.6, -1, 1], [10.4, 17.5, 4.2, -1.1, 1.7], [10.3, 15.2, 4, -1, 4.4]];
  const YAW = [0.2, 0.25, 0.25, -0.5, 0.25, -0.15, 0.3, 0.75], PITCH = [0.86, 0.6, 0.62, 0.42, 0.4, 0.45, 0.72, 0.8];
  const corners = i => { const f = FOCUS[i], o = off(f[0]), out = []; for (const x of [f[0], f[1]]) for (const y of [0, f[2]]) for (const z of [f[3], f[4]]) out.push([x + o[0], y, z + o[1]]); return out; };
  const EDGE = [[-6.6, 0, -10], [6.6, 0, -10], [-1.6, 2.2, -8.6], [-8.3, 0, 9.8], [8.3, 0, 9.8], [3.9, 4.4, 5], [10.8, 0.5, -0.9], [-11.6, 0.6, 3.3]];
  let CORN = null; const f = { x: 0, y: 0, w: 1, h: 1, k: 0 };
  function focus(ride, dt) {                                                          // follow the subject with the soft oval
    let k = 0;
    if (ride !== null) { const g = st.cam; st.project(pv.set(g.x, g.y, g.z), pp); f.x = pp.x / st.w * 2 - 1; f.y = 1 - pp.y / st.h * 2; f.w = f.h = 0.72; k = 0.72; }
    else if (cur) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const c of CORN) { st.project(pv.set(c[0], c[1], c[2]), pp); const x = pp.x / st.w * 2 - 1, y = 1 - pp.y / st.h * 2; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      f.x = (x0 + x1) / 2; f.y = (y0 + y1) / 2; f.w = Math.max(0.3, (x1 - x0) / 2 * 0.95); f.h = Math.max(0.3, (y1 - y0) / 2 * 1.05); k = 0.93;
    }
    const e = 1 - Math.exp(-dt * 3), to = (o, on) => o.set(o.v + ((on ? 1 : 0.07) - o.v) * e); to(parts.fa, ride !== null || cur < 3); to(parts.fb, ride !== null || !cur || cur > 2);
    fv += ((ride !== null || cur < 4 ? 1 : 0.22) - fv) * e; parts.fiber.setFade(fv); parts.fly.object.material.uniforms.uFade.value = fv;
    f.k += (k - f.k) * e; shade.k.value = f.k; shade.c.value.set(f.x, f.y); shade.r.value.set(f.w, f.h);
  }
  function view(i, jump) {
    cur = i; const small = st.w < 560, m = i ? { top: small ? 40 : 72, left: small ? 14 : 50, right: small ? 14 : 50, bottom: 84 } : { top: small ? 26 : 30, left: 10, right: 10, bottom: 68 };
    if (i) CORN = corners(i);
    for (const [id, o] of [['txchip', parts.chipA], ['rxchip', parts.chipB]]) if (i) st.pick.remove(id); else st.pick.add(id, o);      // whole chips can be picked in the overview only
    st.fit(i ? CORN : EDGE, { yaw: YAW[i], pitch: PITCH[i], margin: m, fly: !jump }); if (jump) f.k = i ? 0.93 : 0;
  }
  const world = (x, y, z, out) => { const o = off(x); return (out || V(0, 0, 0)).set(x + o[0], y, z + o[1]); };
  return { init, draw, view, where, sOf, delay, world, X0, UB, render(dt) { if (dt) st.render(dt); else st.renderNow(); },
    project(x, y, z) { return st.project(world(x, y, z)); }, pick: (x, y) => st.pick.at(x, y),
    get stage() { return st; }, get goal() { return st.goal; }, get ok() { return !!st; }, get w() { return st ? st.w : 1; }, get h() { return st ? st.h : 1; }, get gl() { return st && st.renderer; } };
})();
