/* Test harness, injected by tools/check.sh only. Never ship it. Gives probes: T.wait, T.ascii, T.overlaps, T.done. */
window.__e = []; addEventListener('error', e => __e.push(e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', e => __e.push('rejection ' + (e.reason && e.reason.message || e.reason)));
{ let n = 0; window.requestAnimationFrame = f => setTimeout(() => f(++n * 50), 50); }   // 50 ms of virtual time per frame
window.T = {
  wait: ms => new Promise(r => setTimeout(r, ms)),
  // Text picture of a WebGL canvas. Call right after a synchronous render (pass renderNow). mode 'lum' = brightness ramp, 'hue' = colour letters.
  ascii(gl, cols, rows, renderNow, mode) {
    if (renderNow) renderNow(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
    const ramp = ' .:-=+*#%@'; let s = '';
    for (let r = 0; r < rows; r++) { for (let c = 0; c < cols; c++) { const x = Math.floor((c + .5) * w / cols), y = h - 1 - Math.floor((r + .5) * h / rows), i = (y * w + x) * 4, R = a[i], G = a[i + 1], B = a[i + 2], L = (R * 3 + G * 6 + B) / 10;
      if (mode === 'hue') { const m = Math.max(R, G, B); s += m < 60 ? ' ' : m < 110 ? '.' : R > 1.4 * G && R > 1.4 * B ? 'r' : B > 1.3 * R && G > 1.2 * R ? 'c' : B > 1.25 * R && B > 1.1 * G ? 'b' : R > 1.3 * B && G > 1.3 * B ? 'y' : G > 1.3 * R && G > 1.3 * B ? 'g' : R > 1.2 * G && B > 1.2 * G ? 'm' : 'w'; }
      else s += ramp[Math.min(9, Math.floor(L / 25.6))]; } s += '\n'; }
    return s;
  },
  // Visible elements matching selector that overlap each other or stick out of box (an element or null).
  overlaps(sel, box) {
    const L = [...document.querySelectorAll(sel)].filter(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && r.width > 0; }).map(e => ({ n: e.textContent.trim().slice(0, 24), r: e.getBoundingClientRect() }));
    const out = [], b = box && box.getBoundingClientRect();
    for (let i = 0; i < L.length; i++) { const a = L[i].r; if (b && (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1)) out.push(L[i].n + ' outside'); for (let j = i + 1; j < L.length; j++) { const c = L[j].r; if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) out.push(L[i].n + ' x ' + L[j].n); } }
    return { count: L.length, bad: out };
  },
  badText() { const t = document.body.innerText; return (t.match(/NaN|undefined|Infinity|\[object/g) || []).join(','); },
  done(lines) { const p = document.createElement('pre'); p.id = 'rep'; p.textContent = [].concat(lines).join('\n') + '\nOVERFLOW_X ' + (document.documentElement.scrollWidth - innerWidth) + '\nBAD_TEXT [' + T.badText() + ']\nERRORS ' + JSON.stringify(__e); document.body.append(p); }
};
