// Pure cube logic. A piece is a home position plus an integer rotation matrix (row-major 3x3).
export const FACES = { R: [0, 1], L: [0, -1], U: [1, 1], D: [1, -1], F: [2, 1], B: [2, -1] }
export const ALL_TURNS = ['R', "R'", 'R2', 'L', "L'", 'L2', 'U', "U'", 'U2', 'D', "D'", 'D2', 'F', "F'", 'F2', 'B', "B'", 'B2']

// Twenty turns that solve the superflip. Any rotation of this list works, because the
// superflip commutes with everything, so it is arranged to finish on the top layer.
export const STORY = "R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2 U".split(' ')

export const inverse = (m) => (m.endsWith('2') ? m : m.endsWith("'") ? m[0] : m + "'")
export const invert = (list) => [...list].reverse().map(inverse)
// notation -> { axis, layer, q }: q quarter turns, right-handed about the positive axis
export function parse(m) {
  const [axis, s] = FACES[m[0]]
  return { axis, layer: s, q: m[1] === '2' ? -2 * s : m[1] === "'" ? s : -s }
}
export function notate(axis, layer, q) {
  const face = Object.keys(FACES).find((k) => FACES[k][0] === axis && FACES[k][1] === layer)
  const cw = (((-layer * q) % 4) + 4) % 4
  return cw === 0 ? null : face + ['', '', '2', "'"][cw]
}
const mul = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return o.map((v) => v + 0 || 0) }
export const mulv = (m, v) => [0, 1, 2].map((i) => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2] + 0)
const mulTv = (m, v) => [0, 1, 2].map((i) => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2] + 0)
const QUARTER = [[1, 0, 0, 0, 0, -1, 0, 1, 0], [0, 0, 1, 0, 1, 0, -1, 0, 0], [0, -1, 0, 1, 0, 0, 0, 0, 1]]
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1]

export class CubeState {
  constructor() {
    this.pieces = []
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) this.pieces.push({ home: [x, y, z], m: I, pos: [x, y, z] })
  }
  turn(axis, layer, q) {
    let r = I
    for (let i = 0; i < ((q % 4) + 4) % 4; i++) r = mul(QUARTER[axis], r)
    for (const p of this.pieces) if (p.pos[axis] === layer) { p.m = mul(r, p.m); p.pos = mulv(p.m, p.home) }
  }
  apply(moves) { for (const m of [moves].flat()) { const t = parse(m); this.turn(t.axis, t.layer, t.q) } return this }
  // centres may be spun in place, so they do not count
  get solved() { return this.pieces.every((p) => p.pos.every((v, i) => v === p.home[i]) && (p.home.filter(Boolean).length === 1 || p.m.every((v, i) => v === I[i]))) }
  // URFDLB facelet string, as Kociemba solvers expect
  facelets() {
    const r = [-1, 0, 1], b = [1, 0, -1]
    const faces = [
      [[0, 1, 0], r, r, (a, c) => [c, 1, a]], [[1, 0, 0], b, b, (a, c) => [1, a, c]], [[0, 0, 1], b, r, (a, c) => [c, a, 1]],
      [[0, -1, 0], b, r, (a, c) => [c, -1, a]], [[-1, 0, 0], b, r, (a, c) => [-1, a, c]], [[0, 0, -1], b, b, (a, c) => [c, a, -1]],
    ]
    let s = ''
    for (const [n, rows, cols, at] of faces) for (const a of rows) for (const c of cols) {
      const p = at(a, c), piece = this.pieces.find((k) => k.pos.every((v, i) => v === p[i])), h = mulTv(piece.m, n)
      s += Object.keys(FACES).find((k) => h[FACES[k][0]] === FACES[k][1])
    }
    return s
  }
}
export function randomTurns(n, rnd = Math.random) {
  const out = []
  while (out.length < n) {
    const f = 'RLUDFB'[(rnd() * 6) | 0], last = out.at(-1)?.[0], prev = out.at(-2)?.[0]
    if (f === last || (f === prev && FACES[f][0] === FACES[last][0])) continue
    out.push(f + ['', "'", '2'][(rnd() * 3) | 0])
  }
  return out
}
// eighteen turns, eighteen letters: a..r
export const encode = (list) => list.map((m) => String.fromCharCode(97 + ALL_TURNS.indexOf(m))).join('')
export const decode = (s) => (/^[a-r]{0,400}$/.test(s) ? [...s].map((c) => ALL_TURNS[c.charCodeAt(0) - 97]) : null)
