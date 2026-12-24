(async () => { const out = []; try { await T.wait(800);
  out.push(T.ascii(Scene3D.gl.getContext(), 100, 36, () => Scene3D.render(0, false), 'hue'));
  const o = T.overlaps('#labels button', document.getElementById('stage')); out.push('labels ' + o.count + ' bad ' + JSON.stringify(o.bad));
  for (const i of [1, 4, 7]) { __lab.go(i); await T.wait(1200); out.push(i + ' ' + document.querySelector('h2').textContent + ' qa ' + document.querySelectorAll('.qa').length); }
} catch (e) { out.push('THROW ' + e.stack); } T.done(out); })();
