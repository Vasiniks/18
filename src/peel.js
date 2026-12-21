// A cured coat is never perfectly flat. This is its surface: two octaves of tiling Perlin noise, stored as a slope (r, g) and a height (b).
import { DataTexture, RGBAFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three'
export const TILE = 24 // mm
export function perlin(cells, seed) { // classic gradient noise that wraps after `cells`; returns value and both slopes
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, g = Array.from({ length: cells * cells }, () => { const a = r() * 6.2832; return [Math.cos(a), Math.sin(a)] })
  const at = (i, j) => g[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)], f = (t) => t * t * t * (t * (t * 6 - 15) + 10), d = (t) => 30 * t * t * (t * (t - 2) + 1)
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1)
    const a = A[0] * u + A[1] * v, b = B[0] * (u - 1) + B[1] * v, c = C[0] * u + C[1] * (v - 1), e = D[0] * (u - 1) + D[1] * (v - 1), p = f(u), q = f(v), k = a - b - c + e
    return [a + p * (b - a) + q * (c - a) + p * q * k, A[0] + p * (B[0] - A[0]) + q * (C[0] - A[0]) + p * q * (A[0] - B[0] - C[0] + D[0]) + d(u) * (b - a + q * k), A[1] + p * (B[1] - A[1]) + q * (C[1] - A[1]) + p * q * (A[1] - B[1] - C[1] + D[1]) + d(v) * (c - a + p * k)]
  }
}
export function peel(n = 256) {
  const wide = perlin(7, 11), fine = perlin(17, 5), d = new Uint8Array(n * n * 4), q = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = wide((x / n) * 7, (y / n) * 7), b = fine((x / n) * 17, (y / n) * 17), o = (y * n + x) * 4; d[o] = q((a[1] + b[1] * 0.42) * 0.4); d[o + 1] = q((a[2] + b[2] * 0.42) * 0.4); d[o + 2] = q(a[0] + b[0] * 0.4); d[o + 3] = 255 }
  const t = new DataTexture(d, n, n, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t
}
