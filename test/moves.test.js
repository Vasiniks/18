import test from 'node:test'
import assert from 'node:assert/strict'
import Cube from 'cubejs'
import { ALL_TURNS, STORY, CubeState, invert, inverse, encode, decode, randomTurns, parse, notate } from '../src/moves.js'
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB'
test('there are exactly 18 distinct turns', () => {
  assert.equal(new Set(ALL_TURNS.map((m) => new CubeState().apply(m).facelets())).size, 18)
})
test('every turn matches an independent cube implementation', () => {
  assert.equal(new CubeState().facelets(), SOLVED)
  for (const m of ALL_TURNS) assert.equal(new CubeState().apply(m).facelets(), new Cube().move(m).asString(), m)
  for (let i = 0; i < 50; i++) { const s = randomTurns(30); assert.equal(new CubeState().apply(s).facelets(), new Cube().move(s.join(' ')).asString()) }
})
test('the story is twenty turns and solves the superflip', () => {
  assert.equal(STORY.length, 20)
  const c = new CubeState().apply(invert(STORY))
  // superflip: every piece at home, corners untouched, every edge flipped
  for (const p of c.pieces) { assert.deepEqual(p.pos, p.home); if (p.home.every(Boolean)) assert.deepEqual(p.m, [1, 0, 0, 0, 1, 0, 0, 0, 1]); if (p.home.filter(Boolean).length === 2) assert.notDeepEqual(p.m, [1, 0, 0, 0, 1, 0, 0, 0, 1]) }
  c.apply(STORY.slice(0, 19)); assert.equal(c.solved, false)
  assert.equal(c.apply(STORY[19]).solved, true)
})
test('inverse, notation and share codes round-trip', () => {
  for (const m of ALL_TURNS) { assert.ok(new CubeState().apply([m, inverse(m)]).solved); const t = parse(m); assert.equal(notate(t.axis, t.layer, t.q), m) }
  const s = randomTurns(60); assert.deepEqual(decode(encode(s)), s); assert.equal(decode('zz<script>'), null)
})
