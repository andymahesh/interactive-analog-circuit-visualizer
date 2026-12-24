/* scale/scale.js : "How small is it". One continuous zoom from a fingernail to an atom, drawn on a 2D canvas.

   The world is ONE picture, in metres. Zooming never swaps pictures: it only moves a camera along a fixed rail of
   stops, so everything keeps its true size next to everything else. Below about a micrometre the camera also tilts,
   because a FinFET is a 3D thing, and it ends looking straight at a slice cut through one gate, the way a fab does.

   Public:  ScaleView.mount(sectionElement)  ScaleView.show()  ScaleView.hide()
   Hooks for probes and pictures:  window.__views.scale  (see the end of this file)
   Sizes and words come from scale/data.js. Nothing here is fetched; there are no images. */
window.ScaleView = (function () {
  'use strict';
  const D = window.SCALE_DATA, P = D.process, O = {}; D.objects.forEach(o => { O[o.id] = o; });
  const mm = 1e-3, um = 1e-6, nm = 1e-9, deg = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const frac = v => v - Math.floor(v);
  const hash = (a, b) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);   // fixed pseudo-random number for a pair of integers
  const COL = { ice: '127,227,240', cream: '244,241,228', gold: '255,210,122', coral: '255,138,92', azure: '90,162,255', lav: '185,164,255', green: '141,255,168', skin: '255,201,168', fin: '74,205,186', blood: '255,92,92' };
  const rgb = (c, a) => 'rgba(' + c + ',' + a + ')';

  /* ---------------------------------------------------------------- 1. where everything is (metres) -----------------
     Origin: the centre of the target fin, where the target gate crosses it. x right, y toward the viewer, z up
     (z = 0 is the top of the isolation oxide between fins). Everything bigger is placed around that point, so the
     small numbers stay exact however far the zoom goes. */
  const FP = P.finPitch, FW = P.finWidth, FH = P.finHeight, GP = P.gatePitch, GL = P.gateLength, GH = P.gateHeight, OX = P.oxide, SP = P.stripPitch;
  const finX = k => (k - 1) * FP;                          // fin k = 0..3 of a strip; the target fin is k = 1 of strip 0
  const J0 = -P.nFingers / 2, J1 = P.nFingers / 2 - 1;     // gate rows; row 0 is the one the slice cuts through
  const mosBox = (s0, s1, ox, oy) => { const b = { s0, s1, ox, oy, x0: ox + s0 * SP + finX(0) - FW / 2 - 40 * nm, x1: ox + s1 * SP + finX(P.nFins - 1) + FW / 2 + 40 * nm, y0: oy + J0 * GP - GL / 2 - 30 * nm, y1: oy + J1 * GP + GL / 2 + 30 * nm }; b.cx = (b.x0 + b.x1) / 2; b.cy = (b.y0 + b.y1) / 2; return b; };
  const NMOS = mosBox(-P.nStrips / 2, P.nStrips / 2 - 1, 0, 0);
  const PMOS = mosBox(-(P.pStrips - 1) / 2, (P.pStrips - 1) / 2, -SP / 2, NMOS.y0 - 450 * nm - (J1 * GP + GL / 2 + 30 * nm));
  const TIA = { x0: -11.1 * um, y0: -20 * um, w: O.tia.size, h: O.tia.depth }; TIA.cx = TIA.x0 + TIA.w / 2; TIA.cy = TIA.y0 + TIA.h / 2;
  const RBC = { x: -5.07 * um, y: 1.0 * um, r: O.rbc.size / 2 };
  const HU = [Math.cos(-30 * deg), Math.sin(-30 * deg)], HN = [0.5, Math.cos(30 * deg)];   // hair: direction along it, and across it
  const HC = [TIA.cx - 65 * um * HN[0], TIA.cy - 65 * um * HN[1]];                           // the point of the hair nearest the TIA
  const HAIR = { p0: [HC[0] - 3 * mm * HU[0] + 250 * um * HN[0], HC[1] - 3 * mm * HU[1] + 250 * um * HN[1]], p1: [HC[0] - 250 * um * HN[0], HC[1] - 250 * um * HN[1]], p2: [HC[0] + 3 * mm * HU[0] + 250 * um * HN[0], HC[1] + 3 * mm * HU[1] + 250 * um * HN[1]], w: O.hair.size };
  const IND = { x: HC[0] - 115 * um * HN[0] - 20 * um * HU[0], y: HC[1] - 115 * um * HN[1] - 20 * um * HU[1], r: O.inductor.size / 2 };
  const PLL = { x0: IND.x - 210 * um, y0: IND.y - 140 * um, w: O.pll.size, h: O.pll.depth }; PLL.cx = PLL.x0 + PLL.w / 2; PLL.cy = PLL.y0 + PLL.h / 2;
  const SALT = { x: PLL.x0 - 195 * um, y: PLL.y0 + 120 * um, s: O.salt.size, rot: 0.21 };
  const DIE = { cx: PLL.cx - 1.25 * mm, cy: PLL.cy + 1.05 * mm, s: O.die.size };
  const PKG = { cx: DIE.cx, cy: DIE.cy, s: O.package.size };
  const XTAL = { cx: PKG.cx - 8.6 * mm, cy: PKG.cy + 0.3 * mm, w: O.crystal.size, h: O.crystal.depth };
  const TIP = { x: PKG.cx - 12.2 * mm, y: PKG.cy };          // the end of the fingertip; the finger comes in from the left
  const WAVE = { y: 0.3 * um, amp: 0.13 * um, lam: O.light.size };
  // The silicon crystal seen along the fin (the <110> direction): the repeating cell is a/sqrt(2) wide and a tall, with
  // four columns of atoms in it. Bonds between a column at (0, 0) and one at (1/2, 1/4) lie in the page: true length 0.235 nm.
  const LU = P.lattice / Math.SQRT2, LV = P.lattice, BASIS = [[0, 0], [0.5, 0.25], [0.5, 0.5], [0, 0.75]];
  const ATOM = { u: 6.5 * LU, z: 55.25 * LV, u2: 7 * LU, z2: 55 * LV };   // the two neighbours the last stop measures between

  /* ---------------------------------------------------------------- 2. the rail --------------------------------------
     One stop per object: where the camera looks, and how wide the view is (fov = width of a 1.3:1 frame, in metres).
     pitch = tilt away from looking straight down, yaw = turn about the vertical. Between stops the centre moves in a
     straight line as the field of view shrinks, which is exactly a zoom about one fixed point on the screen. */
  const STOPS = [
    ['nail', PKG.cx - 16 * mm, PKG.cy, 0, 48 * mm],
    ['crystal', XTAL.cx, XTAL.cy, 0, 30 * mm],
    ['package', PKG.cx, PKG.cy, 0, 20 * mm],
    ['die', DIE.cx, DIE.cy, 0, 8.6 * mm],
    ['salt', SALT.x + 90 * um, SALT.y - 20 * um, 0, 1.7 * mm],
    ['pll', PLL.cx, PLL.cy, 0, 0.62 * mm],
    ['inductor', IND.x, IND.y, 0, 0.30 * mm],
    ['hair', HC[0], HC[1], 0, 0.20 * mm],
    ['tia', TIA.cx, TIA.cy, 0, 105 * um],
    ['rbc', RBC.x, RBC.y, 0, 24 * um],
    ['transistor', NMOS.cx, -0.62 * um, 0, 5.4 * um],
    ['light', -0.1 * um, WAVE.y, 0, 1.75 * um],
    ['finger', 14 * nm, -40 * nm, 30 * nm, 280 * nm, 52 * deg, 26 * deg],
    ['fin', 0, 0, 24 * nm, 95 * nm, 82 * deg, 5 * deg],
    ['oxide', 4.3 * nm, 0, 30 * nm, 13 * nm, 90 * deg, 0],
    ['atoms', 2.6 * nm, 0, 30 * nm, 2.4 * nm, 90 * deg, 0]
  ].map(a => ({ id: a[0], x: a[1], y: a[2], z: a[3], fov: a[4], pitch: a[5] || 0, yaw: a[6] || 0, zl: Math.log10(a[4]), o: O[a[0]] }));
  const NS = STOPS.length, ZMAX = STOPS[0].zl, ZMIN = STOPS[NS - 1].zl, IDX = {}; STOPS.forEach((s, i) => { IDX[s.id] = i; });

  // Where each limit line sits on the zoom axis: between the two stops whose sizes straddle it, in proportion (log scale).
  const LIMZ = D.limits.map(L => { for (let i = 0; i < NS - 1; i++) { const a = STOPS[i].o.size, b = STOPS[i + 1].o.size; if (a >= L.at && b < L.at) return lerp(STOPS[i].zl, STOPS[i + 1].zl, Math.log(a / L.at) / Math.log(a / b)); } return ZMIN; });
  const toolOf = size => { let k = 0; while (k < D.limits.length && size < D.limits[k].at) k++; return k; };   // 0 eye, 1 light, 2 electron, 3 through a slice
  const TOOLCOL = ['var(--sv-eye)', 'var(--sv-light)', 'var(--sv-sem)', 'var(--sv-tem)'];

  const cam = { fov: 1, x: 0, y: 0, z: 0, pitch: 0, yaw: 0, seg: 0, t: 0 };
  function camAt(z, c) {
    z = clamp(z, ZMIN, ZMAX); let i = 0; while (i < NS - 2 && z < STOPS[i + 1].zl) i++;
    const a = STOPS[i], b = STOPS[i + 1], f = Math.pow(10, z), k = (a.fov - f) / (a.fov - b.fov), t = (a.zl - z) / (a.zl - b.zl);
    const tt = a.pitch === 0 && b.pitch > 0 ? sstep(0.4, 1, t) : sstep(0, 1, t);   // the tilt starts late, once the fins are big enough to read
    c.fov = f; c.x = lerp(a.x, b.x, k); c.y = lerp(a.y, b.y, k); c.z = lerp(a.z, b.z, k); c.pitch = lerp(a.pitch, b.pitch, tt); c.yaw = lerp(a.yaw, b.yaw, tt); c.seg = i; c.t = t;
    return c;
  }
  const nearest = z => { let best = 0; for (let i = 1; i < NS; i++) if (Math.abs(STOPS[i].zl - z) < Math.abs(STOPS[best].zl - z)) best = i; return best; };

  /* ---------------------------------------------------------------- 3. canvas and projection ------------------------ */
  let root, view, cv, ctx, W = 2, H = 2, dpr = 1, ppm = 1, hw = 1, hh = 1, frameW = 1, cphi = 1, sphi = 0, cth = 1, sth = 0;
  let bloomA, bloomB, bctxA, bctxB, bgGrad, sprites = {}, T = 0, z = ZMAX, zGoal = ZMAX, gateWant = 1, gateOn = 1, flow = 0, shown = false, raf = 0, last = 0;
  const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function project() {
    frameW = Math.min(W, 1.3 * H); ppm = frameW / cam.fov; hw = W / 2; hh = (H - 26) / 2;   // the ruler takes the bottom 26 px
    cphi = Math.cos(cam.yaw); sphi = Math.sin(cam.yaw); cth = Math.cos(cam.pitch); sth = Math.sin(cam.pitch);
  }
  // World (metres) to screen (CSS pixels): turn about the vertical, then tilt, as seen from far away (no perspective, so sizes stay true).
  const PX = (x, y) => hw + ppm * ((x - cam.x) * cphi - (y - cam.y) * sphi);
  const PY = (x, y, zz) => hh + ppm * (((x - cam.x) * sphi + (y - cam.y) * cphi) * cth - (zz - cam.z) * sth);
  // Draw on the ground in an object's own units (mm, um or nm) around its own origin. Returns the size of one pixel in those units.
  function frame(ox, oy, unit, rot) {
    const a = ppm * unit * dpr; let m11 = a * cphi, m12 = a * sphi * cth, m21 = -a * sphi, m22 = a * cphi * cth;
    if (rot) { const c = Math.cos(rot), s = Math.sin(rot), a11 = m11 * c + m21 * s, a12 = m12 * c + m22 * s; m21 = m21 * c - m11 * s; m22 = m22 * c - m12 * s; m11 = a11; m12 = a12; }
    ctx.setTransform(m11, m12, m21, m22, dpr * PX(ox, oy), dpr * PY(ox, oy, 0));
    return 1 / (ppm * unit);
  }
  const unframe = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  function seen(x0, y0, x1, y1, pad) {   // is any part of this rectangle on the ground on screen
    const ax = PX(x0, y0), bx = PX(x1, y0), cx = PX(x1, y1), dx = PX(x0, y1), ay = PY(x0, y0, 0), by = PY(x1, y0, 0), cy = PY(x1, y1, 0), dy = PY(x0, y1, 0);
    return Math.max(ax, bx, cx, dx) > -pad && Math.min(ax, bx, cx, dx) < W + pad && Math.max(ay, by, cy, dy) > -pad && Math.min(ay, by, cy, dy) < H + pad;
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // Stroke the current path three times: wide and faint, then narrow and bright. That is the glow.
  function glow(c, a, w, px) {
    ctx.strokeStyle = rgb(c, a * 0.10); ctx.lineWidth = w + 10 * px; ctx.stroke();
    ctx.strokeStyle = rgb(c, a * 0.22); ctx.lineWidth = w + 4 * px; ctx.stroke();
    ctx.strokeStyle = rgb(c, a); ctx.lineWidth = w; ctx.stroke();
  }
  function makeSprite(c) { const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, rgb(c, 1)); r.addColorStop(0.22, rgb(c, 0.75)); r.addColorStop(0.5, rgb(c, 0.2)); r.addColorStop(1, rgb(c, 0)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return s; }

  /* ---------------------------------------------------------------- 4. the picture, biggest things first ------------ */
  const MOTES = Array.from({ length: 54 }, (_, i) => ({ a: hash(i, 1) * TAU, r: 0.25 + hash(i, 2) * 0.75, d: hash(i, 3), s: 0.6 + hash(i, 4) * 1.1 }));
  function drawBackground() {
    ctx.fillStyle = '#03090f'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);
  }
  // A faint grid, one square per power of ten, so the floor itself shows the scale changing.
  function drawGrid() {
    const a0 = 1 - sstep(0.02, 0.4, cam.pitch); if (a0 <= 0) return;
    const e0 = Math.floor(Math.log10(W / ppm)); ctx.lineWidth = 1;
    for (let e = e0 - 1; e <= e0; e++) {
      const sp = Math.pow(10, e), px = sp * ppm, a = a0 * 0.07 * sstep(14, 80, px); if (a < 0.003) continue;
      ctx.strokeStyle = rgb(COL.ice, a); ctx.beginPath();
      for (let k = Math.ceil((cam.x - hw / ppm) / sp), n = 0; n < 200; k++, n++) { const x = Math.round(PX(k * sp, cam.y)) + 0.5; if (x > W) break; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let k = Math.ceil((cam.y - hh / ppm) / sp), n = 0; n < 200; k++, n++) { const y = Math.round(PY(cam.x, k * sp, 0)) + 0.5; if (y > H) break; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
    }
  }
  // Dust that streams outward as you zoom in, so the zoom feels like moving forward. Purely a depth cue.
  function drawMotes() {
    const R = Math.max(W, H) * 0.62, s = sprites.cream; ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MOTES.length; i++) {
      const m = MOTES[i], q = frac(m.d - z * 0.42 + T * 0.006), k = 0.06 * Math.pow(18, q), x = hw + Math.cos(m.a + T * 0.01) * m.r * k * R, y = hh + Math.sin(m.a + T * 0.01) * m.r * k * R;
      if (x < -8 || x > W + 8 || y < -8 || y > H + 8) continue;
      const r = (1.2 + 3.2 * q) * m.s; ctx.globalAlpha = 0.34 * Math.sin(Math.PI * q); ctx.drawImage(s, x - r, y - r, 2 * r, 2 * r);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function drawBoard() {
    if (cam.fov < 2.5 * mm) return;
    const px = frame(PKG.cx, PKG.cy, mm), a = sstep(2.5, 6, cam.fov / mm), bend = 0.6 * Math.tan(22.5 * deg);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i < 9; i++) {   // three buses leaving the package: straight out, then away at 45 degrees
      const u = -2.4 + i * 0.6, e = 1.3 + (8 - i) * bend, f = 1.3 + i * bend;
      ctx.moveTo(u, -6); ctx.lineTo(u, -6 - e); ctx.lineTo(u + 40, -6 - e - 40);
      ctx.moveTo(6, u); ctx.lineTo(6 + e, u); ctx.lineTo(6 + e + 40, u + 40);
      ctx.moveTo(u, 6); ctx.lineTo(u, 6 + f); ctx.lineTo(u - 40, 6 + f + 40);
    }
    ctx.strokeStyle = rgb('44,128,140', 0.3 * a); ctx.lineWidth = Math.max(0.13, px); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, -0.25); ctx.lineTo(-6, -0.25); ctx.moveTo(-7, 0.85); ctx.lineTo(-6, 0.85);   // the crystal's two wires into the chip: these carry the reference, so they glow
    ctx.moveTo(-10.2, -0.25); ctx.lineTo(-10.9, -0.25); ctx.lineTo(-11.5, -0.85); ctx.moveTo(-10.2, 0.85); ctx.lineTo(-10.9, 0.85); ctx.lineTo(-11.5, 1.45);
    glow(COL.ice, 0.75 * a, Math.max(0.13, px), px); unframe();
  }

  function drawFinger() {
    if (PX(TIP.x, TIP.y) < -30 || cam.fov < 4 * mm) return;
    const px = frame(TIP.x, TIP.y, mm); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-80, -7.5); ctx.lineTo(-9, -7.9); ctx.bezierCurveTo(-3.2, -7.9, 0, -4.6, 0, 0); ctx.bezierCurveTo(0, 4.6, -3.2, 7.9, -9, 7.9); ctx.lineTo(-80, 7.5); ctx.closePath();
    let g = ctx.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, rgb(COL.skin, 0.05)); g.addColorStop(0.5, rgb(COL.skin, 0.17)); g.addColorStop(1, rgb(COL.skin, 0.05)); ctx.fillStyle = g; ctx.fill();
    glow(COL.skin, 0.62, 1.4 * px, px);
    ctx.beginPath(); ctx.moveTo(-21.5, -5.6); ctx.quadraticCurveTo(-20.3, 0, -21.5, 5.6); ctx.moveTo(-23.6, -4.2); ctx.quadraticCurveTo(-22.7, 0, -23.6, 4.2); ctx.strokeStyle = rgb(COL.skin, 0.2); ctx.lineWidth = px; ctx.stroke();   // knuckle creases
    // the nail: 10 mm across (up and down on screen), a little longer than wide
    ctx.beginPath(); ctx.moveTo(-10.6, -5); ctx.lineTo(-4.6, -5); ctx.bezierCurveTo(-2.1, -5, -0.9, -2.9, -0.9, 0); ctx.bezierCurveTo(-0.9, 2.9, -2.1, 5, -4.6, 5); ctx.lineTo(-10.6, 5); ctx.bezierCurveTo(-11.3, 5, -11.6, 3.4, -11.6, 0); ctx.bezierCurveTo(-11.6, -3.4, -11.3, -5, -10.6, -5); ctx.closePath();
    g = ctx.createLinearGradient(-11.6, -5, -0.9, 5); g.addColorStop(0, 'rgba(255,236,226,0.30)'); g.addColorStop(0.45, 'rgba(255,214,196,0.14)'); g.addColorStop(1, 'rgba(255,236,226,0.24)'); ctx.fillStyle = g; ctx.fill();
    glow('255,232,220', 0.9, 1.5 * px, px);
    ctx.save(); ctx.clip();
    ctx.beginPath(); ctx.ellipse(-12.2, 0, 2.5, 3.5, 0, 0, TAU); ctx.fillStyle = 'rgba(255,244,238,0.20)'; ctx.fill();          // the pale half-moon
    ctx.beginPath(); ctx.ellipse(-6.4, 0, 4.3, 6.4, 0, -1.1, 1.1); ctx.strokeStyle = 'rgba(255,244,238,0.45)'; ctx.lineWidth = 1.2 * px; ctx.stroke();   // the free edge
    ctx.beginPath(); ctx.moveTo(-10, -3.1); ctx.quadraticCurveTo(-6.5, -3.6, -3.4, -2.8); ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 0.22; ctx.lineCap = 'round'; ctx.stroke();   // a sheen
    ctx.restore(); unframe();
  }

  function drawPackage() {
    const h = PKG.s / 2; if (cam.fov < 0.9 * mm || !seen(PKG.cx - h, PKG.cy - h, PKG.cx + h, PKG.cy + h, 20)) return;
    const px = frame(PKG.cx, PKG.cy, mm), g = ctx.createLinearGradient(-6, -6, 6, 6);
    rr(-6, -6, 12, 12, 0.7); g.addColorStop(0, 'rgba(17,36,47,0.97)'); g.addColorStop(1, 'rgba(6,15,22,0.97)'); ctx.fillStyle = g; ctx.fill();
    glow(COL.ice, 0.6, 1.5 * px, px);
    rr(-5.5, -5.5, 11, 11, 0.45); ctx.strokeStyle = rgb(COL.ice, 0.13); ctx.lineWidth = px; ctx.stroke();
    if (px < 0.16) {   // the solder balls under the glass, away from the die
      ctx.beginPath(); for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (Math.max(Math.abs(i), Math.abs(j)) > 3) { ctx.moveTo(i + 0.27, j); ctx.arc(i, j, 0.27, 0, TAU); }
      ctx.fillStyle = rgb(COL.ice, 0.075 * sstep(0.16, 0.05, px) + 0.02); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(-4.75, 4.75, 0.3, 0, TAU); ctx.strokeStyle = rgb(COL.ice, 0.5); ctx.lineWidth = 1.2 * px; ctx.stroke();   // the pin-1 dot
    unframe();
  }

  function drawCrystal() {
    if (cam.fov < 2.5 * mm || !seen(XTAL.cx - 2, XTAL.cy - 2, XTAL.cx + 2, XTAL.cy + 2, 20)) return;
    const px = frame(XTAL.cx, XTAL.cy, mm), g = ctx.createLinearGradient(-1.6, -1.25, 1.6, 1.25);
    ctx.fillStyle = rgb(COL.gold, 0.4); ctx.fillRect(-1.78, -0.95, 0.4, 1.9); ctx.fillRect(1.38, -0.95, 0.4, 1.9);   // solder pads
    rr(-1.6, -1.25, 3.2, 2.5, 0.32); g.addColorStop(0, '#a9c0ca'); g.addColorStop(0.42, '#5a727d'); g.addColorStop(0.6, '#3a4f59'); g.addColorStop(1, '#1d2c34'); ctx.fillStyle = g; ctx.fill();
    glow('214,236,244', 0.85, 1.3 * px, px);
    rr(-1.3, -0.95, 2.6, 1.9, 0.2); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = px; ctx.stroke();
    unframe();
  }

  // The die's floor plan, in mm from its centre: [x, y, w, h, kind]. kind 0 = digital logic, 1 = memory, 2 = one link lane.
  const FLOOR = [[-2.2, -2.2, 2.75, 4.4, 0], [-2.05, -2.05, 0.8, 0.55, 1], [-1.15, -2.05, 0.8, 0.55, 1], [-2.05, 1.5, 0.8, 0.55, 1], [-1.15, 1.5, 0.8, 0.55, 1], [-0.25, 1.5, 0.65, 0.55, 1], [0.75, -2.2, 1.45, 1.38, 2], [0.75, -0.72, 1.45, 1.38, 2], [0.75, 0.76, 1.45, 1.44, 2]];
  const LANE = [[0.82, 0.10, 0.52, 0.38], [0.82, 0.58, 0.52, 0.34], [0.10, 0.10, 0.6, 0.36], [0.10, 0.56, 0.6, 0.34], [0.82, 1.02, 0.52, 0.26]];   // blocks inside a lane, from its corner
  function drawDie() {
    const h = DIE.s / 2;
    if (cam.fov < 0.9 * mm) { ctx.fillStyle = '#061c26'; ctx.fillRect(0, 0, W, H); }   // deep inside the die: its surface fills the view
    if (cam.fov < 0.2 * mm || !seen(DIE.cx - h, DIE.cy - h, DIE.cx + h, DIE.cy + h, 20)) return;
    const px = frame(DIE.cx, DIE.cy, mm), sz = 5 / px, a = sstep(50, 200, sz);
    if (cam.fov >= 0.9 * mm) { ctx.beginPath(); ctx.rect(-2.5, -2.5, 5, 5); ctx.fillStyle = '#061c26'; ctx.fill(); glow(COL.ice, 0.85, 1.5 * px, px); }
    if (sz < 24) { unframe(); return; }
    ctx.lineWidth = px; ctx.strokeStyle = rgb(COL.ice, 0.2 * a); ctx.strokeRect(-2.42, -2.42, 4.84, 4.84);   // seal ring
    for (let i = 0; i < FLOOR.length; i++) {
      const b = FLOOR[i]; ctx.fillStyle = rgb(COL.ice, (b[4] === 1 ? 0.07 : b[4] === 0 ? 0.03 : 0.012) * a); ctx.fillRect(b[0], b[1], b[2], b[3]);
      ctx.strokeStyle = rgb(COL.ice, (b[4] === 1 ? 0.3 : 0.2) * a); ctx.strokeRect(b[0], b[1], b[2], b[3]);
      if (b[4] !== 2) continue;
      for (let k = 0; k < LANE.length; k++) { const c = LANE[k]; ctx.fillStyle = rgb(COL.ice, 0.045 * a); ctx.fillRect(b[0] + c[0], b[1] + c[1], c[2], c[3]); ctx.strokeStyle = rgb(COL.ice, 0.16 * a); ctx.strokeRect(b[0] + c[0], b[1] + c[1], c[2], c[3]); }
      if (i === 6) continue;   // the first lane holds the real PLL and TIA; the other lanes show dim copies
      ctx.strokeStyle = rgb(COL.ice, 0.3 * a); ctx.strokeRect(b[0] + 0.35, b[1] + 1.04, 0.3, 0.22);
      ctx.beginPath(); ctx.arc(b[0] + 0.56, b[1] + 1.18, 0.052, 0, TAU); ctx.strokeStyle = rgb(COL.cream, 0.4 * a); ctx.lineWidth = Math.max(px, 0.009); ctx.stroke(); ctx.lineWidth = px;
      ctx.fillStyle = rgb(COL.ice, 0.35 * a); ctx.fillRect(b[0] + 0.647, b[1] + 1.311, 0.04, 0.03);
    }
    if (px < 0.012) {   // rows of logic cells, only once they are wide enough to tell apart
      const hA = 0.05 * sstep(0.012, 0.004, px) * a, y0 = Math.max(-2.2, (cam.y - DIE.cy) / mm - H * px), y1 = Math.min(2.2, (cam.y - DIE.cy) / mm + H * px);
      ctx.beginPath(); for (let y = Math.ceil(y0 / 0.04) * 0.04; y < y1; y += 0.04) { ctx.moveTo(-2.2, y); ctx.lineTo(0.55, y); } ctx.strokeStyle = rgb(COL.ice, hA); ctx.stroke();
    }
    const pad = 0.07 / px;   // bond pads round the edge
    if (pad > 1.2) { ctx.beginPath(); for (let i = -16; i <= 16; i++) { const u = i * 0.14 - 0.035; ctx.rect(u, -2.36, 0.07, 0.07); ctx.rect(u, 2.29, 0.07, 0.07); ctx.rect(-2.36, u, 0.07, 0.07); ctx.rect(2.29, u, 0.07, 0.07); } ctx.fillStyle = rgb(COL.ice, 0.34 * sstep(1.2, 3, pad)); ctx.fill(); }
    unframe();
  }

  const octagon = (x, y, r) => { ctx.beginPath(); for (let k = 0; k < 8; k++) { const q = (22.5 + 45 * k) * deg; ctx[k ? 'lineTo' : 'moveTo'](x + r * Math.cos(q), y + r * Math.sin(q)); } ctx.closePath(); };
  function capGrid(x, y, cols, rows, cell, gap, a, px, c) {   // a block of capacitors: squares, and when close enough the interleaved metal fingers inside them
    ctx.lineWidth = px;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u = x + i * (cell + gap), v = y + j * (cell + gap); ctx.fillStyle = rgb(c, 0.10 * a); ctx.fillRect(u, v, cell, cell); ctx.strokeStyle = rgb(c, 0.5 * a); ctx.strokeRect(u, v, cell, cell);
      const f = cell / 14 / px; if (f < 2.5) continue;
      ctx.beginPath(); for (let k = 1; k < 14; k++) { const w = u + k * cell / 14; ctx.moveTo(w, v + (k % 2 ? 0 : cell * 0.1)); ctx.lineTo(w, v + cell - (k % 2 ? cell * 0.1 : 0)); } ctx.strokeStyle = rgb(c, 0.4 * a * sstep(2.5, 7, f)); ctx.stroke();
    }
  }
  function drawPLL() {
    if (!seen(PLL.x0, PLL.y0, PLL.x0 + PLL.w, PLL.y0 + PLL.h, 30)) return;
    const px = frame(PLL.x0, PLL.y0, um), sz = 300 / px; if (sz < 2.2 || sz > 60000) { unframe(); return; }
    const d = sstep(40, 150, sz);
    rr(0, 0, 300, 220, 5); ctx.fillStyle = 'rgba(9,40,50,0.94)'; ctx.fill(); glow(COL.ice, 0.75, 1.3 * px, px);
    if (d > 0) {
      capGrid(16, 14, 6, 5, 19, 4, d, px, COL.lav); capGrid(16, 142, 3, 3, 18, 4, d, px, COL.lav);   // loop filter: the big capacitor and the small one
      ctx.fillStyle = rgb(COL.ice, 0.22 * d); ctx.strokeStyle = rgb(COL.ice, 0.7 * d); ctx.lineWidth = px;
      [[104, 150, 18, 12], [126, 150, 18, 12], [104, 168, 40, 10], [104, 184, 26, 10]].forEach(b => { ctx.fillRect(b[0], b[1], b[2], b[3]); ctx.strokeRect(b[0], b[1], b[2], b[3]); });   // phase detector, charge pump, divider, buffer: tiny
      ctx.beginPath(); ctx.moveTo(0, 156); ctx.lineTo(104, 156); ctx.moveTo(144, 156); ctx.lineTo(156, 156); ctx.lineTo(156, 136); ctx.lineTo(150, 136); ctx.moveTo(156, 156); ctx.lineTo(156, 210); ctx.lineTo(190, 210);
      ctx.moveTo(230, 210); ctx.lineTo(288, 210); ctx.lineTo(288, 198); ctx.moveTo(250, 210); ctx.lineTo(250, 216); ctx.lineTo(150, 216); ctx.lineTo(150, 173); ctx.lineTo(144, 173);
      ctx.strokeStyle = rgb(COL.gold, 0.5 * d); ctx.lineWidth = Math.max(1.1, px); ctx.lineJoin = 'round'; ctx.stroke();   // the loop itself, as wiring
      ctx.fillStyle = rgb(COL.coral, 0.5 * d); ctx.fillRect(190, 205, 18, 9); ctx.fillStyle = rgb(COL.azure, 0.5 * d); ctx.fillRect(212, 205, 18, 9);   // oscillator transistors and varactors under the coil
    }
    // the inductor: two turns of thick top metal, 120 um across
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    if (sz < 60) { ctx.beginPath(); ctx.arc(210, 140, 50, 0, TAU); ctx.strokeStyle = rgb(COL.cream, 0.7); ctx.lineWidth = Math.max(11, 1.2 * px); ctx.stroke(); }
    else {
      const metal = (w) => { ctx.strokeStyle = rgb(COL.cream, 0.10); ctx.lineWidth = w + 8 * px; ctx.stroke(); ctx.strokeStyle = rgb(COL.cream, 0.92); ctx.lineWidth = w; ctx.stroke(); ctx.strokeStyle = 'rgba(92,96,84,1)'; ctx.lineWidth = Math.max(0, w - Math.max(2.4 * px, 1.3)); ctx.stroke(); };
      octagon(210, 140, 56); metal(8); octagon(210, 140, 42); metal(8);
      ctx.beginPath(); ctx.moveTo(203, 184); ctx.lineTo(203, 205); ctx.moveTo(217, 184); ctx.lineTo(217, 205); metal(6);
      ctx.beginPath(); ctx.moveTo(198, 192.5); ctx.lineTo(222, 178.5); ctx.strokeStyle = 'rgba(9,40,50,1)'; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = rgb(COL.cream, 0.7); ctx.lineWidth = Math.max(px, 0.8); ctx.stroke();   // where one turn steps over the other
    }
    unframe();
  }

  function drawTIA() {
    if (!seen(TIA.x0, TIA.y0, TIA.x0 + TIA.w, TIA.y0 + TIA.h, 30)) return;
    const px = frame(TIA.x0, TIA.y0, um), sz = 40 / px; if (sz < 2 || sz > 60000) { unframe(); return; }
    const d = sstep(40, 150, sz);
    rr(0, 0, 40, 30, 0.8); ctx.fillStyle = 'rgba(9,40,50,0.94)'; ctx.fill(); glow(COL.ice, 0.8, 1.3 * px, px);
    if (d > 0) {
      ctx.fillStyle = rgb(COL.ice, 0.10 * d); ctx.fillRect(1.5, 1.2, 37, 0.8); ctx.fillRect(1.5, 28, 37, 0.8);   // supply and ground rails
      capGrid(22, 14, 3, 3, 4.2, 0.8, d, px, COL.lav);
      ctx.beginPath(); ctx.moveTo(16.4, 6.5); for (let k = 0; k < 7; k++) { const u = 17.4 + k * 2.1; ctx.lineTo(u, 6.5); ctx.lineTo(u, k % 2 ? 9.4 : 3.6); ctx.lineTo(u + 1.05, k % 2 ? 9.4 : 3.6); ctx.lineTo(u + 1.05, 6.5); } ctx.lineTo(31.6, 6.5);
      ctx.strokeStyle = rgb(COL.cream, 0.6 * d); ctx.lineWidth = Math.max(0.3, px); ctx.lineJoin = 'miter'; ctx.stroke();   // the feedback resistor
      ctx.beginPath(); ctx.moveTo(0, 19.1); ctx.lineTo(9.5, 19.1); ctx.moveTo(12.5, 19.1); ctx.lineTo(14.2, 19.1); ctx.lineTo(14.2, 11.6); ctx.lineTo(40, 11.6);
      ctx.moveTo(31.6, 6.5); ctx.lineTo(33.6, 6.5); ctx.lineTo(33.6, 11.6); ctx.moveTo(16.4, 6.5); ctx.lineTo(6.2, 6.5); ctx.lineTo(6.2, 19.1);
      ctx.strokeStyle = rgb(COL.gold, 0.6 * d * (1 - 0.75 * sstep(1200, 5000, sz))); ctx.lineWidth = Math.max(0.045, px); ctx.lineJoin = 'round'; ctx.stroke();   // in, out, and the loop back through the resistor
      ctx.lineWidth = px; for (let k = 0; k < 4; k++) { const c = k < 2 ? COL.coral : COL.azure, u = k % 2 ? 18 : 15.6, v = k < 2 ? 21.4 : 23.6; ctx.fillStyle = rgb(c, 0.12 * d); ctx.fillRect(u, v, 1.5, 1.2); ctx.strokeStyle = rgb(c, 0.7 * d); ctx.strokeRect(u, v, 1.5, 1.2); }   // later stages
    }
    unframe();
  }

  function drawSalt() {
    if (!seen(SALT.x - 220 * um, SALT.y - 220 * um, SALT.x + 220 * um, SALT.y + 220 * um, 20)) return;
    const px = frame(SALT.x, SALT.y, um, SALT.rot), sz = 300 / px; if (sz < 2.5) { unframe(); return; }
    ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(-138, -132, 300, 300);   // a soft shadow: it is sitting on the die
    const g = ctx.createLinearGradient(-150, -150, 150, 150); g.addColorStop(0, 'rgba(244,250,255,0.42)'); g.addColorStop(0.5, 'rgba(190,214,228,0.22)'); g.addColorStop(1, 'rgba(226,240,250,0.32)');
    ctx.beginPath(); ctx.rect(-150, -150, 300, 300); ctx.fillStyle = g; ctx.fill(); ctx.lineJoin = 'round'; glow('240,248,255', 0.95, 1.4 * px, px);
    if (sz > 28) {   // the stepped, hollow face that salt cubes grow
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = px; ctx.strokeRect(-100, -100, 200, 200); ctx.strokeRect(-56, -56, 112, 112);
      ctx.beginPath(); for (const s of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(150 * s[0], 150 * s[1]); ctx.lineTo(56 * s[0], 56 * s[1]); } ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-150, -150); ctx.lineTo(-100, -100); ctx.lineTo(-100, 100); ctx.lineTo(-150, 150); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
    }
    unframe();
  }

  // The hair is one long, gently curved stroke 70 um wide. Only the part near the screen is drawn.
  const hairAt = (t, o) => { const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; o[0] = a * HAIR.p0[0] + b * HAIR.p1[0] + c * HAIR.p2[0]; o[1] = a * HAIR.p0[1] + b * HAIR.p1[1] + c * HAIR.p2[1]; return o; };
  const hp = [0, 0];
  function drawHair() {
    const w = HAIR.w * ppm; if (w < 0.5) return;
    const N = 96, lim = Math.hypot(W, H) * 0.55 + w; let t0 = -1, t1 = -1;
    for (let i = 0; i <= N; i++) { hairAt(i / N, hp); if (Math.hypot(PX(hp[0], hp[1]) - hw, PY(hp[0], hp[1], 0) - hh) < lim + 6 * mm * ppm / N) { if (t0 < 0) t0 = i; t1 = i; } }
    if (t0 < 0) return; t0 = Math.max(0, t0 - 1) / N; t1 = Math.min(N, t1 + 1) / N;
    const path = () => { ctx.beginPath(); for (let i = 0; i <= 24; i++) { hairAt(lerp(t0, t1, i / 24), hp); ctx[i ? 'lineTo' : 'moveTo'](PX(hp[0], hp[1]), PY(hp[0], hp[1], 0)); } };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; path();
    if (w < 3) { ctx.strokeStyle = 'rgba(222,170,112,0.9)'; ctx.lineWidth = Math.max(1.1, w); ctx.stroke(); return; }
    ctx.strokeStyle = 'rgba(255,196,128,0.10)'; ctx.lineWidth = w + 8; ctx.stroke();
    ctx.strokeStyle = 'rgba(226,172,112,0.96)'; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = '#2f1c0e'; ctx.lineWidth = Math.max(0.5, w - 2.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(96,60,30,0.85)'; ctx.lineWidth = w * 0.62; ctx.stroke();
    ctx.strokeStyle = 'rgba(176,122,70,0.5)'; ctx.lineWidth = w * 0.2; ctx.stroke();
    if (w > 70) {   // close up, a hair is covered in overlapping scales about 8 um apart
      const a = sstep(70, 200, w) * 0.5, len = 6 * mm, k0 = Math.floor(t0 * len / (8 * um)), k1 = Math.ceil(t1 * len / (8 * um)); ctx.beginPath();
      for (let k = k0; k <= k1; k++) for (let i = 0; i <= 8; i++) {
        const v = i / 4 - 1, t = (k + 0.75 * (1 - v * v) + (hash(k, i) - 0.5) * 0.55) * 8 * um / len; hairAt(t, hp);
        const x = hp[0] + HN[0] * v * HAIR.w * 0.48, y = hp[1] + HN[1] * v * HAIR.w * 0.48; ctx[i ? 'lineTo' : 'moveTo'](PX(x, y), PY(x, y, 0));
      }
      ctx.strokeStyle = 'rgba(18,9,3,' + a + ')'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }

  function drawRBC() {
    if (!seen(RBC.x - RBC.r, RBC.y - RBC.r, RBC.x + RBC.r, RBC.y + RBC.r, 20)) return;
    const px = frame(RBC.x, RBC.y, um), r = RBC.r / um, sz = 2 * r / px; if (sz < 3) { unframe(); return; }
    const g = ctx.createRadialGradient(-0.4, -0.5, 0, 0, 0, r);   // thinner in the middle, like a doughnut that did not quite get its hole
    g.addColorStop(0, 'rgba(58,6,14,0.92)'); g.addColorStop(0.4, 'rgba(96,12,22,0.92)'); g.addColorStop(0.74, 'rgba(168,30,38,0.94)'); g.addColorStop(0.93, 'rgba(206,52,54,0.95)'); g.addColorStop(1, 'rgba(150,26,34,0.95)');
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill(); glow('255,120,110', 0.75, 1.2 * px, px);
    unframe();
  }

  /* ---- the transistor: flat stripes from far away, real 3D shapes once the fins are big enough to read ------------- */
  let k3d = 0, frontA = 1;   // k3d: how much of the 3D transistor is shown. frontA: how much of the half in front of the slice is still there.
  function drawMOS(B, c, isN) {
    if (!seen(B.x0, B.y0, B.x1, B.y1, 30)) return;
    const wpx = (B.x1 - B.x0) * ppm;
    if (wpx < 7) {   // from far away the whole transistor is one bright speck
      const x = PX(B.cx, B.cy), y = PY(B.cx, B.cy, 0), r = Math.max(4, wpx * 1.7);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = sstep(0.25, 1.2, wpx); ctx.drawImage(sprites[isN ? 'coral' : 'azure'], x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (wpx > 2) { ctx.fillStyle = rgb(c, 0.9); ctx.fillRect(PX(B.x0, B.y0), PY(B.x0, B.y0, 0), wpx, (B.y1 - B.y0) * ppm); }
      return;
    }
    const px = frame(B.ox, B.oy, nm), x0 = (B.x0 - B.ox) / nm, x1 = (B.x1 - B.ox) / nm, y0 = (B.y0 - B.oy) / nm, y1 = (B.y1 - B.oy) / nm;
    const back = isN ? 1 - k3d : 1, front = isN ? frontA : 1;   // the NMOS rows behind the slice hand over to the 3D shapes; the rows in front dissolve
    rr(x0, y0, x1 - x0, y1 - y0, 10); ctx.fillStyle = rgb(c, 0.07 * (isN ? 1 - k3d : 1)); ctx.fill(); ctx.lineJoin = 'round'; glow(c, 0.8 * Math.max(back, front, 0.35), 1.3 * px, px);
    const cy = (cam.y - B.oy) / nm, vh = (hh / ppm / Math.max(cth, 0.25)) / nm + 60, cx = (cam.x - B.ox) / nm, vw = hw / ppm / nm * 1.3 + 60;
    const fx0 = finX(0) / nm - FW / nm / 2, fw = FW / nm, gl = GL / nm, gp = GP / nm, sp = SP / nm, fp = FP / nm, top = J0 * gp - 22, bot = J1 * gp + 22;
    const sa = sstep(2.5, 8, sp / px), fa = sstep(2.2, 6, fp / px), ga = sstep(2.2, 6, gp / px);
    for (let s = B.s0; s <= B.s1; s++) {
      const u = s * sp + fx0; if (u + 100 < cx - vw || u - 10 > cx + vw) continue;
      if (sa > 0 && back > 0) { ctx.fillStyle = rgb(c, 0.13 * sa * back); ctx.fillRect(u - 9, top, 3 * fp + fw + 18, bot - top); }
      if (fa <= 0) continue;
      for (let k = 0; k < P.nFins; k++) {   // fins: thin vertical lines of silicon
        const f = u + k * fp;
        if (isN) { if (back > 0) { ctx.fillStyle = rgb(COL.fin, 0.75 * fa * back); ctx.fillRect(f, top, fw, -top); } if (front > 0) { ctx.fillStyle = rgb(COL.fin, 0.75 * fa * front); ctx.fillRect(f, 0, fw, bot); } }
        else { ctx.fillStyle = rgb(COL.fin, 0.75 * fa); ctx.fillRect(f, top, fw, bot - top); }
      }
    }
    if (ga > 0) for (let j = J0; j <= J1; j++) {   // gate fingers: horizontal strips crossing every fin
      const v = j * gp - gl / 2; if (v > cy + vh || v + gl < cy - vh) continue;
      const a = j < 0 ? back : j > 0 ? front : Math.max(back, front); if (a <= 0) continue;
      ctx.fillStyle = rgb(COL.ice, 0.36 * ga * a); ctx.fillRect(x0 + 18, v, x1 - x0 - 36, gl);
    }
    unframe();
  }

  function drawWave() {
    const lp = WAVE.lam * ppm, a = sstep(8, 40, lp) * (1 - sstep(1 * deg, 20 * deg, cam.pitch)) * (1 - sstep(0.9 * frameW, 2.6 * frameW, lp)); if (a <= 0) return;
    const xa = -1.95 * um, xb = 1.75 * um, n = Math.ceil((xb - xa) / WAVE.lam * 30); ctx.beginPath();
    for (let i = 0; i <= n; i++) {   // a short packet of waves, travelling to the right
      const x = lerp(xa, xb, i / n), env = Math.sin(Math.PI * i / n), y = WAVE.y + WAVE.amp * Math.pow(env, 0.6) * Math.sin(TAU * x / WAVE.lam - T * 1.1);
      ctx[i ? 'lineTo' : 'moveTo'](PX(x, y), PY(x, y, 0));
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; glow(COL.green, 0.95 * a, 2.2, 1);
  }

  // Corners of the diamond-shaped source/drain crystal grown on each fin: [x from the fin centre, height], in metres, counter-clockwise seen from the front.
  const EPI = [[3.5, 22], [10, 40], [2.5, 58], [-2.5, 58], [-10, 40], [-3.5, 22]].map(p => [p[0] * nm, p[1] * nm]);
  function quad(x1, y1, z1, x2, y2, z2, x3, y3, z3, x4, y4, z4) { ctx.beginPath(); ctx.moveTo(PX(x1, y1), PY(x1, y1, z1)); ctx.lineTo(PX(x2, y2), PY(x2, y2, z2)); ctx.lineTo(PX(x3, y3), PY(x3, y3, z3)); ctx.lineTo(PX(x4, y4), PY(x4, y4, z4)); ctx.closePath(); ctx.fill(); }
  const shade = (c, k, a) => 'rgba(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ',' + a + ')';
  const C_FIN = [84, 214, 196], C_EPI = [255, 150, 104], C_CHAN = [255, 214, 130];
  // Rows are drawn far to near, and inside a row fins left to right, so nearer shapes cover farther ones without a depth buffer.
  function draw3D() {
    if (k3d <= 0) return;
    const vx = sphi * sth, vz = cth, side = vx > 0.02, fine = FP * ppm > 15, on = gateOn;
    const xl = cam.x - hw / ppm * 1.3 - 30 * nm, xr = cam.x + hw / ppm * 1.3 + 30 * nm, gxa = Math.max(NMOS.x0 + 18 * nm, xl), gxb = Math.min(NMOS.x1 - 18 * nm, xr), h2 = FW / 2;
    for (let j = J0; j <= 0; j++) {
      const yg0 = j * GP - GL / 2, yg1 = j === 0 ? 0 : j * GP + GL / 2, ya = j === J0 ? NMOS.y0 + 14 * nm : (j - 1) * GP + GL / 2;
      if (PY(cam.x, yg1, 0) < -170 || PY(cam.x, ya, GH) > H + 170) continue;
      const fog = k3d * clamp(1 + j * 0.05 * sstep(0.2, 0.9, sth), 0.3, 1);   // farther rows are dimmer: depth without perspective
      ctx.globalAlpha = fog;
      for (let s = NMOS.s0; s <= NMOS.s1; s++) for (let k = 0; k < P.nFins; k++) {
        const x = s * SP + finX(k); if (x < xl || x > xr) continue;
        // the fin between two gates, and the source or drain crystal grown round it
        ctx.fillStyle = shade(C_FIN, 0.8, 1); quad(x - h2, ya, FH, x + h2, ya, FH, x + h2, yg0, FH, x - h2, yg0, FH);
        if (side) { ctx.fillStyle = shade(C_FIN, 0.45, 1); quad(x + h2, ya, 0, x + h2, yg0, 0, x + h2, yg0, FH, x + h2, ya, FH); }
        const e0 = ya + 3 * nm, e1 = yg0 - 3 * nm;
        for (let i = 0; i < 5; i++) {
          const p = EPI[i], q = EPI[i + 1], nx = q[1] - p[1], nz = -(q[0] - p[0]); if (nx * vx + nz * vz <= 0 || (!fine && i !== 1 && i !== 2)) continue;   // skip faces turned away from us
          ctx.fillStyle = shade(C_EPI, 0.45 + 0.55 * clamp((-0.42 * nx + 0.9 * nz) / Math.hypot(nx, nz), 0, 1), 0.62);
          quad(x + p[0], e0, p[1], x + p[0], e1, p[1], x + q[0], e1, q[1], x + q[0], e0, q[1]);
        }
        if (fine) { ctx.fillStyle = shade(C_EPI, 0.7, 0.5); ctx.beginPath(); for (let i = 0; i < 6; i++) ctx[i ? 'lineTo' : 'moveTo'](PX(x + EPI[i][0], e1), PY(x + EPI[i][0], e1, EPI[i][1])); ctx.closePath(); ctx.fill(); }
      }
      // the stretch of each fin under this gate is the channel: gold while the gate is on
      for (let s = NMOS.s0; s <= NMOS.s1; s++) for (let k = 0; k < P.nFins; k++) {
        const x = s * SP + finX(k); if (x < xl || x > xr) continue;
        const r = lerp(C_FIN[0] * 0.5, C_CHAN[0], on), g = lerp(C_FIN[1] * 0.5, C_CHAN[1], on), b = lerp(C_FIN[2] * 0.5, C_CHAN[2], on);
        ctx.fillStyle = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; quad(x - h2, yg0, FH, x + h2, yg0, FH, x + h2, yg1, FH, x - h2, yg1, FH);
        if (side) { ctx.fillStyle = 'rgb(' + (r * 0.6 | 0) + ',' + (g * 0.6 | 0) + ',' + (b * 0.6 | 0) + ')'; quad(x + h2, yg0, 0, x + h2, yg1, 0, x + h2, yg1, FH, x + h2, yg0, FH); }
      }
      // the gate: a wall of glass across all the fins
      ctx.fillStyle = rgb(COL.ice, 0.045 + 0.04 * on); if (j < 0) quad(gxa, yg1, 0, gxb, yg1, 0, gxb, yg1, GH, gxa, yg1, GH);
      if (side && gxb >= NMOS.x1 - 19 * nm) quad(gxb, yg0, 0, gxb, yg1, 0, gxb, yg1, GH, gxb, yg0, GH);
      ctx.fillStyle = rgb(COL.ice, 0.10 + 0.10 * on); quad(gxa, yg0, GH, gxb, yg0, GH, gxb, yg1, GH, gxa, yg1, GH);
      ctx.strokeStyle = rgb(COL.ice, 0.85); ctx.lineWidth = 1.1; ctx.stroke();
      if (j < 0) { ctx.beginPath(); ctx.moveTo(PX(gxa, yg1), PY(gxa, yg1, 0)); ctx.lineTo(PX(gxb, yg1), PY(gxb, yg1, 0)); ctx.strokeStyle = rgb(COL.ice, 0.4); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }

  // Electrons: from each source, through the channel under a gate, to the drain on the far side. They only move while the gate is on.
  function drawElectrons() {
    const a = k3d * sstep(4 * deg, 30 * deg, cam.pitch) * (1 - sstep(74 * deg, 86 * deg, cam.pitch)); if (a <= 0.01) return;
    const xl = cam.x - hw / ppm * 1.3, xr = cam.x + hw / ppm * 1.3, r = clamp(2.6 * nm * ppm, 2, 12), s = sprites.gold, side = sphi * sth > 0.02;
    ctx.globalCompositeOperation = 'lighter';
    for (let j = J0; j <= 0; j++) {
      if (PY(cam.x, j * GP + GP, 0) < -170 || PY(cam.x, j * GP - GP, GH) > H + 170) continue;
      const dir = (j & 1) ? 1 : -1;
      for (let st = NMOS.s0; st <= NMOS.s1; st++) for (let k = 0; k < P.nFins; k++) {
        const x = st * SP + finX(k); if (x < xl || x > xr) continue;
        for (let i = 0; i < 3; i++) {
          const u = frac(flow * 0.5 + i / 3 + hash(j, st * 4 + k)), y = dir > 0 ? (j - 0.5 + u) * GP : (j + 0.5 - u) * GP; if (y > -0.5 * nm) continue;
          const dg = Math.abs(y - j * GP), inGate = 1 - sstep(GL / 2, GL / 2 + 4 * nm, dg), zz = FH + 1.5 * nm + 8 * nm * sstep(GL / 2, GL / 2 + 8 * nm, dg);
          ctx.globalAlpha = a * lerp(0.6, gateOn, inGate) * Math.sin(Math.PI * u);
          ctx.drawImage(s, PX(x, y) - r, PY(x, y, zz) - r, 2 * r, 2 * r);
          if (side && inGate > 0.5) ctx.drawImage(s, PX(x + FW / 2 + nm, y) - r, PY(x + FW / 2 + nm, y, FH * 0.55) - r, 2 * r, 2 * r);
        }
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---- the slice: the face cut straight through gate 0, drawn in its own plane (x across, height up), in nm --------- */
  const RT = 3.2;   // radius of the fin's rounded top, nm
  function finShape(u, grow, top, cont) {   // outline of one fin above the oxide floor, grown outward by `grow` nm (0 = the silicon, +0.8 = the middle of the gate oxide, negative = inside)
    const w = FW / nm / 2 + grow, r = RT + grow, yc = -(FH / nm - RT); ctx[cont ? 'lineTo' : 'moveTo'](u - w, top); ctx.lineTo(u - w, yc); ctx.arc(u - w + r, yc, r, Math.PI, 1.5 * Math.PI); ctx.arc(u + w - r, yc, r, 1.5 * Math.PI, TAU); ctx.lineTo(u + w, top);
  }
  function inFin(du, zz) {   // distance in nm from a point to the surface of a fin centred at du = 0 (negative = inside the silicon)
    if (zz < 0) return Math.abs(du) - (FW / nm / 2 + (-zz) / 70 * 2);
    const qx = Math.abs(du) - (FW / nm / 2 - RT), qz = zz - (FH / nm - RT); return (qx > 0 && qz > 0 ? Math.hypot(qx, qz) : Math.max(qx, qz)) - RT;
  }
  const cutFins = [];
  function drawCut() {
    const A = k3d * sstep(0.05, 0.3, sth); if (A <= 0) return;
    const a = ppm * nm * dpr, m11 = a * cphi, m12 = a * sphi * cth, m22 = a * sth, e = dpr * PX(0, 0), f = dpr * PY(0, 0, 0), px = 1 / (ppm * nm);
    ctx.setTransform(m11, m12, 0, m22, e, f);
    const u0 = -e / m11 - 4, u1 = (W * dpr - e) / m11 + 4, wa = (-f - m12 * u0) / m22, wb = (-f - m12 * u1) / m22, wc = (H * dpr - f - m12 * u0) / m22, wd = (H * dpr - f - m12 * u1) / m22;
    const w0 = Math.min(wa, wb) - 4, w1 = Math.max(wc, wd) + 4, ga = Math.max((NMOS.x0 + 18 * nm) / nm, u0), gb = Math.min((NMOS.x1 - 18 * nm) / nm, u1), gh = GH / nm, fh = FH / nm, ox = OX / nm;
    if (gb <= ga || w1 < -gh || w0 > 72) { unframe(); return; }
    cutFins.length = 0; for (let s = NMOS.s0; s <= NMOS.s1; s++) for (let k = 0; k < P.nFins; k++) { const u = (s * SP + finX(k)) / nm; if (u > u0 - 8 && u < u1 + 8) cutFins.push(u); }
    ctx.globalAlpha = A;
    let g = ctx.createLinearGradient(0, 0, 0, 72); g.addColorStop(0, 'rgba(12,30,40,1)'); g.addColorStop(0.5, 'rgba(8,21,29,0.9)'); g.addColorStop(1, 'rgba(4,12,18,0)');
    ctx.fillStyle = g; ctx.fillRect(ga, 0, gb - ga, 72);                                          // isolation oxide and the silicon wafer under it, fading out downward
    ctx.fillStyle = '#06141b'; ctx.fillRect(ga, -gh, gb - ga, gh);                                // the gate metal: solid, so nothing behind the slice shows through
    const deep = sstep(4.5, 12, LU / nm / 2 / px);   // 0 from afar, 1 once single atoms can be told apart: then flat colour gives way to the atoms themselves
    g = ctx.createLinearGradient(0, -gh, 0, 0); g.addColorStop(0, rgb(COL.ice, (0.2 + 0.1 * gateOn) * (1 - 0.7 * deep))); g.addColorStop(1, rgb(COL.ice, (0.09 + 0.06 * gateOn) * (1 - 0.7 * deep))); ctx.fillStyle = g; ctx.fillRect(ga, -gh, gb - ga, gh);
    g = ctx.createLinearGradient(0, -fh, 0, 72); if (deep > 0.5) { g.addColorStop(0, '#0b3035'); g.addColorStop(1, 'rgba(11,48,53,0)'); } else { const k = 1 - 1.4 * deep; g.addColorStop(0, shade([70, 196, 180], k, 1)); g.addColorStop(0.42, shade([40, 140, 128], k, 1)); g.addColorStop(0.75, 'rgba(26,96,90,0.7)'); g.addColorStop(1, 'rgba(18,70,66,0)'); }
    ctx.fillStyle = g; ctx.beginPath(); for (const u of cutFins) { finShape(u, 0, 0); ctx.lineTo(u + 5.5, 72); ctx.lineTo(u - 5.5, 72); ctx.closePath(); } ctx.fill();   // the fins, standing on the wafer they were etched from
    // the gate oxide: one unbroken skin over the floor and up and over every fin
    ctx.beginPath(); ctx.moveTo(ga, -ox / 2); for (const u of cutFins) finShape(u, ox / 2, -ox / 2, true); ctx.lineTo(gb, -ox / 2);
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    const thick = sstep(5, 12, ox / px);   // a hairline is drawn bright; once it is a band it turns dark and fills with its own atoms
    ctx.strokeStyle = 'rgba(' + Math.round(lerp(244, 52, thick)) + ',' + Math.round(lerp(241, 46, thick)) + ',' + Math.round(lerp(228, 34, thick)) + ',' + lerp(0.9, 0.97, thick) + ')'; ctx.lineWidth = ox; ctx.stroke();   // close up the oxide is a dark band filled with its own atoms
    if (gateOn > 0.02) {   // where the current is: a thin skin just inside the three gated faces
      ctx.beginPath(); for (const u of cutFins) finShape(u, -0.7, -1.2);
      ctx.strokeStyle = rgb(COL.gold, lerp(0.85, 0.09, deep) * gateOn); ctx.lineWidth = 1.1; ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(ga, -gh); ctx.lineTo(gb, -gh); ctx.strokeStyle = rgb(COL.ice, 0.9); ctx.lineWidth = 1.2 * px; ctx.stroke();
    drawAtoms(u0, u1, Math.max(w0, -gh), Math.min(w1, 72), px);
    ctx.globalAlpha = 1; unframe();
  }

  function drawAtoms(u0, u1, w0, w1, px) {
    const lu = LU / nm, lv = LV / nm, sp = lu / 2 / px, a = sstep(4.5, 9, sp); if (a <= 0) return;   // only once neighbouring atoms are a few pixels apart
    const A = ctx.globalAlpha, r = Math.max(0.05, 1.1 * px), big = sp > 7, ox = OX / nm, fh = FH / nm, gh = GH / nm, zb = Math.max(-w1, -70), zt = Math.min(-w0, fh);
    // 1. silicon: the regular crystal inside each fin
    for (const uf of cutFins) {
      const i0 = Math.ceil((Math.max(u0, uf - 5.8) - uf) / lu) - 1, i1 = Math.floor((Math.min(u1, uf + 5.8) - uf) / lu) + 1, j0 = Math.floor(zb / lv) - 1, j1 = Math.ceil(zt / lv);
      if (sp > 11) {   // bonds, once there is room: each atom holds its neighbours 0.235 nm away
        ctx.beginPath();
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const x = i * lu, y = j * lv;
          if (inFin(x + lu / 2, y + lv / 4) < -0.05) { if (inFin(x, y) < -0.05) { ctx.moveTo(uf + x, -y); ctx.lineTo(uf + x + lu / 2, -y - lv / 4); } if (inFin(x + lu, y) < -0.05) { ctx.moveTo(uf + x + lu, -y); ctx.lineTo(uf + x + lu / 2, -y - lv / 4); } }
          if (inFin(x + lu / 2, y + lv / 4) < -0.05 && inFin(x + lu / 2, y + lv / 2) < -0.05) { ctx.moveTo(uf + x + lu / 2, -y - lv / 4); ctx.lineTo(uf + x + lu / 2, -y - lv / 2); }   // a pair of bonds seen end on
          if (inFin(x, y + 0.75 * lv) < -0.05 && inFin(x, y + lv) < -0.05) { ctx.moveTo(uf + x, -y - 0.75 * lv); ctx.lineTo(uf + x, -y - lv); }
          if (inFin(x + lu / 2, y + lv / 2) < -0.05) { if (inFin(x, y + 0.75 * lv) < -0.05) { ctx.moveTo(uf + x + lu / 2, -y - lv / 2); ctx.lineTo(uf + x, -y - 0.75 * lv); } if (inFin(x + lu, y + 0.75 * lv) < -0.05) { ctx.moveTo(uf + x + lu / 2, -y - lv / 2); ctx.lineTo(uf + x + lu, -y - 0.75 * lv); } }
        }
        ctx.strokeStyle = rgb(COL.fin, 0.55 * sstep(11, 22, sp)); ctx.lineWidth = Math.max(0.018, px); ctx.stroke();
      }
      ctx.globalAlpha = A * a; ctx.fillStyle = '#d6fff6';
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let b = 0; b < 4; b++) {
        const x = (i + BASIS[b][0]) * lu, y = (j + BASIS[b][1]) * lv; if (inFin(x, y) > -0.05) continue;
        if (big) ctx.drawImage(sprites.si, uf + x - 1.9 * r, -y - 1.9 * r, 3.8 * r, 3.8 * r); else ctx.fillRect(uf + x - r, -y - r, 2 * r, 2 * r);
      }
    }
    const b = sstep(6, 12, sp); if (b <= 0) { ctx.globalAlpha = A; return; }
    // 2. gate oxide: atoms with no repeating order.  3. gate metal: order again, but a different crystal.
    const g = 0.25, i0 = Math.floor(u0 / g), i1 = Math.ceil(u1 / g), j0 = Math.max(0, Math.floor(-w1 / g)), j1 = Math.min(Math.ceil(gh / g), Math.ceil(-w0 / g));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = (i + 0.12 + 0.76 * hash(i, j)) * g, y = (j + 0.12 + 0.76 * hash(j + 91, i)) * g; let d = 1e9; for (const uf of cutFins) d = Math.min(d, inFin(x - uf, y));
      if (!((d > 0.07 && d < ox - 0.07) || (d > 0 && y > 0.07 && y < ox - 0.07))) continue;
      const hf = hash(i * 3 + 1, j * 5 + 2) > 0.62, rr2 = r * (hf ? 1.5 : 0.95); ctx.globalAlpha = A * b * (hf ? 1 : 0.8);
      ctx.drawImage(hf ? sprites.gold : sprites.cream, x - 1.9 * rr2, -y - 1.9 * rr2, 3.8 * rr2, 3.8 * rr2);
    }
    const m = 0.212, mv = m * 0.866, k0 = Math.floor(u0 / m), k1 = Math.ceil(u1 / m), l0 = Math.max(0, Math.floor(-w1 / mv)), l1 = Math.min(Math.floor(gh / mv), Math.ceil(-w0 / mv));
    ctx.globalAlpha = A * b * 0.3; ctx.fillStyle = rgb(COL.ice, 1);
    for (let l = l0; l <= l1; l++) for (let k = k0; k <= k1; k++) {
      const x = (k + (l & 1) * 0.5) * m, y = l * mv; if (y < ox + 0.08) continue; let d = 1e9; for (const uf of cutFins) d = Math.min(d, inFin(x - uf, y)); if (d < ox + 0.08) continue;
      ctx.beginPath(); ctx.arc(x, -y, r * 0.8, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = A;
  }

  /* ---- the measuring mark on the object at the centre: a line with two end ticks spanning its stated size ---------- */
  const rot2 = (u, v, q) => [u * Math.cos(q) - v * Math.sin(q), u * Math.sin(q) + v * Math.cos(q)];
  const DIM = (function () {
    const s1 = rot2(-150 * um, -178 * um, SALT.rot), s2 = rot2(150 * um, -178 * um, SALT.rot), hx = HC[0] + 62 * um * HU[0], hy = HC[1] + 62 * um * HU[1];
    const bl = Math.hypot(ATOM.u2 - ATOM.u, ATOM.z2 - ATOM.z), ox = -(ATOM.z2 - ATOM.z) / bl * 0.085 * nm, oz = (ATOM.u2 - ATOM.u) / bl * 0.085 * nm;
    return {
      nail: [TIP.x - 3.7 * mm, TIP.y - 5 * mm, 0, TIP.x - 3.7 * mm, TIP.y + 5 * mm, 0],
      crystal: [XTAL.cx - 1.6 * mm, XTAL.cy - 1.95 * mm, 0, XTAL.cx + 1.6 * mm, XTAL.cy - 1.95 * mm, 0],
      package: [PKG.cx - 6 * mm, PKG.cy + 6.9 * mm, 0, PKG.cx + 6 * mm, PKG.cy + 6.9 * mm, 0],
      die: [DIE.cx - 2.5 * mm, DIE.cy + 2.82 * mm, 0, DIE.cx + 2.5 * mm, DIE.cy + 2.82 * mm, 0],
      salt: [SALT.x + s1[0], SALT.y + s1[1], 0, SALT.x + s2[0], SALT.y + s2[1], 0],
      pll: [PLL.x0, PLL.y0 - 17 * um, 0, PLL.x0 + PLL.w, PLL.y0 - 17 * um, 0],
      inductor: [IND.x - IND.r, IND.y + IND.r + 11 * um, 0, IND.x + IND.r, IND.y + IND.r + 11 * um, 0],
      hair: [hx - HN[0] * HAIR.w / 2, hy - HN[1] * HAIR.w / 2, 0, hx + HN[0] * HAIR.w / 2, hy + HN[1] * HAIR.w / 2, 0],
      tia: [TIA.x0, TIA.y0 - 2.8 * um, 0, TIA.x0 + TIA.w, TIA.y0 - 2.8 * um, 0],
      rbc: [RBC.x - RBC.r, RBC.y + RBC.r + 0.6 * um, 0, RBC.x + RBC.r, RBC.y + RBC.r + 0.6 * um, 0],
      transistor: [NMOS.x0, NMOS.y1 + 0.14 * um, 0, NMOS.x1, NMOS.y1 + 0.14 * um, 0],
      light: [-0.375 * um, WAVE.y - WAVE.amp - 0.07 * um, 0, -0.375 * um + WAVE.lam, WAVE.y - WAVE.amp - 0.07 * um, 0],
      finger: [42 * nm, -GP - GL / 2, GH, 42 * nm, -GP + GL / 2, GH],
      fin: [-FW / 2, 0, FH + 6 * nm, FW / 2, 0, FH + 6 * nm],
      oxide: [FW / 2, 0, 33.2 * nm, FW / 2 + OX, 0, 33.2 * nm],
      atoms: [ATOM.u + ox, 0, ATOM.z + oz, ATOM.u2 + ox, 0, ATOM.z2 + oz]
    };
  })();
  function drawDim(id, a) {
    const d = DIM[id]; if (!d || a <= 0.01) return;
    const x1 = PX(d[0], d[1]), y1 = PY(d[0], d[1], d[2]), x2 = PX(d[3], d[4]), y2 = PY(d[3], d[4], d[5]), len = Math.hypot(x2 - x1, y2 - y1); if (len < 7 || len > 4 * W) return;
    const nx = -(y2 - y1) / len * 6, ny = (x2 - x1) / len * 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.moveTo(x1 - nx, y1 - ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.moveTo(x2 - nx, y2 - ny); ctx.lineTo(x2 + nx, y2 + ny);
    ctx.strokeStyle = 'rgba(3,9,15,' + 0.75 * a + ')'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = rgb(COL.cream, a); ctx.lineWidth = 1.6; ctx.stroke();
  }

  // Bright things spill a soft halo. The picture is shrunk, squared (so only bright parts survive) and added back on top.
  let lite = false, slow = 0;   // true skips the glow pass (slow machines, and the probes, which run on a software renderer)
  function bloom() {
    if (!bloomA || lite) return; const w = bloomA.width, h = bloomA.height;
    bctxA.globalCompositeOperation = 'copy'; bctxA.drawImage(cv, 0, 0, w, h);
    bctxB.globalCompositeOperation = 'copy'; bctxB.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height); bctxB.globalCompositeOperation = 'multiply'; bctxB.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4; ctx.drawImage(bloomB, 0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------------------------------------------------------------- 5. ruler and names ------------------------------ */
  const unitOf = m => m >= 0.9995 * mm ? [mm, 'mm'] : m >= 0.9995 * um ? [um, 'µm'] : [nm, 'nm'];
  function fmtLen(m) { const u = unitOf(m), v = m / u[0]; return (v >= 99.5 ? String(Math.round(v / 10) * 10) : v >= 9.95 ? String(Math.round(v)) : v >= 0.995 ? v.toFixed(1) : v.toFixed(2)) + ' ' + u[1]; }
  let rulerEl, rulerSpans = [], rulerGrad, rulerW = {};
  // A ruler along the bottom edge, zero at the left. Its numbered ticks step by 1, 2 or 5 times a power of ten.
  function rulerStep() { const raw = 84 / ppm, e = Math.floor(Math.log10(raw)), m = raw / Math.pow(10, e), lead = m <= 1.0000001 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10; return lead === 10 ? { lead: 1, e: e + 1 } : { lead, e }; }
  function tickText(k, lead, e, ue) { const rel = e - ue, n = k * lead; return (rel >= 0 ? String(n * Math.pow(10, rel)) : (n / Math.pow(10, -rel)).toFixed(-rel)) + (ue === -3 ? ' mm' : ue === -6 ? ' µm' : ' nm'); }
  function drawRuler() {
    ctx.fillStyle = rulerGrad; ctx.fillRect(0, H - 58, W, 58);
    const st = rulerStep(), step = st.lead * Math.pow(10, st.e), sub = st.lead === 2 ? 4 : 5, dx = step * ppm / sub;
    ctx.beginPath(); ctx.moveTo(0, H - 0.5); ctx.lineTo(W, H - 0.5);
    for (let k = 0, x = 0; x <= W; k++, x = k * dx) { const xx = Math.round(x) + 0.5; ctx.moveTo(xx, H); ctx.lineTo(xx, H - (k % sub ? 6 : 13)); }
    ctx.strokeStyle = 'rgba(207,227,230,0.75)'; ctx.lineWidth = 1; ctx.stroke();
    const top = Math.floor(W / (step * ppm) - 1e-9) * step * 1.0000001, ue = top >= mm ? -3 : top >= um ? -6 : -9;   // one unit for the whole ruler: the one that suits its largest number
    let used = 0;
    for (let k = 1; k * step * ppm < W && used < rulerSpans.length; k++) {
      const x = k * step * ppm, sp = rulerSpans[used], txt = tickText(k, st.lead, st.e, ue);
      if (sp._t !== txt) { sp.textContent = sp._t = txt; if (!rulerW[txt]) rulerW[txt] = sp.offsetWidth || txt.length * 7; }
      const w = rulerW[txt]; if (x + w / 2 > W - 5) break;
      const tx = Math.round(x - w / 2), ty = H - 30; if (sp._x !== tx || sp._y !== ty) { sp.style.transform = 'translate(' + tx + 'px,' + ty + 'px)'; sp._x = tx; sp._y = ty; }
      if (sp._v !== 1) { sp.style.visibility = 'visible'; sp._v = 1; } used++;
    }
    for (let i = used; i < rulerSpans.length; i++) if (rulerSpans[i]._v !== 0) { rulerSpans[i].style.visibility = 'hidden'; rulerSpans[i]._v = 0; }
  }

  // Names on the picture. Each has a box on the ground [x0, y0, x1, y1] or a point [x, y, z]; it shows only while its object is a readable size.
  const hFar = hairAt(0.3, [0, 0]), hNear = [HC[0] + 62 * um * HU[0], HC[1] + 62 * um * HU[1]], h2 = FW / 2;
  const NAMES = [
    { id: 'nail', box: [TIP.x - 11.6 * mm, TIP.y - 5 * mm, TIP.x - 0.9 * mm, TIP.y + 5 * mm] },
    { id: 'crystal', box: [XTAL.cx - 1.6 * mm, XTAL.cy - 2.2 * mm, XTAL.cx + 1.6 * mm, XTAL.cy + 1.25 * mm] },
    { id: 'package', box: [PKG.cx - 6 * mm, PKG.cy - 6 * mm, PKG.cx + 6 * mm, PKG.cy + 6 * mm] },
    { id: 'die', box: [DIE.cx - 2.5 * mm, DIE.cy - 2.5 * mm, DIE.cx + 2.5 * mm, DIE.cy + 2.5 * mm] },
    { id: 'salt', box: [SALT.x - 178 * um, SALT.y - 178 * um, SALT.x + 178 * um, SALT.y + 178 * um] },
    { id: 'pll', box: [PLL.x0, PLL.y0 - 22 * um, PLL.x0 + PLL.w, PLL.y0 + PLL.h] },
    { id: 'inductor', box: [IND.x - IND.r, IND.y - IND.r, IND.x + IND.r, IND.y + IND.r] },
    { id: 'hair', min: 5, max: 3.5, box: [hNear[0] - 40 * um, hNear[1] - 40 * um, hNear[0] + 40 * um, hNear[1] + 40 * um], far: [hFar[0] - 40 * um, hFar[1] - 40 * um, hFar[0] + 40 * um, hFar[1] + 40 * um] },
    { id: 'tia', box: [TIA.x0, TIA.y0 - 3.6 * um, TIA.x0 + TIA.w, TIA.y0 + TIA.h] },
    { id: 'rbc', box: [RBC.x - RBC.r, RBC.y - RBC.r, RBC.x + RBC.r, RBC.y + RBC.r] },
    { id: 'transistor', min: 9, box: [NMOS.x0, NMOS.y0, NMOS.x1, NMOS.y1] },
    { id: 'light', min: 60, max: 0.9, box: [-0.375 * um, WAVE.y - WAVE.amp - 0.1 * um, -0.375 * um + WAVE.lam, WAVE.y + WAVE.amp] },
    { id: 'finger', min: 30, max: 0.6, pt: [42 * nm, -GP, GH], d3: 1 },
    { id: 'fin', min: 18, max: 0.4, pt: [0, 0, FH + 8.5 * nm], d3: 1 },
    { id: 'oxide', min: 14, pt: [FW / 2 + OX / 2, 0, 33.7 * nm], d3: 1 },
    { id: 'atoms', min: 30, pt: [(ATOM.u + ATOM.u2) / 2, 0, ATOM.z + 0.2 * nm], d3: 1 },
    // extra names that are not stops; clicking one goes to the stop that explains it
    { id: 'transistor', text: 'PMOS', tag: 1, min: 9, size: PMOS.x1 - PMOS.x0, box: [PMOS.x0, PMOS.y0, PMOS.x1, PMOS.y1] },
    { id: 'pll', text: 'Capacitors', tag: 1, min: 70, max: 0.55, size: 134 * um, box: [PLL.x0 + 16 * um, PLL.y0 + 14 * um, PLL.x0 + 150 * um, PLL.y0 + 128 * um], inside: 1 },
    { id: 'tia', text: 'Resistor', tag: 1, min: 44, max: 0.5, size: 14 * um, box: [TIA.x0 + 17 * um, TIA.y0 + 3.4 * um, TIA.x0 + 32 * um, TIA.y0 + 9.6 * um] },
    { id: 'finger', text: 'Source', tag: 1, f0: 150 * nm, f1: 520 * nm, pt: [-28 * nm, -1.5 * GP, 60 * nm], d3: 1 },
    { id: 'finger', text: 'Drain', tag: 1, f0: 150 * nm, f1: 520 * nm, pt: [56 * nm, -0.5 * GP, 60 * nm], d3: 1 },
    { id: 'finger', text: 'Gate', tag: 1, f0: 45 * nm, f1: 150 * nm, pt: [14 * nm, 0, 66 * nm], d3: 1, mid: 1 },
    { id: 'fin', text: 'Channel', tag: 1, f0: 45 * nm, f1: 150 * nm, pt: [28 * nm + h2 + 1.5 * nm, 0, 22 * nm], d3: 1, right: 1 },
    { id: 'fin', text: 'Silicon fin', tag: 1, f0: 5 * nm, f1: 30 * nm, pt: [0.4 * nm, 0, 31.6 * nm], d3: 1, mid: 1 },
    { id: 'finger', text: 'Gate metal', tag: 1, f0: 5 * nm, f1: 30 * nm, pt: [8.4 * nm, 0, 31.6 * nm], d3: 1, mid: 1 }
  ];
  NAMES.forEach(n => { const o = O[n.id]; if (!n.tag) { n.text = o.label; n.size = o.size; } n.min = n.min || 20; n.max = n.max || 1.25; n.i = IDX[n.id]; });
  const sb = { x0: 0, y0: 0, x1: 0, y1: 0 }, placed = [];
  function screenBox(n) {   // the name's object as a rectangle on screen
    if (n.pt) { sb.x0 = sb.x1 = PX(n.pt[0], n.pt[1]); sb.y0 = sb.y1 = PY(n.pt[0], n.pt[1], n.pt[2]); return sb; }
    const b = n.far && cam.fov > 2.6 * mm ? n.far : n.box, ax = PX(b[0], b[1]), bx = PX(b[2], b[1]), cx = PX(b[2], b[3]), dx = PX(b[0], b[3]), ay = PY(b[0], b[1], 0), by = PY(b[2], b[1], 0), cy = PY(b[2], b[3], 0), dy = PY(b[0], b[3], 0);
    sb.x0 = Math.min(ax, bx, cx, dx); sb.x1 = Math.max(ax, bx, cx, dx); sb.y0 = Math.min(ay, by, cy, dy); sb.y1 = Math.max(ay, by, cy, dy); return sb;
  }
  function nameShown(n) {
    if (n.d3 && k3d < 0.6) return false;
    if (n.f0) return cam.fov >= n.f0 && cam.fov <= n.f1;
    const s = n.size * ppm; return (s >= n.min || (!n.tag && n.i === focus)) && s <= n.max * frameW;   // the centred object is always named
  }
  const free = (x, y, w, h) => { if (x < 4 || y < 4 || x + w > W - 4 || y + h > H - 38) return false; for (let i = 0; i < placed.length; i += 4) if (x < placed[i] + placed[i + 2] + 5 && placed[i] < x + w + 5 && y < placed[i + 1] + placed[i + 3] + 5 && placed[i + 1] < y + h + 5) return false; return true; };
  let order = [], focus = -1;
  function placeNames() {
    placed.length = 0;
    for (let q = 0; q < order.length; q++) {
      const n = order[q], el = n.el; let ok = nameShown(n), x = 0, y = 0;
      if (ok) {
        const b = screenBox(n), w = n.w, h = n.h, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; ok = false;
        // try above the object, then below, right, left; a big object can also carry its name just inside its top edge
        const tries = n.mid ? [cx - w / 2, cy - h / 2] : n.right ? [b.x1 + 9, cy - h / 2, cx - w / 2, b.y0 - h - 7] : n.inside ? [cx - w / 2, cy - h / 2, cx - w / 2, b.y0 - h - 7]
          : [cx - w / 2, b.y0 - h - 7, cx - w / 2, b.y1 + 7, b.x1 + 9, cy - h / 2, b.x0 - 9 - w, cy - h / 2, cx - w / 2, b.y0 + 7];
        for (let k = 0; k < tries.length && !ok; k += 2) if (free(tries[k], tries[k + 1], w, h)) { x = Math.round(tries[k]); y = Math.round(tries[k + 1]); ok = true; }
      }
      if (ok) { placed.push(x, y, n.w, n.h); if (el._x !== x || el._y !== y) { el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; el._x = x; el._y = y; } }
      if (el._v !== ok) { el.style.visibility = ok ? 'visible' : 'hidden'; el._v = ok; }
    }
  }
  function measureNames() { NAMES.forEach(n => { n.w = n.el.offsetWidth || n.text.length * 8 + 22; n.h = n.el.offsetHeight || 30; }); rulerW = {}; rulerSpans.forEach(s => { s._t = ''; }); }
  function sortNames() { order = NAMES.slice().sort((a, b) => (a.tag || 0) - (b.tag || 0) || Math.abs(a.i - focus) - Math.abs(b.i - focus)); NAMES.forEach(n => n.el.classList.toggle('on', !n.tag && n.i === focus)); }
  function pick(x, y) {   // which object is under a click: the smallest one whose box holds the point
    let best = null;
    for (const n of NAMES) { if (n.tag || n.size * ppm < 5) continue; const b = screenBox(n), pad = Math.max(0, 14 - (b.x1 - b.x0) / 2); if (x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad && (!best || n.size < best.size)) best = n; }
    return best;
  }

  /* ---------------------------------------------------------------- 6. one frame ------------------------------------ */
  function render() {
    project(); unframe();
    k3d = 1 - sstep(Math.log10(700 * nm), Math.log10(920 * nm), z); frontA = 1 - sstep(2 * deg, 22 * deg, cam.pitch);
    drawBackground(); drawGrid(); drawBoard(); drawFinger(); drawPackage(); drawCrystal(); drawDie(); drawPLL(); drawTIA(); drawSalt(); drawHair(); drawRBC();
    drawMOS(PMOS, COL.azure, false); drawMOS(NMOS, COL.coral, true); drawWave(); draw3D(); drawElectrons(); drawCut();
    const near = Math.abs(z - STOPS[focus].zl); drawDim(STOPS[focus].id, 1 - sstep(0.1, 0.26, near));
    if (!calm) drawMotes();
    bloom(); drawRuler(); placeNames();
  }

  /* ---------------------------------------------------------------- 7. the side panel ------------------------------- */
  const TX = D.text, E = {};
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // Two small transistors drawn as blocks seen from above and to one side: fins, the gate across them, source and drain ends.
  function figTransistors() {
    const S = 8.4, out = [];
    const pt = (o, x, y, zz) => (o[0] + (x - y) * 0.866 * S).toFixed(1) + ',' + (o[1] + (x + y) * 0.5 * S - zz * S).toFixed(1);
    const poly = (o, pts, fill, op) => out.push('<polygon points="' + pts.map(p => pt(o, p[0], p[1], p[2])).join(' ') + '" fill="' + fill + '"' + (op ? ' fill-opacity="' + op + '" stroke="#7fe3f0" stroke-opacity="0.8" stroke-width="0.8"' : '') + '/>');
    const box = (o, x0, x1, y0, y1, z0, z1, c, op) => { poly(o, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c[0], op); poly(o, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], c[1], op); poly(o, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], c[2], op); };
    const one = (o, nf, sd, sign, name, sub) => {
      const wd = 3.2 + 2.6 * (nf - 1), ys = []; for (let i = 0; i < nf; i++) ys.push(1.6 + 2.6 * i);
      box(o, 0, 10, 0, wd, -0.8, 0, ['#0d2a34', '#081a22', '#06141b']);
      ys.forEach(y => box(o, 0, 3.8, y - 0.45, y + 0.45, 0, 2.6, sd));
      ys.forEach(y => box(o, 3.8, 6.2, y - 0.45, y + 0.45, 0, 2.6, ['#ffd27a', '#c79a4a', '#a37a36']));
      box(o, 3.8, 6.2, 0.4, wd - 0.4, 0, 3.8, ['#7fe3f0', '#7fe3f0', '#7fe3f0'], 0.22);
      ys.forEach(y => box(o, 6.2, 10, y - 0.45, y + 0.45, 0, 2.6, sd));
      ys.forEach(y => [1.9, 8.1].forEach(x => { const p = pt(o, x, y, 2.6).split(','); out.push('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.6" fill="#03090f" stroke="#ffd27a" stroke-width="1"/><text x="' + p[0] + '" y="' + (+p[1] + 3.4) + '" text-anchor="middle" style="font-size:10px;fill:#ffd27a">' + sign + '</text>'); }));
      const a = pt(o, 0.3, wd + 1.5, 0).split(','), b = pt(o, 9.2, wd + 1.5, 0).split(',');
      out.push('<path d="M' + a.join(' ') + ' L' + b.join(' ') + '" stroke="#ffd27a" stroke-width="1.4" marker-end="url(#sv-arr)" fill="none"/>');
      const s = pt(o, 0.2, -0.6, 3.4).split(','), g = pt(o, 5, 0.4, 5).split(','), d = pt(o, 10.6, wd * 0.5, 1.4).split(',');
      out.push('<text x="' + (+s[0] - 4) + '" y="' + s[1] + '" text-anchor="middle">source</text><text x="' + g[0] + '" y="' + (+g[1] - 2) + '" text-anchor="middle">gate</text><text x="' + (+d[0] + 3) + '" y="' + d[1] + '">drain</text>');
      const c = pt(o, 5, wd + 1.5, 0).split(',');
      out.push('<text class="t-b" x="' + (+c[0] - 14) + '" y="' + (+c[1] + 30) + '" text-anchor="middle">' + name + '</text><text x="' + (+c[0] - 14) + '" y="' + (+c[1] + 45) + '" text-anchor="middle">' + sub + '</text>');
    };
    one([92, 46], 2, ['#ff8a5c', '#b9532f', '#8e3d20'], '−', 'NMOS', 'electrons move');
    one([252, 46], 3, ['#5aa2ff', '#2f66b9', '#204a8e'], '+', 'PMOS', 'holes move');
    return '<svg class="sv-fig" viewBox="0 0 350 196" role="img" aria-label="Two transistors drawn as blocks. Each has fins running from a source end to a drain end, with a gate strip crossing over the middle. The NMOS has two fins and electrons moving along them. The PMOS has three fins and holes moving along them."><defs><marker id="sv-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#ffd27a"/></marker><marker id="sv-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#f4f1e4"/></marker></defs>' + out.join('') + '</svg>';
  }
  // L seen from above (how far the current travels under the gate) and W seen in a slice (how wide its path is, round three faces).
  function figWL() {
    const fins = [38, 60, 82].map(y => '<rect x="18" y="' + y + '" width="58" height="8" fill="#ff8a5c"/><rect x="76" y="' + y + '" width="18" height="8" fill="#ffd27a"/><rect x="94" y="' + y + '" width="58" height="8" fill="#ff8a5c"/>').join('');
    return '<svg class="sv-fig" viewBox="0 0 340 150" role="img" aria-label="Left, seen from above: a gate strip crossing three fins, with L marked as the width of the gate strip. Right, a slice through the gate: one fin wrapped by the gate, with W marked as the path up one side, over the top and down the other side.">' +
      fins + '<rect x="76" y="26" width="18" height="76" fill="#7fe3f0" fill-opacity="0.25" stroke="#7fe3f0" stroke-width="1"/>' +
      '<path d="M77 17 L93 17" stroke="#f4f1e4" stroke-width="1.3" marker-start="url(#sv-arr2)" marker-end="url(#sv-arr2)"/><text class="t-b" x="85" y="11" text-anchor="middle">L</text>' +
      '<text x="46" y="118" text-anchor="middle">source</text><text x="124" y="118" text-anchor="middle">drain</text><text x="85" y="142" text-anchor="middle">seen from above</text>' +
      '<rect x="200" y="20" width="124" height="88" fill="#7fe3f0" fill-opacity="0.2" stroke="#7fe3f0" stroke-width="1"/><rect x="200" y="108" width="124" height="14" fill="#0d2a34"/>' +
      '<path d="M249 122 L249 52 Q249 40 262 40 Q275 40 275 52 L275 122 z" fill="#2c9d8f"/><path d="M246 108 L246 52 Q246 37 262 37 Q278 37 278 52 L278 108" fill="none" stroke="#f4f1e4" stroke-width="1.6"/>' +
      '<path d="M252.5 106 L252.5 53 Q252.5 43.5 262 43.5 Q271.5 43.5 271.5 53 L271.5 106" fill="none" stroke="#ffd27a" stroke-width="3"/>' +
      '<path d="M234 42 L234 106" stroke="#f4f1e4" stroke-width="1.3" marker-start="url(#sv-arr2)" marker-end="url(#sv-arr2)"/><text x="228" y="78" text-anchor="end">height</text>' +
      '<path d="M250 30 L274 30" stroke="#f4f1e4" stroke-width="1.3" marker-start="url(#sv-arr2)" marker-end="url(#sv-arr2)"/><text x="284" y="34">width</text>' +
      '<text class="t-b" x="300" y="78" text-anchor="middle" style="fill:#ffd27a">W</text><text x="262" y="142" text-anchor="middle">sliced through the gate</text></svg>';
  }
  function buildPanel(panel) {
    const f = TX.finfet, li = a => a.map(x => '<li>' + x + '</li>').join('');
    let rows = ''; STOPS.forEach((s, i) => {
      rows += '<li><button type="button" data-i="' + i + '"><span>' + esc(s.o.name) + '</span><span>' + fmtLen(s.o.size) + '</span></button></li>';
      D.limits.forEach((L, k) => { if (i < NS - 1 && s.o.size >= L.at && STOPS[i + 1].o.size < L.at) rows += '<li class="lim" style="color:' + TOOLCOL[k] + '">' + esc(L.name.toLowerCase()) + ' limit, ' + esc(L.range) + '</li>'; });
    });
    panel.innerHTML = '<header><h1>' + esc(TX.title) + '</h1><p class="sv-answer">' + esc(TX.answer) + '</p><p class="sv-answer2">' + esc(TX.answer2) + '</p></header>' +
      '<div class="sv-card"><p class="sv-kicker"><span></span><span></span></p><div class="sv-body" aria-live="polite"><h3></h3><p class="sv-size"></p><div class="sv-text"></div><p class="sv-see"><i></i><span></span></p></div></div>' +
      '<p class="sv-limit" role="status" hidden><b></b><span></span></p>' +
      '<details class="sv-fin"><summary>' + esc(f.title) + '</summary>' + figTransistors() + '<ul>' + f.parts.map(p => '<li><b>' + esc(p[0]) + ':</b> ' + esc(p[1]) + '</li>').join('') + '</ul>' +
      '<div class="sv-np"><p style="border-color:#ff8a5c">' + esc(f.nmos) + '</p><p style="border-color:#5aa2ff">' + esc(f.pmos) + '</p></div><p>' + esc(f.wider) + '</p><button type="button" class="sv-gate"></button></details>' +
      '<details class="sv-wl"><summary>' + esc(TX.wl.title) + '</summary>' + figWL() + '<ul>' + li(TX.wl.items.map(esc)) + '</ul></details>' +
      '<details class="sv-ladder"><summary>' + esc(TX.ladder) + '</summary><ul class="sv-rows">' + rows + '</ul></details>' +
      '<p class="sv-how"></p><p class="sv-note">' + esc(TX.note) + '</p>';
    ['kicker', 'card', 'body', 'size', 'text', 'see', 'limit', 'fin', 'gate', 'rows', 'how'].forEach(k => { E[k] = panel.querySelector('.sv-' + k); });
    E.h3 = panel.querySelector('.sv-card h3'); E.rowBtns = [...E.rows.querySelectorAll('button')];
    E.rows.addEventListener('click', e => { const b = e.target.closest('button'); if (b) travel(+b.dataset.i); });
    E.gate.addEventListener('click', () => { gateWant = gateWant ? 0 : 1; E.gate.textContent = gateWant ? f.gateOn : f.gateOff; kick(); });
    E.gate.textContent = f.gateOn;
  }
  let zone = -1, fovText = '', finOpened = false;
  function syncPanel(force) {
    const i = nearest(z);
    if (i !== focus || force) {
      focus = i; const o = STOPS[i].o, k = toolOf(o.size);
      E.h3.textContent = o.name; E.size.innerHTML = '<b>Typical size:</b> ' + esc(o.typical); E.text.innerHTML = o.text.map(t => '<p>' + esc(t) + '</p>').join('');
      E.see.style.color = TOOLCOL[k]; E.see.lastChild.textContent = o.see || D.tools[k].text;
      E.card.classList.remove('swap'); void E.card.offsetWidth; E.card.classList.add('swap');
      E.rowBtns.forEach((b, j) => b.classList.toggle('on', j === i)); E.dots.forEach((d, j) => d.classList.toggle('on', j === i));
      if (!finOpened && i >= IDX.transistor) { finOpened = true; E.fin.open = true; }   // the drawn transistor notes open themselves the first time the zoom reaches a transistor
      sortNames(); fovText = '';
    }
    const zn = (z < LIMZ[0]) + (z < LIMZ[1]) + (z < LIMZ[2]);
    if (zn !== zone) {
      const down = zone >= 0 && zn > zone; zone = zn; E.limit.hidden = zn === 0;
      if (zn > 0) { const L = D.limits[zn - 1]; E.limit.style.color = TOOLCOL[zn]; E.limit.firstChild.textContent = L.title; E.limit.lastChild.textContent = L.text; E.limit.classList.remove('flash'); if (down) { void E.limit.offsetWidth; E.limit.classList.add('flash'); } }
      E.bars.forEach((b, j) => b.classList.toggle('past', j < zn));
    }
    const t = fmtLen(W / ppm);
    if (t !== fovText) { fovText = t; E.kicker.firstChild.textContent = 'Stop ' + (focus + 1) + ' of ' + NS; E.kicker.lastChild.textContent = 'This view is ' + t + ' wide'; E.range.setAttribute('aria-valuetext', STOPS[focus].o.name + ', view ' + fmtLen(W / ppm) + ' wide'); }
  }

  /* ---------------------------------------------------------------- 8. moving: slider, buttons, drag, wheel, keys, glide */
  const DWELL = 1.4; let tween = null, auto = false, wait = 0, narrow = false;
  const zToV = zz => Math.round((ZMAX - zz) / (ZMAX - ZMIN) * 1000), vToZ = v => ZMAX - v / 1000 * (ZMAX - ZMIN);
  function kick() { if (shown && !raf) { last = 0; raf = requestAnimationFrame(loop); } }
  function stopAuto() { auto = false; tween = null; setGlideText(); }
  function nudge(dz) { stopAuto(); zGoal = clamp(zGoal + dz, ZMIN, ZMAX); kick(); }          // the reader zooms by hand
  function travel(i, dur) {                                                                   // glide to stop i
    i = clamp(i, 0, NS - 1); const z1 = STOPS[i].zl;
    if (calm) { tween = null; z = zGoal = z1; kick(); return; }
    tween = { z0: z, z1, t: 0, dur: dur || clamp(0.7 + 0.55 * Math.abs(z1 - z), 0.7, 3.4) }; zGoal = z1; kick();
  }
  const below = () => { for (let i = 0; i < NS; i++) if (STOPS[i].zl < z - 0.004) return i; return NS; };   // the next stop deeper than where we are
  const above = () => { for (let i = NS - 1; i >= 0; i--) if (STOPS[i].zl > z + 0.004) return i; return -1; };
  function setGlideText() { if (E.glide) { const end = below() >= NS; E.glide.textContent = auto ? 'Pause' : end ? 'Back to the top' : calm ? 'Next stop' : 'Take me down'; E.glide.setAttribute('aria-pressed', auto); } }
  function glide() {   // "Take me down": stop by stop to the atoms, about 40 seconds in all
    if (auto) return stopAuto();
    const n = below(); if (n >= NS) { auto = false; travel(0, 2.8); return setGlideText(); }
    if (calm) { travel(n); return setGlideText(); }
    auto = true; wait = 0; if (Math.abs(z - STOPS[nearest(z)].zl) > 0.004) nextLeg(); else wait = 0.35; setGlideText(); kick();
  }
  function nextLeg() { const n = below(); if (n >= NS) { auto = false; setGlideText(); return; } tween = { z0: z, z1: STOPS[n].zl, t: 0, dur: 0.85 + 0.9 * Math.abs(STOPS[n].zl - z) }; }
  function step(dt) {
    if (!calm) T += dt;
    gateOn += (gateWant - gateOn) * (1 - Math.exp(-dt * 6)); if (Math.abs(gateWant - gateOn) < 0.002) gateOn = gateWant; flow += dt * gateOn;
    if (tween) { tween.t += dt; const k = Math.min(1, tween.t / tween.dur); z = lerp(tween.z0, tween.z1, ease(k)); zGoal = z; if (k >= 1) { z = zGoal = tween.z1; tween = null; if (auto) wait = DWELL; else setGlideText(); } }
    else if (auto) { wait -= dt; if (wait <= 0) nextLeg(); }
    else { z += (zGoal - z) * (calm ? 1 : 1 - Math.exp(-dt * 14)); if (Math.abs(zGoal - z) < 2e-4) z = zGoal; }
    camAt(z, cam);
  }
  let lastV = -1, endState = '';
  function syncControls() {
    const v = zToV(zGoal); if (v !== lastV) { lastV = v; E.range.value = v; }
    const es = (above() < 0 ? 'a' : '') + (below() >= NS ? 'b' : '') + (auto ? 'g' : ''); if (es !== endState) { endState = es; E.out.disabled = above() < 0; E.inn.disabled = below() >= NS; setGlideText(); }
  }
  function loop(now) {
    raf = 0; if (!shown) return;
    if (last && !lite) { slow = now - last > 60 ? slow + 1 : Math.max(0, slow - 2); if (slow > 45) lite = true; }   // a machine that cannot keep 17 frames a second loses the glow pass, not the motion
    const dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 0.016; last = now;
    step(dt); render(); syncPanel(); syncControls();
    if (!calm || tween || auto || z !== zGoal || gateOn !== gateWant) raf = requestAnimationFrame(loop);   // with reduced motion the picture is only redrawn when something changes
  }

  function bind() {
    E.range.addEventListener('input', () => { stopAuto(); zGoal = vToZ(+E.range.value); lastV = +E.range.value; kick(); });
    E.out.addEventListener('click', () => { stopAuto(); const i = above(); if (i >= 0) travel(i); });
    E.inn.addEventListener('click', () => { stopAuto(); const i = below(); if (i < NS) travel(i); });
    E.glide.addEventListener('click', glide);
    E.names.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { stopAuto(); travel(+b.dataset.i); } });
    const keys = e => {
      const k = e.key; let used = true;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === '+' || k === '=') nudge(-0.12); else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === '-' || k === '_') nudge(0.12);
      else if (k === 'PageDown') { stopAuto(); const i = below(); if (i < NS) travel(i); } else if (k === 'PageUp') { stopAuto(); const i = above(); if (i >= 0) travel(i); }
      else if (k === 'Home') { stopAuto(); travel(0); } else if (k === 'End') { stopAuto(); travel(NS - 1); } else used = false;
      if (used) e.preventDefault();
    };
    view.addEventListener('keydown', keys); E.range.addEventListener('keydown', keys);
    // Wheel zooms. In the stacked layout a plain wheel must still scroll the page, so there only a pinch (ctrl + wheel) zooms.
    view.addEventListener('wheel', e => { if (narrow && !e.ctrlKey) return; e.preventDefault(); nudge(clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -240, 240) * (e.ctrlKey ? 0.011 : 0.0016)); }, { passive: false });
    let g0 = 0; view.addEventListener('gesturestart', e => { e.preventDefault(); g0 = zGoal; }); view.addEventListener('gesturechange', e => { e.preventDefault(); nudge(g0 - Math.log10(e.scale || 1) - zGoal); });
    // Drag up or to the right to zoom in; two fingers pinch. A click without a drag goes to the object under it.
    const pts = new Map(); let moved = 0, d0 = 0, zd = 0;
    const spread = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    view.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = pts.size > 1 ? 99 : 0; if (pts.size === 2) { d0 = spread(); zd = zGoal; } try { view.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events have no capture */ } view.focus({ preventScroll: true }); });
    view.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) { const d = spread(); if (d0 > 0 && d > 0) nudge(zd - Math.log10(d / d0) - zGoal); return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return; view.classList.add('sv-drag'); nudge(-(dx - dy) / 260);
    });
    const up = e => { const had = pts.delete(e.pointerId); view.classList.remove('sv-drag'); if (had && e.type === 'pointerup' && moved < 5 && pts.size === 0) { const r = view.getBoundingClientRect(), n = pick(e.clientX - r.left, e.clientY - r.top); if (n) { stopAuto(); travel(n.i); } } };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  }

  /* ---------------------------------------------------------------- 9. mount, show, hide ---------------------------- */
  function resize() {
    if (!root) return; const rw = root.clientWidth; narrow = rw < 1000;
    root.classList.toggle('sv-narrow', narrow); root.classList.toggle('sv-short', window.innerHeight < 700); root.classList.toggle('sv-tight', rw < 560);
    const r = view.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
    const nd = Math.min(2, window.devicePixelRatio || 1); if (Math.abs(r.width - W) < 0.5 && Math.abs(r.height - H) < 0.5 && nd === dpr && bloomA) return;
    W = r.width; H = r.height; dpr = nd; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const mk = k => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(W / k)); c.height = Math.max(2, Math.round(H / k)); return c; };
    bloomA = mk(3); bloomB = mk(7); bctxA = bloomA.getContext('2d'); bctxB = bloomB.getContext('2d'); bctxA.imageSmoothingQuality = bctxB.imageSmoothingQuality = 'high';
    ctx.imageSmoothingQuality = 'high';
    bgGrad = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, Math.max(W, H) * 0.72); bgGrad.addColorStop(0, 'rgba(18,58,70,0.42)'); bgGrad.addColorStop(0.6, 'rgba(8,28,38,0.2)'); bgGrad.addColorStop(1, 'rgba(3,9,15,0)');
    rulerGrad = ctx.createLinearGradient(0, H - 58, 0, H); rulerGrad.addColorStop(0, 'rgba(3,9,15,0)'); rulerGrad.addColorStop(0.55, 'rgba(3,9,15,0.72)'); rulerGrad.addColorStop(1, 'rgba(3,9,15,0.92)');
    E.how.textContent = narrow ? TX.howNarrow : TX.how; measureNames();
    if (shown) { camAt(z, cam); render(); syncPanel(); }
  }
  function mount(section) {
    if (root) return api; root = section; root.classList.add('sv');
    root.innerHTML = '<div class="sv-stage"><div class="sv-view" tabindex="0" role="group" aria-label="Zoom picture. Drag, scroll or use the arrow keys to zoom from a fingernail down to atoms."><canvas class="sv-canvas" aria-hidden="true"></canvas><div class="sv-ruler" aria-hidden="true"></div><div class="sv-labels"></div></div>' +
      '<div class="sv-bar"><button type="button" class="sv-step sv-out" aria-label="Zoom out to the previous stop">−</button><div class="sv-slide"><div class="sv-track"></div><div class="sv-marks"></div><input class="sv-range" type="range" min="0" max="1000" step="1" value="0" aria-label="Zoom, from a fingernail down to atoms"></div>' +
      '<button type="button" class="sv-step sv-in" aria-label="Zoom in to the next stop">+</button><button type="button" class="sv-glide">Take me down</button></div></div><div class="sv-panel"></div>';
    view = root.querySelector('.sv-view'); cv = root.querySelector('.sv-canvas'); ctx = cv.getContext('2d'); rulerEl = root.querySelector('.sv-ruler');
    E.names = root.querySelector('.sv-labels'); E.range = root.querySelector('.sv-range'); E.out = root.querySelector('.sv-out'); E.inn = root.querySelector('.sv-in'); E.glide = root.querySelector('.sv-glide');
    for (let i = 0; i < 14; i++) { const s = document.createElement('span'); s.style.visibility = 'hidden'; s._v = 0; rulerEl.appendChild(s); rulerSpans.push(s); }
    NAMES.forEach(n => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sv-label' + (n.tag ? ' tag' : ''); b.textContent = n.text; b.dataset.i = n.i; b.style.visibility = 'hidden'; b._v = false; E.names.appendChild(b); n.el = b; });
    // slider furniture: a tint for each "what it takes to see this" zone, a dot per stop, a bar per limit line
    const fr = zz => (ZMAX - zz) / (ZMAX - ZMIN) * 100, edges = [0, fr(LIMZ[0]), fr(LIMZ[1]), fr(LIMZ[2]), 100];
    root.querySelector('.sv-track').innerHTML = TOOLCOL.map((c, k) => '<i style="left:' + edges[k] + '%;width:' + (edges[k + 1] - edges[k]) + '%;background:' + c + '"></i>').join('');
    root.querySelector('.sv-marks').innerHTML = STOPS.map(s => '<i style="left:' + fr(s.zl) + '%"></i>').join('') + LIMZ.map((l, k) => '<b style="left:' + fr(l) + '%;background:' + TOOLCOL[k + 1] + ';color:' + TOOLCOL[k + 1] + '"></b>').join('');
    E.dots = [...root.querySelectorAll('.sv-marks i')]; E.bars = [...root.querySelectorAll('.sv-marks b')];
    buildPanel(root.querySelector('.sv-panel'));
    ['cream', 'gold', 'coral', 'azure'].forEach(k => { sprites[k] = makeSprite(COL[k]); }); sprites.si = makeSprite('214,255,246');
    bind(); camAt(z, cam); focus = 0; sortNames();
    new ResizeObserver(resize).observe(root); new ResizeObserver(resize).observe(view); window.addEventListener('resize', resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureNames(); kick(); });
    (window.__views = window.__views || {}).scale = hooks;
    return api;
  }
  function show() { if (!root) return; shown = true; resize(); camAt(z, cam); if (W > 4) { render(); syncPanel(true); syncControls(); } kick(); }
  function hide() { shown = false; auto = false; tween = null; if (raf) cancelAnimationFrame(raf); raf = 0; setGlideText(); }

  /* Hooks for probes and pictures. gl is null: this view draws on a 2D canvas, so read pixels from `canvas` instead. */
  const hooks = {
    gl: null, get canvas() { return cv; },
    renderNow() { const f = focus; camAt(z, cam); render(); syncPanel(); syncControls(); if (focus !== f) render(); },   // drawn again if the centred object changed, so the names match it
    state() { return { z, fov: cam.fov, width: W / ppm, frame: frameW, W, H, focus: STOPS[focus].id, index: focus, zone, tool: D.tools[toolOf(STOPS[focus].o.size)].id, auto, moving: !!tween, pitch: cam.pitch, yaw: cam.yaw, narrow, gateOn }; },
    stops: () => STOPS.map(s => ({ id: s.id, z: s.zl, fov: s.fov, size: s.o.size })), limits: () => D.limits.map((L, k) => ({ id: L.id, at: L.at, z: LIMZ[k] })),
    setZ(v) { stopAuto(); z = zGoal = clamp(v, ZMIN, ZMAX); this.renderNow(); },                    // jump, no animation
    setWidth(m) { this.setZ(Math.log10(m * frameW / W)); },                                         // make the whole view exactly m metres wide
    goStop(i) { this.setZ(STOPS[typeof i === 'string' ? IDX[i] : i].zl); },
    travel(i) { travel(typeof i === 'string' ? IDX[i] : i); }, glide, nudge,
    place(id) {   // where an object's own middle is on screen (not its name), and how many pixels its stated size is
      const n = NAMES.find(q => !q.tag && q.id === id), c = MID[id]; let x, y;
      if (c) { x = PX(c[0], c[1]); y = PY(c[0], c[1], c[2]); } else { const b = screenBox(n); x = (b.x0 + b.x1) / 2; y = (b.y0 + b.y1) / 2; }
      return { x, y, size: n.size * ppm };
    },   // where an object is on screen, and how many pixels its stated size is
    gate(v) { gateWant = v ? 1 : 0; kick(); },
    lite(v) { lite = !!v; }                                                                          // skip the glow pass
  };
  // Middles of the objects whose name is anchored somewhere other than their middle: the hair's nearest point to the TIA, the gate where it
  // crosses the centre fin, the centre fin's mid height, the oxide on that fin's side wall, and the midpoint of the two measured atoms.
  const MID = { hair: [HC[0], HC[1], 0], finger: [0, 0, GH / 2], fin: [0, 0, FH / 2], oxide: [FW / 2 + OX / 2, 0, ATOM.z], atoms: [(ATOM.u + ATOM.u2) / 2, 0, (ATOM.z + ATOM.z2) / 2] };
  const api = { mount, show, hide };
  return api;
})();
