/* Checks tia/content.js. Run: node tia/content.test.js   (exit code 0 = all good)
   Shape and counts, lengths, unique ids, netlists, text rules, and the arithmetic behind the quoted numbers. */
'use strict';
const C = require('./content.js');
const fail = [], out = [], bad = m => fail.push(m), len = s => C.plain(s).length;
const L = { step: 240, one: 130, like: 220, say: 170, formula: 110, reading: 260, role: 230, bigger: 230, q: 90, a: 430, deepA: 450, stop: 200, net: 140, part: 200, hint: 110, see: 200, why: 170, means: 170, name: 44 };
const KINDS = { nmos: 'd,g,s', pmos: 'd,g,s', resistor: 'a,b', capacitor: 'a,b', isource: 'a,b', vsource: 'a,b', port: 'a' };
const str = (v, w, max) => { if (typeof v !== 'string' || !v.trim()) bad(w + ': missing text'); else if (max && len(v) > max) bad(`${w}: ${len(v)} characters, limit ${max}: "${C.plain(v).slice(0, 60)}"`); };
const list = (v, w, lo, hi, max) => { if (!Array.isArray(v) || v.length < lo || v.length > hi) return bad(`${w}: ${v && v.length} items, wanted ${lo} to ${hi}`); v.forEach((s, i) => str(s, `${w}[${i}]`, max)); };
const ids = new Set(), claim = id => { if (ids.has(id)) bad('duplicate id ' + id); ids.add(id); };
const cols = new Set(C.colours.map(c => c.id)), shared = new Set(C.nets.map(n => n.id)), usedShared = new Set();
const wire = n => { claim(n.id); str(n.name, n.id + '.name', L.name); str(n.one, n.id + '.one', L.net); if (n.colour && !cols.has(n.colour)) bad(n.id + ': unknown colour'); };
C.nets.forEach(wire);
if (Object.keys(C.blocks).join() !== C.order.join()) bad('order and blocks disagree');
Object.entries(C.alias).forEach(([a, b]) => { if (!C.blocks[b] || C.blocks[a]) bad('alias ' + a); });
for (const t of Object.values(C.topologies)) { t.blocks.forEach(b => { if (!C.blocks[b] || !['both', t.id].includes(C.blocks[b].topology)) bad('topology ' + t.id + ': ' + b); }); str(t.one, t.id + '.one', L.one); list(t.how, t.id + '.how', 3, 4, L.step); }
out.push('block  topology  system transistor devices(opt) watch wrong  qa(sys+tr) deeper  longest step');
let nq = 0, nd = 0; const qs = new Set();
const qa = (arr, w, lo) => { if (arr.length < lo || arr.length > 8) bad(w + ': ' + arr.length + ' questions'); arr.forEach((x, i) => { str(x.q, `${w}.qa[${i}].q`, L.q); str(x.a, `${w}.qa[${i}].a`, L.a); if (qs.has(x.q)) bad('repeated question: ' + x.q); qs.add(x.q); }); const s = arr.filter(x => x.level === 'system').length; if (!s || s === arr.length) bad(w + '.qa: one level only'); nq += arr.length; return `${arr.length} (${s}+${arr.length - s})`; };
for (const id of C.order) {
  const b = C.blocks[id], w = id; claim(id); if (b.id !== id) bad(w + ': id field');
  str(b.name, w + '.name', L.name); str(b.short, w + '.short', 16); str(b.role, w + '.role', 30); str(b.one, w + '.one', L.one); str(b.like, w + '.like', L.like); str(b.say, w + '.say', L.say);
  list(b.system, w + '.system', 3, 5, L.step); list(b.transistor, w + '.transistor', 3, 6, L.step); list(b.watch, w + '.watch', 2, 5, L.step); list(b.wrong, w + '.wrong', 3, 5, L.step);
  str(b.key.formula, w + '.formula', L.formula); str(b.key.reading, w + '.reading', L.reading);
  const n = qa(b.qa, w, 5); b.deeper.forEach((x, i) => { str(x.q, `${w}.deeper[${i}].q`, L.q); str(x.a, `${w}.deeper[${i}].a`, L.deepA); });
  b.typical.forEach((t, i) => { str(t[0], `${w}.typical[${i}]`, 44); str(t[1], `${w}.typical[${i}]`, 80); });
  if (id !== 'tia' && !b.devices.length) bad(w + ': no devices');
  const groups = new Set(b.groups.map(g => (claim(g.id), str(g.one, g.id, L.net), g.id))), local = new Set(b.nets.map(x => (wire(x), x.id))), used = new Set();
  b.devices.forEach(d => { nd++; claim(d.id); if (!d.id.startsWith(b.sheet + '.')) bad(d.id + ': prefix is not the sheet ' + b.sheet); str(d.name, d.id + '.name', L.name); str(d.role, d.id + '.role', L.role); str(d.bigger, d.id + '.bigger', L.bigger); if (b.topology === 'open') str(d.op, d.id + '.op', 150);
    if (d.group && !groups.has(d.group)) bad(d.id + ': group'); if (Object.keys(d.pins).sort().join() !== KINDS[d.kind]) bad(d.id + ': pins for ' + d.kind);
    Object.values(d.pins).forEach(p => { if (shared.has(p)) usedShared.add(p); else if (!local.has(p)) bad(d.id + ': undeclared wire ' + p); used.add(p); }); });
  local.forEach(x => { if (!used.has(x)) bad('unused wire ' + x); });
  const longest = Math.max(...[...b.system, ...b.transistor, ...b.watch, ...b.wrong].map(len));
  out.push([id.padEnd(6), b.topology.padEnd(8), b.system.length, b.transistor.length, `${b.devices.length}(${b.devices.filter(d => d.optional).length})`, b.watch.length, b.wrong.length, n, b.deeper.length, longest].map(x => String(x).padEnd(9)).join(' '));
}
shared.forEach(n => { if (!usedShared.has(n)) bad('unused shared wire ' + n); });
out.push('compare: ' + C.compare.rows.length + ' rows, questions ' + qa(C.compare.qa, 'compare', 5));
if (!qs.has('Why not shunt feedback?') || !qs.has('Why not a common-gate input?')) bad('the two why-not questions');
C.compare.rows.forEach(r => { str(r.shunt, 'row ' + r.id, 160); str(r.open, 'row ' + r.id, 160); if (!['shunt', 'open', 'even'].includes(r.edge)) bad('row edge ' + r.id); });
const parts = new Set(C.parts.map(p => (claim('part:' + p.id), str(p.text, p.id, L.part), p.id)));
for (const t of Object.values(C.tours)) { C.topologies[t.id].blocks.forEach(b => { if (!t.stops.some(s => s.at === b)) bad(`tour ${t.id} skips ${b}`); });
  t.stops.forEach((s, i) => { if (!parts.has(s.at) && !C.blocks[s.at]) bad('tour stop ' + s.at); if (!cols.has(s.colour)) bad('tour colour'); str(s.text, 'stop', L.stop); if ((C.plain(s.text).match(/[.!?](\s|$)/g) || []).length !== 1) bad(`tour ${t.id} stop ${i}: not one sentence`); }); out.push(`tour ${t.id}: ${t.stops.length} stops`); }
C.controls.forEach(c => { claim('control:' + c.id); str(c.label, c.id, 34); str(c.hint, c.id, L.hint); str(c.see, c.id, L.see); str(c.why, c.id, L.why); });
C.glossary.forEach(g => { claim('glossary:' + g.id); str(g.means, g.id, L.means); });
if (C.views.length !== 3) bad('views note must be three lines');

// text rules
(function walk(v, w) { if (typeof v === 'string') {
  if (/[\u2013\u2014]/.test(v)) bad(w + ': dash'); if (/ - | -- /.test(v)) bad(w + ': spaced hyphen');
  if (/[A-Za-z]_[A-Za-z]/.test(v.replace(/\b(V_CG|v_nbias|output_CG|diff_vbias|PD_in1?|da\d_(R\d|sink))\b/g, '')) && / /.test(v)) bad(w + ': raw underscore');
  if (/<(?!\/?(b|sub|sup)>)/.test(v)) bad(w + ': tag'); if (/[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/u.test(v)) bad(w + ': emoji');
  for (const t of ['b', 'sub', 'sup']) if ((v.match(new RegExp(`<${t}>`, 'g')) || []).length !== (v.match(new RegExp(`</${t}>`, 'g')) || []).length) bad(w + ': unbalanced ' + t);
  if (/\b(your|my) (project|course|design)|employer|university|samsung|intel|nvidia|tsmc|broadcom/i.test(v)) bad(w + ': personal or company text');
} else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, w + '.' + k)); })(C, 'C');

// arithmetic: [label, computed, quoted, relative tolerance]
const pi2 = 2 * Math.PI, kT4 = 4 * 1.38e-23 * 300, s = Math.sqrt, shrink = n => s(2 ** (1 / n) - 1), RC = 150e3 * 100e-15;
const QF = cf => { const wA = pi2 * 200e6, t = 150e3 * (100e-15 + cf); return s(21 * t / wA) / (1 / wA + t + 20 * 150e3 * cf); };
// |H| at f for the two-pole loop, found numerically to test the Butterworth claims
const bw2 = (A, wA) => { const H = w => (1 + A) / Math.hypot(1 + A - w * w * RC / wA, w * (RC + 1 / wA)); let lo = 1e6, hi = 1e11; for (let i = 0; i < 80; i++) { const m = s(lo * hi); H(m) > s(.5) ? lo = m : hi = m; } return lo / pi2; };
const wB = 2 * 20 / RC, A20 = 1 / (pi2 * RC), speed = n => 64 ** (-1 / n) * shrink(n), best = Math.max(...[...Array(20)].map((_, i) => speed(i + 1)));
[['150k with 100fF pole MHz', 1 / (pi2 * RC) / 1e6, 11, .05], ['150k in dB', 20 * Math.log10(150e3), 104, .01], ['1k 100fF GHz', 1 / (pi2 * 1e3 * 1e-13) / 1e9, 1.6, .01], ['shot 10uA pA', s(2 * 1.6e-19 * 1e-5) * 1e12, 1.8, .02],
  ['Butterworth bw, numeric vs sqrt2 A/RC', bw2(20, wB) / (s(2) * 20 * A20), 1, .04], ['Butterworth bw over one-pole', bw2(20, wB) / (21 * A20), 1.414, .04], ['needed f_A MHz', wB / pi2 / 1e6, 420, .02], ['GBW GHz', 150e3 * pi2 * 1e-13 * 9e16 / 1e9, 8.5, .01], ['3.5fF pole MHz', 1 / (pi2 * 150e3 * 3.5e-15) / 1e6, 300, .02],
  ['Q no C_F', QF(0), 1, .01], ['Q with 2fF', QF(2e-15), .72, .01], ['peaking dB at Q=1', 20 * Math.log10(1 / s(1 - .25)), 1.25, .01], ['Butterworth overshoot %', 100 * Math.exp(-Math.PI), 4.3, .02],
  ['10k noise pA', s(kT4 / 1e4) * 1e12, 1.3, .02], ['150k noise pA', s(kT4 / 150e3) * 1e12, .33, .02], ['bias 1mS noise pA', s(kT4 * 1e-3) * 1e12, 4.1, .02], ['3k noise pA', s(kT4 / 3e3) * 1e12, 2.35, .02],
  ['shrink 2', shrink(2), .64, .01], ['shrink 4', shrink(4), .43, .02], ['shrink 6', shrink(6), .35, .01], ['stage MHz', 300 / shrink(6), 860, .01], ['six-stage GBW GHz', .6 / shrink(6), 1.7, .02], ['one-stage GBW GHz', 64 * .3, 19, .02],
  ['best N', 2 * Math.log(64), 8.3, .01], ['six vs best speed', speed(6) / best, .98, .01], ['gain at best N', s(Math.E), 1.65, .01], ['5% x6', 1.05 ** 6, 1.34, .01], ['4k 45fF MHz', 1 / (pi2 * 4e3 * 45e-15) / 1e6, 880, .01],
  ['4k 200fF MHz', 1 / (pi2 * 4e3 * 2e-13) / 1e6, 200, .01], ['200R 200fF GHz', 1 / (pi2 * 200 * 2e-13) / 1e9, 4, .01], ['follower gain', 1 / 1.2, .83, .01], ['two-pole noise bw', Math.PI / (2 * s(2)), 1.11, .01]
].forEach(([n, a, q, t]) => { const ok = Math.abs(a / q - 1) <= t; if (!ok) bad(`arithmetic ${n}: ${a} against ${q}`); });
// which way each control moves the ringing (the words in sf, rf and controls rely on this)
const Q = (A, fA, R, Ci) => { const wA = pi2 * fA, t = R * Ci; return s((1 + A) * t / wA) / (1 / wA + t); }, q0 = Q(20, 200e6, 150e3, 1e-13);
if (!(Q(20, 200e6, 75e3, 1e-13) > q0 && Q(30, 200e6, 150e3, 1e-13) > q0 && Q(20, 100e6, 150e3, 1e-13) > q0 && Q(20, 200e6, 150e3, 2e-13) < q0)) bad('ringing direction');
out.push(`totals: ${nq} questions, ${nd} devices, ${C.nets.length} shared wires, ${C.glossary.length} glossary words, ${C.controls.length} controls`);
console.log(out.join('\n')); console.log('FAILURES ' + fail.length); fail.forEach(f => console.log('  ' + f)); process.exit(fail.length ? 1 : 0);
