/* pll/circuits/probe_a.js: checks for the VCO and loop filter schematics.
   for w in 1440 720 500; do WAIT=500 PAGE=pll/demo.html bash tools/check.sh pll/circuits/probe_a.js $w 900 & done; wait   (about 1 to 2 minutes; the trace is 32-bit, hence 1e-6) */
(async () => {
  const out = [], ok = (n, c, note) => out.push((c ? 'PASS ' : 'FAIL ') + n + '  [' + note + ']');
  try {
    await T.wait(400);
    const v = __views.pll, sc = v.scene, stg = sc.stage, sim = v.sim, C = PLLContent, root = document.getElementById('v-pll'), box = root.querySelector('.pv-stage'), TAU = 2 * Math.PI;
    const open = id => { v.select(id); v.setLevel('transistor'); stg.settle(); stg.render(0.02); }, L = () => sc.handle().live, facts = () => (root.querySelector('.pv-text .pv-small') || {}).textContent;
    // one step of the simulation and of the open schematic, without drawing (software drawing is slow)
    const step = (id, dt) => { sim.step(dt); sc.handle().update({ sim, s: sim.state, t: sc.localTime(id), dt, wdt: dt, playing: true }); };
    const pic = name => { const fine = () => T.ascii(v.gl, 330, 160, v.renderNow, 'lum'), a = fine(); D = []; for (let k = 0; k < 4; k++) { for (let i = 0; i < 5; i++) stg.render(0.05); const b = fine(); let c = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) c++; D.push(c); } const d = Math.max(...D), p = T.ascii(v.gl, 110, 40, v.renderNow, 'hue'); const lit = (p.match(/[^ \n]/g) || []).length; if (innerWidth > 1000) out.push(p); ok(name + ' drawn and animated', lit > 150 && d > 60, 'lit cells ' + lit + ', fine cells changed after 0.25, 0.5, 0.75, 1 s ' + D); };
    const devs = (id, list) => {
      const have = sc.info(id).devices; ok(id + ' draws its devices', list.every(d => have.includes(d)) && !sc.info(id).coming, have.join(' '));
      const bad = [], over = []; list.forEach(d => { v.select(d); stg.render(0.02); if (!root.querySelector('.pv-dev') || stg.pick.selected !== d) bad.push(d); over.push(...T.overlaps('.fx-labels > button', box).bad); });
      ok(id + ' devices select and show text, labels clear', !bad.length && !over.length, bad.concat(over).join(' ') || 'ok');
    };
    v.setPlaying(true); v.resetAll(); v.run(3);

    /* VCO */
    open('vco'); pic('VCO'); devs('vco', C.blocks.vco.devices.filter(d => !d.optional).map(d => d.id));
    let n = 0, bad = 0, eMax = 0, pl = 0, pp = 0, dv = 0, seen = [0, 0];
    for (let i = 0; i < 500; i++) {
      stg.render(0.0171); const q = L(), ph = sim.at('vcoPhase', sc.localTime('vco')), hi = sim.at('vco', sc.localTime('vco')), s = Math.sin(TAU * ph); n++; seen[hi]++;
      if (Math.abs(s) > 0.02 && (q.vp > q.vn) !== !!hi) bad++;                       // plus side high exactly while the simulated clock is high
      if (Math.abs(s) > 0.02 && (q.i2 > q.i1) !== (q.vp > q.vn)) bad++;             // current is taken from the LOW side
      eMax = Math.max(eMax, Math.abs(q.eL + q.eC - 1), Math.abs(q.i1 + q.i2 - 1), Math.abs(q.vp + q.vn), Math.abs(q.iL + q.iC));
    }
    ok('tank signs and steering follow the simulated VCO phase', !bad && seen[0] > 50 && seen[1] > 50, n + ' samples, low/high ' + seen + ', disagree ' + bad);
    ok('energy, tail current, antiphase and KCL sums hold', eMax < 1e-9, eMax);
    // quadrature and energy balance over one cycle, from the module itself at chosen phases
    v.setPlaying(false); const h = sc.handle(), keep = sim.at, fake = { sim: { p: sim.p, at: (k, t) => k === 'vcoPhase' ? t : keep.call(sim, k, sim.state.t) }, t: 0, wdt: 0, playing: false }; let prev = null, dErr = 0; const M = 2000;
    for (let i = 0; i <= M; i++) { fake.t = i / M; h.update(fake); const q = L(), vd = q.vp - q.vn; if (i) { dErr = Math.max(dErr, Math.abs((vd - prev.vd) * M / TAU - (q.iC + prev.iC) / 2), Math.abs((q.iL - prev.iL) * M / TAU - (vd + prev.vd) / 2)); pl += vd * q.loss / M; pp += vd * (q.i2 - q.i1) / 2 / M; } prev = { vd, iC: q.iC, iL: q.iL }; }
    ok('iC = C dv/dt and v = L di/dt (normalised)', dErr < 1e-3, dErr.toExponential(1));
    ok('pair puts back what the loss takes, per cycle', Math.abs(pl / pp - 1) < 1e-3, 'loss ' + pl.toFixed(4) + ' pair ' + pp.toFixed(4));
    v.setPlaying(true); v.run(60); stg.render(0.02); const a = Object.assign({}, L()); v.control('n', 10); v.run(80); stg.render(0.02); const b = Object.assign({}, L());
    ok('higher Vctrl, less capacitance, faster', b.vctrl > a.vctrl && b.cap < a.cap && b.f > a.f && Math.abs(b.f * Math.sqrt(b.cap) - sim.p.f0) < 0.02, [a.vctrl, a.cap, a.f, b.vctrl, b.cap, b.f].map(x => x.toFixed(3)).join(' '));
    v.control('n', 8); v.run(60);
    v.inner(true); stg.settle(); stg.render(0.02); pic('ring'); let rb = 0, seq = '', tot = 0;
    for (let i = 0; i < 400; i++) { step('vco', 0.0171); const q = L(), t = sc.localTime('vco'); if (q.moving !== 1) rb++; if (Math.abs(q.c - 0.5) > 0.02) { tot++; if ((q.c > 0.5) !== !!sim.at('vco', t)) rb++; } const k = q.r.findIndex(x => x); if (seq.slice(-1) !== 'abc'[k]) seq += 'abc'[k]; }
    ok('ring: one stage moves at a time, in order, clock matches', !rb && 'abcabcabcabcabc'.repeat(40).includes(seq) && seq.length > 6, 'bad ' + rb + ' order ' + seq.slice(0, 12));
    v.select('vco.ring.inv2'); stg.render(0.02); ok('ring device selects', stg.pick.selected === 'vco.ring.inv2' && !T.overlaps('.fx-labels > button', box).bad.length, (root.querySelector('.pv-dev h3') || {}).textContent);
    out.push('buttons: ' + [...root.querySelectorAll('.pv-row button')].map(x => x.textContent).join(' | ')); v.inner(false); v.setLevel('system'); stg.settle();

    /* loop filter */
    v.resetAll(); v.run(3); open('lf'); pic('filter'); devs('lf', ['lf.r', 'lf.c1', 'lf.c2']);
    const cnt = { up: 0, dn: 0, tail: 0 }; let fb = 0, ve = 0, kc = 0, sl = 0;
    const run = m => { for (let i = 0; i < m; i++) {
      step('lf', 0.0131); const q = L(), t = sc.localTime('lf'), u = sim.at('up', t), d = sim.at('dn', t), v1 = sim.at('v1', t), vc = sim.at('vctrl', t);
      ve = Math.max(ve, Math.abs(q.v1 - v1), Math.abs(q.vctrl - vc), Math.abs(q.fill - v1), Math.abs((q.traceV1 - q.y0) / q.h - v1), Math.abs((q.traceV - q.y0) / q.h - vc));
      kc = Math.max(kc, Math.abs(q.iIn - sim.p.leak - q.iR - q.iC2)); if (!q.rail && Math.sign(q.iIn) !== u - d) fb++; if (Math.abs(vc - v1) > 1e-6 && Math.sign(q.iR) !== Math.sign(vc - v1)) fb++;
      if (u && !d) cnt.up++; else if (d && !u) cnt.dn++; else if (!u && Math.abs(q.iR) > 0.02) cnt.tail++;
    } };
    run(260); sim.reset({ offset: 0.15 }); v.run(3); run(260);
    ok('capacitor voltages and trace equal the simulation', ve < 1e-6, ve.toExponential(1));
    ok('currents follow UP and DN, sum to zero at the node', !fb && kc < 1e-12 && cnt.up > 15 && cnt.dn > 15 && cnt.tail > 15, 'disagree ' + fb + ' ' + JSON.stringify(cnt));
    // displayed currents against the slopes of the simulated voltages, away from pulse edges
    { let m = 0; for (let k = 0; k < 4000; k++) { const t = sim.state.t - 5 + k * 0.001, e = 0.004; if (sim.at('up', t - 0.03) || sim.at('up', t + 0.03) || sim.at('dn', t - 0.03) || sim.at('dn', t + 0.03)) continue; m++; h2(t); const q = L(); sl = Math.max(sl, Math.abs(sim.p.C2 * (sim.at('vctrl', t + e) - sim.at('vctrl', t - e)) / (2 * e) - q.iC2), Math.abs(sim.p.C1 * (sim.at('v1', t + e) - sim.at('v1', t - e)) / (2 * e) - q.iR)); }
      function h2(t) { sc.handle().update({ sim, t, wdt: 0, playing: false }); } ok('i = C dV/dt on both capacitors', m > 300 && sl < 0.02, m + ' samples, worst ' + sl.toFixed(4) + ' of Icp'); }
    v.run(60); v.select('lf'); v.setLevel('transistor'); stg.settle(); stg.render(0.02); const f0 = facts(); ok('phase margin cost', /°/.test(f0) && Math.abs(L().pm - 61) < 1 && L().cost > 5, f0);
    v.control('break', true); v.run(40); stg.render(0.02); ok('at the rail nothing overflows', L().rail === 1 && L().fill <= 1 && L().iC2 === 0, 'V ' + L().vctrl.toFixed(3)); v.control('break', false);
  } catch (e) { out.push('FAIL threw ' + e.stack); }
  T.done(out);
})();
