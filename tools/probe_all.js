/* tools/probe_all.js: checks for the whole page (four views in one). Run the three widths side by side:
     for w in 1440 720 500; do WAIT=1100 BUDGET=400000 bash tools/check.sh tools/probe_all.js $w 900 & done; wait
   Good = ALL PASS, ERRORS [], BAD_TEXT [], OVERFLOW_X <= 0. Glow is switched off for most of it: it costs time on a
   software renderer and changes brightness only, never layout. */
(async () => {
  const out = [], fails = [], $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
  const ok = (name, cond, note) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (note !== undefined && note !== '' ? '  [' + note + ']' : '')); if (!cond) fails.push(name); };
  const over = [], width = where => { const d = document.documentElement.scrollWidth - innerWidth; if (d > 0) over.push(where + ' +' + d); if (T.badText()) over.push(where + ' text ' + T.badText()); };
  const until = async (f, ms) => { for (let t = 0; t < ms; t += 100) { if (f()) return true; await T.wait(100); } return !!f(); };
  const shown = () => ['link', 'pll', 'tia', 'scale'].filter(k => $('#v-' + k).getBoundingClientRect().height > 0).join(), tab = () => $('#tabs a[aria-current]').hash;
  let P, S, L, TV;
  try {
    await until(() => document.readyState === 'complete' && window.__views && __views.link, 8000); await T.wait(600);
    L = __views.link.stage; const bloom = await FX.bloomReady; out.push('glow scripts loaded: ' + bloom);
    L.setBloom && L.setBloom(false);
    const labels = (sel, box) => { const o = T.overlaps(sel, $(box)); return { n: o.count, bad: o.bad }; };

    /* 1. routing: default, by hash, by tab, unknown hash; only one view on screen */
    ok('starts on the link', shown() === 'link' && tab() === '#link', shown());
    location.hash = '#pll'; await T.wait(500); P = __views.pll; ok('#pll by hash', shown() === 'pll' && tab() === '#pll' && P.scene, shown()); P.scene.stage.setBloom(false); width('pll');
    location.hash = '#tia'; await T.wait(500); TV = __views.tia; ok('#tia by hash', shown() === 'tia' && tab() === '#tia' && TV.scene, shown()); TV.scene.stage.setBloom(false); width('tia');
    location.hash = '#scale'; await T.wait(400); S = __views.scale; S.lite(true); ok('#scale by hash', shown() === 'scale' && tab() === '#scale', shown()); width('scale');
    for (const [i, k] of [[0, 'link'], [1, 'pll'], [2, 'tia'], [3, 'scale']]) { all('#tabs a')[i].click(); await T.wait(200); ok('tab opens ' + k, shown() === k && location.hash === '#' + k, shown()); }
    location.hash = '#nowhere'; await T.wait(200); ok('unknown hash falls back to the link', shown() === 'link');
    ok('no failure note on the page', bloom ? !$('.shell-note') : all('.shell-note').every(n => /glow/.test(n.textContent)), all('.shell-note').map(n => n.textContent).join('|'));

    /* 2. only the visible view draws, and switching many times leaves no extra loop behind */
    const c2 = S.canvas.getContext('2d'), cr = c2.fillRect.bind(c2); let sc = 0; c2.fillRect = (...a) => { sc++; return cr(...a); };
    const PS = P.scene.stage, TS = TV.scene.stage, VS = ['link', 'pll', 'tia', 'scale'], count = async k => { location.hash = '#' + k; await T.wait(300); const a = [L.frames, PS.frames, TS.frames, sc]; await T.wait(1000); return [L.frames - a[0], PS.frames - a[1], TS.frames - a[2], sc - a[3]]; };
    const r1 = {}, r2 = {}; for (const k of VS) r1[k] = await count(k);
    for (let i = 0; i < 8; i++) for (const k of ['pll', 'tia', 'scale', 'link']) { location.hash = '#' + k; await T.wait(60); }
    for (const k of VS) r2[k] = await count(k);
    const only = (r, k, i) => r[k].every((n, j) => j === i ? n > 5 : n === 0);
    ok('hidden views draw nothing', VS.every((k, i) => only(r1, k, i) && only(r2, k, i)), JSON.stringify(r1) + ' then ' + JSON.stringify(r2));
    ok('no loop piles up after 32 switches', VS.every((k, i) => r2[k][i] <= r1[k][i] * 1.3 + 2));

    /* 3. the link view */
    location.hash = '#link'; await T.wait(300); __lab.go(0); let bad = [], seen = 0; const text = () => $('#text h2').textContent;
    for (let i = 0; i < 8; i++) { all('#steps button')[i].click(); await T.wait(1400); const o = labels('#labels button', '#stage'); seen += o.n; if (o.bad.length) bad.push(i + ': ' + o.bad.join(';')); if (!text().includes(STEPS[i].name)) bad.push('text ' + i); width('link ' + i); }
    ok('link: 8 stops, right text, names clear', !bad.length, bad.join(' | ') || seen + ' names');
    ok('link: overview says system level and links to both views', STEPS[0].note.includes('system level') && STEPS[0].note.includes('#pll') && STEPS[0].note.includes('#scale'));
    __lab.go(0); L.settle(); bad = []; let hits = 0; const cv = $('#c'), v = new THREE.Vector3();
    for (const q of PARTS) { if (!q.also0 && q.step === 0 || !q.box) continue; __lab.go(q.step); L.settle(); Scene3D.world(q.box[0], q.box[1], q.box[2], v); const s = L.project(v, {}), r = cv.getBoundingClientRect(); if (L.pick.at(r.left + s.x, r.top + s.y) === q.id) hits++; }
    const q0 = PARTS.find(q => q.step === 4 && q.box); __lab.go(4); L.settle(); let clicked = null;   // one real pointer click on the canvas, at the first point that hits a part of the TIA
    { const r = cv.getBoundingClientRect(); for (let y = 60; y < r.height - 70 && !clicked; y += 12) for (let x = 30; x < r.width - 30; x += 12) { const id = L.pick.at(r.left + x, r.top + y), q = PARTS.find(p => p.id === id && p.step === 4); if (q) { clicked = q; for (const t of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(t, { pointerId: 3, isPrimary: true, button: 0, clientX: r.left + x, clientY: r.top + y, bubbles: true })); cv.dispatchEvent(new MouseEvent('click', { clientX: r.left + x, clientY: r.top + y, bubbles: true })); break; } } }
    await T.wait(200); ok('link: clicking a part explains it', clicked && !$('#part').hidden && $('#part').textContent.includes(clicked.name), (clicked && clicked.name) + ', ' + hits + ' parts hit at their middle');
    ok('link: TIA answers "can I see its transistors"', /system level/.test($('#text .note').textContent) && /cannot see/.test($('#text .note').textContent));
    $('#text .note a').click(); await T.wait(3500); ok('link: that answer leads to the TIA in the size view', shown() === 'scale' && S.state().focus === 'tia', S.state().focus);
    location.hash = '#link'; await T.wait(200); ok('state kept: the TIA is still open', __lab.state().cur === 4);
    const w0 = +$('#wrong').textContent, sl = $('#s'); sl.value = 1; sl.dispatchEvent(new Event('input')); await T.wait(300); const w1 = +$('#wrong').textContent; $('#reset').click(); await T.wait(300);
    ok('link: slider changes the wrong bits, reset restores', w1 > w0 && +$('#wrong').textContent === w0, w0 + ' > ' + w1 + ' > ' + $('#wrong').textContent);
    __lab.go(0); $('#ride').click(); const path = []; await until(() => { const c = __lab.state().cur; if (path[path.length - 1] !== c) path.push(c); return $('#ride').getAttribute('aria-pressed') === 'false'; }, 60000);
    ok('link: the ride passes blocks in order and ends', path.join() === '0,1,2,3,4,5,6,0' || path.join() === '1,2,3,4,5,6,0', path.join('>'));
    __lab.go(1); await T.wait(200); $('#openpll').click(); await T.wait(300); ok('link: "Open the PLL" goes to #pll', shown() === 'pll' && location.hash === '#pll');

    /* 4. the PLL view */
    const stg = P.scene.stage, C = PLLContent, root = $('#v-pll'), pl = () => labels('#v-pll .fx-labels > button', '#v-pll .pv-stage').bad;
    P.setPlaying(true); P.resetAll(); let n = 0; while (!P.sim.state.locked && n < 200) { P.run(1); n++; } P.run(3);
    ok('pll: locks', P.lockState() === 'locked' && $('.pv-lock').dataset.k === 'locked', n + ' reference cycles'); await T.wait(600);
    ok('pll: all three trace read-outs show a value', all('#v-pll .pv-traces span').length === 3 && all('#v-pll .pv-traces span').every(e => /\d/.test(e.textContent)), all('#v-pll .pv-traces span').map(e => e.textContent).join(' | '));
    P.scene.frame(false); stg.settle(); ok('pll: names clear in the loop view', !pl().length, pl().join(';')); bad = []; const opened = [];
    for (const id of ['ref', 'pfd', 'cp', 'lf', 'vco', 'div', 'buf', 'world']) {
      P.select(id); const open = [...root.querySelectorAll('.pv-text button')].find(b => b.textContent === C.ui.openBlock); if (!open) { bad.push(id + ' no open button'); continue; } open.click(); await T.wait(150); stg.settle(); stg.render(0.05);
      const inf = P.scene.info(id); if (P.scene.opened !== id || P.scene.blocks[id].progress !== 1 || inf.coming) bad.push(id + ' did not open'); if (pl().length) bad.push(id + ' ' + pl().join(';')); width('pll ' + id);
      if (inf.devices[0]) { P.select(inf.devices[0]); if (!root.querySelector('.pv-dev')) bad.push(id + ' device note'); stg.render(0.05); if (pl().length) bad.push(id + ' device ' + pl().join(';')); }
      if (inf.inner) { P.inner(true); stg.settle(); stg.render(0.05); if (!P.scene.inner || pl().length) bad.push(id + ' inner ' + pl().join(';')); P.inner(false); stg.settle(); }
      const close = [...root.querySelectorAll('.pv-text button')].find(b => b.textContent === C.ui.closeBlock); if (close) close.click(); stg.settle(); if (P.scene.opened) bad.push(id + ' did not close'); opened.push(id + ':' + inf.devices.length);
    }
    ok('pll: every block opens to its schematic and closes', !bad.length && opened.length === 8, bad.join(' | ') || opened.join(' '));
    { P.select('vco'); P.setLevel('system'); const on = all('#v-pll .pv-seg button')[0], b = all('#v-pll .pv-chips button[aria-pressed=true]'); ok('pll: the chosen level and block look chosen', on.getAttribute('aria-pressed') === 'true' && getComputedStyle(on).backgroundColor === 'rgb(244, 241, 228)' && b.length === 1); }
    { const q = []; for (const k of ['link', 'pll', 'tia', 'scale']) { location.hash = '#' + k; await T.wait(600); if (k === 'link') __lab.go(4);   /* the size view's text slides in for 0.35 s */ all('#v-' + k + ' :is(aside, .sv-panel) > *').forEach(e => { if (e.offsetParent && e.scrollHeight > e.clientHeight + 3) q.push(k + ' ' + (e.id || e.className)); }); } location.hash = '#pll'; await T.wait(200); ok('no panel box is shorter than its words', !q.length, q.join()); }
    bad = []; P.tourGo(0); for (let k = 0; k < C.tour.stops.length; k++) { stg.settle(); stg.render(0.05); const e = root.querySelector('.pv-stop'); if (!e || e.textContent !== C.plain(C.tour.stops[k].text) || pl().length) bad.push(k + ' ' + pl().join(';')); if (k < C.tour.stops.length - 1) [...root.querySelectorAll('.pv-tour button')].find(b => b.textContent === C.ui.tourNext).click(); }
    [...root.querySelectorAll('.pv-tour button')].find(b => b.textContent === C.ui.tourStop).click(); ok('pll: the tour runs end to end', !bad.length && P.state.tour === null, bad.join(' | ') || C.tour.stops.length + ' stops');
    P.select('vco'); P.setLevel('transistor'); stg.settle(); location.hash = '#link'; await T.wait(200); location.hash = '#pll'; await T.wait(200); ok('state kept: the VCO is still open', P.scene.opened === 'vco'); P.setLevel('system'); stg.settle();
    P.select('door'); await T.wait(300); ok('pll: the doorway returns to the link', shown() === 'link');

    /* 4b. the TIA view (its own probe, tia/probe.js, checks the model, the controls and every part) */
    __lab.go(4); await T.wait(200); $('#opentia').click(); await T.wait(400); ok('link: "Open the TIA" goes to #tia', shown() === 'tia' && location.hash === '#tia');
    { const tg = TV.scene.stage, TC = TIAContent, tr = $('#v-tia'), tl = () => labels('#v-tia .fx-labels > button', '#v-tia .pv-stage').bad, tb = t => [...tr.querySelectorAll('.pv-text button, .pv-seg button, .pv-tour button')].find(b => b.textContent === t);
      bad = []; const done = [];
      for (const t of ['shunt', 'open']) {
        tb(TC.topologies[t].name).click(); tg.settle(); tg.render(0.05); if (TV.state.topo !== t || !TV.scene.groups[t].visible || tl().length) bad.push(t + ' ' + tl().join(';')); width('tia ' + t);
        for (const id of TC.topologies[t].blocks) {
          TV.select(id); const open = tb(TC.ui.openBlock); if (!open) { bad.push(id + ' no open button'); continue; } open.click(); await T.wait(120); tg.settle(); tg.render(0.05);
          const host = TV.scene.hostOf(id), inf = TV.scene.info(id); if (TV.scene.opened !== host || TV.scene.blocks[host].progress !== 1 || inf.coming || tl().length) bad.push(id + ' did not open ' + tl().join(';')); width('tia ' + id);
          const d = TC.blocks[id].devices.find(x => !x.optional); if (d) { TV.select(d.id); tg.render(0.05); if (!tr.querySelector('.pv-dev') || tl().length) bad.push(id + ' device note'); }
          const close = tb(TC.ui.closeBlock); if (close) close.click(); tg.settle(); if (TV.scene.opened) bad.push(id + ' did not close'); done.push(id);
        }
      }
      ok('tia: both designs show, every block opens to its schematic and closes', !bad.length && done.length === 12, bad.join(' | ') || done.join(' '));
      const z0 = $('#v-tia .tv-ro b').textContent, sl = $('#v-tia [data-ctl=stages]'); sl.value = 3; sl.dispatchEvent(new Event('input')); const z1 = $('#v-tia .tv-ro b').textContent; TV.resetAll();
      ok('tia: a slider changes the read-outs, reset restores', z1 !== z0 && $('#v-tia .tv-ro b').textContent === z0, z0 + ' > ' + z1);
      bad = []; const stops = TC.tours.open.stops; $('#v-tia .pv-tour .pv-main').click();
      for (let k = 0; k < stops.length; k++) { tg.settle(); tg.render(0.05); const e = tr.querySelector('.pv-stop'); if (!e || e.textContent !== TC.plain(stops[k].text) || tl().length) bad.push(k + ' ' + tl().join(';')); if (k < stops.length - 1) tb(TC.ui.tourNext).click(); }
      tb(TC.ui.tourStop).click(); ok('tia: the tour runs end to end', !bad.length && TV.state.tour === null, bad.join(' | ') || stops.length + ' stops');
      TV.select('cg'); TV.setLevel('transistor'); tg.settle(); location.hash = '#link'; await T.wait(200); location.hash = '#tia'; await T.wait(200); ok('state kept: the common gate is still open, in the open-loop design', TV.scene.opened === 'cg' && TV.state.topo === 'open'); TV.setLevel('system'); tg.settle(); }

    /* 5. the size view */
    location.hash = '#scale'; await T.wait(300); bad = []; const sl2 = () => labels('.sv-label, .sv-ruler span', '.sv-view').bad;
    for (const s of S.stops()) { S.goStop(s.id); if (S.state().focus !== s.id || sl2().length) bad.push(s.id + ' ' + sl2().join(';')); } ok('size: 16 stops, names clear', !bad.length, bad.join(' | '));
    S.goStop('nail'); $('.sv-glide').click(); const seq = []; await until(() => { const f = S.state(); if (seq[seq.length - 1] !== f.focus) seq.push(f.focus); return !f.auto && !f.moving && f.focus === 'atoms'; }, 60000);
    ok('size: glides end to end', seq.length === 16 && seq[15] === 'atoms', seq.length + ' stops'); width('scale end');

    /* 6. one product: same panel width, type and buttons in all four */
    const look = []; for (const [k, h1, b] of [['link', '#v-link h1', '#next'], ['pll', '#v-pll h1', '#v-pll .pv-main'], ['tia', '#v-tia h1', '#v-tia .pv-main'], ['scale', '#v-scale h1', '.sv-glide']]) { location.hash = '#' + k; await T.wait(150); const h = getComputedStyle($(h1)), c = getComputedStyle($(b)); look.push([h.fontSize, h.fontWeight, h.color, c.backgroundColor, c.borderRadius, c.fontSize, Math.round($(h1).closest('aside, .sv-panel').getBoundingClientRect().width)].join(' ')); }
    ok('same headings, buttons and panel width', look.every(x => x === look[0]), [...new Set(look)].join(' / '));
    const small = []; for (const k of ['link', 'pll', 'tia', 'scale']) { location.hash = '#' + k; await T.wait(150); all('#v-' + k + ' :is(aside, .sv-panel, .sv-bar, .fx-cam) :is(button, summary), #tabs a').forEach(e => { const r = e.getBoundingClientRect(); if (r.height && r.height < 43.5) small.push(k + ':' + e.textContent.slice(0, 16)); }); } ok('touch targets are 44 px', !small.length, small.join());
    ok('no sideways scroll or bad text anywhere', !over.length, over.join(', '));
  } catch (e) { ok('probe ran to the end', false, e.stack); }
  out.push(fails.length ? 'FAILED ' + fails.length : 'ALL PASS'); T.done(out);
  try { ScaleView.hide(); L.dispose(); P.scene.stage.dispose(); TV.scene.stage.dispose(); } catch (e) {}
})();
