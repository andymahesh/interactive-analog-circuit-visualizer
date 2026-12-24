/* shell.js: the page around the four views. One view is shown at a time, chosen by location.hash (#link, #pll, #tia, #scale).
   #link is app.js and starts with the page. The others are built the first time they are opened, then only shown and hidden,
   so everything in them (selection, sliders, simulation, zoom) is as the reader left it. A hidden view draws nothing:
   the 3D kit stops a stage whose canvas is not displayed, and ScaleView.hide() cancels its own loop. */
(function () {
  'use strict';
  const IDS = ['link', 'pll', 'tia', 'scale'], $ = id => document.getElementById(id), tabs = [...document.querySelectorAll('#tabs a')];
  const scrolls = {}, built = { link: true }; let cur = null;
  // Each entry: build once, show, hide. "ready" says whether the scripts that view needs arrived.
  const VIEW = {
    link: { ready: () => !!window.__lab, show() { const s = window.__views && __views.link; if (s) s.stage.wake(); }, hide() {} },
    pll: { ready: () => !!window.PLLView, build() { PLLView.mount($('v-pll')); }, show() { PLLView.show(); }, hide() { PLLView.hide(); } },
    tia: { ready: () => !!window.TIAView, build() { TIAView.mount($('v-tia')); }, show() { TIAView.show(); }, hide() { TIAView.hide(); } },
    scale: { ready: () => !!window.ScaleView, build() { ScaleView.mount($('v-scale')); }, show() { ScaleView.show(); }, hide() { ScaleView.hide(); } }
  };
  function note(id, text) {      // a plain sentence at the top of a view's words, or in the empty view if it could not be built
    const box = $('v-' + id), side = box.querySelector('aside, .sv-panel') || box, old = side.querySelector('.shell-note');
    if (old) { old.textContent = text; return; }
    const p = document.createElement('p'); p.className = 'shell-note'; p.setAttribute('role', 'status'); p.textContent = text; side.prepend(p);
  }
  const FAIL = 'This view could not start, because part of the page did not load. Reload the page to try again. The other views may still work.';
  const guard = (id, fn) => { try { fn(); return true; } catch (e) { console.error(e); note(id, FAIL); return false; } };

  function route() {
    const h = location.hash.slice(1), id = IDS.includes(h) ? h : 'link'; if (id === cur) return;
    if (cur) { scrolls[cur] = window.scrollY; const was = cur; if (built[was]) guard(was, () => VIEW[was].hide()); }
    cur = id;
    IDS.forEach(k => { $('v-' + k).hidden = k !== id; });
    tabs.forEach(a => { if (a.hash === '#' + id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (!VIEW[id].ready()) note(id, FAIL);
    else { if (!built[id]) built[id] = guard(id, () => VIEW[id].build()); if (built[id]) guard(id, () => VIEW[id].show()); }
    window.scrollTo(0, scrolls[id] || 0); glow(id);
  }
  // Say once, in words, when the picture is plainer than intended. A missing 3D library is reported by each view itself.
  function glow(id) {
    if (id === 'scale' || !window.FX || !FX.ok) return;
    FX.bloomReady.then(ok => { const v = window.__views && __views[id]; if (!ok && v && v.gl) note(id, 'The soft glow could not load, so the 3D picture looks plainer. Everything else works.'); });
  }
  window.addEventListener('hashchange', route);
  // Links to a view work even where the host page swallows hash links; data-stop also picks a stop in the size view.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || !IDS.includes(a.hash.slice(1)) || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); if (location.hash !== a.hash) location.hash = a.hash; route();
    if (a.dataset.stop && window.__views && __views.scale) __views.scale.travel(a.dataset.stop);
  });
  route();
})();
