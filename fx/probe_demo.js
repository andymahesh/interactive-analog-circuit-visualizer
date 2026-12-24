/* Probe for fx/demo.html: checks the kit's behaviour and prints numbers. Run at three widths in one command:
     for a in "1440 900" "720 900" "500 850"; do PAGE=fx/demo.html bash tools/check.sh fx/probe_demo.js $a & done; wait
   No-bloom fallback (the loader is pointed at a folder that does not exist):
     PAGE=fx/demo.html bash tools/check.sh fx/probe_demo.js 1440 900 failbloom
   Frame time needs a real clock; the harness runs on virtual time, so fx/bench.sh runs this same probe in real time. */
(async () => {
  const out = [], ok = (name, pass, detail) => out.push((pass ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  ' + detail)), r2 = v => Math.round(v * 100) / 100;
  try {
    await T.wait(700); const d = __demo, st = d.stage, V = __views.demo, gl = V.gl, c = st.canvas, stageEl = document.getElementById('stage'); await st.ready; await T.wait(250);
    const fail = location.hash === '#failbloom';
    out.push(T.ascii(gl, 100, 32, V.renderNow, 'hue'));
    ok('view registered as __views.demo with gl and renderNow', !!(V && gl && typeof V.renderNow === 'function' && gl.drawingBufferWidth > 0));
    d.play(false); d.view('all', false);

    /* bloom: the same frame with bloom on and off */
    const grab = () => { V.renderNow(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const stat = a => { let s = 0, lit = 0; for (let i = 0; i < a.length; i += 4) { s += a[i] + a[i + 1] + a[i + 2]; if (Math.max(a[i], a[i + 1], a[i + 2]) > 60) lit++; } return { mean: r2(s / (a.length / 4 * 3)), lit }; };
    st.setBloom(true); const A = grab(); st.setBloom(false); const B = grab(); st.setBloom(true);
    let diff = 0, halo = 0; for (let i = 0; i < A.length; i += 4) { const da = Math.max(A[i], A[i + 1], A[i + 2]), db = Math.max(B[i], B[i + 1], B[i + 2]); if (Math.abs(da - db) > 6) diff++; if (db < 40 && da > db + 10) halo++; }
    const sa = stat(A), sb = stat(B), px = A.length / 4, s0 = st.stats();
    out.push('bloom on: mean ' + sa.mean + ' lit ' + sa.lit + ' | bloom off: mean ' + sb.mean + ' lit ' + sb.lit + ' | pixels changed ' + diff + ' (' + r2(100 * diff / px) + '%) halo pixels ' + halo);
    out.push('stats ' + JSON.stringify(s0) + ' renderer ' + (gl.getExtension('WEBGL_debug_renderer_info') ? gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) : '?'));
    if (!fail) {
      ok('bloom scripts loaded and bloom is active', st.bloomActive === true);
      ok('bloom changes the frame (halo around bright things)', diff > px * 0.004 && halo > 200 && sa.mean > sb.mean);
      ok('bloom buffer is half the drawing buffer', s0.bloomBuffer && s0.bloomBuffer[0] === Math.round(s0.buffer[0] / 2) && s0.bloomBuffer[1] === Math.round(s0.buffer[1] / 2), JSON.stringify(s0.bloomBuffer) + ' of ' + JSON.stringify(s0.buffer));
    } else {
      ok('fallback: bloom scripts failed, bloom inactive', st.bloomActive === false && typeof THREE.UnrealBloomPass === 'undefined');
      ok('fallback: the plain frame still renders', sb.lit > 1500, 'lit pixels ' + sb.lit);
      ok('fallback: bloom on/off makes no difference', diff === 0);
    }
    ok('plain (no bloom) frame renders', sb.lit > 1500, 'lit pixels ' + sb.lit);
    ok('pixel ratio capped at 2', s0.pixelRatio <= 2 && s0.pixelRatio >= 1, 'ratio ' + s0.pixelRatio);

    /* labels */
    const lab = () => T.overlaps('.fx-labels > button', stageEl);
    let o = lab(); ok('labels: no overlap, none outside the stage', o.bad.length === 0 && o.count >= 3, 'visible ' + o.count + ' bad ' + JSON.stringify(o.bad));
    ok('labels: part names hidden until hover or selection', document.querySelectorAll('.fx-pill').length > 20 && [...document.querySelectorAll('.fx-pill')].every(e => getComputedStyle(e).visibility === 'hidden'));
    d.labels.names(true); V.renderNow(); o = lab(); ok('labels: all part names on, still no overlap', o.bad.length === 0, 'visible ' + o.count + ' of ' + document.querySelectorAll('.fx-labels > button').length + ' bad ' + JSON.stringify(o.bad)); d.labels.names(false); V.renderNow();
    const hmin = Math.min(...[...document.querySelectorAll('.fx-labels > button')].map(e => e.offsetHeight)), cmin = Math.min(...[...document.querySelectorAll('.fx-cam > button')].map(e => Math.min(e.offsetHeight, e.offsetWidth)));
    ok('touch targets: labels >= 30 px, camera buttons >= 44 px', hmin >= 30 && cmin >= 44, 'label ' + hmin + ' button ' + cmin);

    /* camera */
    const inside = (pts, m) => pts.map(p => st.project(new THREE.Vector3(...p), {})).every(q => q.x >= m.left - 1 && q.x <= st.w - m.right + 1 && q.y >= m.top - 1 && q.y <= st.h - m.bottom + 1 && q.z < 1);
    const touch = (pts, m) => { const q = pts.map(p => st.project(new THREE.Vector3(...p), {})), xs = q.map(p => p.x), ys = q.map(p => p.y); return [r2(Math.min(...xs) - m.left), r2(st.w - m.right - Math.max(...xs)), r2(Math.min(...ys) - m.top), r2(st.h - m.bottom - Math.max(...ys))]; };
    for (const m of ['all', 'sheet', 'block']) { d.view(m, false); V.renderNow(); const pts = d.VIEWS[m]().pts.map(p => p.isVector3 ? [p.x, p.y, p.z] : p), g = touch(pts, d.MARGIN); ok('fit "' + m + '": every point inside the margins, tight on one axis', inside(pts, d.MARGIN) && Math.min(g[0] + g[1], g[2] + g[3]) < 2, 'slack left,right,top,bottom ' + g.join(',')); }
    d.view('all', false); const v0 = st.view(); st.flyTo({ yaw: 0.9, pitch: 0.3, dist: 12, target: [2, 1, 0] });
    const d0 = st.cam.dist; for (let i = 0; i < 6; i++) st.render(0.1); const dm = st.cam.dist, midFly = st.flying; for (let i = 0; i < 6; i++) st.render(0.1); st.render(0.01);
    ok('flyTo: eased, about 1.2 s, lands exactly', midFly && dm < d0 && dm > 12 && Math.abs((dm - 12) / (d0 - 12) - 0.5) < 0.02 && !st.flying && Math.abs(st.cam.dist - 12) < 1e-6 && Math.abs(st.cam.yaw - 0.9) < 1e-6, 'dist ' + r2(d0) + ' -> ' + r2(dm) + ' (0.6 s) -> ' + r2(st.cam.dist) + ' (1.2 s)');
    st.flyTo({ pos: [0, 10, 10], target: [0, 0, 0] }, { dur: 0 }); ok('flyTo with pos and target', Math.abs(st.cam.dist - Math.hypot(10, 10)) < 1e-6 && Math.abs(st.cam.pitch - Math.PI / 4) < 1e-6 && Math.abs(st.cam.yaw) < 1e-6);
    FX.reduced = true; st.flyTo({ yaw: 0.5, pitch: 0.5, dist: 30, target: [0, 0, 0] }); let tw = 0; st.tween(1, k => { tw = k; });
    ok('reduced motion: camera moves and tweens are instant', !st.flying && st.cam.dist === 30 && tw === 1); FX.reduced = false;
    d.view('all', false); const g0 = st.goal.dist; document.querySelector('.fx-cam [aria-label="Zoom in"]').click(); const g1 = st.goal.dist; document.querySelector('.fx-cam [aria-label="Zoom out"]').click();
    ok('zoom buttons', Math.abs(g1 / g0 - 0.8) < 1e-9 && Math.abs(st.goal.dist / g0 - 1) < 1e-9);
    const wheel = (ctrl) => { const e = new WheelEvent('wheel', { deltaY: 120, ctrlKey: ctrl, cancelable: true, bubbles: true }), b = st.goal.dist; c.dispatchEvent(e); return { prevented: e.defaultPrevented, zoomed: st.goal.dist !== b }; };
    const w1 = wheel(false), w2 = wheel(true), narrow = innerWidth < 1000; d.view('all', false);
    ok(narrow ? 'narrow layout: plain wheel left to scroll the page, ctrl-wheel zooms' : 'wide layout: wheel zooms, ctrl-wheel zooms', narrow ? (!w1.prevented && !w1.zoomed && w2.prevented && w2.zoomed) : (w1.prevented && w1.zoomed && w2.zoomed), JSON.stringify([w1, w2]));
    const box = c.getBoundingClientRect(), pe = (type, x, y, id, pt) => c.dispatchEvent(new PointerEvent(type, { clientX: box.left + x, clientY: box.top + y, pointerId: id || 1, pointerType: pt || 'mouse', bubbles: true, cancelable: true, buttons: type === 'pointermove' && pt !== 'hover' ? 1 : 0 }));
    const y0 = st.goal.yaw, p0 = st.goal.pitch; pe('pointerdown', 200, 200); pe('pointermove', 260, 230); pe('pointermove', 300, 240); pe('pointerup', 300, 240);
    ok('drag orbits', Math.abs(st.goal.yaw - (y0 - 100 * 0.007)) < 1e-9 && Math.abs(st.goal.pitch - (p0 + 40 * 0.006)) < 1e-9, 'yaw ' + r2(y0) + ' -> ' + r2(st.goal.yaw) + ' pitch ' + r2(p0) + ' -> ' + r2(st.goal.pitch));
    const z0 = st.goal.dist; pe('pointerdown', 150, 200, 1, 'touch'); pe('pointerdown', 250, 200, 2, 'touch'); pe('pointermove', 300, 200, 2, 'touch'); pe('pointerup', 300, 200, 2, 'touch'); pe('pointerup', 150, 200, 1, 'touch');
    ok('pinch zooms', Math.abs(st.goal.dist / z0 - 100 / 150) < 1e-6, 'dist x ' + r2(st.goal.dist / z0)); d.view('all', false); V.renderNow();

    /* picking and outline */
    const at = (id) => { const p = st.project(id.isVector3 ? id : new THREE.Vector3(...id), {}); return [p.x, p.y]; }, hovers = [], clicks = [];
    st.pick.onHover = id => hovers.push(id); const oldClick = st.pick.onClick; st.pick.onClick = id => { clicks.push(id); oldClick(id); };
    d.view('sheet', false); V.renderNow();
    const sym = d.syms['sym-nand'], sp = at(sym.group.getWorldPosition(new THREE.Vector3())), pill = d.labels.get('sym-nand').el;
    pe('pointermove', sp[0], sp[1], 1, 'hover'); V.renderNow();
    ok('hover: callback, outline and the part name appear', st.pick.hovered === 'sym-nand' && hovers[hovers.length - 1] === 'sym-nand' && st.pick.marks.hovered.visible && getComputedStyle(pill).visibility === 'visible' && c.style.cursor === 'pointer');
    pe('pointerdown', sp[0], sp[1]); pe('pointerup', sp[0], sp[1]); V.renderNow();
    ok('click: callback and selection outline', clicks[clicks.length - 1] === 'sym-nand' && st.pick.selected === 'sym-nand' && st.pick.marks.selected.visible && pill.classList.contains('on'));
    pe('pointermove', 3, 3, 1, 'hover'); V.renderNow(); ok('hover off empty space gives null; selected name stays', st.pick.hovered === null && hovers[hovers.length - 1] === null && getComputedStyle(pill).visibility === 'visible');
    st.pick.select(null); d.labels.setActive(null); V.renderNow(); ok('deselect hides outline and name', !st.pick.marks.selected.visible && getComputedStyle(pill).visibility === 'hidden');
    o = lab(); ok('labels after picking: no overlap', o.bad.length === 0, 'visible ' + o.count);
    st.pick.onClick = oldClick; d.view('all', false);

    /* symbols: every one exists, has its pins and a live setter */
    const PINS = { nmos: 'g,d,s', pmos: 'g,s,d', resistor: 'a,b', capacitor: 'a,b', inductor: 'a,b', spiral: 'a,b', varactor: 'a,b', isource: 'a,b', crystal: 'a,b', switch: 'a,b', ground: 'a', vdd: 'a', inverter: 'in,out', buffer: 'in,out', nand: 'a,b,out', and: 'a,b,out', dff: 'd,clk,q,qb,r', delay: 'in,out', node: 'a', port: 'a' };
    const bad = []; for (const k in PINS) { try { const s = FX.sym[k](); s.set(0); s.set(1); if (Object.keys(s.pins).join(',') !== PINS[k] || !s.group.isGroup || !(s.group.children.length > 0) || s.bounds.length !== 4) bad.push(k); } catch (e) { bad.push(k + ':' + e.message); } }
    ok('symbols: ' + Object.keys(PINS).length + ' kinds, each with group, named pins, bounds and set()', bad.length === 0 && Object.keys(FX.sym).length === Object.keys(PINS).length, bad.join(' ') || Object.keys(FX.sym).join(' '));
    const sh2 = FX.sheet({ w: 6, h: 6 }), m2 = sh2.put(FX.sym.nmos(), 2, 1, { rot: 90, mirror: true, scale: 2 }), wr = sh2.wire([[0, 0], 'v', [3, 2]]);
    ok('sheet.put: pins follow rotation, mirror and scale', m2.p.g.x === 2 && m2.p.g.y === 3 && m2.p.d.x === 0 && m2.p.d.y === 1 && m2.p.s.x === 4 && m2.p.s.y === 1, JSON.stringify(m2.p));
    ok('router: elbow added, vertical first', JSON.stringify(FX.route([[0, 0], 'v', [3, 2]])) === '[[0,0],[0,2],[3,2]]' && JSON.stringify(FX.route([{ x: 0, y: 0 }, [3, 2], [3, 5]])) === '[[0,0],[3,0],[3,2],[3,5]]' && Math.abs(wr.length - 5) < 1e-6);

    /* wires and signals */
    const w = d.wRef, e0 = w.at(0, new THREE.Vector3()).toArray().map(r2), e1 = w.at(w.length, new THREE.Vector3()).toArray().map(r2);
    d.time = 3.21; w.paint(d.fRef); const lv = w.mesh.geometry.attributes.lvl.array; let wrong = 0, hi = 0; for (let i = 0; i < w.n - 1; i++) { const want = d.clk(3.21 - w.S[i] / d.V); if (lv[i * 4] !== want) wrong++; hi += want; }
    ok('wire.paint: brightness at each point is the delayed signal f(t - s / v)', wrong === 0 && hi > 0 && hi < w.n - 1 && e0[0] === 1.5 && e1[0] === 3, 'samples ' + w.n + ' lit ' + hi + ' length ' + r2(w.length) + ' ends ' + e0 + ' / ' + e1);
    d.update(0); const wu = d.wUp, lu = wu.mesh.geometry.attributes.lvl.array; let wrongU = 0, hiU = 0; for (let i = 0; i < wu.n - 1; i++) { const u = (3.21 - wu.S[i] / d.V) * d.F, want = u - Math.floor(u) < 0.22 ? 1 : 0; if (lu[i * 4] !== want || wu.L[i] !== want) wrongU++; hiU += want; }
    ok('wire.L + commit (the loop form): same result on the mesh', wrongU === 0 && hiU > 0 && hiU < wu.n - 1, 'samples ' + wu.n + ' lit ' + hiU);
    const pp = d.dots.object.geometry.attributes.position.array; d.dots.set(d.dots.gap * 7 + 0.01, null); const a1 = [pp[30], pp[31], pp[32]]; d.dots.set(d.dots.gap * 7 + 0.06, null); const a2 = [pp[30], pp[31], pp[32]];
    ok('pulses.set: dots advance by exactly the shift', Math.abs(Math.hypot(a2[0] - a1[0], a2[1] - a1[1], a2[2] - a1[2]) - 0.05) < 1e-4, 'moved ' + Math.hypot(a2[0] - a1[0], a2[1] - a1[1], a2[2] - a1[2]).toFixed(4));
    const fl = d.charge, fp = fl.object.geometry.attributes.position.array, fa = fl.object.geometry.attributes.lvl.array; for (let i = 0; i < 30; i++) fl.update(0.05, 2.2); const x1 = fp[0], on1 = Math.max(...fa); fl.update(0.05, 2.2); const x2 = fp[0]; for (let i = 0; i < 40; i++) fl.update(0.05, 0); const off1 = Math.max(...fa);
    for (let i = 0; i < 30; i++) fl.update(0.05, -2.2); const x3 = fp[0]; fl.update(0.05, -2.2); const x4 = fp[0];
    ok('flow: direction follows the sign of the rate, no current means no particles', x2 > x1 && x4 < x3 && on1 > 0.5 && off1 < 0.01, 'dx forward ' + r2(x2 - x1) + ' back ' + r2(x4 - x3) + ' brightness on ' + r2(on1) + ' off ' + r2(off1));
    d.meter.set(0.25); const mv = d.meter.value; d.meter.set(2); ok('meter: set and clamp', mv === 0.25 && d.meter.value === 1);

    /* block */
    const b = d.block; b.set(0); const closed = [b.holo.visible, b.lid.visible, r2(b.lid.position.y)]; b.set(1); const opened = [b.holo.visible, b.lid.visible, r2(b.holo.scale.x), r2(d.sh.opacity)];
    b.set(0); b.open(st); for (let i = 0; i < 6; i++) st.render(0.1); const half = r2(b.progress); for (let i = 0; i < 7; i++) st.render(0.1);
    ok('block: closed, open, and an eased 1.2 s opening', closed[0] === false && closed[1] === true && opened[0] === true && opened[1] === false && opened[2] === 1 && opened[3] === 1 && half === 0.5 && b.progress === 1, 'closed ' + closed + ' open ' + opened + ' at 0.6 s ' + half);

    b.set(0); b.open(st); st.flyTo({ yaw: 1, pitch: 0.4, dist: 20, target: [0, 0, 0] }); st.render(0.1); const midway = st.flying && b.progress > 0 && b.progress < 1; st.settle();
    ok('settle: camera move and tweens finish at once', midway && !st.flying && b.progress === 1 && Math.abs(st.cam.dist - 20) < 1e-9 && Math.abs(st.cam.yaw - 1) < 1e-9); d.view('all', false);
    const fitB = d.block.points().length; b.set(0); const closedPts = d.block.points().map(p => p.toArray().map(r2).join(',')).join(' '); b.set(1); const openPts = d.block.points().map(p => p.toArray().map(r2).join(',')).join(' ');
    ok('block.points: the same framing points whether the block is closed or open', fitB === 8 && closedPts === openPts && b.progress === 1);

    /* pause when hidden */
    d.play(true); const f0 = st.frames; await T.wait(400); const f1 = st.frames; stageEl.style.display = 'none'; await T.wait(300); const f2 = st.frames, vis = st.visible; await T.wait(500); const f3 = st.frames; stageEl.style.display = ''; await T.wait(400); const f4 = st.frames;
    ok('loop runs, stops while the canvas is hidden, resumes', f1 > f0 && !vis && f3 === f2 && f4 > f3 && st.visible, 'frames ' + [f0, f1, f2, f3, f4].join(' '));
    d.play(false);

    /* cost */
    d.view('all', false); V.renderNow(); const s1 = st.stats();
    out.push('frame content: ' + s1.calls + ' draw calls, ' + s1.triangles + ' triangles, ' + s1.points + ' points, buffer ' + s1.buffer.join('x') + (s1.bloom ? ', bloom ' + s1.bloomBuffer.join('x') + (s1.multisample ? ', multisampled' : '') : ', no bloom'));
    // Frame cost and garbage per frame need a real clock: under tools/check.sh time stands still inside a frame, so those
    // loops are skipped there (and they would be slow on the software renderer). fx/bench.sh runs them.
    // gl.finish() does not wait for the graphics card in Chrome, so each timed frame ends with a one-pixel read, which does.
    const one = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one), time = (n, f) => { const a = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(); a.push(performance.now() - t); } a.sort((x, y) => x - y); return { mean: a.reduce((x, y) => x + y, 0) / n, med: a[n >> 1], max: a[n - 1] }; };
    const real = time(3, () => { d.update(0.016); st.render(0.016); sync(); }).mean > 0.01, fx2 = v => v.toFixed(2);
    if (!real) out.push('FRAME COST not measurable here (virtual clock). Run: bash fx/bench.sh');
    else {
      for (let i = 0; i < 10; i++) { d.update(0.016); st.render(0.016); sync(); }                                     // warm up
      const full = time(60, () => { d.update(0.016); st.render(0.016); sync(); }), cpu = time(60, () => { d.update(0.016); st.render(0.016); }), kit = time(300, () => { d.update(0.016); d.labels.place(); });
      st.setBloom(false); const plain = time(60, () => { d.update(0.016); st.render(0.016); sync(); }); st.setBloom(true);
      out.push('FRAME COST with bloom: ' + fx2(full.mean) + ' ms mean, ' + fx2(full.med) + ' median, ' + fx2(full.max) + ' worst (update + draw + wait for the GPU, 60 frames) | without bloom: ' + fx2(plain.mean) + ' ms | script side only (update + submit): ' + fx2(cpu.mean) + ' ms | kit update + labels only: ' + kit.mean.toFixed(3) + ' ms');
      if (performance.memory && window.gc) {
        // bytes of new memory per call, after the engine has compiled everything (precise numbers need the flags fx/bench.sh sets)
        const heap = (n, f) => { let best = 1e9; for (let r = 0; r < 3; r++) { gc(); const h = performance.memory.usedJSHeapSize; for (let i = 0; i < n; i++) f(); best = Math.min(best, Math.max(0, performance.memory.usedJSHeapSize - h) / n); } return Math.round(best); };
        for (let i = 0; i < 2000; i++) { d.update(0.016); d.labels.place(); }
        const hu = heap(1000, () => d.update(0.016)), hl = heap(1000, () => d.labels.place()), hk = heap(300, () => { st.render(0.016); });
        const R = st.renderer, r3 = () => { R.setRenderTarget(null); R.render(st.scene, st.camera); }; for (let i = 0; i < 100; i++) r3(); const h3 = heap(300, r3);
        st.setBloom(false); for (let i = 0; i < 100; i++) st.render(0.016); const hp = heap(300, () => { st.render(0.016); }); st.setBloom(true);
        out.push('HEAP per frame: demo update through the kit ' + hu + ' bytes, label placement ' + hl + ' bytes | stage.render with bloom ' + hk + ' bytes, without bloom ' + hp + ' bytes, three.js renderer.render on its own ' + h3 + ' bytes');
      }
    }
    ok('no WebGL errors', gl.getError() === 0);

    /* last, because it cuts the animation-frame chain: with requestAnimationFrame starved (the screenshot tool does this),
       a slow timer must keep the scene on the clock, in steps no longer than 1/16 s */
    let maxDt = 0; st.onFrame(dt => { if (dt > maxDt) maxDt = dt; });
    window.requestAnimationFrame = () => 0; await T.wait(130); d.play(true); maxDt = 0;
    const fA = st.frames, tA = d.time; await T.wait(1000); const fB = st.frames, tB = d.time; d.play(false);
    ok('starved requestAnimationFrame: a timer keeps the scene on the clock, steps <= 1/16 s', fB - fA >= 3 && fB - fA <= 9 && Math.abs(tB - tA - 1) < 0.2 && maxDt <= 0.0626, 'drew ' + (fB - fA) + ' frames in 1 s, scene time moved ' + r2(tB - tA) + ' s, longest step ' + maxDt.toFixed(4) + ' s');
  } catch (e) { out.push('THROW ' + e.stack); }
  out.push('SUMMARY ' + out.filter(l => l.startsWith('PASS')).length + ' pass, ' + out.filter(l => l.startsWith('FAIL') || l.startsWith('THROW')).length + ' fail');
  T.done(out);
  // The harness keeps the page running until its virtual-time budget is spent (about 1200 more frames). Stop drawing now,
  // or the software renderer spends most of a minute on frames nobody looks at.
  try { __demo.stage.dispose(); } catch (e) { /* nothing to stop */ }
})();
