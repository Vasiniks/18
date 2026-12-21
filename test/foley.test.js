import test from 'node:test'
import assert from 'node:assert/strict'
import { RECIPES, room } from '../src/foley.js'
const fs = 48000
test('every sound is finite, peaks at full scale, starts fast and ends silent', () => {
  for (const [name, make] of Object.entries(RECIPES)) for (const d of make(fs)) {
    let p = 0; for (const v of d) { assert.ok(Number.isFinite(v), name); p = Math.max(p, Math.abs(v)) }
    assert.ok(Math.abs(p - 1) < 1e-3, `${name} peak ${p}`); assert.ok(Math.abs(d.at(-1)) < 0.01, `${name} ends with a click`)
    assert.ok(Math.abs(d.reduce((a, b) => a + b, 0) / d.length) < 0.01, `${name} has a DC offset`)
  }
})
test('clicks are short: 90% of the energy lands within a few hundredths of a second', () => {
  for (const [name, ms] of [['clack', 45], ['detent', 26], ['tock', 25], ['clink', 40]]) for (const d of RECIPES[name](fs)) {
    let e = 0, k = 0, i = 0; for (const v of d) e += v * v; while (k < e * 0.9) k += d[i++] ** 2; assert.ok((i / fs) * 1000 < ms, `${name} ${((i / fs) * 1000).toFixed(1)} ms`)
  }
})
test('rooms decay to nothing', () => { for (const d of room(fs, 0.42)) assert.ok(Math.abs(d.at(-1)) < 1e-3) })
