/* Simplified link model. Time is in bits. Every signal is a pure function of (time, settings), so a slider acts at once. */
const Link = (() => {
  const SPB = 24, TAU0 = 1.8, SIG0 = 0.07;
  const hash = (n, k) => { let h = Math.imul(n | 0, 374761393) ^ Math.imul(k + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const gauss = (n, k) => Math.sqrt(-2 * Math.log(hash(n, k) + 1e-9)) * Math.cos(6.2831853 * hash(n, k + 7));
  const bit = n => hash(n, 3) > 0.5 ? 1 : 0;
  const DEF = { jitter: 0.02, heat: 0, light: 1, res: 1, eq: 0.57, offset: 0, push: 0 };
  // Ring: a notch. A 0 leaves the laser on resonance (dark). A 1 moves the resonance away (bright). Heat moves both.
  const ringT = (drive, heat) => 1 - 0.95 / (1 + (heat + 2.5 * drive) ** 2);
  const A0 = (ringT(1, 0) - ringT(0, 0)) / 2;
  const sg = u => 0.5 + 0.5 * Math.tanh(u);
  const edge = (n, p) => n + p.jitter * gauss(n, 11);
  function drive(t, p) {
    const n = Math.floor(t), a = bit(n - 1), b = bit(n), c = bit(n + 1);
    return a + (b - a) * sg((t - edge(n, p)) / 0.05) + (c - b) * sg((t - edge(n + 1, p)) / 0.05);
  }
  const power = (t, p) => ringT(drive(t, p), p.heat);
  const tau = p => TAU0 * Math.sqrt(p.res);          // bigger resistor, slower
  const sigma = p => SIG0 * p.res ** -0.75;           // bigger resistor, less noise next to the signal
  function run(n0, n1, p) {
    const s0 = (n0 - 9) * SPB, N = (n1 - n0 + 9) * SPB + 1, a = Math.exp(-1 / SPB / tau(p));
    const mid = (ringT(0, p.heat) + ringT(1, p.heat)) / 2, ns = sigma(p) * Math.sqrt((1 + a) / (1 - a));
    const v = new Float32Array(N), y = new Float32Array(N);
    let sig = 0, noi = 0;
    for (let i = 0; i < N; i++) {
      const k = s0 + i, x = p.light * (power(k / SPB, p) - mid) / A0;
      sig = a * sig + (1 - a) * x; noi = a * noi + (1 - a) * ns * gauss(k, 23);
      v[i] = sig + noi;
      y[i] = i >= SPB ? (v[i] - p.eq * v[i - SPB]) / (1 - p.eq) : 0;
    }
    const at = arr => t => { const u = Math.max(0, Math.min(N - 1.001, t * SPB - s0)), i = u | 0; return arr[i] + (arr[i + 1] - arr[i]) * (u - i); };
    return { v: at(v), y: at(y) };
  }
  // Timing loop: look at the edge half a bit before each decision and step earlier or later.
  function test(p, bits = 2000) {
    const s = run(0, bits + 2, p), d = u => s.y(u) > p.offset ? 1 : 0;
    let ph = 0.6, sum = 0, m = 0, prev = 0;
    for (let n = 1; n < bits; n++) {
      const cur = d(n + ph);
      if (cur !== prev) ph += d(n + ph - 0.5) === cur ? -0.006 : 0.006;
      ph = Math.max(0.35, Math.min(1.25, ph)); prev = cur;
      if (n > bits / 2) { sum += ph; m++; }
    }
    const lock = sum / m; let wrong = 0;
    for (let n = 1; n <= bits; n++) if (d(n + lock + p.push) !== bit(n)) wrong++;
    return { lock, wrong, bits };
  }
  return { SPB, DEF, bit, drive, power, run, test, tau, sigma, ringT, edge };
})();
if (typeof module !== 'undefined') module.exports = Link;
