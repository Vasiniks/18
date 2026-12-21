// The camera, as a shot list. Each page is a row of keys: [progress, changes from the resting shot].
// The camera flows through every key without stopping. f* is the focus point in millimetres.
const REST = { yaw: -0.66, pitch: 0.46, roll: 0, z: 1.12, fx: 0, fy: 0, fz: 0, ox: 0, oy: 0, dof: 0, ex: 0, ax: 0, slab: 0, feat: 0, part: 0, xr: 0, strip: 0, coat: 1, glow: 0 }
export const SHOTS = {
  hero: [[0, { yaw: -0.72 }], [0.45, { z: 1.55, yaw: -0.3, pitch: 0.34, roll: -0.05, ox: 0.03 }], [1, { z: 2.5, yaw: 0.16, pitch: 0.2, roll: 0.05, fz: 27, ox: 0.05, dof: 0.25 }]],
  turns: [[0, { z: 0.72, oy: 0.09, yaw: -1.05, pitch: 0.3 }], [0.5, { z: 0.78, oy: 0.09, yaw: -0.42, pitch: 0.52 }], [1, { z: 0.72, oy: 0.09, yaw: 0.42, pitch: 0.36 }]],
  coat: [
    [0, { z: 1.5, yaw: -0.1, pitch: 0.6, coat: 0 }],
    [0.17, { z: 3.6, fx: 20, fy: 24, fz: 22, yaw: -1.25, pitch: 0.42, roll: 0.16, dof: 0.6, coat: 0.2, glow: 1, ox: 0.1 }],
    [0.34, { z: 3.9, fx: 8, fy: 24, fz: 26, yaw: -0.62, pitch: 0.7, roll: -0.06, dof: 0.6, coat: 0.4, glow: 1, ox: 0.1 }],
    [0.5, { z: 3.3, fx: -12, fy: 10, fz: 27, yaw: -0.05, pitch: 0.24, roll: -0.16, dof: 0.5, coat: 0.6, glow: 1, ox: 0.1 }],
    [0.66, { z: 2.6, fx: -20, fy: -6, fz: 20, yaw: 0.62, pitch: 0.12, roll: 0.04, dof: 0.35, coat: 0.85, glow: 1, ox: 0.1 }],
    [0.84, { z: 1.45, yaw: -0.3, pitch: 0.5, glow: 0.2, ox: 0.07 }], [1, { z: 1.25, yaw: -0.95, pitch: 0.36, ox: 0.05 }],
  ],
  inside: [
    [0, { z: 1.2, yaw: -0.95, ox: 0.05 }],
    [0.09, { z: 1.62, yaw: -0.5, pitch: 0.26, xr: 1, ox: 0.08 }], [0.18, { z: 2.3, yaw: 0.3, pitch: 0.1, roll: 0.06, xr: 1, ox: 0.08 }],
    [0.26, { z: 1.12, yaw: 0.42, pitch: 0.16, roll: -0.08, slab: 1, ox: 0.05 }],
    [0.36, { z: 1.6, yaw: -0.3, pitch: 0.5, ex: 1, ax: 0.55, ox: 0.02 }], [0.49, { z: 1.78, yaw: -0.86, pitch: 0.24, ex: 1, ax: 1 }],
    [0.6, { z: 3.9, fz: 46, yaw: -1.35, pitch: 0.12, roll: 0.05, ex: 1, ax: 1, part: 1, dof: 0.55, ox: 0.13 }], [0.69, { z: 3.7, fz: 40, yaw: -0.72, pitch: 0.4, roll: -0.05, ex: 1, ax: 1, part: 1, dof: 0.55, ox: 0.13 }],
    [0.78, { z: 4.6, fx: 47, fy: 47, fz: 47, yaw: -0.2, pitch: 0.36, roll: -0.1, ex: 1, ax: 0.3, feat: 1, dof: 0.65, ox: 0.13 }], [0.86, { z: 5.2, fx: 46, fy: 46, fz: 46, yaw: -0.95, pitch: 0.14, roll: 0.08, ex: 1, ax: 0.2, feat: 1, dof: 0.65, ox: 0.13 }],
    [0.97, { z: 1.12, yaw: -0.5 }], [1, { z: 1.12, yaw: -0.4 }],
  ],
  magnets: [
    [0, { z: 1.12, yaw: -0.4, ox: 0.08 }], [0.15, { z: 1.4, yaw: -0.9, pitch: 0.24, strip: 1, ex: 0.55, ox: 0.12 }], [0.32, { z: 1.8, yaw: 0.2, pitch: 0.42, roll: 0.05, strip: 1, ex: 0.55, ox: 0.12 }],
    [0.46, { z: 5.4, yaw: 0.95, pitch: 0.22, roll: -0.12, strip: 1, ex: 0.7, dof: 0.45, ox: 0.12 }], [0.6, { z: 2.7, yaw: 0.3, pitch: 0.62, strip: 1, ex: 0.42, dof: 0.25, ox: 0.12 }],
    [0.75, { z: 3.6, fz: 34, yaw: -1.25, pitch: 0.16, roll: 0.08, strip: 1, ex: 0.6, ax: 0.75, dof: 0.55, ox: 0.12 }], [0.86, { z: 2.4, fz: 18, yaw: -0.7, pitch: 0.42, strip: 1, ex: 0.6, ax: 0.6, dof: 0.25, ox: 0.1 }],
    [1, { z: 1.12, yaw: -0.95, ox: 0.05 }],
  ],
  feel: [[0, { z: 1.0, ox: -0.02, oy: 0.02, yaw: -1.0, pitch: 0.34 }], [0.5, { z: 1.16, ox: -0.03, oy: 0.02, yaw: -0.6, pitch: 0.5 }], [1, { z: 1.04, ox: -0.02, oy: 0.02, yaw: -0.24, pitch: 0.38 }]],
  last: [[0, { z: 1.0, ox: 0.06, yaw: 0.3, pitch: 0.62 }], [0.5, { z: 1.62, ox: 0.07, yaw: -0.5, pitch: 0.4 }], [1, { z: 1.7, ox: 0.07, yaw: -0.62, pitch: 0.38 }]],
  speed: [[0, { z: 0.94, ox: 0.05, oy: -0.1, pitch: 0.3 }], [0.5, { z: 1.12, ox: 0.05, oy: -0.1, pitch: 0.55, roll: 0.06 }], [1, { z: 1.02, ox: 0.05, oy: -0.1, yaw: -0.3, pitch: 0.34, roll: -0.04 }]],
  yours: [[0, { z: 1.24, ox: 0.03 }], [1, { z: 1.24, ox: 0.03 }]],
}
const PHONE = { hero: { z: 1.0 }, turns: { oy: 0.2, k: 1.12 }, feel: { oy: 0.25, k: 0.66 }, speed: { oy: 0.02, k: 0.95 }, yours: { oy: 0.17, k: 0.82 }, last: { oy: 0.1, k: 0.86 }, coat: { oy: 0.12, k: 0.86 }, inside: { oy: 0.13, k: 0.86 }, magnets: { oy: 0.17, k: 0.78 } }
const NAMES = Object.keys(REST), CAM = new Set(['yaw', 'pitch', 'roll', 'z', 'fx', 'fy', 'fz', 'ox', 'oy', 'dof']), smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10)
const val = (key, n) => { const v = key[1][n] ?? REST[n]; return n === 'z' ? Math.log(v) : v }
// monotone cubic: the camera never stops at a key and never overshoots one
function slope(row, k, n) {
  if (k === 0 || k === row.length - 1) return 0
  const h0 = row[k][0] - row[k - 1][0], h1 = row[k + 1][0] - row[k][0], d0 = (val(row[k], n) - val(row[k - 1], n)) / h0, d1 = (val(row[k + 1], n) - val(row[k], n)) / h1
  return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1)
}
export function shotAt(page, p, narrow, out = {}) {
  const row = SHOTS[page]; let i = 0; while (i < row.length - 2 && p > row[i + 1][0]) i++
  const a = row[i], b = row[i + 1], h = b[0] - a[0], x = Math.min(1, Math.max(0, (p - a[0]) / h)), t = smooth(x), x2 = x * x, x3 = x2 * x
  for (const n of NAMES) {
    const u = val(a, n), v = val(b, n)
    out[n] = CAM.has(n) ? (2 * x3 - 3 * x2 + 1) * u + (x3 - 2 * x2 + x) * h * slope(row, i, n) + (3 * x2 - 2 * x3) * v + (x3 - x2) * h * slope(row, i + 1, n) : u + (v - u) * t
    if (n === 'z') out.z = Math.exp(out.z)
  }
  if (narrow) { const q = PHONE[page] || {}; out.ox = 0; out.oy = q.oy ?? out.oy + 0.08; out.z *= q.k ?? 1 }
  return out
}
export function blend(a, b, t, out = {}) { for (const n of NAMES) out[n] = n === 'z' ? a.z * (b.z / a.z) ** t : a[n] + (b[n] - a[n]) * t; return out }
