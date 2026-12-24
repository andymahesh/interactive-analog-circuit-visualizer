/* pll/probe.js: checks for the "Inside the PLL" view, run on pll/demo.html.
   measure:  for w in 1440 720 500; do PAGE=pll/demo.html bash tools/check.sh pll/probe.js $w 900 & done; wait
   frame cost on the real clock and graphics card:  PAGE=pll/demo.html PROBE=pll/probe.js bash fx/bench.sh 1440 900
   Each line is PASS or FAIL with the numbers behind it. A run is good with 0 FAIL, ERRORS [], BAD_TEXT [], OVERFLOW_X <= 0. */
(async () => {
  const out = [], fails = [];
  const ok = (name, cond, note) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (note !== undefined ? '  [' + note + ']' : '')); if (!cond) fails.push(name); };
  try {
    await T.wait(500);
    const v = __views.pll, sc = v.scene, stg = sc.stage, sim = v.sim, C = PLLContent, S = () => sim.state, root = document.getElementById('v-pll');
    const stageEl = root.querySelector('.pv-stage'), lockEl = root.querySelector('.pv-lock');
    const labelsBad = () => T.overlaps('.fx-labels > button', stageEl).bad;
    const lit = a => (a.match(/[^ \n]/g) || []).length, count = (a, ch) => a.split(ch).length - 1;
    v.setPlaying(true); v.resetAll(); stg.settle();

    /* 1. the picture: the loop is there, in its colours, and it moves */
    stg.render(0.05); const a1 = T.ascii(v.gl, 120, 44, v.renderNow, 'hue'); for (let i = 0; i < 6; i++) stg.render(0.05); const a2 = T.ascii(v.gl, 120, 44, v.renderNow, 'hue');
    let diff = 0; for (let i = 0; i < a1.length; i++) if (a1[i] !== a2[i]) diff++;
    out.push(a2);
    ok('picture has the model', lit(a2) > 150, 'lit cells ' + lit(a2));
    ok('signals move between frames', diff > 8, 'changed cells ' + diff);
    ok('glow present (bright cells)', count(a2, 'w') + count(a2, 'c') + count(a2, 'y') > 25, 'w ' + count(a2, 'w') + ' c ' + count(a2, 'c') + ' y ' + count(a2, 'y') + ' bloom ' + v.bloom);
    ok('labels do not overlap (loop view)', labelsBad().length === 0, labelsBad().join('; ') || 'visible ' + T.overlaps('.fx-labels > button', stageEl).count);
    // nothing on the 3D view but short names: every label is a name from the content, and the stage holds only canvas, labels, buttons
    const known = new Set(); C.order.forEach(id => { known.add(C.blocks[id].short); C.blocks[id].devices.forEach(d => known.add(d.name)); (C.blocks[id].nets || []).forEach(n => known.add(n.name)); }); C.parts.forEach(p => known.add(p.name)); C.nets.forEach(n => known.add(n.name));
    const odd = [...stageEl.querySelectorAll('.fx-labels > button')].map(b => b.textContent).filter(t => !known.has(t));
    const tagsLong = [...stageEl.querySelectorAll('.fx-labels > .fx-tag')].map(b => b.textContent).filter(t => t.split(' ').length > 3);
    ok('3D view carries only short names', odd.length === 0 && tagsLong.length === 0 && [...stageEl.children].every(e => e.tagName === 'CANVAS' || e.classList.contains('fx-labels') || e.classList.contains('fx-cam') || e.hidden), odd.concat(tagsLong).join(',') || 'tags ' + stageEl.querySelectorAll('.fx-tag').length);

    /* 2. everything is clickable: a ray through each thing's place finds it */
    const hit = (id, p) => { const q = stg.project(new THREE.Vector3(p[0], p[1], p[2]), {}), r = stg.canvas.getBoundingClientRect(), got = stg.pick.at(r.left + q.x, r.top + q.y); return got !== null && String(got).split(/[#~]/)[0] === id; };
    const spots = { ref: [-10.9, 0.9, -3.6], pfd: [-5.4, 1.4, -3.6], cp: [-0.6, 1.4, -3.6], lf: [4.2, 1.4, -3.6], vco: [8.6, 1.4, 0], div: [0, 1.4, 3.6], buf: [11.8, 1.4, 3.6], world: [-2.9, 0.75, -8.3],
      'wire.ref': [-9.4, 0.2, -3.6], 'wire.up': [-3, 0.55, -3.96], 'wire.dn': [-3, 0.55, -3.24], 'wire.ctrl': [2, 0.55, -3.6], 'wire.fb': [5, 0.55, 3.6], 'wire.div': [-3.5, 0.55, 3.6], 'wire.vco': [9.8, 0.55, 3.6], 'wire.out': [15.2, 0.2, 3.6],
      door: [15.9, 1.2, 3.6], lock: [3.2, 0.62, 0.15], 'pad.ref': [-8.25, 0.57, -3.39], 'pad.vdd': [-3.4, 0.57, -5.95], 'pad.gnd': [-2.4, 0.57, -5.95], chip: [11.5, 0.5, -5.6], board: [-11, 0.14, 5] };
    const miss = Object.keys(spots).filter(id => !hit(id, spots[id]));
    ok('every part answers a click', miss.length === 0, miss.join(',') || Object.keys(spots).length + ' parts');
    v.select('wire.up'); ok('a wire says what it is', root.querySelector('.pv-text h2').textContent === 'UP', root.querySelector('.pv-text h2').textContent);
    v.select('pfd'); ok('a block shows its text', root.querySelector('.pv-text h2').textContent === C.blocks.pfd.name && root.querySelectorAll('.pv-text details[open]').length === 1, 'open sections ' + root.querySelectorAll('.pv-text details[open]').length);

    /* 3. it locks from the start state, and the indicators agree with the simulation */
    v.resetAll(); v.run(1); ok('starts out of lock', !S().locked && v.lockState() !== 'locked' && lockEl.dataset.k !== 'locked' && sc.lockLight.color === FX.PAL.bad, v.lockState());
    const hue0 = T.ascii(v.gl, 120, 44, v.renderNow, 'hue');
    let tl = 0; while (!S().locked && tl < 120) { v.run(1); tl++; }
    v.run(4); ok('locks from the start state', S().locked && Math.abs(S().freqAvg - 8) < 0.02, 'cycles ' + tl + ' freq ' + S().freqAvg.toFixed(3));
    ok('lock indicator agrees', v.lockState() === 'locked' && lockEl.dataset.k === 'locked' && sc.lockLight.color === FX.PAL.ref, lockEl.textContent.slice(0, 30));
    ok('control voltage level reads the model', Math.abs(sc.meter.value - (S().vctrl - sim.p.Vmin) / (sim.p.Vmax - sim.p.Vmin)) < 0.02, sc.meter.value.toFixed(3) + ' vs ' + S().vctrl.toFixed(3));
    // pulse widths on the wires: out of lock UP is lit far more than DN; in lock both are equal slivers
    const litFrac = w => { let n = 0; for (let i = 0; i < w.n; i++) if (w.L[i] > 0.5) n++; return n / w.n; };
    let uSum = 0, dSum = 0; for (let i = 0; i < 40; i++) { v.run(0.137); uSum += litFrac(sc.wires.up); dSum += litFrac(sc.wires.dn); }
    ok('in lock UP and DN are equal slivers', uSum > 0 && Math.abs(uSum - dSum) < 0.2 * uSum && uSum / 40 < 0.15, 'mean lit UP ' + (uSum / 40).toFixed(3) + ' DN ' + (dSum / 40).toFixed(3));
    v.control('restart'); uSum = dSum = 0; for (let i = 0; i < 60; i++) { v.run(0.137); uSum += litFrac(sc.wires.up); dSum += litFrac(sc.wires.dn); }
    ok('out of lock (VCO slow) UP is wide, DN a sliver', uSum > 4 * dSum, 'mean lit UP ' + (uSum / 60).toFixed(3) + ' DN ' + (dSum / 60).toFixed(3));
    ok('hue picture out of lock shows yellow', count(hue0, 'y') > 3, 'y cells ' + count(hue0, 'y'));

    /* 4. every control moves the simulation the expected way */
    v.more(); const relock = n => { let k = 0; while (!S().locked && k < (n || 200)) { v.run(1); k++; } v.run(6); return k; };
    v.resetAll(); relock(); const f0 = S().freqAvg;
    v.control('kick'); v.run(0.6); const fk = S().freq; ok('kick: frequency jumps, then the loop pulls it back', Math.abs(fk - f0) / f0 > 0.05 && (relock(), Math.abs(S().freqAvg - f0) < 0.02), 'jump ' + ((fk - f0) / f0).toFixed(3));
    v.control('n', 10); const kn = relock(300); ok('N = 10: output goes to 10 x reference', S().locked && Math.abs(S().freqAvg - 10) < 0.03, 'freq ' + S().freqAvg.toFixed(3) + ' after ' + kn);
    v.control('n', 8); relock(300);
    const bw = id => { v.control('speed', id); return sim.analyze().bw; }, bS = bw('slow'), bM = bw('medium'), bF = bw('fast'); ok('loop speed: slow < medium < fast bandwidth', bS < bM && bM < bF, [bS, bM, bF].map(x => x.toFixed(3)).join(' '));
    v.control('speed', 'medium'); const ze = id => { v.control('damping', id); return sim.analyze().zeta; }, zU = ze('underdamped'), zW = ze('wellDamped'), zO = ze('overdamped'); ok('damping: too little < about right < too much', zU < zW && zW < zO, [zU, zW, zO].map(x => x.toFixed(2)).join(' '));
    const over = id => { v.control('damping', id); sim.reset(); let pk = 0; for (let i = 0; i < 1200; i++) { sim.step(0.1); pk = Math.max(pk, S().freqAvg - 8); } return pk; }, oU = over('underdamped'), oW = over('wellDamped');
    ok('too little damping overshoots more', oU > 1.5 * oW, 'overshoot ' + oU.toFixed(3) + ' vs ' + oW.toFixed(3));
    v.resetAll(); relock(); v.control('break', true); v.run(40);
    ok('break the loop: no lock, control voltage on the top rail, indicator says so', !S().locked && S().rail === 1 && S().freqAvg > 12 && v.lockState() === 'open' && sc.wires.div.L[sc.wires.div.n - 1] === 0, 'freq ' + S().freqAvg.toFixed(2) + ' state ' + v.lockState());
    v.control('break', false); relock(300); ok('mend the loop: it locks again', S().locked);
    v.control('mismatch', 0.3); relock(); v.run(20); const eM = S().errMeas, pM = sim.analyze().offset; ok('mismatch: locked with a fixed gap of the predicted sign', S().locked && Math.abs(eM) > 0.002 && eM * pM > 0, 'err ' + eM.toFixed(4) + ' predicted ' + pM.toFixed(4));
    v.control('mismatch', 0); v.control('leak', 0.03); relock(); v.run(20); const eL = S().errMeas, pL = sim.analyze().offset; ok('leakage: locked with a fixed gap of the predicted sign', S().locked && Math.abs(eL) > 0.002 && eL * pL > 0, 'err ' + eL.toFixed(4) + ' predicted ' + pL.toFixed(4));
    v.control('leak', 0); v.control('hold', true); v.run(3); ok('disconnect the pump: no pump current', S().loop === 'hold' && S().icp === 0 && v.lockState() === 'open'); v.control('hold', false);
    v.control('deadzone', true); ok('slow switches: a dead zone appears', sim.analyze().deadZone > 0, sim.analyze().deadZone); v.control('deadzone', false);
    v.control('wander', true); ok('VCO drift: on', sim.p.wander > 0); v.control('wander', false);
    v.control('restart'); ok('start out of lock: time restarts, not locked', S().t < 0.01 && !S().locked);
    const small = [...root.querySelectorAll('.pv-side button, .pv-side summary, .pv-side input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.textContent.slice(0, 16));
    ok('touch targets are 44 px', small.length === 0, small.join(','));

    /* 5. every block opens and closes; the charge pump has its real schematic, the others a graceful tray */
    const opened = [];
    for (const id of ['ref', 'pfd', 'cp', 'lf', 'vco', 'div', 'buf', 'world']) {
      v.select(id); v.setLevel('transistor'); stg.settle(); for (let i = 0; i < 3; i++) stg.render(0.05);
      const b = sc.blocks[id], inf = sc.info(id), good = sc.opened === id && b.progress === 1 && b.main.sheet.group.visible && inf.devices.length > 0 && labelsBad().length === 0 && !!root.querySelector('.pv-text details[open] ol');
      v.setLevel('system'); stg.settle(); opened.push(id + (inf.coming ? '(tray ' : '(circuit ') + inf.devices.length + ')' + (good && sc.opened === null && b.progress === 0 ? '' : ' BAD'));
    }
    ok('every block opens and closes', opened.every(s => s.indexOf('BAD') < 0), opened.join(' '));

    /* 6. the charge pump schematic: currents agree in sign with UP and DN at sampled instants */
    v.resetAll(); v.select('cp'); v.setLevel('transistor'); stg.settle();
    const seen = { up: 0, dn: 0, both: 0, none: 0 }; let bad = 0, n = 0;
    const sample = () => { for (let i = 0; i < 260; i++) { stg.render(0.0131); const L = sc.handle().live, t = sc.localTime('cp'), u = sim.at('up', t), d = sim.at('dn', t), want = u * (1 + sim.p.mismatch / 2) - d * (1 - sim.p.mismatch / 2);
      n++; seen[u && d ? 'both' : u ? 'up' : d ? 'dn' : 'none']++; if ((L.rateUp > 0) !== !!u || (L.rateDn > 0) !== !!d || Math.sign(L.rateOut) !== Math.sign(want)) bad++; } };
    v.run(4); sample(); sim.reset({ offset: 0.15 }); v.run(4); sample(); sim.set({ mismatch: 0.3 }); sample(); sim.set({ mismatch: 0 });
    ok('charge pump currents agree in sign with UP and DN', bad === 0 && seen.up > 20 && seen.dn > 20 && seen.both > 5 && seen.none > 20, n + ' samples: ' + JSON.stringify(seen) + ' disagree ' + bad);
    out.push(T.ascii(v.gl, 120, 50, v.renderNow, 'hue'));
    const devIds = C.blocks.cp.devices.map(d => d.id), have = sc.info('cp').devices; ok('charge pump draws every device in the content', devIds.every(d => have.indexOf(d) >= 0) && !sc.info('cp').coming, have.length + ' of ' + devIds.length);
    v.select('cp.m_up_sw'); ok('a device says what it does and what bigger means', !!root.querySelector('.pv-dev') && root.querySelectorAll('.pv-dev p').length === 2 && stg.pick.selected === 'cp.m_up_sw', (root.querySelector('.pv-dev h3') || {}).textContent);
    ok('labels do not overlap (open schematic)', labelsBad().length === 0, labelsBad().join('; '));
    v.setLevel('system'); stg.settle();

    /* 7. the second schematic of a block ("open one gate"), tried with a throwaway module */
    let mainN = 0, innerN = 0;
    sc.blocks.lf.main = null; PLLCircuits.register('lf', { size: { w: 8, h: 6 }, build(ctx) { ctx.dev('lf.r', FX.sym.resistor(), 0, 0); return { update() { mainN++; } }; },
      inner: { button: 'openGate', size: { w: 6, h: 6 }, build(ctx) { ctx.dev('lf.c1', FX.sym.capacitor(), 0, 0); return { update() { innerN++; } }; } } });
    v.select('lf'); v.setLevel('transistor'); stg.settle(); stg.render(0.05); const m1 = mainN; v.inner(true); stg.settle(); stg.render(0.05); stg.render(0.05);
    const inOk = sc.inner && innerN === 2 && mainN === m1 && !sc.blocks.lf.main.sheet.group.visible && sc.blocks.lf.main.in.sheet.group.visible; v.inner(false); stg.settle(); stg.render(0.05);
    ok('inner schematic opens and closes', inOk && !sc.inner && mainN === m1 + 1 && sc.blocks.lf.main.sheet.group.visible, 'main ' + mainN + ' inner ' + innerN);
    v.setLevel('system'); stg.settle();

    /* 8. the tour runs end to end */
    const stops = C.tour.stops; let tourOk = true, where = [];
    v.tourGo(0); for (let k = 0; k < stops.length; k++) { stg.settle(); stg.render(0.05); const txt = root.querySelector('.pv-stop'); where.push(sc.tourAt);
      if (v.state.tour !== k || !txt || txt.textContent !== C.plain(stops[k].text) || sc.marker.visible !== (stops[k].at !== 'pll') || labelsBad().length) tourOk = false; if (k < stops.length - 1) v.tourGo(k + 1); }
    v.tourGo(stops.length - 2); stg.settle(); v.leaveTour(); stg.settle();
    ok('tour runs end to end and leaves cleanly', tourOk && v.state.tour === null && !sc.marker.visible && !root.querySelector('.pv-stop'), where.join('>'));

    /* 9. show / hide, and the frame cost (real numbers only under fx/bench.sh; virtual time reads 0) */
    const fr = stg.frames; PLLView.hide(); await T.wait(300); const idle = stg.frames - fr; PLLView.show(); await T.wait(300);
    ok('hidden view stops drawing, shown view resumes', idle === 0 && stg.frames > fr, 'frames while hidden ' + idle + ', after show ' + (stg.frames - fr));
    v.resetAll(); stg.settle(); const cost = lbl => { const t0 = performance.now(); const px = new Uint8Array(4); for (let i = 0; i < 60; i++) { stg.render(1 / 60); v.gl.readPixels(0, 0, 1, 1, v.gl.RGBA, v.gl.UNSIGNED_BYTE, px); } /* reading a pixel waits for the graphics card */ const ms = (performance.now() - t0) / 60, q = stg.stats(); out.push('FRAME ' + lbl + ': ' + ms.toFixed(2) + ' ms, ' + q.calls + ' draw calls, ' + q.triangles + ' triangles, ' + q.points + ' points, buffer ' + q.buffer + ', pixel ratio ' + q.pixelRatio + ', bloom ' + q.bloom); };
    cost('loop view'); v.select('cp'); v.setLevel('transistor'); stg.settle(); cost('charge pump open'); v.setLevel('system'); stg.settle();
  } catch (e) { ok('probe ran to the end', false, e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')); }
  out.push(fails.length ? 'FAILED ' + fails.length + ': ' + fails.join(' | ') : 'ALL PASS');
  T.done(out); try { __views.pll.scene.stage.dispose(); } catch (e) {}
})();
