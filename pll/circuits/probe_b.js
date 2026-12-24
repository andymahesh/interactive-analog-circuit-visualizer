/* pll/circuits/probe_b.js: checks for the PFD, divider, buffer, crystal and supply schematics.
   for w in 1440 720 500; do PAGE=pll/demo.html bash tools/check.sh pll/circuits/probe_b.js $w 900 & done; wait */
(async () => {
  const out = [], fails = [], ok = (n, c, note) => { out.push((c ? 'PASS ' : 'FAIL ') + n + '  [' + note + ']'); if (!c) fails.push(n); };
  try {
    await T.wait(400);
    let n = 0; const v = __views.pll, sc = v.scene, stg = sc.stage, sim = v.sim, C = PLLContent, EV = PLLSim.EV, el = document.querySelector('.pv-stage'), cv = () => sc.handle().live;
    v.setPlaying(true); v.resetAll(); v.run(3);
    const step = (id, n, dt, f) => { for (let i = 0; i < n; i++) { sim.step(dt); sc.update(dt, dt, true); f(cv(), sc.localTime(id)); } };   // no drawing: thousands of steps stay cheap
    const lastEv = (kind, t) => { let b = null; sim.eachEvent(0, (k, te, val) => { if (k === kind && te <= t) b = { t: te, val }; }); return b; };
    const look = (id, inner) => {
      const name = id + (inner ? ' inner' : ''), pic = () => T.ascii(v.gl, 100, 40, v.renderNow, 'lum'), a = pic(); let d = 0; for (let k = 0; k < 8; k++) { v.run(0.13); const b = pic(); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; }
      const lab = T.overlaps('.fx-labels > button', el).bad, n = (a.match(/[^ \n]/g) || []).length; ok(name + ' drawn, animated, labels clear', n > 100 && d > 8 && !lab.length, 'lit ' + n + ' changed ' + d + ' ' + lab.join(';'));
    };
    const picks = ids => { const miss = [], r = stg.canvas.getBoundingClientRect(), p = new THREE.Vector3(), sh = sc.inner ? sc.blocks[sc.opened].main.in.sheet : sc.blocks[sc.opened].main.sheet;
      ids.forEach(id => { const s = sh.symbols.find(q => q.id === id); if (!s) return miss.push(id + ' absent'); const b = s.bounds; s.group.updateWorldMatrix(true, false); p.set(0.7 * b[0] + 0.3 * b[2], (b[1] + b[3]) / 2, 0).applyMatrix4(s.group.matrixWorld); const q = stg.project(p, {}), h = stg.pick.at(r.left + q.x, r.top + q.y); if (h !== id) miss.push(id + '>' + h); });
      v.select(ids[0]); if (!document.querySelector('.pv-dev')) miss.push('no text'); return miss; };
    const devs = (b, g) => C.blocks[b].devices.filter(d => !d.optional && (g === undefined || (g ? d.group === g : !d.group))).map(d => d.id);
    const open = (id, inner) => { v.select(id); v.setLevel('transistor'); if (inner) v.inner(true); stg.settle(); stg.render(0.02); }, chk = (n, m) => ok(n + ' devices present and clickable', !m.length, m.join(' ') || 'all');

    /* PFD */
    open('pfd'); look('pfd'); chk('pfd', picks(devs('pfd', '')));
    let bad = 0; n = 0; let rise = 0, riseBad = 0, pu = 0, pd = 0, seen = {}, sw = [0, 0, 0, 0];
    const pf = (L, t) => { n++; const u = sim.at('up', t), d = sim.at('dn', t); if (L.up !== u || L.dn !== d || L.state !== (u && d ? 'both' : u ? 'up' : d ? 'dn' : 'none')) bad++; seen[L.state] = (seen[L.state] || 0) + 1;
      if (u && !pu) { rise++; const e = lastEv(EV.UP_RISE, t), r = lastEv(EV.REF, t); if (!e || Math.abs(e.t - r.t) > 1e-9 && !d) riseBad++; } if (d && !pd) { rise++; const e = lastEv(EV.DN_RISE, t), r = lastEv(EV.DIV, t); if (!e || Math.abs(e.t - r.t) > 1e-9 && !u) riseBad++; } pu = u; pd = d; L.sw.forEach((k, i) => { sw[i] += k === 1; }); };
    step('pfd', 160, 0.013, pf); const swOut = sw.join(); sim.reset({ offset: 0.15 }); v.run(4); step('pfd', 160, 0.013, pf);
    let k = 0; while (!sim.state.locked && k++ < 120) v.run(1); v.run(25); sw = [0, 0, 0, 0]; step('pfd', 260, 0.007, pf);
    ok('PFD lamps equal the sim flags', bad === 0 && seen.up && seen.dn && seen.both && seen.none, n + ' samples ' + JSON.stringify(seen)); ok('UP rises on REF, DN on DIV', rise > 5 && !riseBad, rise + ' rises, bad ' + riseBad);
    ok('in lock: delay closes both switches, no delay closes none', sw[0] && sw[1] && !sw[2] && !sw[3], 'locked ' + sw.join() + ' unlocked ' + swOut);
    open('pfd', true); look('pfd', true); chk('nand', picks(devs('pfd', 'pfd.nand'))); sim.reset(); v.run(4); bad = n = 0; let lo = 0;
    step('pfd', 220, 0.009, (L, t) => { const a = sim.at('up', t), b = sim.at('dn', t); n++; if (L.a !== a || L.b !== b || L.out !== (a && b ? 0 : 1) || L.pa !== 1 - a || L.nb !== b) bad++; if (!L.out) { lo++; } }); ok('NAND follows UP and DN', !bad && lo > 2, n + ' samples, output low ' + lo + ' bad ' + bad); v.setLevel('system'); stg.settle();

    /* divider */
    open('div'); look('div'); chk('divider', picks(devs('div', '')));
    const divRun = N => { v.control('n', N); let j = 0; v.run(5); while (!sim.state.locked && j++ < 200) v.run(1); v.run(5); let b = 0, m = 0, p = null, tog = [0, 0, 0, 0], edges = 0, eb = 0, wave = 0;
      step('div', 420, 0.0117, (L, t) => { m++; const ev = lastEv(EV.VCO, t), dv = lastEv(EV.DIV, t); if (L.c !== ev.val || L.N !== N || dv.val !== N) b++; if (L.out !== L.div) wave++;
        if (p) { [L.q1, L.q2, L.q3, L.out].forEach((q, i) => { tog[i] += q && !p.q[i]; }); if (L.out && !p.q[3]) { edges++; if (dv.t <= p.t || dv.t > t) eb++; } else if (dv.t > p.t) eb++; } p = { t, q: [L.q1, L.q2, L.q3, L.out] }; });
      return { N, ok: !b && !eb && edges > 2 && (N !== 8 || !wave), s: 'N' + N + ' rises ' + tog.join('/') + ' badcount ' + b + ' badedge ' + eb + ' wave differs ' + wave }; };
    v.more(); const R = [8, 5, 11].map(divRun); ok('divider equals counted VCO edges and simulated DIV edges', R.every(r => r.ok), R.map(r => r.s).join(' | '));
    ok('N = 8: each stage halves', R[0].s.length && (() => { const a = R[0].s.match(/rises (\d+)\/(\d+)\/(\d+)/).slice(1).map(Number); return Math.abs(a[0] - 2 * a[1]) < 3 && Math.abs(a[1] - 2 * a[2]) < 3; })(), R[0].s);
    { const ch = PLLCircuits.defs.div.chain, w = []; for (let N = 4; N <= 15; N++) { let r = 0, p = ch(N - 1, N, {}).out; for (let c = 0; c < N; c++) { const o = ch(c, N, {}).out; if (o && !p) { r++; if (c) w.push(N + '@' + c); } p = o; } if (r !== 1) w.push(N + ' rises ' + r); } ok('chain gives one output edge per N for N 4 to 15', !w.length, w.join() || 'ok'); }
    v.control('n', 8); open('div', true); look('div', true); chk('latch', picks(devs('div', 'div.latch'))); bad = n = 0; let sN = 0, hN = 0;
    step('div', 250, 0.0117, (L, t) => { n++; const f = sim.at('vcoPhase', t) % 1, s = f < 0.5; if (s) sN++; else hN++; const sum = L.I.reduce((a, b) => a + b); if (s !== L.sample >= 0.5 || Math.abs(sum - 1) > 1e-9 || (s && L.q !== L.d)) bad++; }); ok('latch alternates sample and hold with the VCO', !bad && sN > 40 && hN > 40, 'sample ' + sN + ' hold ' + hN + ' bad ' + bad); v.setLevel('system'); stg.settle();

    /* buffer, crystal, supply */
    open('buf'); look('buf'); chk('buffer', picks(devs('buf'))); bad = 0; step('buf', 150, 0.0117, (L, t) => { const h = sim.at('vco', t); [0, 1, 2].forEach(i => { if ((L.v[i] > 0.5) !== (i === 1 ? !!h : !h) || L.p[i] + L.n[i] !== 1) bad++; }); }); ok('inverters switch with the VCO', bad <= 2, 'bad ' + bad); v.setLevel('system'); stg.settle();
    open('ref'); look('ref'); chk('crystal', picks(devs('ref'))); bad = 0; step('ref', 120, 0.02, (L, t) => { if (L.out !== sim.at('ref', t) || (L.xi > 0.5) !== !!L.out) bad++; }); ok('crystal output is REF', bad <= 1, 'bad ' + bad); v.setLevel('system'); stg.settle();
    open('world'); look('world'); chk('world', picks(devs('world'))); let rm = 0, cm = 0; step('world', 80, 0.01, L => { rm = Math.max(rm, Math.abs(L.rail - 0.62)); cm = Math.max(cm, Math.abs(L.clean - 0.62)); }); ok('clean rail is quieter than the raw rail', rm > 5 * cm && cm > 0, rm.toFixed(3) + ' vs ' + cm.toFixed(3)); v.setLevel('system'); stg.settle();
  } catch (e) { ok('probe ran to the end', false, e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')); }
  out.push(fails.length ? 'FAILED ' + fails.length : 'ALL PASS'); T.done(out); try { __views.pll.scene.stage.dispose(); } catch (e) {}
})();
