/* Checks pll/content.js. Run: node pll/content.test.js   (exit code 0 = all good)
   1. shape: every block has every field SPEC section 9 asks for, with the right counts
   2. length: no step over 240 visible characters, answers stay spoken-length
   3. ids: every device, group, wire, part, control and glossary id is unique, and every cross-reference resolves
   4. netlists: every pin lands on a declared wire, every local wire is used, pin names fit the kind of part
   5. text rules: no em or en dashes, no spaced hyphens, only <b> <sub> <sup>, no emoji, no company names, nothing about the reader
   6. arithmetic: every number quoted in the text is recomputed here from its formula and must still appear in the text */
'use strict';
const C = require('./content.js');
const fail = [], warn = [], out = [];
const bad = m => fail.push(m), plain = C.plain, len = s => plain(s).length;

// ---------- 1. shape ----------
const LIMIT = { step: 240, one: 120, like: 220, say: 170, formula: 110, reading: 260, role: 230, bigger: 230, q: 90, a: 430, deepA: 450, tour: 200, net: 140, part: 200, hint: 110, see: 200, why: 170, means: 170, name: 44 };
// kind = the symbol name in fx/kit.js (FX.sym) where the kit has one; pins use the kit's pin names.
const KINDS = { nmos: ['d', 'g', 's'], pmos: ['s', 'g', 'd'], resistor: ['a', 'b'], capacitor: ['a', 'b'], varactor: ['a', 'b'], inductor: ['a', 'b'], spiral: ['a', 'b', 'ct'], crystal: ['a', 'b'], isource: ['a', 'b'],
  inverter: ['in', 'out'], delay: ['in', 'out'], and: ['a', 'b', 'out'], dff: ['d', 'clk', 'q', 'r'], port: ['a'],
  div2: ['clk', 'q'], amp: ['plus', 'minus', 'out'], diode: ['a', 'b'] };   // the last three have no kit symbol yet
const isStr = (v, where, max) => { if (typeof v !== 'string' || !v.trim()) { bad(where + ': missing text'); return; } if (max && len(v) > max) bad(where + ': ' + len(v) + ' characters, limit ' + max + ': "' + plain(v).slice(0, 50) + '..."'); };
const list = (v, where, lo, hi, max) => { if (!Array.isArray(v)) { bad(where + ': not a list'); return; } if (v.length < lo || v.length > hi) bad(where + ': ' + v.length + ' items, wanted ' + lo + ' to ' + hi); v.forEach((s, i) => isStr(s, where + '[' + i + ']', max)); };

const ids = new Map(), claim = (id, what) => { if (!id) { bad(what + ': empty id'); return; } if (ids.has(id)) bad('duplicate id ' + id + ' (' + ids.get(id) + ' and ' + what + ')'); else ids.set(id, what); };
const global = new Set(C.nets.map(n => n.id)), colourIds = new Set(C.colours.map(c => c.id));
C.nets.forEach(n => { claim(n.id, 'shared wire'); isStr(n.name, 'net ' + n.id + '.name', LIMIT.name); isStr(n.one, 'net ' + n.id + '.one', LIMIT.net); if (n.colour && !colourIds.has(n.colour)) bad('net ' + n.id + ': unknown colour ' + n.colour); });

if (JSON.stringify(Object.keys(C.blocks)) !== JSON.stringify(C.order)) bad('order and blocks disagree');
const WANT = ['pll', 'ref', 'pfd', 'cp', 'lf', 'vco', 'div', 'buf', 'world'];
WANT.forEach(id => { if (!C.blocks[id]) bad('block ' + id + ' missing'); });
Object.keys(C.alias).forEach(a => { if (!C.blocks[C.alias[a]]) bad('alias ' + a + ' points nowhere'); if (C.blocks[a]) bad('alias ' + a + ' shadows a block'); });

out.push('block   system transistor devices(optional) groups wires watch wrong  qa(system+transistor) deeper typical  longest step');
let totalQ = 0, totalDeep = 0, totalDev = 0, totalChars = 0;
for (const id of C.order) {
  const b = C.blocks[id], w = 'block ' + id;
  if (b.id !== id) bad(w + ': id field is ' + b.id);
  claim(id, 'block');
  isStr(b.name, w + '.name', LIMIT.name); isStr(b.short, w + '.short', 16); isStr(b.role, w + '.role', 30);
  isStr(b.one, w + '.one', LIMIT.one); isStr(b.like, w + '.like', LIMIT.like); isStr(b.say, w + '.say', LIMIT.say);
  list(b.system, w + '.system', 3, 5, LIMIT.step); list(b.transistor, w + '.transistor', 3, 6, LIMIT.step);
  list(b.watch, w + '.watch', 2, 5, LIMIT.step); list(b.wrong, w + '.wrong', 3, 5, LIMIT.step);
  if (!b.key) bad(w + '.key missing'); else { isStr(b.key.formula, w + '.key.formula', LIMIT.formula); isStr(b.key.reading, w + '.key.reading', LIMIT.reading); }
  if (!Array.isArray(b.qa) || b.qa.length < 5 || b.qa.length > 8) bad(w + '.qa: ' + (b.qa && b.qa.length) + ' questions, wanted 5 to 8');
  let nSys = 0, nTr = 0;
  (b.qa || []).forEach((x, i) => { isStr(x.q, w + '.qa[' + i + '].q', LIMIT.q); isStr(x.a, w + '.qa[' + i + '].a', LIMIT.a); if (x.level === 'system') nSys++; else if (x.level === 'transistor') nTr++; else bad(w + '.qa[' + i + ']: level must be system or transistor'); });
  if (!nSys || !nTr) bad(w + '.qa: must mix system and transistor questions (' + nSys + ' + ' + nTr + ')');
  (b.deeper || []).forEach((x, i) => { isStr(x.q, w + '.deeper[' + i + '].q', LIMIT.q); isStr(x.a, w + '.deeper[' + i + '].a', LIMIT.deepA); });
  if (!Array.isArray(b.typical) || b.typical.some(t => !Array.isArray(t) || t.length !== 2)) bad(w + '.typical: wanted [label, value] pairs'); else b.typical.forEach((t, i) => { isStr(t[0], w + '.typical[' + i + '][0]', 44); isStr(t[1], w + '.typical[' + i + '][1]', 80); });
  // groups, wires, devices
  const local = new Set(), used = new Set(), groups = new Set();
  (b.groups || []).forEach(g => { claim(g.id, 'group in ' + id); groups.add(g.id); if (g.id.indexOf(id + '.') !== 0) bad('group ' + g.id + ' lacks the block prefix'); isStr(g.name, 'group ' + g.id + '.name', LIMIT.name); isStr(g.one, 'group ' + g.id + '.one', LIMIT.net); });
  (b.nets || []).forEach(n => { claim(n.id, 'wire in ' + id); local.add(n.id); if (n.id.indexOf(id + '.') !== 0) bad('wire ' + n.id + ' lacks the block prefix'); isStr(n.name, 'wire ' + n.id + '.name', LIMIT.name); isStr(n.one, 'wire ' + n.id + '.one', LIMIT.net); if (n.colour && !colourIds.has(n.colour)) bad('wire ' + n.id + ': unknown colour ' + n.colour); });
  if (!Array.isArray(b.devices)) bad(w + '.devices missing');
  if (id !== 'pll' && !(b.devices || []).length) bad(w + ': no devices');
  let nOpt = 0;
  (b.devices || []).forEach(d => {
    const dw = 'device ' + d.id; claim(d.id, 'device in ' + id); totalDev++;
    if (!/^[a-z]+(\.[a-z0-9_]+)+$/.test(d.id) || d.id.indexOf(id + '.') !== 0) bad(dw + ': id must be ' + id + '.something in lower case');
    isStr(d.name, dw + '.name', LIMIT.name); isStr(d.role, dw + '.role', LIMIT.role); isStr(d.bigger, dw + '.bigger', LIMIT.bigger);
    if (d.optional) nOpt++;
    if (d.group && !groups.has(d.group)) bad(dw + ': unknown group ' + d.group);
    const want = KINDS[d.kind]; if (!want) { bad(dw + ': unknown kind ' + d.kind); return; }
    const have = Object.keys(d.pins || {}), need = want;
    if (have.slice().sort().join() !== need.slice().sort().join()) bad(dw + ': pins ' + have.join() + ', a ' + d.kind + ' needs ' + need.join());
    have.forEach(p => { const n = d.pins[p]; if (!global.has(n) && !local.has(n)) bad(dw + ': pin ' + p + ' goes to undeclared wire ' + n); used.add(n); });
    if ((d.kind === 'nmos' || d.kind === 'pmos') && /NMOS|PMOS/.test(d.name) && d.name.indexOf(d.kind.toUpperCase()) < 0) bad(dw + ': name says the other transistor type');
  });
  local.forEach(n => { if (!used.has(n)) bad('wire ' + n + ' is declared but no pin uses it'); });
  const steps = [].concat(b.system, b.transistor, b.watch, b.wrong), longest = Math.max.apply(null, steps.map(len));
  totalQ += b.qa.length; totalDeep += (b.deeper || []).length;
  const chars = JSON.stringify(b).length; totalChars += chars;
  out.push([id.padEnd(7), String(b.system.length).padStart(4), String(b.transistor.length).padStart(8), (String(b.devices.length) + '(' + nOpt + ')').padStart(13), String(b.groups.length).padStart(9), String(b.nets.length).padStart(5),
    String(b.watch.length).padStart(5), String(b.wrong.length).padStart(5), (String(b.qa.length) + ' (' + nSys + '+' + nTr + ')').padStart(12), String((b.deeper || []).length).padStart(14), String(b.typical.length).padStart(6), String(longest).padStart(12)].join(' '));
}
out.push('totals: ' + totalQ + ' interview questions, ' + totalDeep + ' harder follow-ups, ' + totalDev + ' devices, ' + Math.round(totalChars / 1000) + ' k characters of block text');

// ---------- the rest of the page ----------
const levelIds = C.levels.items.map(l => l.id).join();
if (levelIds !== 'system,transistor,physical') bad('levels must be system, transistor, physical');
C.levels.items.forEach(l => { ['name', 'asks', 'text', 'here', 'drawn'].forEach(k => isStr(l[k], 'levels.' + l.id + '.' + k, LIMIT.step)); });
if (!/link view is system level/i.test(plain(C.levels.items[0].here))) bad('levels: must say the link view is system level');
if (!/TIA or a PLL is designed/i.test(plain(C.levels.items[1].here))) bad('levels: must say a TIA or a PLL is designed at transistor level');
list(C.levels.example.steps, 'levels.example.steps', 3, 3, LIMIT.step); ['title', 'intro', 'note', 'say'].forEach(k => isStr(C.levels[k], 'levels.' + k, LIMIT.step));
const SPEC_HEX = { ref: '#7fe3f0', vco: '#f4f1e4', div: '#b9a4ff', up: '#ff8a5c', dn: '#5aa2ff', ctrl: '#ffd27a', bad: '#ffcb1f' };
if (C.colours.length !== 7) bad('colour key: wanted 7 entries');
C.colours.forEach(c => { if (SPEC_HEX[c.id] !== c.hex) bad('colour ' + c.id + ': hex ' + c.hex + ' is not the SPEC value'); isStr(c.name, 'colour ' + c.id + '.name', LIMIT.name); isStr(c.means, 'colour ' + c.id + '.means', LIMIT.means); });
const partIds = new Set(); C.parts.forEach(p => { if (partIds.has(p.id) || C.blocks[p.id]) bad('part id clash ' + p.id); partIds.add(p.id); isStr(p.name, 'part ' + p.id + '.name', LIMIT.name); isStr(p.text, 'part ' + p.id + '.text', LIMIT.part); if (p.colour && !colourIds.has(p.colour)) bad('part ' + p.id + ': unknown colour'); });
C.tour.stops.forEach((s, i) => { if (!C.blocks[s.at] && !partIds.has(s.at)) bad('tour stop ' + i + ': unknown place ' + s.at); if (!colourIds.has(s.colour)) bad('tour stop ' + i + ': unknown colour'); isStr(s.text, 'tour stop ' + i, LIMIT.tour); if ((plain(s.text).match(/[.!?](\s|$)/g) || []).length !== 1) bad('tour stop ' + i + ' must be exactly one sentence'); });
['ref', 'pfd', 'cp', 'lf', 'vco', 'div', 'buf'].forEach(b => { if (!C.tour.stops.some(s => s.at === b)) bad('tour never stops at ' + b); });
const ctlIds = new Set(); C.controls.forEach(c => { if (ctlIds.has(c.id)) bad('duplicate control ' + c.id); ctlIds.add(c.id); isStr(c.label, 'control ' + c.id + '.label', 34); isStr(c.hint, 'control ' + c.id + '.hint', LIMIT.hint); isStr(c.see, 'control ' + c.id + '.see', LIMIT.see); isStr(c.why, 'control ' + c.id + '.why', LIMIT.why); });
['restart', 'kick', 'n', 'speed', 'damping', 'break', 'mismatch', 'leak'].forEach(k => { if (!ctlIds.has(k)) bad('control ' + k + ' missing (SPEC section 6)'); });
const glo = new Set(); C.glossary.forEach(g => { if (glo.has(g.id)) bad('duplicate glossary id ' + g.id); glo.add(g.id); isStr(g.term, 'glossary ' + g.id + '.term', 30); isStr(g.means, 'glossary ' + g.id + '.means', LIMIT.means); });
C.traces.forEach(t => isStr(t.one, 'trace ' + t.id, LIMIT.hint)); C.scope.rows.forEach(t => isStr(t.one, 'scope ' + t.id, LIMIT.hint)); list(C.scope.read, 'scope.read', 3, 3, LIMIT.hint);
['title', 'lead', 'model', 'real', 'typical'].forEach(k => isStr(C.meta[k], 'meta.' + k, 160));
if (!/100 MHz × 160 = 16 GHz/.test(C.meta.real)) bad('meta.real must give 100 MHz × 160 = 16 GHz');
if (!/behavioural model/.test(C.meta.model) || !/slowed down/.test(C.meta.model)) bad('meta.model must say behavioural model, slowed down');
['pll', 'filter', 'divider', 'buffer', 'crystal', 'supply'].forEach(k => { if (!C.block(k)) bad('C.block(' + k + ') failed'); });
if (!C.find('cp.m_up_src') || C.find('cp.m_up_src').block !== 'cp' || !C.find('ctrl') || C.find('nope') !== null) bad('C.find is broken');

// ---------- 5. text rules, over every string in the file ----------
const strings = []; (function walk(v, path) { if (typeof v === 'string') strings.push([path, v]); else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + i + ']')); else if (v && typeof v === 'object') Object.keys(v).forEach(k => walk(v[k], path ? path + '.' + k : k)); })(JSON.parse(JSON.stringify(C)), '');
const COMPANY = /\b(intel|tsmc|samsung|nvidia|amd|broadcom|micron|qualcomm|apple|google|marvell|cadence|synopsys|mediatek|globalfoundries|texas instruments|analog devices|infineon|nxp|ibm|cisco|huawei|meta|amazon|microsoft|keysight|xilinx|altera|razavi)\b/i;
const READER = /\byour (project|projects|work|employer|company|team|thesis|resume|own (work|project|design|chip)|job|internship|experience)\b|\byou (built|designed|worked|used to|did)\b/i;
let dashHits = 0, tagHits = 0;
for (const [p, s] of strings) {
  if (/[\u2012\u2013\u2014\u2015]/.test(s)) { dashHits++; bad(p + ': em or en dash: "' + s.slice(0, 60) + '"'); }
  if (/ - |--| -$|^- /.test(s)) { dashHits++; bad(p + ': hyphen used as punctuation: "' + s.slice(0, 60) + '"'); }
  if (/\u2212/.test(s) && /[A-Za-z,.]\s\u2212\s[A-Za-z]{2,}/.test(plain(s)) && !/arctan|log|\)|\d/.test(plain(s))) { dashHits++; bad(p + ': minus sign used as punctuation'); }
  const tags = s.match(/<[^>]*>/g) || []; const stack = [];
  for (const t of tags) { const m = /^<(\/?)(b|sub|sup)>$/.exec(t); if (!m) { tagHits++; bad(p + ': tag not allowed ' + t); continue; } if (!m[1]) stack.push(m[2]); else if (stack.pop() !== m[2]) { tagHits++; bad(p + ': tags do not nest properly'); } }
  if (stack.length) { tagHits++; bad(p + ': unclosed <' + stack.join('>, <') + '>'); }
  if (/[<>]/.test(s.replace(/<\/?(b|sub|sup)>/g, ''))) bad(p + ': stray < or >');
  if (/&(?!nbsp;)/.test(s)) bad(p + ': entity other than &nbsp;');
  if (/"/.test(s)) bad(p + ': double quote inside text');
  if (/[\u{1F000}-\u{1FFFF}\u2600-\u27BF\uFE0F]/u.test(s)) bad(p + ': emoji');
  if (COMPANY.test(plain(s))) bad(p + ': company or author name: "' + plain(s).match(COMPANY)[0] + '"');
  if (READER.test(plain(s))) bad(p + ': talks about the reader: "' + plain(s).match(READER)[0] + '"');
  if (/\s{2,}/.test(s) || /\s$|^\s/.test(s)) bad(p + ': stray spaces');
  if (/\b(NaN|undefined|TODO|TBD|xxx)\b/.test(s)) bad(p + ': placeholder text');
  if (/(^|[.!?] )[a-z]/.test(plain(s)) && !/^(f|t|g|v|s|rms|ppm|dBc)\b|^[a-z]<|[.!?] (f|t|g|v)<|[.!?] f = /.test(s) && !/\.(id|at|colour|kind|group|pins\.[a-z]+|hex|file|level|shade|role|also)$|^(order|alias|ui\.)|options\[\d\]\.id$|typical\[\d\]\[1\]$/.test(p)) warn.push(p + ': sentence starts in lower case: "' + plain(s).slice(0, 40) + '"');
}
// Names are sentence case: flag Two Capitalised Words in a row unless the second is a known symbol.
const SYMBOL = /^(PMOS|NMOS|VDD|UP|DN|NAND|AND|CML|PLL|VCO|PFD|REF|DIV|CDR|LDO|A|B|C|D|N|Q|R|C1|C2|I|II)\b/;
for (const [p, s] of strings) if (/\.name$|\.label$|\.term$|sections\./.test(p)) { const w = plain(s).split(/[\s(,]+/); for (let i = 1; i < w.length; i++) if (/^[A-Z][a-z]/.test(w[i]) && !SYMBOL.test(w[i])) warn.push(p + ': not sentence case? "' + plain(s) + '"'); }

// ---------- 6. arithmetic behind the quoted numbers ----------
const all = strings.map(x => plain(x[1])).join('\n');
const says = (re, what, value) => { const ok = re.test(all); out.push((ok ? '  ok   ' : '  FAIL ') + what + ' = ' + value + (ok ? '' : '   <- text does not say this')); if (!ok) bad('arithmetic: ' + what + ' = ' + value + ' but the text does not match ' + re); };
const PI = Math.PI, dB = x => 20 * Math.log10(x), deg = r => r * 180 / PI, r1 = x => Math.round(x * 10) / 10;
out.push('arithmetic (recomputed here, then looked for in the text):');
{ // loop example: 100 uA, 500 MHz/V, N = 160, 1 MHz bandwidth, zero at fc/4, pole at 4 fc
  const Icp = 100e-6, Kv = 500e6, N = 160, fc = 1e6, wc = 2 * PI * fc, R = wc * N / (Icp * Kv), C1 = 4 / (R * wc), C2 = C1 / 15;
  says(/R about 20 kΩ, C1 about 32 pF, C2 about 2 pF/, 'filter for a 1 MHz loop: R, C1, C2', Math.round(R / 1e3) + ' kΩ, ' + Math.round(C1 * 1e12) + ' pF, ' + r1(C2 * 1e12) + ' pF');
  says(/100 µA, 20 kΩ, 500 MHz\/V and N = 160 give about 1 MHz/, 'fc = Icp·R·Kvco/(2π·N)', r1(Icp * 20e3 * Kv / (2 * PI * N) / 1e6) + ' MHz');
  says(/arctan\(4\) − arctan\(1\/4\), about 62°/, 'phase margin, zero at fc/4 and pole at 4·fc', r1(deg(Math.atan(4) - Math.atan(0.25))) + '°');
  const pm = k => deg(Math.atan(k / (2 * Math.sqrt(1 + k))));
  says(/of 10 gives 56°, 15 gives 62°, 20 gives 65°/, 'best phase margin for C1/C2 = 10, 15, 20', [10, 15, 20].map(k => r1(pm(k)) + '°').join(', '));
  says(/pole at 10 times the bandwidth costs about 6°/, 'phase lost to a pole at 10·fc', r1(deg(Math.atan(0.1))) + '°');
  const wn = Math.sqrt(Icp * Kv / (N * C1)), zeta = R * C1 * wn / 2;   // Kv in Hz/V, so the 2π cancels
  says(/with ζ = 1 and a 1 MHz crossover, four time constants are about 1.3 µs, which is 130 cycles/, 'ζ and 4/(ζ·ωn)', r1(zeta) + ' and ' + r1(4 / (zeta * wn) * 1e6) + ' µs = ' + Math.round(4 / (zeta * wn) * 100e6) + ' cycles');
  says(/20 kΩ resistor gives about 18 nV\/√Hz/, 'thermal noise of 20 kΩ at 300 K', r1(Math.sqrt(4 * 1.380649e-23 * 300 * 20e3) * 1e9) + ' nV/√Hz');
  says(/100 µV of ripple, 500 MHz\/V and 100 MHz give −72 dBc/, 'spur = 20·log10(Kvco·Vm/(2·fref))', r1(dB(Kv * 100e-6 / (2 * 100e6))) + ' dBc');
  says(/1 nA against 100 µA at 100 MHz is 0.1 ps/, 'leakage offset = Tref·Ileak/Icp', r1(10e-9 * 1e-9 / Icp * 1e12) + ' ps');
}
says(/N = 160 that is 44 dB/, '20·log10(160)', r1(dB(160)) + ' dB');
says(/44 dB for N = 160/, '20·log10(160) again', r1(dB(160)) + ' dB');
says(/100 fs at 16 GHz is 0.01 rad, about 0.6°/, '2π·f0·σ for 100 fs at 16 GHz', (2 * PI * 16e9 * 100e-15).toFixed(3) + ' rad = ' + r1(360 * 16e9 * 100e-15) + '°');
says(/200 pH with 0.5 pF rings at 16 GHz/, 'f = 1/(2π√(LC)) for 200 pH and 0.5 pF', r1(1 / (2 * PI * Math.sqrt(200e-12 * 0.5e-12)) / 1e9) + ' GHz');
says(/120 Ω per side needs more than 8.3 mS/, 'gm = 1/Rp for 120 Ω', r1(1e3 / 120) + ' mS');
says(/4 mA and 120 Ω give about 0.6 V/, 'swing = (4/π)·I·Rp', (4 / PI * 4e-3 * 120).toFixed(2) + ' V');
says(/10% change in total C moves the frequency by about 5%/, 'frequency change for 10% more C', r1((1 - 1 / Math.sqrt(1.1)) * 100) + '%');
says(/gain of at least 2 per stage/, 'gain per stage of a 3-stage ring at 60° lag', r1(Math.sqrt(1 + Math.pow(Math.tan(PI / 3), 2))));
says(/30 Ω, 40 MHz and 16 pF each need about 0.5 mS/, 'Pierce gm = ESR·ω²·C1·C2', (30 * Math.pow(2 * PI * 40e6, 2) * 16e-12 * 16e-12 * 1e3).toFixed(2) + ' mS');
says(/1.66 MHz for 1 mm of quartz, so 40 MHz needs a slice about 42 µm/, 'quartz thickness for 40 MHz', Math.round(1660 / 40) + ' µm');
says(/20 ppm of 16 GHz is 320 kHz/, '20 ppm of 16 GHz', 16e9 * 20e-6 / 1e3 + ' kHz');
says(/100 ps reset limits it to about 5 GHz/, '1/(2·t_reset) for 100 ps', 1 / (2 * 100e-12) / 1e9 + ' GHz');
says(/nine NAND gates, about 44 transistors/, 'six NAND2, two NAND3, one NAND4', 6 * 4 + 2 * 6 + 8 + ' transistors');
says(/10 mA switching in 100 ps through 1 nH gives 0.1 V/, 'V = L·dI/dt', r1(1e-9 * 10e-3 / 100e-12) + ' V');
says(/1 mV of noise on an edge moving at 1 V per ns shifts it by 1 ps/, 'noise ÷ slew rate', 1e-3 / 1e9 * 1e12 + ' ps');
says(/one bit lasts 31 ps, so a typical budget is about 1% of a bit: roughly 0.3 ps/, 'bit time at 32 Gb/s and 1% of it', r1(1e12 / 32e9) + ' ps and ' + (1e12 / 32e9 / 100).toFixed(2) + ' ps');
says(/62\.5 ps/, 'clock period at 16 GHz', 1e12 / 16e9 + ' ps');
says(/50 ps chain with 1% supply noise gives about 0.5 to 1 ps/, 'k·td·ΔV/V for k = 1 to 2', 50 * 0.01 * 1 + ' to ' + 50 * 0.01 * 2 + ' ps');
says(/−60 dBc is one millionth of its power/, '10^(−60/10)', Math.pow(10, -6));
says(/three stages divide by 8/, '2³', 8);
says(/N = P × M \+ S/, '(P+1)·S + P·(M−S)', 'P·M + S');

// ---------- report ----------
console.log(out.join('\n'));
console.log('strings checked: ' + strings.length + '   unique ids: ' + ids.size + '   dash hits: ' + dashHits + '   tag problems: ' + tagHits);
console.log('WARNINGS ' + warn.length + (warn.length ? '\n  ' + warn.join('\n  ') : ''));
console.log('FAILURES ' + fail.length + (fail.length ? '\n  ' + fail.join('\n  ') : ''));
process.exit(fail.length ? 1 : 0);
