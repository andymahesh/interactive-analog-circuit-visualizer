/* scale/probe.js : measured checks for the size view. Run:  PAGE=scale/demo.html bash tools/check.sh scale/probe.js <width> <height>
   Every line starts with ok or FAIL. Expected ruler values are worked out here, independently of the page. */
(async () => { const out = [], V = __views.scale, say = (ok, s) => out.push((ok ? 'ok   ' : 'FAIL ') + s); try {
  V.lite(true);   // the probe runs on a software renderer; the glow pass only changes brightness, never layout
  await T.wait(700);
  const view = document.querySelector('.sv-view'), box = () => view.getBoundingClientRect(), stops = V.stops(), st = () => V.state();
  const names = () => T.overlaps('.sv-label, .sv-ruler span', view);
  say(stops.length === 16 && st().focus === 'nail', 'starts at the fingernail, ' + stops.length + ' stops, view ' + Math.round(st().W) + 'x' + Math.round(st().H) + (st().narrow ? ' stacked' : ' side by side'));

  // 1. names never overlap each other or the ruler numbers, at 12 zoom levels spread over the whole range (plus every stop, below)
  let bad = [], seenNames = 0; const z0 = stops[0].z, z1 = stops[15].z;
  for (let i = 0; i < 12; i++) { V.setZ(z0 + (z1 - z0) * i / 11); const o = names(); seenNames += o.count; if (o.bad.length) bad.push('level ' + i + ': ' + o.bad.join(', ')); }
  say(!bad.length, '12 zoom levels: no overlapping names (' + seenNames + ' placed)' + (bad.length ? ' ' + bad.join(' | ') : ''));

  // 2. every object becomes the centred object: at its stop it is the panel's subject, sits within 13% of the view centre,
  //    is a readable size, and no other readable object is nearer the centre (a tie goes to the larger one)
  bad = []; let ob = [];
  for (const s of stops) {
    V.goStop(s.id); const q = st(), cx = q.W / 2, cy = (q.H - 26) / 2, me = V.place(s.id), d = Math.hypot(me.x - cx, me.y - cy) / q.frame, rel = me.size / q.frame;
    if (q.focus !== s.id) bad.push(s.id + ' focus=' + q.focus);
    if (document.querySelector('.sv-card h3').textContent.length < 3) bad.push(s.id + ' no heading');
    if (d > 0.13) bad.push(s.id + ' off centre ' + d.toFixed(2)); if (rel < 0.03 || rel > 1.05) bad.push(s.id + ' size ' + rel.toFixed(3));
    for (const t of stops) { if (t.id === s.id) continue; const p = V.place(t.id), r = p.size / q.frame; if (r < 0.03 || r > 1.05) continue; const dd = Math.hypot(p.x - cx, p.y - cy) / q.frame; if (dd < d - 0.005 || (Math.abs(dd - d) <= 0.005 && p.size > me.size)) bad.push(s.id + ' but ' + t.id + ' is nearer'); }
    const o = names(); if (o.bad.length) ob.push(s.id + ': ' + o.bad.join(', '));
    if (!document.querySelector('.sv-label.on') || getComputedStyle(document.querySelector('.sv-label.on')).visibility === 'hidden') ob.push(s.id + ': its own name is hidden');
  }
  say(!bad.length, 'all 16 objects become the centred object at their stop' + (bad.length ? ': ' + bad.join(' | ') : ''));
  say(!ob.length, 'at all 16 stops: names clear of each other, and the centred object is named' + (ob.length ? ': ' + ob.join(' | ') : ''));

  // 3. ruler: at each decade of view width the read-out, the numbered ticks and their units are right
  bad = []; const U = { mm: 1e-3, 'µm': 1e-6, nm: 1e-9 }, want = { '-2': '10 mm', '-3': '1.0 mm', '-4': '100 µm', '-5': '10 µm', '-6': '1.0 µm', '-7': '100 nm', '-8': '10 nm' }; let ticks = 0;
  for (let e = -2; e >= -8; e--) {
    const width = Math.pow(10, e); V.setWidth(width); const q = st(), b = box(), ppm = q.W / width;
    if (Math.abs(q.width / width - 1) > 1e-6) bad.push('1e' + e + ' width ' + q.width);
    const read = document.querySelector('.sv-kicker').lastChild.textContent; if (read !== 'This view is ' + want[e] + ' wide') bad.push('1e' + e + ' read-out "' + read + '"');
    let step = 0; for (let n = -12; n < 0 && !step; n++) for (const l of [1, 2, 5]) if (!step && l * Math.pow(10, n) * ppm >= 84 - 1e-6) step = l * Math.pow(10, n);   // expected: smallest 1-2-5 step at least 84 px apart
    const topTick = Math.floor(width / step - 1e-6) * step, expUnit = topTick >= 1e-3 * 0.999999 ? 'mm' : topTick >= 1e-6 * 0.999999 ? 'µm' : 'nm';   // one unit for the whole ruler, set by the largest tick that lies inside the view (a tick exactly on the right edge is not drawn)
    const sp = [...document.querySelectorAll('.sv-ruler span')].filter(x => getComputedStyle(x).visibility !== 'hidden');
    if (sp.length < 2) bad.push('1e' + e + ' only ' + sp.length + ' ticks');
    sp.forEach((x, i) => { const m = x.textContent.match(/^([\d.]+) (mm|µm|nm)$/), r = x.getBoundingClientRect(); if (!m) return bad.push('1e' + e + ' text "' + x.textContent + '"');
      const val = +m[1] * U[m[2]], px = (r.left + r.right) / 2 - b.left; ticks++;
      if (m[2] !== expUnit) bad.push('1e' + e + ' unit ' + m[2] + ' want ' + expUnit);
      if (Math.abs(val / ((i + 1) * step) - 1) > 1e-6) bad.push('1e' + e + ' tick ' + i + ' says ' + x.textContent + ' want ' + (i + 1) * step);
      if (Math.abs(px - val * ppm) > 1.6) bad.push('1e' + e + ' tick ' + x.textContent + ' at ' + px.toFixed(1) + ' px, want ' + (val * ppm).toFixed(1)); });
  }
  say(!bad.length, 'ruler right at 7 decades of view width, 10 mm to 10 nm (' + ticks + ' numbered ticks checked)' + (bad.length ? ': ' + bad.join(' | ') : ''));

  // 4. the three limit lines: where they are crossed, and what the panel announces
  bad = []; const lim = V.limits(), zoneAt = id => { V.goStop(id); return st().zone; }, zs = stops.map(s => zoneAt(s.id)).join('');
  if (zs !== '0000000011112233') bad.push('zones ' + zs);
  if (!(Math.abs(lim[0].at / 60e-6 - 1) < 1e-9 && Math.abs(lim[1].at / 200e-9 - 1) < 1e-9 && Math.abs(lim[2].at / 2e-9 - 1) < 1e-9)) bad.push('limit sizes ' + lim.map(l => l.at));
  V.goStop('hair'); if (!document.querySelector('.sv-limit').hidden) bad.push('announcement shown too early');
  V.goStop('tia'); if (!/naked eye/.test(document.querySelector('.sv-limit').textContent)) bad.push('eye not announced');
  V.goStop('finger'); if (!/light microscope/.test(document.querySelector('.sv-limit').textContent)) bad.push('light not announced');
  V.goStop('oxide'); if (!/electron microscope/.test(document.querySelector('.sv-limit').textContent)) bad.push('electron not announced');
  say(!bad.length, 'limits: eye between hair and TIA, light microscope between light wave and gate finger, electron microscope between fin and oxide; each announced in the panel' + (bad.length ? ': ' + bad.join(' | ') : ''));
  say(/^No\. You cannot see a transistor/.test(document.querySelector('.sv-answer').textContent) && document.querySelector('.sv-fin').open && document.querySelectorAll('.sv-fig').length === 2, 'panel: answer first; transistor notes opened themselves at the transistor stops; 2 figures');

  // 5. controls: slider, buttons, keys, wheel, drag
  bad = []; const range = document.querySelector('.sv-range'), ev = (el, type, o) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), o || {}));
  V.goStop('die'); range.value = 500; ev(range, 'input'); await T.wait(900); if (Math.abs(st().z - (z0 + (z1 - z0) * 0.5)) > 0.01) bad.push('slider z=' + st().z.toFixed(3));
  V.goStop('die'); document.querySelector('.sv-in').click(); await T.wait(2600); if (st().focus !== 'salt' || st().moving) bad.push('+ gave ' + st().focus);
  document.querySelector('.sv-out').click(); await T.wait(2600); if (st().focus !== 'die') bad.push('- gave ' + st().focus);
  let a = st().z; ev(view, 'keydown', { key: 'ArrowRight' }); await T.wait(700); if (!(st().z < a - 0.1)) bad.push('ArrowRight'); a = st().z; ev(view, 'keydown', { key: 'ArrowUp' }); await T.wait(700); if (!(st().z > a + 0.1)) bad.push('ArrowUp');
  ev(view, 'keydown', { key: 'End' }); await T.wait(3800); if (st().focus !== 'atoms') bad.push('End'); ev(view, 'keydown', { key: 'Home' }); await T.wait(3800); if (st().focus !== 'nail') bad.push('Home');
  V.goStop('die'); a = st().z; const plain = new WheelEvent('wheel', { deltaY: -200, bubbles: true, cancelable: true }); view.dispatchEvent(plain); await T.wait(600);
  if (st().narrow) { if (st().z !== a || plain.defaultPrevented) bad.push('plain wheel must scroll the page when stacked'); } else if (!(st().z < a - 0.2 && plain.defaultPrevented)) bad.push('wheel');
  a = st().z; const pinch = new WheelEvent('wheel', { deltaY: -20, ctrlKey: true, bubbles: true, cancelable: true }); view.dispatchEvent(pinch); await T.wait(600); if (!(st().z < a - 0.15 && pinch.defaultPrevented)) bad.push('ctrl wheel / pinch');
  a = st().z; const b0 = box(), pe = (t, x, y) => view.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  pe('pointerdown', b0.left + 100, b0.top + 100); pe('pointermove', b0.left + 180, b0.top + 100); pe('pointermove', b0.left + 230, b0.top + 100); pe('pointerup', b0.left + 230, b0.top + 100); await T.wait(600); if (!(st().z < a - 0.3)) bad.push('drag');
  V.goStop('die'); const pl = V.place('pll'); pe('pointerdown', b0.left + pl.x, b0.top + pl.y); pe('pointerup', b0.left + pl.x, b0.top + pl.y); await T.wait(3000); if (['pll', 'inductor', 'salt', 'hair'].indexOf(st().focus) < 0) bad.push('click on the PLL went to ' + st().focus);
  V.goStop('die'); [...document.querySelectorAll('.sv-label')].find(x => x.textContent === 'PLL').click(); await T.wait(3000); if (st().focus !== 'pll') bad.push('name click');
  say(!bad.length, 'slider, + and -, arrow keys, Home/End, wheel (' + (st().narrow ? 'pinch only, plain wheel left to the page' : 'plain and pinch') + '), drag, click on an object, click on a name' + (bad.length ? ': ' + bad.join(' | ') : ''));

  // 6. hide() stops the animation, show() resumes it
  V.goStop('finger'); const img = () => { const c = V.canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; };
  await T.wait(300); const h1 = img(); await T.wait(400); const h2 = img(); ScaleView.hide(); await T.wait(200); const h3 = img(); await T.wait(500); const h4 = img(); ScaleView.show(); await T.wait(400); const h5 = img();
  say(h1 !== h2 && h3 === h4 && h5 !== h4, 'electrons move while shown; hide() freezes the picture; show() resumes');
  { const c = V.canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 53) { n++; if (d[i] + d[i + 1] + d[i + 2] > 150) lit++; } say(lit / n > 0.05 && lit / n < 0.9, 'gate finger stop draws a picture (' + Math.round(100 * lit / n) + '% of pixels lit)'); }

  // 7. "Take me down": runs by itself from the fingernail to the atoms, visiting every stop in order, in about 40 s
  V.goStop('nail'); const seq = ['nail'], t0 = performance.now(), btn = document.querySelector('.sv-glide'); let paused = 0, lastZ = st().z, mono = true; btn.click();
  for (let i = 0; i < 1100; i++) { await T.wait(50); const q = st(); if (q.z > lastZ + 1e-9) mono = false; if (!q.moving && q.auto) paused++; lastZ = q.z; if (q.focus !== seq[seq.length - 1]) seq.push(q.focus); if (!q.auto && !q.moving && q.focus === 'atoms') break; }
  const secs = (performance.now() - t0) / 1000;
  say(seq.join(',') === stops.map(s => s.id).join(',') && mono && st().z === z1 && secs > 30 && secs < 50 && paused > 100 && btn.textContent === 'Back to the top', 'glide: ' + seq.length + ' stops in order, ' + secs.toFixed(1) + ' s, always downward, paused at stops for ' + (paused * 0.05).toFixed(1) + ' s in all, ends on the atoms, button now "' + btn.textContent + '"');
} catch (e) { out.push('FAIL THROW ' + e.stack); } T.done(out); })();
