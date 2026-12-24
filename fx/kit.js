/* fx/kit.js: the shared 3D kit ("a dark room with a glowing glass model").
   Scene builders: read fx/KIT.md, not this file. Needs the global THREE (three.js r128).
   The kit loads the r128 bloom scripts itself and renders without bloom if any of them fail.

   Sections: 0 basics and palette, 1 bloom loader, 2 shaders, 3 line art primitives, 4 stage (renderer, camera, picking),
   5 HTML labels, 6 materials and text, 7 paths, wires and particles, 8 schematic symbols, 9 schematic sheet and router, 10 block. */
(function () {
  'use strict';
  const FX = window.FX = { ok: typeof THREE !== 'undefined', version: 1 };

  /* ---------- 0. basics and palette ---------- */
  const CFG = Object.assign({ bloom: true, bloomBase: 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/', bloomTimeout: 8000 }, window.FX_CONFIG || {});
  const PAL = FX.PAL = {
    bg: 0x03090f,                                   // the room
    ref: 0x7fe3f0, vco: 0xf4f1e4, div: 0xb9a4ff,    // reference clock, VCO/output clock, divided clock
    up: 0xff8a5c, dn: 0x5aa2ff, charge: 0xffd27a,   // UP, DN, charge and control voltage
    bad: 0xffcb1f, light: 0xff5a44,                 // problem / out of lock, light in the fiber (link view)
    ink: 0x5f97a2, inkDim: 0x2c4d56, text: '#7fb0ba', // schematic line art that carries no signal, and its small text
    wire: 0x1d3f49,                                 // an unlit wire
    glass: 0x0a2531, edge: 0x3f93a6, metal: 0x8fa2a8, chip: 0x061820, grid: 0x2f8ea3, dust: 0x9fdcff, white: 0xffffff
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;     // cubic in-out
  const seg = (p, a, b) => ease(clamp((p - a) / (b - a), 0, 1));                    // eased sub-range of a 0..1 progress
  const lerp = (a, b, k) => a + (b - a) * k;
  FX.clamp = clamp; FX.ease = ease; FX.seg = seg; FX.lerp = lerp;
  FX.css = hex => '#' + ('00000' + (hex >>> 0).toString(16)).slice(-6);
  const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  FX.reduced = !!(mq && mq.matches);
  if (mq && mq.addEventListener) mq.addEventListener('change', e => { FX.reduced = e.matches; });
  if (!FX.ok) { FX.bloomReady = Promise.resolve(false); FX.stage = () => null; return; }

  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const _v = V3(), _v2 = V3(), _v3 = V3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _box = new THREE.Box3(), _p = { x: 0, y: 0, z: 0 };
  // Anything point-like -> Vector3 (array [x,y,z] or [x,y], {x,y,z}, Vector3).
  const toV = (a, out) => Array.isArray(a) ? out.set(a[0], a[1], a[2] || 0) : out.set(a.x, a.y, a.z || 0);

  /* ---------- 1. bloom loader ---------- */
  const BLOOM_FILES = ['shaders/CopyShader.js', 'shaders/LuminosityHighPassShader.js', 'postprocessing/EffectComposer.js',
    'postprocessing/RenderPass.js', 'postprocessing/ShaderPass.js', 'postprocessing/UnrealBloomPass.js'];
  const haveBloom = () => !!(THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass);
  // Loads the scripts one after another (each needs the one before). Resolves true or false, never rejects.
  FX.bloomReady = new Promise(res => {
    if (!CFG.bloom) return res(false);
    if (haveBloom()) return res(true);
    let i = 0, over = false; const fin = ok => { if (!over) { over = true; clearInterval(timer); res(ok); } };
    // Give up after bloomTimeout ms without a new file, counted in short ticks: while the page is busy building a scene no
    // ticks run, so a slow start is not mistaken for a script that never came.
    let ticks = 0; const timer = setInterval(() => { if (++ticks * 200 >= CFG.bloomTimeout) fin(false); }, 200);
    (function next() {
      ticks = 0; if (over) return; if (i === BLOOM_FILES.length) return fin(haveBloom());
      const s = document.createElement('script'); s.src = CFG.bloomBase + BLOOM_FILES[i++]; s.onload = next; s.onerror = () => fin(false); document.head.appendChild(s);
    })();
  });

  /* ---------- 2. shaders ---------- */
  // Uniforms every kit material shares. Each stage writes its own values just before it draws.
  // Numbers that change every frame live in their own little class. A plain { value: n } shares its hidden shape with
  // { value: aColor }, and the engine then boxes every number written to it (a small allocation each time).
  function Num(v) { this.value = v + 0.5; this.value = v; }
  const U = { res: { value: new THREE.Vector2(1, 1) }, pr: new Num(1), near: new Num(0.3), time: new Num(0) };

  // Line art: every segment is a quad widened in screen space, with round ends, a soft edge and a hot centre.
  // Width is in world units but never thinner than uMinPx, so lines stay crisp when the camera is far.
  const LINE_V = `
    uniform vec2 uRes; uniform float uNear, uPr, uWidth, uMinPx;
    attribute vec3 other; attribute vec3 sd;
    #ifdef USE_LVL
    attribute float lvl; varying float vLvl;
    #endif
    varying vec3 vP; varying float vLen, vS;
    void main() {
      vec4 a = modelViewMatrix * vec4(position, 1.0), b = modelViewMatrix * vec4(other, 1.0);
      float zn = -uNear;
      if (a.z > zn && b.z > zn) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }      // wholly behind the camera
      if (a.z > zn) a = mix(a, b, (a.z - zn) / (a.z - b.z)); else if (b.z > zn) b = mix(b, a, (b.z - zn) / (b.z - a.z));
      vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
      vec2 hr = uRes * 0.5, pa = ca.xy / ca.w * hr, pb = cb.xy / cb.w * hr, d = pb - pa;
      float len = length(d); vec2 dir = len > 1e-4 ? d / len : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
      float hw = max(uWidth * projectionMatrix[1][1] * hr.y / ca.w, uMinPx * uPr) * 0.5 + 1.0;
      vec2 p = pa - dir * hw + nrm * (sd.x * sd.y * hw);
      vP = vec3(sd.x > 0.0 ? -hw : len + hw, sd.y * hw, hw); vLen = len; vS = sd.z;
      #ifdef USE_LVL
      vLvl = lvl;
      #endif
      gl_Position = vec4(p / hr, ca.z / ca.w, 1.0);       // already divided: everything interpolates in screen space
    }`;
  const LINE_F = `
    uniform vec3 uColor, uOff; uniform float uLevel, uFade, uDash, uCore;
    varying vec3 vP; varying float vLen, vS;
    #ifdef USE_LVL
    varying float vLvl;
    #endif
    void main() {
      float dx = max(max(-vP.x, vP.x - vLen), 0.0), d = length(vec2(dx, vP.y)), hw = vP.z;
      float al = 1.0 - smoothstep(hw - 1.6, hw - 0.3, d);
      if (uDash > 0.0) al *= step(fract(vS / uDash), 0.55);
      if (al < 0.01) discard;
      float lv = uLevel;
      #ifdef USE_LVL
      lv *= vLvl;
      #endif
      float core = 1.0 - smoothstep(0.0, hw * 0.62, d);
      gl_FragColor = vec4(mix(uOff, uColor, lv) + vec3(core * lv * uCore), al * uFade);
    }`;
  const FILL_V = 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FILL_F = 'uniform vec3 uColor, uOff; uniform float uLevel, uFade, uAlpha; void main() { gl_FragColor = vec4(mix(uOff, uColor, uLevel), uFade * uAlpha); }';
  // Particles: soft round dots with a hot centre, added to the picture. lvl 0 hides a particle.
  const DOT_V = `
    uniform vec2 uRes; uniform float uPr, uSize, uMinPx; attribute float lvl; varying float vL;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vL = lvl;
      gl_PointSize = max(uSize * projectionMatrix[1][1] * uRes.y * 0.5 / gl_Position.w, uMinPx * uPr);
      if (lvl < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`;
  const DOT_F = `
    uniform vec3 uColor; uniform float uFade; varying float vL;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0, a = 1.0 - smoothstep(0.0, 1.0, r);
      gl_FragColor = vec4(uColor + vec3(smoothstep(0.6, 0.0, r) * 0.55), a * a * vL * uFade);
    }`;
  // Floor grid: lines every cell and stronger every five, fading with distance from the point the camera looks at.
  const GRID_V = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const GRID_F = `
    uniform vec3 uColor, uCenter; uniform float uCell, uRadius, uStrength; varying vec3 vW;
    float grid(vec2 g) { vec2 w = fwidth(g), f = abs(fract(g - 0.5) - 0.5) / w; return (1.0 - min(min(f.x, f.y), 1.0)) * (1.0 - smoothstep(0.25, 0.7, max(w.x, w.y))); }
    void main() {
      float r = length(vW.xz - uCenter.xz) / uRadius, fade = exp(-r * r * 2.4);
      float g = grid(vW.xz / uCell) * 0.16 + grid(vW.xz / (uCell * 5.0)) * 0.22;
      gl_FragColor = vec4(uColor, (g * fade + exp(-r * r * 6.0) * 0.045) * uStrength);
    }`;
  // Dust motes drift in the vertex shader (no work per frame on the CPU).
  const DUST_V = `
    uniform float uTime, uPr; uniform vec3 uBox; attribute vec3 seed; varying float vA;
    void main() {
      vec3 p = position; p.y = mod(p.y + uTime * (0.02 + seed.x * 0.035), uBox.y);
      p.x += sin(uTime * (0.07 + seed.y * 0.09) + seed.z * 6.283) * 0.6; p.z += cos(uTime * (0.06 + seed.x * 0.08) + seed.y * 6.283) * 0.6;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      vA = (0.55 + 0.45 * sin(uTime * (0.3 + seed.z * 0.5) + seed.x * 6.283)) * smoothstep(0.0, 0.12 * uBox.y, p.y) * (1.0 - smoothstep(0.7 * uBox.y, uBox.y, p.y)) * (0.25 + 0.75 * seed.y);
      gl_PointSize = (1.4 + seed.z * 2.4) * uPr * clamp(22.0 / -mv.z, 0.5, 2.0);
    }`;
  const DUST_F = 'uniform vec3 uColor; uniform float uStrength; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = 1.0 - smoothstep(0.0, 1.0, r); gl_FragColor = vec4(uColor, a * a * vA * uStrength); }';
  const VIG_V = 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const VIG_F = 'uniform float uStrength; varying vec2 vQ; void main() { float r = length(vQ * vec2(0.92, 1.0)); gl_FragColor = vec4(0.0, 0.008, 0.016, smoothstep(0.5, 1.45, r) * uStrength); }';
  // Hologram backing: a faint tinted sheet with a dot at every grid point and a soft brighter rim.
  const SHEET_V = 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const SHEET_F = `
    uniform vec3 uColor; uniform vec2 uHalf; uniform float uFade, uAlpha; varying vec2 vQ;
    void main() {
      vec2 e = uHalf - abs(vQ); float rim = 1.0 - smoothstep(0.0, 0.5, min(e.x, e.y));
      vec2 g = abs(fract(vQ - 0.5) - 0.5); float w = max(fwidth(vQ.x), fwidth(vQ.y)), dot_ = 1.0 - smoothstep(0.035, 0.035 + w * 1.5, length(g));
      gl_FragColor = vec4(uColor, (uAlpha + rim * uAlpha * 1.6 + dot_ * 0.2 * (1.0 - smoothstep(0.02, 0.12, w))) * uFade);
    }`;

  /* ---------- 3. line art primitives ---------- */
  // A channel is the live state shared by the strokes and fills of one part: off colour, on colour, level 0..1, fade.
  function chan(color, off, level) {
    return { uColor: { value: new THREE.Color(color) }, uOff: { value: new THREE.Color(off) }, uLevel: new Num(level === undefined ? 0 : level), uFade: new Num(1) };
  }
  const dimHex = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
  // seg: flat array of segments, dim numbers per point (2 or 3). arc (optional): distance along the line at each segment end.
  function strokeGeo(seg, dim, arc, withLvl) {
    const n = seg.length / (dim * 2), pos = new Float32Array(n * 12), oth = new Float32Array(n * 12), sd = new Float32Array(n * 12), idx = new (n * 4 > 65535 ? Uint32Array : Uint16Array)(n * 6);
    for (let i = 0; i < n; i++) {
      const o = i * dim * 2, ax = seg[o], ay = seg[o + 1], az = dim === 3 ? seg[o + 2] : 0, bx = seg[o + dim], by = seg[o + dim + 1], bz = dim === 3 ? seg[o + 5] : 0;
      for (let k = 0; k < 4; k++) {                       // corners 0,1 sit at end A, corners 2,3 at end B
        const q = (i * 4 + k) * 3, A = k < 2;
        pos[q] = A ? ax : bx; pos[q + 1] = A ? ay : by; pos[q + 2] = A ? az : bz;
        oth[q] = A ? bx : ax; oth[q + 1] = A ? by : ay; oth[q + 2] = A ? bz : az;
        sd[q] = A ? 1 : -1; sd[q + 1] = k % 2 ? 1 : -1; sd[q + 2] = arc ? arc[i * 2 + (A ? 0 : 1)] : 0;
      }
      const v = i * 4, j = i * 6; idx[j] = v; idx[j + 1] = v + 1; idx[j + 2] = v + 2; idx[j + 3] = v + 2; idx[j + 4] = v + 1; idx[j + 5] = v + 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('other', new THREE.BufferAttribute(oth, 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 3));
    if (withLvl) { const a = new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 1); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('lvl', a); }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  function lineMesh(geo, ch, o) {
    o = o || {};
    const m = new THREE.ShaderMaterial({
      uniforms: { uRes: U.res, uNear: U.near, uPr: U.pr, uWidth: { value: o.width === undefined ? 0.05 : o.width }, uMinPx: { value: o.minPx === undefined ? 1.3 : o.minPx },
        uDash: { value: o.dash || 0 }, uCore: { value: o.core === undefined ? 0.3 : o.core }, uColor: ch.uColor, uOff: ch.uOff, uLevel: ch.uLevel, uFade: ch.uFade },
      vertexShader: LINE_V, fragmentShader: LINE_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: o.lvl ? { USE_LVL: 1 } : {}
    });
    const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 2; return mesh;
  }
  function fillMesh(tris, ch, alpha) {                    // tris: flat 2D triangles
    const n = tris.length / 2, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = tris[i * 2]; pos[i * 3 + 1] = tris[i * 2 + 1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { uColor: ch.uColor, uOff: ch.uOff, uLevel: ch.uLevel, uFade: ch.uFade, uAlpha: { value: alpha === undefined ? 1 : alpha } },
      vertexShader: FILL_V, fragmentShader: FILL_F, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; return mesh;
  }
  function dotCloud(n, color, size, minPx) {
    const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), lvl = new THREE.BufferAttribute(new Float32Array(n), 1);
    pos.setUsage(THREE.DynamicDrawUsage); lvl.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pos); g.setAttribute('lvl', lvl);
    const m = new THREE.ShaderMaterial({ uniforms: { uRes: U.res, uPr: U.pr, uSize: { value: size }, uMinPx: { value: minPx }, uColor: { value: new THREE.Color(color) }, uFade: new Num(1) },
      vertexShader: DOT_V, fragmentShader: DOT_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; return pts;
  }
  // A pen collects 2D strokes (s) and filled triangles (f) for one channel of a symbol.
  function Pen() { this.s = []; this.f = []; }
  Pen.prototype = {
    line(x1, y1, x2, y2) { this.s.push(x1, y1, x2, y2); return this; },
    path() { const a = arguments; for (let i = 0; i + 3 < a.length; i += 2) this.s.push(a[i], a[i + 1], a[i + 2], a[i + 3]); return this; },
    arc(cx, cy, r, a0, a1, n) {
      n = n || Math.max(6, Math.ceil(Math.abs(a1 - a0) / 0.2));
      for (let i = 0; i < n; i++) { const u = a0 + (a1 - a0) * i / n, v = a0 + (a1 - a0) * (i + 1) / n; this.s.push(cx + r * Math.cos(u), cy + r * Math.sin(u), cx + r * Math.cos(v), cy + r * Math.sin(v)); }
      return this;
    },
    circle(cx, cy, r) { return this.arc(cx, cy, r, 0, Math.PI * 2, 30); },
    rect(x0, y0, x1, y1) { return this.path(x0, y0, x1, y0, x1, y1, x0, y1, x0, y0); },
    tri(x1, y1, x2, y2, x3, y3) { this.f.push(x1, y1, x2, y2, x3, y3); return this; },
    quad(x0, y0, x1, y1) { this.f.push(x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1); return this; },
    disc(cx, cy, r, n) { n = n || 24; for (let i = 0; i < n; i++) { const u = i / n * 6.2832, v = (i + 1) / n * 6.2832; this.f.push(cx, cy, cx + r * Math.cos(u), cy + r * Math.sin(u), cx + r * Math.cos(v), cy + r * Math.sin(v)); } return this; },
    arrow(x, y, ang, size) {                             // filled head with its tip at (x, y), pointing along ang
      const c = Math.cos(ang), s = Math.sin(ang), bx = x - c * size, by = y - s * size, h = size * 0.48;
      return this.tri(x, y, bx - s * h, by + c * h, bx + s * h, by - c * h);
    }
  };
  // Free-standing line art in 3D: FX.lines(segments, opts) where segments is a flat [ax,ay,az, bx,by,bz, ...] array.
  FX.lines = function (segs, o) {
    o = o || {}; const ch = chan(o.color === undefined ? PAL.ink : o.color, o.off === undefined ? (o.color === undefined ? PAL.ink : dimHex(o.color, 0.2)) : o.off, o.level === undefined ? 1 : o.level);
    const mesh = lineMesh(strokeGeo(segs, 3), ch, o);
    return { object: mesh, ch, set(v) { ch.uLevel.value = clamp(v, 0, 1); }, setColor(hex) { ch.uColor.value.setHex(hex); }, setFade(v) { ch.uFade.value = v; } };
  };

  /* ---------- 4. stage: renderer, bloom, atmosphere, camera, picking ---------- */
  // A tiny dark studio (one soft box overhead, a cool rim, a faint warm fill) baked into reflections for glass and metal.
  function makeEnv(R) {
    const s = new THREE.Scene(), junk = [];
    const add = (geo, color, k, x, y, z, rx, ry) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); junk.push(m); };
    add(new THREE.BoxGeometry(44, 26, 44), 0x0c2530, 1, 0, 6, 0, 0, 0);                       // walls
    add(new THREE.PlaneGeometry(44, 44), 0x2c5a68, 1.5, 0, 18.5, 0, Math.PI / 2, 0);            // a dim glowing ceiling
    add(new THREE.PlaneGeometry(44, 44), 0x16404d, 1, 0, -6.5, 0, Math.PI / 2, 0);              // floor: upright faces seen from above mirror this, so not black
    add(new THREE.PlaneGeometry(20, 7), 0xd4f1ff, 7, 0, 14, -4, Math.PI / 2, 0);                // soft box overhead
    add(new THREE.PlaneGeometry(18, 8), 0xbfe9ff, 3, 0, 10, 21, -0.35, 0);                      // big soft fill behind the viewer
    add(new THREE.PlaneGeometry(3, 16), 0x7fe3f0, 5, -21, 5, 2, 0, Math.PI / 2);                // cool strip, left
    add(new THREE.PlaneGeometry(3, 16), 0xffd9a8, 2.6, 21, 5, 4, 0, -Math.PI / 2);              // warm strip, right
    add(new THREE.PlaneGeometry(16, 2), 0x9fdcff, 2.5, 0, 3, -21, 0, 0);                        // low rim behind
    add(new THREE.PlaneGeometry(26, 2.5), 0x9fdcff, 1.8, 0, -3.5, 20, 0, 0);                    // low strip in front, for upright metal
    const g = new THREE.PMREMGenerator(R), rt = g.fromScene(s, 0.03); g.dispose();
    junk.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
    return rt.texture;
  }
  const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
  const CUBE_EDGES = [], CUBE_CORNERS = [];
  for (let a = 0; a < 3; a++) for (let i = 0; i < 4; i++) {               // 12 edges and 8 x 3 corner ticks of a unit cube
    const p = [0, 0, 0], q = [0, 0, 0], b = (a + 1) % 3, c = (a + 2) % 3, sb = i & 1 ? 0.5 : -0.5, sc = i & 2 ? 0.5 : -0.5;
    p[a] = -0.5; q[a] = 0.5; p[b] = q[b] = sb; p[c] = q[c] = sc; CUBE_EDGES.push(p[0], p[1], p[2], q[0], q[1], q[2]);
    const r = p.slice(), t = q.slice(); r[a] = -0.3; t[a] = 0.3; CUBE_CORNERS.push(p[0], p[1], p[2], r[0], r[1], r[2], q[0], q[1], q[2], t[0], t[1], t[2]);
  }
  // Box of everything under obj, in obj's own coordinates.
  function localBox(obj, box) {
    obj.updateWorldMatrix(true, true); _m.copy(obj.matrixWorld).invert(); box.makeEmpty();
    obj.traverse(c => { if (!c.geometry) return; if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); _box.copy(c.geometry.boundingBox).applyMatrix4(_m2.multiplyMatrices(_m, c.matrixWorld)); box.union(_box); });
    return box;
  }

  FX.stage = function (canvas, o) {
    o = o || {};
    let R; try { R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
    const st = { ok: true, id: o.id || null, canvas, renderer: R, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(o.fov || 34, 1, o.near || 0.3, o.far || 400), w: 1, h: 1, time: 0, frames: 0, labels: null };
    const scene = st.scene, camera = st.camera, gl = R.getContext();
    canvas.classList.add('fx-canvas');
    R.setClearColor(o.bg === undefined ? PAL.bg : o.bg, 1); R.info.autoReset = false;
    scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x04121a, 0.3));
    const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(-6, 10, 9); scene.add(key);
    const rimLight = new THREE.DirectionalLight(0x9fdcff, 0.5); rimLight.position.set(8, 5, -10); scene.add(rimLight);
    try { scene.environment = makeEnv(R); } catch (e) { /* no reflections; everything else still works */ }

    /* atmosphere: floor grid, dust, vignette. All subtle, all optional. */
    const at = o.atmosphere === false ? { grid: false, dust: false, vignette: false } : Object.assign({ grid: true, dust: true, vignette: true, floorY: 0, cell: 1, radius: 26, motes: 240 }, o.atmosphere || {});
    let gridU = null, dustU = null, gridMesh = null;
    if (at.grid) {
      gridU = { uColor: { value: new THREE.Color(PAL.grid) }, uCenter: { value: V3() }, uCell: { value: at.cell }, uRadius: { value: at.radius }, uStrength: { value: 1 } };
      gridMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: gridU, vertexShader: GRID_V, fragmentShader: GRID_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { derivatives: true } }));
      gridMesh.rotation.x = -Math.PI / 2; gridMesh.position.y = at.floorY - 0.004; gridMesh.scale.setScalar(at.radius * 5); gridMesh.renderOrder = -5; gridMesh.frustumCulled = false; scene.add(gridMesh);
    }
    if (at.dust) {
      const n = at.motes, pos = new Float32Array(n * 3), seed = new Float32Array(n * 3), box = V3(at.radius * 1.5, 10, at.radius * 1.5);
      let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;          // fixed seed: the same room every time
      for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - 0.5) * box.x; pos[i * 3 + 1] = rnd() * box.y; pos[i * 3 + 2] = (rnd() - 0.5) * box.z; seed[i * 3] = rnd(); seed[i * 3 + 1] = rnd(); seed[i * 3 + 2] = rnd(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
      dustU = { uTime: U.time, uPr: U.pr, uBox: { value: box }, uColor: { value: new THREE.Color(PAL.dust) }, uStrength: { value: 0.5 } };
      const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: dustU, vertexShader: DUST_V, fragmentShader: DUST_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.position.y = at.floorY; pts.frustumCulled = false; pts.renderOrder = 1; scene.add(pts);
    }
    if (at.vignette) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uStrength: { value: at.vignette === true ? 0.62 : at.vignette } }, vertexShader: VIG_V, fragmentShader: VIG_F, transparent: true, depthTest: false, depthWrite: false }));
      m.frustumCulled = false; m.renderOrder = 9999; scene.add(m);
    }

    /* size and bloom */
    let W = 1, H = 1, pr = 1, sized = false, composer = null, bloomPass = null, bloomOn = o.bloom !== false, bloomAvail = false, bloomBroken = false;
    const B = Object.assign({ strength: 0.85, radius: 0.5, threshold: 0.5 }, typeof o.bloom === 'object' ? o.bloom : {}), resizeFns = [], frameFns = [];
    function size() {
      const e = canvas.parentElement || canvas, w = e.clientWidth, h = e.clientHeight; sized = w > 0 && h > 0; if (!sized) return false;
      // at most 2, and fewer when the canvas is huge, so integrated graphics keep up
      const p = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt((o.maxPixels || 4.2e6) / (w * h))));
      if (w === W && h === H && p === pr && st.frames >= 0 && canvas.width === Math.floor(w * p)) return false;      // nothing changed
      W = st.w = w; H = st.h = h; pr = p;
      R.setPixelRatio(pr); R.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (composer) composer.setSize(canvas.width, canvas.height);
      for (let i = 0; i < resizeFns.length; i++) resizeFns[i](w, h);
      return true;
    }
    function initBloom() {
      // The scene is drawn into a multisampled target (so edges stay smooth), then UnrealBloomPass adds the glow.
      // UnrealBloomPass works at half the size it is given, so the bloom itself is half resolution.
      const pars = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, stencilBuffer: true };
      const w = canvas.width, h = canvas.height, ms = R.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget;
      const rt = ms ? new THREE.WebGLMultisampleRenderTarget(w, h, pars) : new THREE.WebGLRenderTarget(w, h, pars);
      composer = new THREE.EffectComposer(R, rt); composer.addPass(new THREE.RenderPass(scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), B.strength, B.radius, B.threshold); composer.addPass(bloomPass);
      for (let i = 0; i < 8 && gl.getError(); i++);        // clear old errors, then make sure the new pipeline really draws
      composer.render(0.016);
      if (gl.getError()) { composer = bloomPass = null; bloomBroken = true; }
    }
    function draw() {
      U.res.value.set(canvas.width, canvas.height); U.pr.value = pr; U.near.value = camera.near * 1.02; U.time.value = st.time;
      if (bloomOn && bloomAvail && !composer && !bloomBroken) { try { initBloom(); } catch (e) { composer = bloomPass = null; bloomBroken = true; } }
      R.info.reset();
      if (composer && bloomOn) composer.render(0.016); else { R.setRenderTarget(null); R.render(scene, camera); }
    }
    st.ready = FX.bloomReady.then(ok => { bloomAvail = ok; return st; });
    st.setBloom = v => { bloomOn = !!v; };
    Object.defineProperty(st, 'bloomActive', { get: () => !!(bloomOn && composer) });
    st.bloomParams = function (p) { Object.assign(B, p); if (bloomPass) { bloomPass.strength = B.strength; bloomPass.radius = B.radius; bloomPass.threshold = B.threshold; } return B; };
    st.onResize = f => { resizeFns.push(f); };
    st.onFrame = f => { frameFns.push(f); };
    st.stats = () => ({ calls: R.info.render.calls, triangles: R.info.render.triangles, points: R.info.render.points, pixelRatio: pr, buffer: [canvas.width, canvas.height],
      bloom: st.bloomActive, bloomBuffer: bloomPass ? [bloomPass.renderTargetBright.width, bloomPass.renderTargetBright.height] : null, multisample: !!(composer && composer.readBuffer.isWebGLMultisampleRenderTarget) });

    /* camera: orbit about a target. yaw 0 looks from +z, pitch 0 is level, pitch 1.5 is nearly top down. */
    const KEYS = ['yaw', 'pitch', 'dist', 'x', 'y', 'z'];
    const cam = { yaw: 0.3, pitch: 0.62, dist: 24, x: 0, y: 0, z: 0 }, goal = Object.assign({}, cam), fly = { on: false, t: 0, dur: 1.2, a: Object.assign({}, cam), b: Object.assign({}, cam), done: null };
    const lim = { minDist: o.minDist || 1.5, maxDist: o.maxDist || 160, minPitch: 0.05, maxPitch: 1.5 };
    st.cam = cam; st.goal = goal; st.limits = lim;
    function applyCam() {
      const cp = Math.cos(cam.pitch);
      camera.position.set(cam.x + cam.dist * cp * Math.sin(cam.yaw), cam.y + cam.dist * Math.sin(cam.pitch), cam.z + cam.dist * cp * Math.cos(cam.yaw));
      camera.lookAt(cam.x, cam.y, cam.z); camera.updateMatrixWorld();
    }
    function camStep(dt) {
      if (fly.on) {
        fly.t += dt; const k = ease(Math.min(1, fly.t / fly.dur));
        for (let i = 0; i < 6; i++) { const n = KEYS[i]; cam[n] = fly.a[n] + (fly.b[n] - fly.a[n]) * k; }
        if (fly.t >= fly.dur) { fly.on = false; const d = fly.done; fly.done = null; if (d) d(); }
      } else if (dt > 0) { const k = 1 - Math.exp(-dt * 9); for (let i = 0; i < 6; i++) { const n = KEYS[i]; cam[n] += (goal[n] - cam[n]) * k; } }
      applyCam();
    }
    function stopFly() { if (fly.on) { fly.on = false; fly.done = null; Object.assign(goal, cam); } }
    // A view is { yaw, pitch, dist, target } or { pos, target }. Missing orbit numbers keep their current value.
    function orbitOf(v) {
      const t = v.target ? toV(v.target, _v2) : _v2.set(v.x === undefined ? goal.x : v.x, v.y === undefined ? goal.y : v.y, v.z === undefined ? goal.z : v.z);
      if (v.pos) { const p = toV(v.pos, _v).sub(t), d = p.length() || 1; return { yaw: Math.atan2(p.x, p.z), pitch: Math.asin(clamp(p.y / d, -1, 1)), dist: d, x: t.x, y: t.y, z: t.z }; }
      return { yaw: v.yaw === undefined ? goal.yaw : v.yaw, pitch: v.pitch === undefined ? goal.pitch : v.pitch, dist: v.dist === undefined ? goal.dist : v.dist, x: t.x, y: t.y, z: t.z };
    }
    // Eased move (about 1.2 s). With reduced motion, or dur 0, it is a jump.
    st.flyTo = function (view, opt) {
      opt = opt || {}; const to = orbitOf(view), dur = opt.dur === undefined ? 1.2 : opt.dur;
      to.yaw = cam.yaw + Math.atan2(Math.sin(to.yaw - cam.yaw), Math.cos(to.yaw - cam.yaw));      // turn the short way round
      Object.assign(goal, to);
      if (dur <= 0 || (FX.reduced && !opt.force)) { Object.assign(cam, to); fly.on = false; applyCam(); if (opt.done) opt.done(); return st; }
      Object.assign(fly.a, cam); Object.assign(fly.b, to); fly.t = 0; fly.dur = dur; fly.done = opt.done || null; fly.on = true; return st;
    };
    st.jumpTo = view => st.flyTo(view, { dur: 0 });
    st.zoom = function (f) { stopFly(); goal.dist = clamp(goal.dist * f, lim.minDist, lim.maxDist); };
    st.orbit = function (dyaw, dpitch) { stopFly(); goal.yaw += dyaw; goal.pitch = clamp(goal.pitch + dpitch, lim.minPitch, lim.maxPitch); };
    // Slide the view sideways and up or down by a number of screen pixels (the model follows the pointer).
    st.pan = function (dxPx, dyPx) {
      stopFly(); const k = 2 * goal.dist * Math.tan((camera.fov || 40) * Math.PI / 360) / (H || 600), sy = Math.sin(goal.yaw), cy = Math.cos(goal.yaw), sp = Math.sin(goal.pitch), cp = Math.cos(goal.pitch);
      const rx = -dxPx * k, up = dyPx * k;
      goal.x += rx * cy - up * sp * sy; goal.y += up * cp; goal.z += -rx * sy - up * sp * cy;
    };
    st.view = () => ({ yaw: goal.yaw, pitch: goal.pitch, dist: goal.dist, target: [goal.x, goal.y, goal.z] });
    Object.defineProperty(st, 'flying', { get: () => fly.on });
    // Nearest view, for a given direction, that keeps every point inside the canvas less the margins (pixels).
    // Returns the view; flies there unless opt.apply === false. opt.fly === false jumps.
    st.fit = function (points, opt) {
      opt = opt || {}; const mg = opt.margin === undefined ? 24 : opt.margin, mt = mg.top === undefined ? (+mg || 0) : mg.top, mr = mg.right === undefined ? (+mg || 0) : mg.right, mb = mg.bottom === undefined ? (+mg || 0) : mg.bottom, ml = mg.left === undefined ? (+mg || 0) : mg.left;
      const yaw = opt.yaw === undefined ? goal.yaw : opt.yaw, pitch = opt.pitch === undefined ? goal.pitch : opt.pitch, cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
      // camera axes for this direction: right, up, and back (from the target toward the camera)
      const rx = cy, rz = -sy, ux = -sp * sy, uy = cp, uz = -sp * cy, bx = cp * sy, by = sp, bz = cp * cy;
      const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * W / H, xl = -1 + 2 * ml / W, xr = 1 - 2 * mr / W, yb = -1 + 2 * mb / H, yt = 1 - 2 * mt / H;
      let A = -1e9, Bn = 1e9, A2 = -1e9, B2 = 1e9, zs = 0; const n = points.length;
      for (let i = 0; i < n; i++) {
        const p = toV(points[i], _v), px = p.x * rx + p.z * rz, py = p.x * ux + p.y * uy + p.z * uz, pz = p.x * bx + p.y * by + p.z * bz; zs += pz;
        A = Math.max(A, px + xr * tx * pz); Bn = Math.min(Bn, px + xl * tx * pz); A2 = Math.max(A2, py + yt * ty * pz); B2 = Math.min(B2, py + yb * ty * pz);
      }
      // each pair of frustum sides asks for a camera depth; the deeper one wins and the other axis is centred in its slack
      const cz = Math.max((A - Bn) / ((xr - xl) * tx), (A2 - B2) / ((yt - yb) * ty)) * (opt.zoom ? 1 / opt.zoom : 1);
      const cx = (A - xr * tx * cz + Bn - xl * tx * cz) / 2, cyy = (A2 - yt * ty * cz + B2 - yb * ty * cz) / 2, dist = Math.max(0.5, cz - zs / Math.max(1, n));
      const px = cx * rx + cyy * ux + cz * bx, py = cyy * uy + cz * by, pz = cx * rz + cyy * uz + cz * bz;
      const view = { yaw, pitch, dist, target: [px - bx * dist, py - by * dist, pz - bz * dist] };
      if (opt.apply !== false) st.flyTo(view, { dur: opt.fly === false ? 0 : opt.dur, done: opt.done });
      return view;
    };
    // World point -> canvas pixels. out.z > 1 means behind the camera or beyond the far plane.
    st.project = function (v, out) { out = out || {}; _v3.copy(v).project(camera); out.x = (_v3.x + 1) / 2 * W; out.y = (1 - _v3.y) / 2 * H; out.z = _v3.z; return out; };

    /* tweens: stage.tween(seconds, k => ..., done). k is eased 0..1. Instant with reduced motion. */
    const tweens = [];
    st.tween = function (dur, fn, done) {
      if (dur <= 0 || FX.reduced) { fn(1); if (done) done(); return null; }
      const tw = { t: 0, dur, fn, done: done || null, dead: false }; tweens.push(tw); fn(0); return tw;
    };
    st.stopTween = tw => { if (tw) tw.dead = true; };

    /* picking: register things with an id; hover and click call back with the id (or null). */
    const pick = st.pick = { hovered: null, selected: null, onHover: null, onClick: null }, targets = [], byId = {}, ray = new THREE.Raycaster(), hits = [], ndc = new THREE.Vector2();
    ray.params.Points.threshold = 0.05;
    pick.add = function (id, obj) { pick.remove(id); obj.userData.fxPick = id; targets.push(obj); byId[id] = { id, obj, box: localBox(obj, new THREE.Box3()) }; return obj; };
    pick.box = function (id, parent, center, size) { const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), HIDDEN); m.position.set(center[0], center[1], center[2]); parent.add(m); return pick.add(id, m); };
    pick.remove = function (id) { const e = byId[id]; if (!e) return; targets.splice(targets.indexOf(e.obj), 1); delete e.obj.userData.fxPick; delete byId[id]; if (pick.hovered === id) pick.hovered = null; if (pick.selected === id) pick.selected = null; };
    pick.refresh = id => { const e = byId[id]; if (e) localBox(e.obj, e.box); };
    pick.has = id => !!byId[id];
    const shown = obj => { for (let q = obj; q; q = q.parent) if (!q.visible) return false; return true; };
    pick.at = function (clientX, clientY) {
      const b = canvas.getBoundingClientRect(); ndc.set((clientX - b.left) / b.width * 2 - 1, 1 - (clientY - b.top) / b.height * 2); ray.setFromCamera(ndc, camera);
      hits.length = 0; ray.intersectObjects(targets, true, hits);
      for (let i = 0; i < hits.length; i++) { let id = null; for (let q = hits[i].object; q && id === null; q = q.parent) if (q.userData.fxPick !== undefined) id = q.userData.fxPick; if (id !== null && shown(hits[i].object)) return String(id).slice(0, 5) === 'veil~' ? null : id; }   // an open sheet covers what is behind it
      return null;
    };
    pick.select = function (id) { pick.selected = id === undefined ? null : id; };
    function setHover(id) { if (id === pick.hovered) return; pick.hovered = id; canvas.style.cursor = id === null ? '' : 'pointer'; if (pick.onHover) pick.onHover(id); }
    pick.hover = setHover;
    // The outline: corner ticks (and, when selected, faint edges) around the target's own box, any orientation.
    function outline(level, edges) {
      const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; scene.add(g);
      const a = FX.lines(CUBE_CORNERS, { color: PAL.white, level, width: 0, minPx: 2, core: 0 }); a.object.frustumCulled = false; a.object.renderOrder = 6; g.add(a.object);
      if (edges) { const b = FX.lines(CUBE_EDGES, { color: PAL.white, level: 0.32, width: 0, minPx: 1, core: 0 }); b.object.frustumCulled = false; b.object.renderOrder = 6; g.add(b.object); }
      return g;
    }
    const oSel = outline(1, true), oHov = outline(0.6, false); pick.marks = { selected: oSel, hovered: oHov };
    function placeOutline(g, id) {
      const e = id === null || id === undefined ? null : byId[id]; g.visible = !!(e && shown(e.obj) && !e.box.isEmpty()); if (!g.visible) return;
      e.obj.updateWorldMatrix(true, false); e.box.getCenter(_v); e.box.getSize(_v2);
      const pad = 0.06 * Math.max(_v2.x, _v2.y, _v2.z) + 0.02;
      _m.makeTranslation(_v.x, _v.y, _v.z); _m2.makeScale(_v2.x + pad, _v2.y + pad, _v2.z + pad);
      g.matrix.multiplyMatrices(e.obj.matrixWorld, _m).multiply(_m2); g.matrixWorldNeedsUpdate = true;
    }
    function outlines() { placeOutline(oSel, pick.selected); placeOutline(oHov, pick.hovered === pick.selected ? null : pick.hovered); }

    /* pointer: drag to orbit, tap to click, two fingers to zoom, ctrl-wheel (trackpad pinch) to zoom */
    const P0 = { id: -1, x: 0, y: 0 }, P1 = { id: -1, x: 0, y: 0 }; let moved = 0, pinch = 0, slide = false, mid = null;
    const on = (t, f, opt) => canvas.addEventListener(t, f, opt);
    on('pointerdown', e => {
      if (P0.id < 0) { P0.id = e.pointerId; P0.x = e.clientX; P0.y = e.clientY; moved = 0; slide = e.shiftKey || e.button === 1 || e.button === 2; mid = null; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* synthetic events have no capture */ } }
      else if (P1.id < 0) { P1.id = e.pointerId; P1.x = e.clientX; P1.y = e.clientY; pinch = Math.hypot(P0.x - P1.x, P0.y - P1.y); moved = 99; }
    });
    on('pointermove', e => {
      if (P0.id < 0) { if (e.pointerType !== 'touch') setHover(pick.at(e.clientX, e.clientY)); return; }
      if (P1.id >= 0) {
        const p = e.pointerId === P0.id ? P0 : e.pointerId === P1.id ? P1 : null; if (!p) return; p.x = e.clientX; p.y = e.clientY;
        const d = Math.hypot(P0.x - P1.x, P0.y - P1.y); if (pinch > 0 && d > 0) st.zoom(pinch / d); pinch = d;
        const mx = (P0.x + P1.x) / 2, my = (P0.y + P1.y) / 2; if (mid) st.pan(mx - mid.x, my - mid.y); mid = { x: mx, y: my }; return;   // two fingers also slide the view
      }
      if (e.pointerId !== P0.id) return;
      const dx = e.clientX - P0.x, dy = e.clientY - P0.y; moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return;
      if (slide) st.pan(dx, dy); else st.orbit(-dx * 0.007, dy * 0.006); P0.x = e.clientX; P0.y = e.clientY;
    });
    const up = e => {
      if (e.pointerId === P0.id) {
        if (e.type === 'pointerup' && moved < 5 && P1.id < 0) { const id = pick.at(e.clientX, e.clientY); if (pick.onClick) pick.onClick(id); }
        P0.id = -1; if (P1.id >= 0) { P0.id = P1.id; P0.x = P1.x; P0.y = P1.y; P1.id = -1; moved = 99; }
      } else if (e.pointerId === P1.id) { P1.id = -1; moved = 99; mid = null; }
    };
    on('pointerup', up); on('pointercancel', up); on('contextmenu', e => e.preventDefault());
    on('pointerleave', () => { if (P0.id < 0) setHover(null); });
    // On narrow layouts the page must scroll under the canvas, so a plain wheel is left alone there.
    on('wheel', e => { if (!e.ctrlKey && window.innerWidth < (o.wheelMin || 1000)) return; e.preventDefault(); st.zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0012))); }, { passive: false });
    on('keydown', e => {
      const k = e.key; if (k === 'ArrowLeft') st.orbit(-0.12, 0); else if (k === 'ArrowRight') st.orbit(0.12, 0); else if (k === 'ArrowUp') st.orbit(0, 0.08); else if (k === 'ArrowDown') st.orbit(0, -0.08);
      else if (k === '+' || k === '=') st.zoom(0.85); else if (k === '-') st.zoom(1.18); else return; e.preventDefault();
    });

    /* frames */
    // Is there a canvas to draw on right now? Reads the size directly (observers can be late) and resizes if it changed.
    function live() { const e = canvas.parentElement || canvas, w = e.clientWidth, h = e.clientHeight; if (w !== W || h !== H || !sized) { if (w > 0 && h > 0) size(); else sized = false; } return sized; }
    // advance(dt) moves everything that depends on time; present() draws it.
    function advance(dt) {
      if (!FX.reduced) st.time += dt;
      for (let i = tweens.length - 1; i >= 0; i--) {
        const tw = tweens[i]; if (tw.dead) { tweens.splice(i, 1); continue; }
        tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(ease(k)); if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
      }
      for (let i = 0; i < frameFns.length; i++) frameFns[i](dt);
      camStep(dt);
    }
    function present() {
      if (gridMesh) { gridU.uCenter.value.set(cam.x, 0, cam.z); gridMesh.position.x = cam.x; gridMesh.position.z = cam.z; }
      outlines(); draw(); st.frames++;
      if (st.labels) st.labels.place();
    }
    // One frame by hand: move time on by dt seconds and draw. The loop below calls the same two steps.
    st.render = function (dt) { if (!live()) return; advance(dt || 0); present(); };
    // Draw the current state right now, without moving time on (for tests and for a still frame after a change).
    st.renderNow = function () { if (!live()) return; applyCam(); outlines(); draw(); if (st.labels) st.labels.place(); };
    // Finish every camera move and tween at once and draw: for tests and for setup scripts of pictures.
    st.settle = function () {
      const list = tweens.splice(0); for (let i = 0; i < list.length; i++) if (!list[i].dead) { list[i].fn(1); if (list[i].done) list[i].done(); }
      if (fly.on) { Object.assign(cam, fly.b); fly.on = false; const d = fly.done; fly.done = null; if (d) d(); } else Object.assign(cam, goal);
      st.renderNow(); return st;
    };
    // The frame loop. fn(dt, seconds) runs before each draw, with dt never above 1/16 s: when frames come slower than
    // that, fn runs several times per drawn frame (up to a quarter of a second in all), so time in the scene keeps up
    // with the clock instead of running in slow motion. Nothing runs while the canvas is hidden (display none, a hidden
    // tab) or scrolled off screen.
    let raf = 0, dog = 0, onScreen = true, offCount = 0, loopFn = null, gone = false; const clock = new Float64Array(1);
    function seen() {
      if (document.hidden || !live()) return false;
      // the observer says off screen: believe it, but look for ourselves now and then in case it is late
      if (!onScreen && ++offCount % 30 === 0) { const r = canvas.getBoundingClientRect(); onScreen = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth; }
      return onScreen;
    }
    Object.defineProperty(st, 'visible', { get: seen });
    st.wake = function () { onScreen = true; offCount = 0; return st; };   // call when a hidden stage is shown again: do not wait for the observer
    function run() {
      const now = performance.now(); if (!seen()) { clock[0] = 0; return; }
      const el = clock[0] ? Math.min(0.25, Math.max(0, (now - clock[0]) / 1000)) : 0.016, n = Math.max(1, Math.ceil(el * 16 - 1e-3)), dt = el / n; clock[0] = now;
      for (let i = 0; i < n; i++) { if (loopFn) loopFn(dt, now / 1000); advance(dt); }
      present();
    }
    function frame() { if (gone) return; raf = requestAnimationFrame(frame); run(); }
    // Some hosts starve requestAnimationFrame while the page is in plain view (a headless browser taking a picture on
    // virtual time does). A slow timer notices that no frame has run for a while and runs it, so pictures show the scene
    // as it is after the time that has passed, not frozen at the first frame.
    function watch() { if (!gone && performance.now() - clock[0] > 200) run(); }
    st.loop = function (fn) { loopFn = fn || null; if (!raf) { raf = requestAnimationFrame(frame); dog = setInterval(watch, 125); } return st; };
    const ro = window.ResizeObserver ? new ResizeObserver(() => { if (live()) st.renderNow(); }) : null; if (ro) ro.observe(canvas.parentElement || canvas);
    const io = window.IntersectionObserver ? new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; }) : null; if (io) io.observe(canvas);
    st.resize = size;
    st.dispose = function () { gone = true; cancelAnimationFrame(raf); clearInterval(dog); if (ro) ro.disconnect(); if (io) io.disconnect(); if (st.id && window.__views) delete window.__views[st.id]; R.dispose(); };

    size(); applyCam();
    // For the test harness: __views[id] = { gl, renderNow, ... } (SPEC section 10).
    if (st.id) { (window.__views = window.__views || {})[st.id] = { gl, renderer: R, renderNow: st.renderNow, stage: st, setBloom: st.setBloom, stats: st.stats, get bloom() { return st.bloomActive; } }; }
    return st;
  };

  /* ---------- 5. HTML labels: never overlap, hide when there is no room ---------- */
  // el is a box laid over the canvas (class fx-labels). Tags are always wanted; pills (part names) only when their id is
  // hovered or selected, or after names(true). Placement is the same rule the link view has always used.
  FX.labels = function (stage, el, o) {
    o = o || {}; el.classList.add('fx-labels');
    const items = [], L = { items, bottom: o.bottom === undefined ? 58 : o.bottom, top: o.top || 2, gap: 4, all: false, onClick: o.onClick || null };
    let rects = new Float32Array(4 * 64), dirty = true;
    L.add = function (s) {
      const b = document.createElement('button'); b.type = 'button'; b.className = (s.kind === 'pill' ? 'fx-pill' : 'fx-tag') + (s.cls ? ' ' + s.cls : ''); b.textContent = s.text; b.dataset.id = s.id; el.appendChild(b);
      const it = { id: s.id, el: b, kind: s.kind === 'pill' ? 'pill' : 'tag', at: s.at, lift: s.lift === undefined ? 6 : s.lift, on: false, hidden: false, vis: false, w: 0, h: 0, l: -1e4, t: -1e4 };
      items.push(it); dirty = true; return it;
    };
    L.get = id => items.find(i => i.id === id);
    L.remove = function (id) { const i = items.findIndex(q => q.id === id); if (i >= 0) { items[i].el.remove(); items.splice(i, 1); } };
    L.clear = function () { items.forEach(i => i.el.remove()); items.length = 0; };
    L.setText = function (id, text) { const it = L.get(id); if (it && it.el.textContent !== text) { it.el.textContent = text; dirty = true; } };
    L.setActive = function (id) { for (let i = 0; i < items.length; i++) { const it = items[i], v = it.id === id; if (v !== it.on) { it.on = v; it.el.classList.toggle('on', v); } } };
    L.show = function (id, v) { const it = L.get(id); if (it) it.hidden = !v; };
    L.names = function (v) { L.all = !!v; };
    L.measure = function () { dirty = false; for (let i = 0; i < items.length; i++) { items[i].w = items[i].el.offsetWidth; items[i].h = items[i].el.offsetHeight; } };
    L.remeasure = () => { dirty = true; };
    function anchor(it, out) {
      const a = it.at; if (typeof a === 'function') return a(out) || out; if (a.isObject3D) return a.getWorldPosition(out); return toV(a, out);
    }
    function free(l, t, w, h, n, H) {
      if (t < L.top || t + h > H - L.bottom) return false; const g = L.gap;
      for (let i = 0; i < n; i++) { const q = i * 4; if (l < rects[q] + rects[q + 2] + g && rects[q] < l + w + g && t < rects[q + 1] + rects[q + 3] + g && rects[q + 1] < t + h + g) return false; }
      return true;
    }
    L.place = function () {
      if (dirty) L.measure();
      const W = stage.w, H = stage.h, pk = stage.pick; let n = 0;
      if (rects.length < items.length * 4) rects = new Float32Array(items.length * 8);
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < items.length; i++) {
        const it = items[i], hot = it.on || it.id === pk.hovered || it.id === pk.selected;
        if ((hot ? 0 : it.kind === 'tag' ? 1 : 2) !== pass) continue;        // the chosen thing first, then block names, then other part names
        let vis = !it.hidden && it.w > 0 && (it.kind === 'tag' || hot || L.all), l = 0, t = 0;
        if (vis) { stage.project(anchor(it, _v), _p); vis = _p.z < 1 && _p.x > 0 && _p.x < W && _p.y > 0 && _p.y < H; }
        if (vis) {
          l = clamp(_p.x - it.w / 2, 3, W - it.w - 3); const t0 = _p.y - it.h - it.lift; vis = false;
          for (let k = 0; k < 9 && !vis; k++) { if (free(l, t0 - k * 13, it.w, it.h, n, H)) { t = t0 - k * 13; vis = true; } else if (k && free(l, t0 + k * 13, it.w, it.h, n, H)) { t = t0 + k * 13; vis = true; } }
        }
        if (vis) {
          const q = n++ * 4; rects[q] = l; rects[q + 1] = t; rects[q + 2] = it.w; rects[q + 3] = it.h;
          if (Math.abs(l - it.l) > 0.25 || Math.abs(t - it.t) > 0.25) { it.l = l; it.t = t; it.el.style.transform = 'translate(' + l.toFixed(1) + 'px,' + t.toFixed(1) + 'px)'; }
        }
        if (vis !== it.vis) { it.vis = vis; it.el.style.visibility = vis ? 'visible' : 'hidden'; }
      }
    };
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; if (L.onClick) L.onClick(id); else if (stage.pick.onClick) stage.pick.onClick(id); });
    el.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b && stage.pick.has(b.dataset.id)) stage.pick.hover(b.dataset.id); });
    el.addEventListener('pointerout', e => { const b = e.target.closest('button'); if (b && stage.pick.hovered === b.dataset.id) stage.pick.hover(null); });
    const small = () => { el.classList.toggle('fx-small', stage.w < 560); dirty = true; }; small();
    stage.onResize(small); if (document.fonts && document.fonts.ready) document.fonts.ready.then(L.remeasure);
    stage.labels = L; return L;
  };

  // Zoom buttons: adds + and - (44 px touch targets) to el, the button row of a view (class fx-cam). Returns [plus, minus].
  FX.zoomButtons = function (stage, el) {
    el.classList.add('fx-cam');
    const mk = (text, label, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label); b.addEventListener('click', () => stage.zoom(f)); el.appendChild(b); return b; };
    const turn = (text, label, dy, dp) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label); b.title = label; b.addEventListener('click', () => stage.orbit(dy, dp)); el.appendChild(b); return b; };
    const out = [mk('+', 'Zoom in', 0.8), mk('\u2212', 'Zoom out', 1.25)];
    turn('\u21ba', 'Turn left', -0.35, 0); turn('\u21bb', 'Turn right', 0.35, 0); turn('\u2912', 'Look from higher', 0, 0.2); turn('\u2913', 'Look from lower', 0, -0.2);
    return out;
  };

  /* ---------- 6. materials and text ---------- */
  let brushedTex = null;
  function brushed() {                                    // fine horizontal streaks, drawn once on a canvas
    if (brushedTex) return brushedTex;
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, 512, 512);
    let s = 777; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5200; i++) {
      const y = rnd() * 512, w = 60 + rnd() * 380, x0 = rnd() * 512, hgt = 0.5 + rnd() * 0.9;
      x.fillStyle = 'rgba(' + (rnd() > 0.5 ? '255,255,255,' : '0,0,0,') + (0.02 + rnd() * 0.06).toFixed(3) + ')'; x.fillRect(x0, y, w, hgt); x.fillRect(x0 - 512, y, w, hgt);
    }
    brushedTex = new THREE.CanvasTexture(c); brushedTex.wrapS = brushedTex.wrapT = THREE.RepeatWrapping; brushedTex.anisotropy = 4; return brushedTex;
  }
  const opt = (v, d) => v === undefined ? d : v;
  // Adds a view-angle rim to three's physical material: faces seen edge-on glow a little, like real glass catching light.
  function glassHook(rim) {
    return function (sh) {
      sh.uniforms.fxRimColor = rim.color; sh.uniforms.fxRimK = rim.k;
      sh.fragmentShader = 'uniform vec3 fxRimColor; uniform float fxRimK;\n' + sh.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
        'float fxRim = pow(1.0 - saturate(abs(dot(normalize(normal), normalize(vViewPosition)))), 2.4) * fxRimK;\n\tgl_FragColor = vec4(outgoingLight + fxRimColor * fxRim, saturate(diffuseColor.a + fxRim));');
    };
  }
  FX.mat = {
    // Dark glass: you see through the body, reflections stay bright, and the silhouette catches a soft rim of light.
    // clear 0 = solid, 1 = nearly invisible. rim = colour of the rim light, rimStrength 0..1.
    glass(o) {
      o = o || {};
      const m = new THREE.MeshPhysicalMaterial({ color: opt(o.color, PAL.glass), metalness: 0, roughness: opt(o.roughness, 0.1), transmission: opt(o.clear, 0.8), transparent: true, envMapIntensity: opt(o.env, 1.6), depthWrite: false });
      const rim = m.userData.fxRim = { color: { value: new THREE.Color(opt(o.rim, PAL.edge)) }, k: { value: opt(o.rimStrength, 0.55) } };
      m.onBeforeCompile = glassHook(rim); return m;
    },
    metal(o) { o = o || {}; const t = brushed(); return new THREE.MeshStandardMaterial({ color: opt(o.color, PAL.metal), metalness: 1, roughness: opt(o.roughness, 0.55), roughnessMap: t, map: t, envMapIntensity: opt(o.env, 1.3) }); },
    dark(o) { o = o || {}; return new THREE.MeshStandardMaterial({ color: opt(o.color, PAL.chip), metalness: 0.6, roughness: opt(o.roughness, 0.42), envMapIntensity: opt(o.env, 0.3) }); },
    // A surface that is its own light. FX.setGlow(m, 0..1) dims it to a faint ember, never to black.
    glow(color, level) { const m = new THREE.MeshBasicMaterial(); m.userData.fxBase = new THREE.Color(color); FX.setGlow(m, opt(level, 1)); return m; }
  };
  FX.setGlow = function (m, level, color) { const b = m.userData.fxBase; if (color !== undefined) b.setHex(color); m.color.copy(b).multiplyScalar(0.1 + 0.9 * clamp(level, 0, 1)); };

  // Small text that always faces the camera. For pin names only. A leading ~ draws a bar over the text (Q-bar).
  const texts = {};
  function textEntry(str, color, weight) {
    const key = str + '|' + color + '|' + weight; if (texts[key]) return texts[key];
    const c = document.createElement('canvas'), x = c.getContext('2d'), bar = str[0] === '~', s = bar ? str.slice(1) : str, e = { tex: null, aspect: 1, sprites: [] };
    e.draw = function () {
      const font = weight + ' 64px Overpass, "Segoe UI", system-ui, sans-serif'; x.font = font; const w = Math.ceil(x.measureText(s).width) + 20;
      c.width = w; c.height = 96; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(s, w / 2, 52);
      if (bar) x.fillRect(10, 12, w - 20, 6);
      e.aspect = w / 96; if (e.tex) e.tex.needsUpdate = true; e.sprites.forEach(sp => { sp.scale.x = sp.scale.y * e.aspect; });
    };
    e.draw(); e.tex = new THREE.CanvasTexture(c); e.tex.minFilter = THREE.LinearFilter; e.tex.generateMipmaps = false; return texts[key] = e;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const k in texts) texts[k].draw(); });
  FX.text = function (str, o) {
    o = o || {}; const e = textEntry(String(str), o.color || PAL.text, o.weight || 600), size = o.size || 0.3;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: e.tex, transparent: true, depthWrite: false }));
    sp.scale.set(size * e.aspect, size, 1); sp.renderOrder = 4; e.sprites.push(sp); return sp;
  };

  /* ---------- 7. paths, wires and particles ---------- */
  // A path is a polyline (or THREE.Curve) cut into pieces no longer than step, with the distance along it at each sample.
  // round > 0 rounds the corners with that radius.
  FX.path = function (pts, o) {
    o = o || {}; const step = o.step || 0.1, raw = [];
    if (pts && pts.getSpacedPoints) pts.getSpacedPoints(Math.max(2, Math.ceil(pts.getLength() / step))).forEach(p => raw.push(p.x, p.y, p.z));
    else {
      const P = pts.map(p => toV(p, V3())), r = o.round || 0, c = [P[0]];
      if (o.closed) P.push(P[0].clone());
      for (let i = 1; i < P.length - 1; i++) {
        const a = P[i - 1], b = P[i], d = P[i + 1], la = b.distanceTo(a), ld = b.distanceTo(d), k = Math.min(r, la / 2, ld / 2);
        if (!(k > 1e-4)) { c.push(b); continue; }
        const p0 = b.clone().lerp(a, k / la), p1 = b.clone().lerp(d, k / ld);
        for (let j = 0; j <= 6; j++) { const t = j / 6, u = 1 - t; c.push(V3(u * u * p0.x + 2 * u * t * b.x + t * t * p1.x, u * u * p0.y + 2 * u * t * b.y + t * t * p1.y, u * u * p0.z + 2 * u * t * b.z + t * t * p1.z)); }
      }
      c.push(P[P.length - 1]);
      for (let i = 0; i < c.length - 1; i++) {
        const a = c[i], b = c[i + 1], len = a.distanceTo(b); if (len < 1e-6) continue; const m = Math.max(1, Math.ceil(len / step));
        for (let j = 0; j < m; j++) raw.push(lerp(a.x, b.x, j / m), lerp(a.y, b.y, j / m), lerp(a.z, b.z, j / m));
      }
      const e = c[c.length - 1]; raw.push(e.x, e.y, e.z);
    }
    const n = raw.length / 3, P = new Float32Array(raw), S = new Float64Array(n);
    for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]);
    const L = S[n - 1];
    return { n, P, S, length: L,
      // point at distance s along the path (clamped to its ends), written into out
      at(s, out) {
        if (s <= 0) return out.set(P[0], P[1], P[2]); if (s >= L) return out.set(P[n * 3 - 3], P[n * 3 - 2], P[n * 3 - 1]);
        let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
        const t = (s - S[lo]) / (S[hi] - S[lo]), a = lo * 3, b = hi * 3;
        return out.set(P[a] + (P[b] - P[a]) * t, P[a + 1] + (P[b + 1] - P[a + 1]) * t, P[a + 2] + (P[b + 2] - P[a + 2]) * t);
      } };
  };
  // A thin luminous wire. Unlit it shows its off colour; paint(f) lights it where f(distance) is high.
  FX.wire = function (pts, o) {
    o = o || {}; const path = pts && pts.S ? pts : FX.path(pts, o), n = path.n, P = path.P, S = path.S, segs = new Float32Array((n - 1) * 6), arc = new Float32Array((n - 1) * 2);
    for (let i = 0; i < n - 1; i++) { for (let k = 0; k < 6; k++) segs[i * 6 + k] = P[i * 3 + k]; arc[i * 2] = S[i]; arc[i * 2 + 1] = S[i + 1]; }
    const color = opt(o.color, PAL.ref), ch = chan(color, opt(o.off, PAL.wire), opt(o.level, 0));
    const mesh = lineMesh(strokeGeo(segs, 3, arc, true), ch, { width: opt(o.width, 0.06), minPx: opt(o.minPx, 1.5), dash: o.dash, core: opt(o.core, 0.35), lvl: true });
    const g = new THREE.Group(), lvl = mesh.geometry.attributes.lvl, A = lvl.array, val = new Float32Array(n); let painted = false; g.add(mesh);
    // copy the per-sample levels in val to the mesh
    function commit() {
      for (let i = 0, q = 0; i < n - 1; i++, q += 4) { const a = val[i], b = val[i + 1]; A[q] = A[q + 1] = a > 0 ? (a < 1 ? a : 1) : 0; A[q + 2] = A[q + 3] = b > 0 ? (b < 1 ? b : 1) : 0; }
      lvl.needsUpdate = true; if (!painted) { painted = true; ch.uLevel.value = 1; }
    }
    return { object: g, mesh, ch, color, path, n, P, S, L: val, length: path.length, at: path.at, commit,
      // f(s, arg) -> brightness 0..1 at distance s from the start. Call every frame with a function made once.
      paint(f, arg) { for (let i = 0; i < n; i++) val[i] = f(S[i], arg); commit(); },
      // the whole wire at one brightness
      setLevel(v) { if (painted) { A.fill(1); lvl.needsUpdate = true; painted = false; } ch.uLevel.value = clamp(v, 0, 1); },
      setColor(hex) { ch.uColor.value.setHex(hex); this.color = hex; }, setFade(v) { ch.uFade.value = v; } };
  };
  // Bright dots riding a wire, evenly spaced. set(shift, f): dot i sits at (i * gap + shift) along the wire and its
  // brightness is f(s). Pass shift = speed * signal time so the dots move exactly with the signal.
  FX.pulses = function (wire, o) {
    o = o || {}; const L = wire.length, n = o.count || Math.max(2, Math.round(L / (o.spacing || 0.3))), gap = L / n, fade = opt(o.fade, Math.min(gap, 0.3));
    const pts = dotCloud(n, opt(o.color, wire.color), opt(o.size, 0.11), opt(o.minPx, 2.5)), P = pts.geometry.attributes.position, A = pts.geometry.attributes.lvl;
    wire.object.add(pts);
    return { object: pts, count: n, gap,
      set(shift, f, arg) {
        let s0 = shift % gap; if (s0 < 0) s0 += gap; const p = P.array, a = A.array;
        for (let i = 0; i < n; i++) {
          const s = s0 + i * gap, e = Math.min(s, L - s) / fade; wire.at(s, _v); p[i * 3] = _v.x; p[i * 3 + 1] = _v.y; p[i * 3 + 2] = _v.z;
          const v = f ? f(s, arg) : 1; a[i] = (v > 0 ? (v < 1 ? v : 1) : 0) * (e < 1 ? e : 1);
        }
        P.needsUpdate = A.needsUpdate = true;
      },
      setColor(hex) { pts.material.uniforms.uColor.value.setHex(hex); } };
  };
  // Charge moving along a path. update(dt, rate): rate is the signed speed in world units per second (+ runs start to end,
  // - runs back); brightness follows |rate| / full. No current, no particles.
  FX.flow = function (where, o) {
    o = o || {}; const path = where.S ? where : FX.path(where, o), L = path.length, n = o.count || Math.max(3, Math.round(L * opt(o.density, 5))), full = o.full || 1, spread = opt(o.spread, 0.035), fade = opt(o.fade, Math.min(0.3, L / 4));
    const pts = dotCloud(n, opt(o.color, PAL.charge), opt(o.size, 0.09), opt(o.minPx, 2.2)), P = pts.geometry.attributes.position, A = pts.geometry.attributes.lvl, ph = new Float32Array(n), jit = new Float32Array(n * 4);
    let s = 4242; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { ph[i] = (i + rnd() * 0.8) / n; jit[i * 4] = (rnd() - 0.5) * 2 * spread; jit[i * 4 + 1] = (rnd() - 0.5) * 2 * spread; jit[i * 4 + 2] = (rnd() - 0.5) * 2 * spread; jit[i * 4 + 3] = 0.5 + 0.5 * rnd(); }
    if (where.object) where.object.add(pts);
    const state = new Float64Array(1); let dark = true;                // brightness now (in a typed array so writing it allocates nothing)
    return { object: pts, count: n,
      update(dt, rate) {
        const want = Math.min(1, Math.abs(rate) / full), vis = state[0] += (want - state[0]) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 0);
        if (vis < 0.004 && dark) return; dark = vis < 0.004;
        const adv = rate * dt / L, p = P.array, a = A.array;
        for (let i = 0; i < n; i++) {
          let u = ph[i] + adv; u -= Math.floor(u); ph[i] = u; const d = u * L, e = Math.min(d, L - d) / fade; path.at(d, _v);
          p[i * 3] = _v.x + jit[i * 4]; p[i * 3 + 1] = _v.y + jit[i * 4 + 1]; p[i * 3 + 2] = _v.z + jit[i * 4 + 2]; a[i] = vis * jit[i * 4 + 3] * (e < 1 ? e : 1);
        }
        P.needsUpdate = A.needsUpdate = true;
      },
      setColor(hex) { pts.material.uniforms.uColor.value.setHex(hex); } };
  };
  // A glowing level in a glass tube. set(0..1).
  FX.meter = function (o) {
    o = o || {}; const h = o.height || 2, r = o.radius || 0.16, g = new THREE.Group(), glass = FX.mat.glass({ clear: 0.88 }), metal = FX.mat.metal(), col = FX.mat.glow(opt(o.color, PAL.charge)), top = FX.mat.glow(0xffffff);
    glass.side = THREE.DoubleSide;
    const add = (geo, m, y) => { const q = new THREE.Mesh(geo, m); q.position.y = y; g.add(q); return q; };
    add(new THREE.CylinderGeometry(r, r, h, 28, 1, true), glass, h / 2).renderOrder = 1;
    add(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.06, 28), metal, 0.03); add(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.06, 28), metal, h + 0.03);
    const column = add(new THREE.CylinderGeometry(r * 0.58, r * 0.58, 1, 20), col, 0), cap = add(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.03, 20), top, 0), tk = [];
    for (let k = 0; k <= 4; k++) { const y = 0.06 + (h - 0.06) * k / 4; tk.push(r * 1.35, y, 0, r * 1.35 + (k % 2 ? 0.07 : 0.13), y, 0); }
    const ticks = FX.lines(tk, { color: PAL.ink, width: 0.025 }); g.add(ticks.object);
    const m = { object: g, height: h, value: 0,
      set(v) { v = clamp(v, 0, 1); m.value = v; const y = 0.06 + (h - 0.06) * v; column.scale.y = Math.max(0.001, y - 0.06); column.position.y = 0.06 + (y - 0.06) / 2; cap.position.y = y; FX.setGlow(col, 0.75 + 0.25 * v); },
      setColor(hex) { FX.setGlow(col, 0.75 + 0.25 * m.value, hex); } };
    m.set(opt(o.value, 0.5)); return m;
  };

  /* ---------- 8. schematic symbols (glowing line art, textbook shapes) ---------- */
  // Every symbol is drawn flat in its own x-y plane on a grid of 1 unit, with pins on grid or half-grid points.
  // It returns { group, pins, set(v), ... }. Layers: 'ink' never changes; 'live' goes from its off colour to the symbol's
  // colour as set(v) goes 0..1.
  const PT = (x, y) => ({ x, y }), HALF = Math.PI / 2;
  function symbol(kind, o, pins, bounds) {
    const s = { kind, group: new THREE.Group(), pins, p: pins, bounds, layers: {}, width: opt(o.width, 0.05), color: opt(o.color, PAL.charge), ink: opt(o.ink, PAL.ink) };
    s.layer = function (name, pen, color, off, level, alpha) {
      const ch = chan(color, off, level);
      if (pen.s.length) s.group.add(lineMesh(strokeGeo(pen.s, 2), ch, { width: s.width, core: name === 'ink' ? 0 : 0.3 }));
      if (pen.f.length) s.group.add(fillMesh(pen.f, ch, alpha));
      return s.layers[name] = ch;
    };
    s.inkL = pen => s.layer('ink', pen, s.ink, s.ink, 1);
    s.live = (pen, off) => s.layer('live', pen, s.color, off === undefined ? s.ink : off, opt(o.level, 0));
    s.set = function (v) { s.layers.live.uLevel.value = clamp(v, 0, 1); return s; };
    s.setColor = function (hex) { s.color = hex; s.layers.live.uColor.value.setHex(hex); return s; };
    s.name = function (text, x, y, size) { const t = FX.text(text, { size: size || 0.3 }); t.position.set(x, y, 0.03); s.group.add(t); return t; };
    return s;
  }
  // MOSFET. Pins g, d, s. NMOS: drain on top, arrow on the source pointing out. PMOS: source on top, arrow pointing in
  // (style 'arrow', the analog textbook way), or a bubble on the gate (style 'bubble', the digital way), or 'both' (the PMOS default).
  // set(0..1) is how hard it conducts: the channel and its two leads light up. setGate(0..1) lights the gate.
  function mos(kind, o) {
    o = o || {}; const p = kind === 'pmos', style = o.style || (p ? 'both' : 'arrow'), bub = p && style !== 'arrow';
    const s = symbol(kind, o, p ? { g: PT(-1, 0), s: PT(0, 1), d: PT(0, -1) } : { g: PT(-1, 0), d: PT(0, 1), s: PT(0, -1) }, [-1, -1, 0.14, 1]);
    const gate = new Pen().line(-1, 0, bub ? -0.63 : -0.45, 0).line(-0.45, -0.4, -0.45, 0.4); if (bub) gate.circle(-0.54, 0, 0.09);
    const body = new Pen().line(-0.29, -0.52, -0.29, 0.52).path(-0.29, 0.36, 0, 0.36, 0, 1).path(-0.29, -0.36, 0, -0.36, 0, -1);
    const head = new Pen(); if (style !== 'bubble') { if (p) head.arrow(-0.27, 0.36, Math.PI, 0.31); else head.arrow(0.03, -0.36, 0, 0.31); }
    const gt = s.layer('gate', gate, opt(o.gateColor, s.color), s.ink, 0); s.layer('live', body, s.color, dimHex(s.ink, 0.5), opt(o.level, 0));
    // the arrow tells NMOS from PMOS, so it stays readable when the channel is off
    const hd = head.f.length ? s.layer('head', head, s.color, dimHex(s.ink, 1.35), opt(o.level, 0)) : null, set0 = s.set, col0 = s.setColor;
    if (hd) { s.set = function (v) { hd.uLevel.value = clamp(v, 0, 1); return set0(v); }; s.setColor = function (hex) { hd.uColor.value.setHex(hex); return col0(hex); }; }
    s.setGate = function (v) { gt.uLevel.value = clamp(v, 0, 1); return s; };
    s.setGateColor = function (hex) { gt.uColor.value.setHex(hex); return s; };
    if (o.names) { s.name('G', -0.78, 0.24, 0.26); s.name('D', 0.24, p ? -0.78 : 0.78, 0.26); s.name('S', 0.24, p ? 0.78 : -0.78, 0.26); }
    return s;
  }
  // Two-terminal parts stand upright: pin a on top (0, 1), pin b below (0, -1). Rotate when placing for a lying part.
  function two(kind, o, draw, bounds) { o = o || {}; const s = symbol(kind, o, { a: PT(0, 1), b: PT(0, -1) }, bounds || [-0.5, -1, 0.5, 1]); draw(s, o); return s; }
  function inverter(kind, o) {
    o = o || {}; const bub = kind === 'inverter', s = symbol(kind, o, { in: PT(-1, 0), out: PT(1, 0) }, [-1, -0.6, 1, 0.6]);
    s.inkL(new Pen().line(-1, 0, -0.55, 0));
    const b = new Pen().path(-0.55, 0.55, -0.55, -0.55, 0.38, 0, -0.55, 0.55); if (bub) b.circle(0.48, 0, 0.1); b.line(bub ? 0.58 : 0.38, 0, 1, 0); s.live(b); return s;
  }
  function gate2(kind, o) {
    o = o || {}; const bub = kind === 'nand', s = symbol(kind, o, { a: PT(-1.5, 0.5), b: PT(-1.5, -0.5), out: PT(1.5, 0) }, [-1.5, -0.8, 1.5, 0.8]);
    s.inkL(new Pen().line(-1.5, 0.5, -0.75, 0.5).line(-1.5, -0.5, -0.75, -0.5));
    const b = new Pen().path(0, 0.75, -0.75, 0.75, -0.75, -0.75, 0, -0.75).arc(0, 0, 0.75, -HALF, HALF); if (bub) b.circle(0.86, 0, 0.11); b.line(bub ? 0.97 : 0.75, 0, 1.5, 0); s.live(b); return s;
  }
  FX.sym = {
    nmos: o => mos('nmos', o), pmos: o => mos('pmos', o),
    resistor: o => two('resistor', o, s => { s.live(new Pen().path(0, 1, 0, 0.6, 0.2, 0.5, -0.2, 0.3, 0.2, 0.1, -0.2, -0.1, 0.2, -0.3, -0.2, -0.5, 0, -0.6, 0, -1)); }),
    // set(0..1) is the stored charge: the plates light and a glowing fill rises between them
    capacitor: o => two('capacitor', o, (s, q) => {
      s.live(new Pen().line(0, 1, 0, 0.16).line(0, -0.16, 0, -1).line(-0.45, 0.16, 0.45, 0.16).line(-0.45, -0.16, 0.45, -0.16));
      const ch = chan(s.color, s.color, 1), fill = fillMesh(new Pen().quad(-0.41, 0, 0.41, 1).f, ch, 0.5), plates = s.layers.live; fill.position.y = -0.135; s.group.add(fill); s.layers.fill = ch;
      s.set = function (v) { v = clamp(v, 0, 1); plates.uLevel.value = v; fill.scale.y = Math.max(0.001, v * 0.27); fill.visible = v > 0.004; return s; };
      s.setColor = function (hex) { s.color = hex; plates.uColor.value.setHex(hex); ch.uColor.value.setHex(hex); ch.uOff.value.setHex(hex); return s; };
      s.set(opt(q.level, 0));
    }),
    inductor: o => two('inductor', o, s => { s.live(new Pen().line(0, 1, 0, 0.72).arc(0, 0.54, 0.18, HALF, -HALF).arc(0, 0.18, 0.18, HALF, -HALF).arc(0, -0.18, 0.18, HALF, -HALF).arc(0, -0.54, 0.18, HALF, -HALF).line(0, -0.72, 0, -1)); }),
    // on-chip spiral inductor seen from above: eight-sided turns, with the dashed underpass that brings the inner end out
    spiral: function (o) {
      o = o || {}; const s = symbol('spiral', o, { a: PT(-0.5, -1.5), b: PT(0.5, -1.5) }, [-1.05, -1.5, 1.05, 1.05]), n = 18, a0 = -5 * Math.PI / 8, pen = new Pen(), pts = [-0.5, -1.5, -0.5, -1.12];
      for (let k = 0; k <= n; k++) { const r = 1 - 0.58 * k / n, a = a0 + k * Math.PI / 4; pts.push(r * Math.cos(a), r * Math.sin(a)); }
      pen.path.apply(pen, pts); const ch = s.live(pen), ex = pts[pts.length - 2], ey = pts[pts.length - 1];
      const under = lineMesh(strokeGeo([ex, ey, 0.5, -0.42, 0.5, -0.42, 0.5, -1.5], 2, [0, 0.3, 0.3, 1.38]), ch, { width: s.width, dash: 0.16 }); s.group.add(under); return s;
    },
    // a capacitor you can tune: capacitor with an arrow through it
    varactor: o => two('varactor', o, s => { s.live(new Pen().line(0, 1, 0, 0.16).line(0, -0.16, 0, -1).line(-0.45, 0.16, 0.45, 0.16).line(-0.45, -0.16, 0.45, -0.16).line(-0.46, -0.44, 0.34, 0.32).arrow(0.47, 0.44, Math.atan2(0.76, 0.8), 0.19)); }, [-0.55, -1, 0.55, 1]),
    // current source: the arrow points from pin a to pin b (the way the current goes)
    isource: o => two('isource', o, s => { s.live(new Pen().line(0, 1, 0, 0.45).line(0, -0.45, 0, -1).circle(0, 0, 0.45).line(0, 0.25, 0, -0.08).arrow(0, -0.28, -HALF, 0.21)); }),
    crystal: o => two('crystal', o, s => { s.live(new Pen().line(0, 1, 0, 0.3).line(0, -0.3, 0, -1).line(-0.36, 0.3, 0.36, 0.3).line(-0.36, -0.3, 0.36, -0.3).rect(-0.45, -0.15, 0.45, 0.15)); }),
    // switch: set(0) open, set(1) closed
    switch: o => two('switch', o, (s, q) => {
      s.inkL(new Pen().line(0, 1, 0, 0.44).line(0, -0.44, 0, -1).circle(0, 0.38, 0.06).circle(0, -0.38, 0.06));
      const ch = chan(s.color, s.ink, 0), arm = lineMesh(strokeGeo([0, 0.05, 0, 0.74], 2), ch, { width: s.width }); arm.position.y = -0.38; s.group.add(arm); s.layers.live = ch;
      s.set = function (v) { v = clamp(v, 0, 1); ch.uLevel.value = v; arm.rotation.z = -(1 - v) * 0.6; return s; }; s.set(opt(q.level, 0));
    }),
    ground: function (o) { o = o || {}; const s = symbol('ground', o, { a: PT(0, 0) }, [-0.4, -0.62, 0.4, 0]); s.live(new Pen().line(0, 0, 0, -0.3).line(-0.36, -0.3, 0.36, -0.3).line(-0.23, -0.44, 0.23, -0.44).line(-0.1, -0.58, 0.1, -0.58)); return s; },
    // supply rail: a bar on a stub. opts.name (for example 'VDD') adds a small text above it.
    vdd: function (o) { o = o || {}; const s = symbol('vdd', o, { a: PT(0, 0) }, [-0.4, 0, 0.4, 0.34]); s.live(new Pen().line(0, 0, 0, 0.3).line(-0.36, 0.3, 0.36, 0.3)); if (o.name) s.name(o.name, 0, 0.58, 0.28); return s; },
    inverter: o => inverter('inverter', o), buffer: o => inverter('buffer', o),
    nand: o => gate2('nand', o), and: o => gate2('and', o),
    // D flip-flop: pins d, clk (with the edge triangle), q, qb, r (reset, below). set(0..1) lights the state lamp and Q.
    dff: function (o) {
      o = o || {}; const s = symbol('dff', o, { d: PT(-1.5, 0.5), clk: PT(-1.5, -0.5), q: PT(1.5, 0.5), qb: PT(1.5, -0.5), r: PT(0, -1.5) }, [-1.5, o.reset === false ? -1 : -1.5, 1.5, 1]);
      const ink = new Pen().rect(-1, -1, 1, 1).line(-1.5, 0.5, -1, 0.5).line(-1.5, -0.5, -1, -0.5).line(1, -0.5, 1.5, -0.5).path(-1, -0.3, -0.76, -0.5, -1, -0.7).circle(0, 0, 0.27);
      if (o.reset !== false) ink.line(0, -1.5, 0, -1); s.inkL(ink);
      s.live(new Pen().line(1, 0.5, 1.5, 0.5).disc(0, 0, 0.2), dimHex(s.ink, 0.3));
      if (o.names !== false) { s.name('D', -0.72, 0.5); s.name('Q', 0.72, 0.5); s.name('~Q', 0.7, -0.5); if (o.reset !== false) s.name('R', 0, -0.74, 0.26); }
      return s;
    },
    // delay element: a box holding the delay-line mark
    delay: function (o) { o = o || {}; const s = symbol('delay', o, { in: PT(-1, 0), out: PT(1, 0) }, [-1, -0.45, 1, 0.45]); s.live(new Pen().line(-1, 0, -0.6, 0).rect(-0.6, -0.4, 0.6, 0.4).line(0.6, 0, 1, 0).line(-0.28, -0.17, -0.28, 0.17).line(0.28, -0.17, 0.28, 0.17).line(-0.28, 0, 0.28, 0)); return s; },
    // junction dot
    node: function (o) { o = o || {}; const s = symbol('node', o, { a: PT(0, 0) }, [-0.12, -0.12, 0.12, 0.12]); s.live(new Pen().disc(0, 0, 0.09)); return s; },
    // open terminal, where a signal enters or leaves the drawing. opts.name adds a small text above it.
    port: function (o) { o = o || {}; const s = symbol('port', o, { a: PT(0, 0) }, [-0.15, -0.15, 0.15, 0.15]); s.live(new Pen().circle(0, 0, 0.13)); if (o.name) s.name(o.name, 0, 0.42, 0.28); return s; }
  };

  /* ---------- 9. schematic sheet and wire router ---------- */
  // Corner-to-corner wiring on a grid. list holds pins ({x, y}) or [x, y] points; where two neighbours are not in line
  // an elbow is added. 'h' (default) leaves the earlier point sideways first, 'v' leaves it up or down first; put the
  // letter in the list before the point it should apply to.
  FX.route = function (list) {
    const out = []; let mode = 'h', prev = null;
    for (let i = 0; i < list.length; i++) {
      const it = list[i]; if (it === 'h' || it === 'v') { mode = it; continue; }
      const x = Array.isArray(it) ? it[0] : it.x, y = Array.isArray(it) ? it[1] : it.y;
      if (prev && Math.abs(prev[0] - x) > 1e-6 && Math.abs(prev[1] - y) > 1e-6) out.push(mode === 'h' ? [x, prev[1]] : [prev[0], y]);
      out.push(prev = [x, y]);
    }
    return out;
  };
  // A flat sheet for a schematic: origin at its centre, x right, y up, 1 unit per grid step. Stand it up or tilt it by
  // turning sheet.group. opts: w, h, stage (needed for pick ids), backing, frame.
  FX.sheet = function (o) {
    o = o || {}; const w = o.w || 10, h = o.h || 6, g = new THREE.Group(), uFade = new Num(1), sprites = [], sh = { group: g, w, h, stage: o.stage || null, symbols: [], wires: [], opacity: 1 };
    function adopt(obj) { obj.traverse(c => { if (c.isSprite) sprites.push(c); else if (c.material && c.material.uniforms && c.material.uniforms.uFade) c.material.uniforms.uFade = uFade; }); }
    if (o.backing !== false) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(opt(o.color, PAL.edge)) }, uHalf: { value: new THREE.Vector2(w / 2, h / 2) }, uFade, uAlpha: { value: opt(o.alpha, 0.045) } },
        vertexShader: SHEET_V, fragmentShader: SHEET_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { derivatives: true } }));
      m.position.z = -0.03; m.renderOrder = 1; g.add(m);
      // a dark pane behind the drawing: what stands behind the sheet must not show through its lines and words.
      // It writes depth, so glowing lines behind it (drawn later) are hidden too. It also stops clicks reaching what it hides.
      const veil = sh.veil = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x02080d, transparent: true, opacity: 0, depthWrite: false }));
      veil.position.z = -0.06; veil.renderOrder = 0.5; g.add(veil); if (sh.stage) sh.stage.pick.add('veil~' + veil.id, veil);
    }
    if (o.frame !== false) {
      const x = w / 2, y = h / 2, k = Math.min(0.6, w / 6, h / 6), f = FX.lines([-x, y - k, 0, -x, y, 0, -x, y, 0, -x + k, y, 0, x - k, y, 0, x, y, 0, x, y, 0, x, y - k, 0, x, -y + k, 0, x, -y, 0, x, -y, 0, x - k, -y, 0, -x + k, -y, 0, -x, -y, 0, -x, -y, 0, -x, -y + k, 0], { color: PAL.edge, width: 0.04 });
      g.add(f.object); adopt(f.object);
    }
    // Place a symbol with its origin at (x, y). opts: rot (degrees, anticlockwise), mirror (flip left-right first),
    // scale, id (register for picking; needs sheet.stage). Afterwards sym.p.<pin> is that pin in sheet coordinates.
    sh.put = function (s, x, y, q) {
      q = q || {}; const k = q.scale || 1, r = (q.rot || 0) * Math.PI / 180, mx = q.mirror ? -1 : 1, c = Math.cos(r), sn = Math.sin(r);
      s.group.position.set(x, y, 0); s.group.rotation.z = r; s.group.scale.set(k * mx, k, k); g.add(s.group); adopt(s.group); sh.symbols.push(s);
      s.p = {}; for (const n in s.pins) { const px = s.pins[n].x * k * mx, py = s.pins[n].y * k; s.p[n] = { x: +(x + px * c - py * sn).toFixed(4), y: +(y + px * sn + py * c).toFixed(4) }; }
      if (q.id !== undefined && sh.stage) { const b = s.bounds; s.id = q.id; sh.stage.pick.box(q.id, s.group, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0], [b[2] - b[0] + 0.16, b[3] - b[1] + 0.16, 0.04]); }
      return s;
    };
    // A wire through the listed pins and points (see FX.route). Returns an FX.wire: paint it, ride pulses on it.
    sh.wire = function (list, q) {
      q = q || {}; const pts = FX.route(list).map(p => [p[0], p[1], 0]);
      const wr = FX.wire(pts, Object.assign({ step: 0.12, width: 0.05, off: 0x3c6b75, color: PAL.ref }, q)); g.add(wr.object); adopt(wr.object); sh.wires.push(wr); return wr;
    };
    sh.dot = function (at, q) { const p = Array.isArray(at) ? { x: at[0], y: at[1] } : at; return sh.put(FX.sym.node(q), p.x, p.y); };
    sh.text = function (str, x, y, q) { const t = FX.text(str, q); t.position.set(x, y, 0.03); g.add(t); sprites.push(t); t.material.opacity = sh.opacity; return t; };
    sh.add = function (obj) { g.add(obj); adopt(obj); return obj; };
    // 0..1 for the whole drawing (symbols, wires, text), for fading a hologram in
    sh.setOpacity = function (v) { sh.opacity = uFade.value = v; if (sh.veil) { sh.veil.material.opacity = 0.93 * v; sh.veil.material.depthWrite = v > 0.6; } for (let i = 0; i < sprites.length; i++) sprites[i].material.opacity = v; };
    // Keep the words readable when the sheet is drawn small: px is how many screen pixels one sheet unit covers now.
    // Words shorter than about 17 px (an 11 px letter size) grow up to 2.1 times. Cheap to call every frame.
    let wordsAt = 0;
    sh.legible = function (px) {
      const q = Math.round(px * 2) / 2; if (q === wordsAt || !(q > 0)) return; wordsAt = q;
      for (let i = 0; i < sprites.length; i++) { const p = sprites[i], u = p.userData, a = p.scale.x / p.scale.y; if (u.h0 === undefined) u.h0 = p.scale.y; p.scale.y = u.h0 * clamp(17 / (u.h0 * q), 1, 2.1); p.scale.x = p.scale.y * a; }
    };
    // sheet point -> world point
    sh.world = function (x, y, out) { g.updateWorldMatrix(true, false); return (out || V3()).set(x, y, 0).applyMatrix4(g.matrixWorld); };
    sh.corners = () => [sh.world(-w / 2, -h / 2), sh.world(w / 2, -h / 2), sh.world(w / 2, h / 2), sh.world(-w / 2, h / 2)];
    return sh;
  };

  /* ---------- 10. a block that opens ---------- */
  // Luminous edges for a box w x h x d that stands on y = 0, centred in x and z. The house look for glass: dark body, lit edges.
  FX.boxEdges = function (w, h, d, o) {
    const x = w / 2, z = d / 2, e = [];
    [[-x, -z, x, -z], [x, -z, x, z], [x, z, -x, z], [-x, z, -x, -z]].forEach(q => { e.push(q[0], 0, q[1], q[2], 0, q[3], q[0], h, q[1], q[2], h, q[3]); });
    [[-x, -z], [x, -z], [x, z], [-x, z]].forEach(q => { e.push(q[0], 0, q[1], q[0], h, q[1]); });
    o = o || {}; const c = opt(o.color, PAL.edge);
    return FX.lines(e, Object.assign({ color: c, off: dimHex(c, 0.4), level: 0, width: 0.03, minPx: 1.1, core: 0.15 }, o));
  };
  // A dark glass box with a brushed metal lid. set(p), p 0..1: the lid lifts off and dissolves, the casing clears to
  // glass and its edges light, and block.holo (put a sheet in it) rises out, growing and tilting up to face the reader.
  // open(stage) / close(stage) run set() with easing over about 1.2 s.
  FX.block = function (o) {
    o = o || {}; const w = o.w || 3, h = o.h || 1, d = o.d || 2, lidH = Math.min(0.12, h * 0.2), bh = h - lidH, rise = opt(o.rise, 0.5), tilt = opt(o.tilt, 0.42), lift = opt(o.lift, 0.9), g = new THREE.Group();
    const bodyMat = FX.mat.glass({ color: opt(o.color, PAL.glass), clear: 0.25 }), lidMat = FX.mat.metal({ color: opt(o.lidColor, PAL.metal) }); lidMat.transparent = true;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bh, d), bodyMat); body.position.y = bh / 2; g.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.985, lidH, d * 0.985), lidMat); g.add(lid);
    const edges = FX.boxEdges(w, bh, d, { color: opt(o.edge, PAL.edge) }); edges.object.position.y = 0.01; g.add(edges.object);
    const holo = new THREE.Group(); g.add(holo);
    const b = { group: g, body, lid, edges, holo, sheet: null, progress: -1, w, h, d, top: h,
      set(p) {
        p = clamp(p, 0, 1); if (p === b.progress) return b; b.progress = p;
        const a = seg(p, 0, 0.55), c = seg(p, 0.12, 0.7), u = seg(p, 0.35, 1);
        lid.position.y = bh + lidH / 2 + a * lift; lid.rotation.x = -a * 0.22;               // lid: lifts off and dissolves
        lidMat.opacity = 1 - a; lidMat.depthWrite = a < 0.02; lid.visible = a < 0.995;
        bodyMat.transmission = lerp(0.25, 0.86, c); bodyMat.opacity = lerp(1, 0.9, c); edges.set(lerp(opt(o.edgeLevel, 0.15), 1, c));   // casing: dark glass -> clear glass, edges lit
        holo.visible = u > 0.002; holo.position.y = lerp(bh * 0.5, h + rise, u); holo.scale.setScalar(lerp(0.12, 1, u)); holo.rotation.x = lerp(-HALF, -tilt, u);
        if (b.sheet) b.sheet.setOpacity(u);                                                  // hologram: rises, grows, stands up, fades in
        return b;
      },
      // put a sheet in the hologram: its bottom edge sits on the hologram origin, centred on the block
      setSheet(sh) { b.sheet = sh; sh.group.position.set(0, sh.h * sh.group.scale.y / 2, 0); holo.add(sh.group); sh.setOpacity(b.progress > 0 ? seg(b.progress, 0.35, 1) : 0); return b; },
      // World points that frame the block as it will be when fully open (the sheet's corners and the foot of the casing),
      // whatever its state now. Hand them to stage.fit to fly the camera to the block while it opens.
      points() {
        const p = b.progress, x = w / 2, z = d / 2; b.set(1); g.updateWorldMatrix(true, true);
        const pts = b.sheet ? b.sheet.corners() : [V3(-x, h + rise, 0).applyMatrix4(g.matrixWorld), V3(x, h + rise, 0).applyMatrix4(g.matrixWorld)];
        [[-x, -z], [x, -z], [x, z], [-x, z]].forEach(q => pts.push(V3(q[0], 0, q[1]).applyMatrix4(g.matrixWorld)));
        b.set(p); return pts;
      },
      open(stage, dur) { return b.to(stage, 1, dur); }, close(stage, dur) { return b.to(stage, 0, dur); },
      to(stage, target, dur) { const from = b.progress; stage.stopTween(b.tw); b.tw = stage.tween(dur === undefined ? 1.2 : dur, k => b.set(lerp(from, target, k))); return b; } };
    b.set(0); return b;
  };
})();
