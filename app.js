{
  const $ = id => document.getElementById(id), stage = $('stage');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let p = { ...Link.DEF }, cur = 0, part = null, T = 100.3, play = !calm, slow = false, rideBit = null, phase = 0.9, res = Link.test(p), dirty = false, last = 0, shown = '', liveShown = '', onFiber = false, names = false;
  const st = () => STEPS[cur], ok = Scene3D.init($('c')), S3 = Scene3D.stage; $('fail').hidden = ok; if (!ok) $('cam').hidden = true;
  const partsOf = i => PARTS.filter(q => q.step === i || (i === 0 && q.also0)), here = q => q.step === cur || (cur === 0 && q.also0);

  $('steps').innerHTML = STEPS.map((s, i) => `<button type="button" data-i="${i}" aria-label="${s.name}">${i || 'All'}</button>`).join('');
  // Labels on the model: block names s1..s7, and part names that show on hover, when chosen, or with "Part names".
  const names3 = ok ? FX.labels(S3, $('labels'), { onClick: id => /^s\d$/.test(id) ? go(+id[1]) : sel(id) }) : null, tagY = [2.3, 0.7, 1.65, 2.6, 2.6, 4.45, 2.3];
  if (ok) {
    STEPS.forEach((s, i) => { if (i) names3.add({ id: 's' + i, text: i + ' ' + s.name, lift: 5, at: out => Scene3D.world(s.x - (i === 3 && !cur ? 0.9 : 0), tagY[i - 1], s.z - (i === 2 ? 1.2 : 0), out) }); });
    PARTS.forEach(q => { const a = q.at || [q.box[0], q.box[1] + q.box[4] / 2, q.box[2]]; names3.add({ id: q.id, text: q.name, kind: 'pill', at: out => q.id === 'fiber' ? out.set(0, 0.7, 0) : Scene3D.world(a[0], a[1], a[2], out) }); });
  }
  // Close up, only the block in view and its neighbours are named; on a small screen the others shrink to their number.
  function tags() {
    if (!ok) return; const riding = rideBit !== null, small = S3.w < 560; names3.setActive(part); names3.names(names && !riding); S3.pick.select(part);
    STEPS.forEach((s, i) => { if (!i) return; const id = 's' + i, l = names3.get(id); names3.show(id, !cur || Math.abs(i - cur) < 2); names3.setText(id, small && i !== cur ? '' + i : i + ' ' + s.name); if (i === cur) { l.on = true; l.el.classList.add('on'); } });
    PARTS.forEach(q => names3.show(q.id, !riding && (q.id === part || !names || here(q))));
  }
  const row = () => Array.from({ length: 12 }, () => '<span></span>').join(''); $('sent').innerHTML = row(); $('got').innerHTML = row();

  const toSlider = s => s.log ? Math.log(p[s.k] / s.min) / Math.log(s.max / s.min) : (p[s.k] - s.min) / (s.max - s.min);
  const fromSlider = (s, u) => s.log ? s.min * (s.max / s.min) ** u : s.min + (s.max - s.min) * u;
  const li = a => a.map(x => `<li>${x}</li>`).join(''), sec = (t, body, open) => `<details${open ? ' open' : ''}><summary>${t}</summary>${body}</details>`;
  function showPart() {
    const q = PARTS.find(q => q.id === part); $('part').hidden = !q; if (q) $('part').innerHTML = `<b>You clicked: ${q.name}</b>${q.text}`;
    [...$('chips').querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.p === part));
    tags();
  }
  function go(i, keep, keepPart) {
    cur = Math.max(0, Math.min(STEPS.length - 1, i)); const s = st(); if (!keep) { rideBit = null; onFiber = false; } if (!keepPart) part = null;
    $('text').innerHTML = `<h2>${cur ? cur + '. ' : ''}${s.name}</h2><p class="what">${s.what}</p><p class="like"><b>Picture it as</b>${s.like}</p>${s.note ? `<p class="note">${s.note}</p>` : ''}${s.id === 'pll' ? `<button type="button" id="openpll" class="main">${typeof PLLContent !== 'undefined' && PLLContent.ui && PLLContent.ui.fromLink || 'Open the PLL'}</button>` : s.id === 'tia' ? `<button type="button" id="opentia" class="main">${typeof TIAContent !== 'undefined' && TIAContent.ui && TIAContent.ui.fromLink || 'Open the TIA'}</button>` : ''}<div id="part" hidden></div><div id="chips">Click a part: ${partsOf(cur).map(q => `<button type="button" data-p="${q.id}">${q.name}</button>`).join('')}</div>`
      + sec('How it works', `<ol>${li(s.how)}</ol><p class="key">${s.key}</p>`, true) + sec('What to watch in the 3D view', `<ul>${li(s.watch)}</ul>`);
    $('more').innerHTML = sec('What goes wrong', `<ul>${li(s.wrong)}</ul>`) + `<h3>Interview questions</h3><p>Answer out loud first, then click to check.</p>` + s.qa.map(([q, a]) => `<details class="qa"><summary>${q}</summary><p>${a}</p></details>`).join('') + `<p class="say"><b>One line to say</b>${s.say}</p>`;
    $('knob').hidden = !s.k; if (s.k) { $('sl').textContent = 'Try it: ' + s.label; const e = $('s'); e.min = 0; e.max = 1; e.step = 0.005; e.value = toSlider(s); $('ends').children[0].textContent = s.ends[0]; $('ends').children[1].textContent = s.ends[1]; }
    [...$('steps').children].forEach((b, k) => b.setAttribute('aria-pressed', k === cur));
    $('prev').disabled = cur === 0; $('next').textContent = cur === 0 ? 'Start with block 1' : cur === 7 ? 'See it all again' : 'Next: ' + STEPS[cur + 1].name;
    $('ride').setAttribute('aria-pressed', rideBit !== null); liveShown = '';
    if (ok && rideBit === null) Scene3D.view(cur, calm); showPart(); tick();
  }
  function sel(id) { const q = PARTS.find(q => q.id === id); if (!q) { part = null; return showPart(); } part = id; if (here(q)) showPart(); else go(q.step, false, true); }
  function score() {
    res = Link.test(p); $('wrong').textContent = res.wrong; $('wrong').className = res.wrong ? 'bad' : '';
    $('wtext').textContent = res.wrong ? `of 2,000 test bits came out wrong` : 'of 2,000 test bits came out wrong. The link works.';
    $('reset').hidden = Object.keys(p).every(k => Math.abs(p[k] - Link.DEF[k]) < 0.004);
  }
  const pct = v => Math.round(100 * Math.max(0, Math.min(1, v))) + '%';
  const LIVE = [
    c => `Launching a ${c.in} now. Last bit read: ${c.d}, ${c.good ? 'correct' : 'wrong'}.`,
    c => Math.abs(c.jit) < 0.02 ? 'Right now: this tick is on time.' : `Right now: this tick is ${pct(Math.abs(c.jit))} of a bit ${c.jit > 0 ? 'late' : 'early'}.`,
    c => `Right now: sending a ${c.ring}, so ${c.ring ? 'the ring is pushed off the laser colour and light passes' : 'the ring traps the light'}. Light after the ring: ${pct(c.ringP)}.`,
    c => `Right now: light arriving is ${pct(c.pdP)} of full. The current follows it.`,
    () => Math.abs(Math.log(p.res)) < 0.1 ? 'Resistor at its starting value: a balance of height, speed and noise.' : p.res > 1 ? `Resistor ${p.res.toFixed(1)}× bigger: taller signal, less fuzz, slower edges.` : `Resistor ${(1 / p.res).toFixed(1)}× smaller: faster edges, shorter signal, more fuzz.`,
    () => `Subtracting ${pct(p.eq)} of the previous bit from each bit.`,
    c => `Last look: signal ${c.held > p.offset ? 'above' : 'below'} the line, read as ${c.d}. Sent was ${c.b}: ${c.good ? 'correct' : 'wrong'}.`,
    () => Math.abs(p.push) < 0.03 ? 'Locked: looking mid-bit, where the signal is flat.' : `Looking ${pct(Math.abs(p.push))} of a bit too ${p.push > 0 ? 'late' : 'early'}.`
  ];
  function tick(dt = 0) {
    if (dirty) { dirty = false; score(); }
    const want = res.lock + p.push; phase += (want - phase) * (dt ? 1 - Math.exp(-dt * 5) : 1);
    const n1 = Math.ceil(T) + 1, s = Link.run(n1 - 80, n1, p), D = Scene3D.delay, nLast = Math.floor(T - D(13.2) - phase), dec = n => s.y(n + phase) > p.offset ? 1 : 0;
    const key = nLast + JSON.stringify(p) + phase.toFixed(2);
    if (key !== shown) { shown = key; for (let i = 0; i < 12; i++) { const n = nLast - 11 + i, b = Link.bit(n), d = dec(n), a = $('sent').children[i], g = $('got').children[i]; a.textContent = b; a.className = b ? 'one' : ''; g.textContent = d; g.className = d !== b ? 'bad' : d ? 'one' : ''; } }
    const nt = Math.round(T - D(-10.5)), c = { in: Link.bit(Math.floor(T - D(-10.5))), b: Link.bit(nLast), d: dec(nLast), held: s.y(nLast + phase), jit: Link.edge(nt, p) - nt, ring: Link.bit(Math.floor(T - D(-6))), ringP: Link.power(T - D(-6), p), pdP: Link.power(T - D(2.6), p) * p.light };
    c.good = c.b === c.d; const lv = LIVE[cur](c); if (lv !== liveShown) $('live').textContent = liveShown = lv;
    if (!ok) return;
    let ride = null;
    if (rideBit !== null) {
      ride = Scene3D.X0 + (T - rideBit - 0.5) * Scene3D.UB;
      if (ride > Scene3D.sOf(16.5)) { rideBit = null; go(0); return; }
      let i = 0; STEPS.forEach((q, k) => { if (k && k < 7 && ride > Scene3D.sOf(q.x) - 1.6) i = k; }); if (i !== cur) { go(i, true); return; }
      const w = Scene3D.where(ride); onFiber = !!w.fiber; const g = S3.goal, to = { x: w.x, y: 1, z: w.z, dist: Scene3D.w / Scene3D.h < 1.5 ? 17 : 14, yaw: 0.25, pitch: 0.5 }, k = 1 - Math.exp(-dt * 3.5); for (const n in to) g[n] += (to[n] - g[n]) * k;
    }
    Scene3D.draw(T, p, s, phase, ride);
  }
  function step(dt) {
    if (play) T += dt * (slow ? 0.45 : 1.3) * (rideBit !== null && onFiber ? 3 : 1);
    tick(dt);
  }
  const loop = t => { step(Math.min(0.05, (t - last) / 1000 || 0.016)); last = t; requestAnimationFrame(loop); };      // only when there is no 3D view
  const setPlay = v => { play = v; $('play').textContent = v ? 'Pause' : 'Play'; };

  $('steps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); });
  $('text').addEventListener('click', e => { if (e.target.closest('#openpll')) { location.hash = '#pll'; return; } if (e.target.closest('#opentia')) { location.hash = '#tia'; return; } const b = e.target.closest('button[data-p]'); if (b) sel(b.dataset.p === part ? null : b.dataset.p); });
  $('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur === 7 ? 0 : cur + 1);
  $('s').oninput = e => { p[st().k] = fromSlider(st(), +e.target.value); dirty = true; };
  $('reset').onclick = () => { p = { ...Link.DEF }; dirty = true; go(cur, false, true); };
  $('play').onclick = () => setPlay(!play);
  $('slow').onclick = () => { slow = !slow; $('slow').setAttribute('aria-pressed', slow); };
  $('ride').onclick = () => { if (rideBit !== null) return go(0); rideBit = Math.ceil(T); if (ok) S3.zoom(1); setPlay(true); go(0, true); };
  $('names').onclick = () => { names = !names; $('names').setAttribute('aria-pressed', names); tags(); };
  if (ok) {
    $('zin').onclick = () => S3.zoom(0.8); $('zout').onclick = () => S3.zoom(1.25); $('cam').classList.add('fx-cam');
    [['\u21ba', 'Turn left', -0.35], ['\u21bb', 'Turn right', 0.35]].forEach(([t, l, d]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = l; b.setAttribute('aria-label', l); b.onclick = () => S3.stage.orbit(d, 0); $('cam').append(b); });
    S3.pick.onClick = id => sel(id);
    S3.onResize(() => { stage.classList.toggle('small', S3.w < 560); stage.classList.toggle('mid', S3.w < 1000); if (rideBit === null) Scene3D.view(cur, true); tags(); tick(); });
  }
  window.__lab = { go, sel, state: () => ({ cur, part }) };
  const start = d => { if (d && d.p) { p = { ...Link.DEF, ...d.p }; cur = d.cur | 0; } score(); setPlay(play); go(cur); if (ok) { Scene3D.view(cur, true); S3.loop(step); } else requestAnimationFrame(loop); };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ p, cur }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
