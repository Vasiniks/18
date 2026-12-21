// Foley, by physical modelling: a tiny impact (or several) rings a set of resonances measured in Hz and milliseconds.
// Pure functions of the sample rate, so they can be tested outside the browser.
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647
// hits: [ms, strength, contact width ms, grit 0..1]   modes: [Hz, decay ms, level]
export function strike(fs, ms, hits, modes, { seed = 1, spread = 0.03, drop = null, level = 1 } = {}) {
  const n = Math.round((fs * ms) / 1000), x = new Float32Array(n), y = new Float32Array(n), r = rng(seed * 7919 + 13)
  for (let k = 0; k < 4; k++) r()
  for (const [at, g, w, grit = 0.4] of hits) {
    const a = Math.round((at * fs) / 1000), W = Math.max(2, Math.round((w * fs) / 1000)), tail = Math.round(fs * 0.0022)
    for (let i = 0; i < W && a + i < n; i++) x[a + i] += g * 0.5 * (1 - Math.cos((2 * Math.PI * i) / W)) * (1 + grit * (r() * 2 - 1))
    for (let i = 0; i < tail && a + i < n; i++) x[a + i] += g * grit * 0.35 * (r() * 2 - 1) * Math.exp((-5 * i) / tail)
  }
  for (const [f0, d, g] of modes) {
    const f = Math.min(f0 * (1 + (r() * 2 - 1) * spread), fs * 0.45), R = Math.exp(-1000 / (d * (0.85 + r() * 0.3) * fs)), w = (2 * Math.PI * f) / fs, c1 = 2 * R * Math.cos(w), c2 = R * R, b = g * Math.sin(w)
    let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const v = b * x[i] + c1 * y1 - c2 * y2; y2 = y1; y1 = v; y[i] += v }
  }
  if (drop) { const [f0, f1, d, g] = drop; let ph = 0, pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) { const t = (i / fs) * 1000; ph += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / (d * 0.4)))) / fs; y[i] += Math.sin(ph) * g * pk * Math.exp(-t / d) * Math.min(1, t / 0.8) } }
  { const k = Math.exp((-2 * Math.PI * 70) / fs); let px = 0, py = 0; for (let i = 0; i < n; i++) { const v = y[i]; py = k * (py + v - px); px = v; y[i] = py } } // no rumble, no offset
  let p = 1e-9; for (const v of y) p = Math.max(p, Math.abs(v)); const fade = Math.round(fs * 0.004)
  for (let i = 0; i < n; i++) y[i] *= (level / p) * Math.min(1, (n - i) / fade)
  return y
}
const PLASTIC = [[640, 9, 0.3], [1120, 9, 0.5], [1830, 8, 0.85], [2710, 7, 1.15], [3900, 6, 1.35], [5450, 5, 1.4], [7700, 3.6, 1.2], [10400, 2.4, 0.9]]
const SHELL = [[830, 24, 0.9], [1510, 19, 1], [2480, 14, 0.8], [3720, 10, 0.55], [5900, 6, 0.35], [8600, 4, 0.2]]
const SMALL = [[1650, 8, 0.45], [2580, 7, 0.8], [4120, 6, 1.25], [6300, 5, 1.4], [9100, 3.4, 1.1]]
const STEEL = [[3150, 22, 0.35], [4870, 34, 0.9], [7230, 28, 1.2], [9850, 20, 1.1], [12900, 13, 0.8]]
const scale = (m, k, d = 1) => m.map(([f, t, g]) => [f * k, t * d, g])
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1, rng(i * 977 + 31)))
export const RECIPES = {
  // a layer landing: two faces meet, magnets pull the rest of the way in, the hollow cube answers
  clack: (fs) => many(6, (s, r) => strike(fs, 130, [[0, 0.5 + r() * 0.2, 0.16], [6 + r() * 4, 1, 0.1, 0.5], [13 + r() * 5, 0.28, 0.16]], PLASTIC, { seed: s, spread: 0.05, drop: [205, 96, 26, 0.24] })),
  // one notch of a dial: the tooth climbs, then drops into the next valley
  detent: (fs) => many(5, (s, r) => strike(fs, 70, [[0, 0.16, 0.5, 0.9], [5 + r(), 0.1, 0.4, 0.9], [11 + r() * 1.5, 1, 0.08, 0.35], [15.5 + r(), 0.4, 0.1]], SMALL, { seed: s + 20, spread: 0.02, drop: [420, 260, 9, 0.16] })),
  stop: (fs) => many(2, (s) => strike(fs, 110, [[0, 1, 0.35], [7, 0.4, 0.3]], scale(PLASTIC, 0.72), { seed: s + 30, drop: [170, 90, 26, 0.6] })),
  // a cap unclipping: three creaks closing up, then the cavity opens
  pop: (fs) => many(3, (s, r) => strike(fs, 170, [[0, 0.14, 0.4, 1], [17 + r() * 4, 0.2, 0.4, 1], [28 + r() * 3, 0.3, 0.35, 1], [36, 1, 0.22]], SHELL, { seed: s + 40, spread: 0.04, drop: [330, 610, 26, 0.35] })),
  shell: (fs) => many(3, (s) => strike(fs, 160, [[0, 1, 0.3], [9, 0.3, 0.3]], SHELL, { seed: s + 50, spread: 0.05 })),
  tock: (fs) => many(4, (s) => strike(fs, 90, [[0, 1, 0.13], [5, 0.25, 0.13]], scale(SMALL, 0.8, 1.2), { seed: s + 60, spread: 0.05, drop: [520, 380, 12, 0.3] })),
  // nickel-plated magnet let go, and magnet slapping home
  tink: (fs) => many(5, (s) => strike(fs, 190, [[0, 1, 0.05, 0.2]], STEEL, { seed: s + 70, spread: 0.04 })),
  clink: (fs) => many(4, (s, r) => strike(fs, 170, [[0, 0.7, 0.06, 0.2], [2.6 + r(), 1, 0.07], [4.9 + r(), 0.45, 0.07], [6.4 + r(), 0.2, 0.07]], [...scale(STEEL, 0.92, 0.6), ...scale(SMALL, 0.9)], { seed: s + 80, drop: [260, 150, 14, 0.22] })),
  // a fine thread running out, each turn a little faster
  screw: (fs) => many(2, (s, r) => { const h = []; let t = 0; for (let i = 0; i < 15; i++) { h.push([t, 0.35 + 0.5 * r() * (0.4 + i / 15), 0.12, 0.8]); t += 34 - i * 1.5 + r() * 4 } return strike(fs, 480, h, [...scale(STEEL, 0.62, 0.35), ...scale(SMALL, 1.1, 0.7)], { seed: s + 90 }) }),
  // plastic sliding on lubricated plastic: thousands of tiny contacts
  slide: (fs) => many(3, (s, r) => { const h = []; for (let t = 0; t < 520; t += 0.25 + r() * 1.3) h.push([t, 0.15 + r() ** 3, 0.09, 1]); return strike(fs, 560, h, [...scale(PLASTIC, 1.05, 0.07), ...scale(PLASTIC, 0.83, 0.06)], { seed: s + 100, spread: 0.12 }) }),
  // a wooden-bar note at 330 Hz; playback rate sets the pitch
  bar: (fs) => many(2, (s) => strike(fs, 1500, [[0, 1, 0.9, 0.12]], [[330, 420, 1], [330 * 3.93, 110, 0.32], [330 * 9.2, 34, 0.14], [330 * 2, 210, 0.05]], { seed: s + 110, spread: 0.0006 })),
}
export function room(fs, seconds, { early = 9, damp = 3.2, seed = 5, gap = 0.021 } = {}) {
  const n = Math.round(fs * seconds), out = [new Float32Array(n), new Float32Array(n)], r = rng(seed)
  out.forEach((d) => { let lp = 0; for (let i = 0; i < n; i++) { const x = i / n, k = 0.35 + 0.6 * x; lp += (r() * 2 - 1 - lp) * (1 - k * 0.85); d[i] = lp * (1 - x) ** damp * Math.min(1, i / (fs * 0.006)) * 0.5 } for (let e = 0; e < early; e++) { const at = Math.round(fs * (0.002 + gap * r())); d[at] += (r() > 0.5 ? 1 : -1) * 0.75 * (1 - e / early) } })
  return out
}
