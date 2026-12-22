import './style.css'
import * as THREE from 'three'
import gsap from 'gsap'
import Lenis from 'lenis'
import { Stage } from './stage.js'
import { Cube, loadParts, COLORS } from './cube.js'
import { BOARDS } from './boards.js'
import { Sound } from './audio.js'
import { shotAt, blend } from './shots.js'
import { ALL_TURNS, STORY, CubeState, invert, inverse, randomTurns, encode, decode, parse } from './moves.js'

gsap.config({ nullTargetWarn: false })
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }, mix = (a, b, t) => a + (b - a) * t
const KEYS = ['hero', 'turns', 'coat', 'inside', 'parts', 'magnets', 'feel', 'last', 'speed', 'yours']
const SPEND = [3, 3, 3, 2, 2, 3, 3] // turns made while each page rolls into the next; 19 in all
const say = (t) => ($('#say').textContent = t)

const sound = new Sound()
let stage, cube, lenis, W = innerWidth, H = innerHeight, narrow = false, chapter = '', unlocked = false, time = 0
let secs = [], story = 0, storyTo = 0, extra = [], drag = null, pointer = { x: W / 2, y: H / 2, nx: 0, ny: 0, in: false }
const hand = { x: 0.2, y: 0.2 }, pose = { pop: 0, intro: calm ? 0 : 1, spin: 0, lx: 0, ly: 0, jolt: 0 }, shot = {}, sa = {}, sb = {}, slices = { r: [0, 0, 0], c: [0, 0, 0] }

/* ---------- text entrances ---------- */
for (const el of $$('h1, h2')) {
  const walk = (n) => { if (n.nodeType === 3) { const f = document.createDocumentFragment(); n.textContent.split(/(\s+)/).forEach((w) => { if (!w.trim()) return f.append(w); const o = document.createElement('span'); o.className = 'w'; const i = document.createElement('i'); i.textContent = w; o.append(i); f.append(o) }); n.replaceWith(f) } }
  ;[...el.childNodes].forEach(walk)
}
function show(key) {
  const panel = $(`#${key} .panel`); panel.classList.add('active')
  gsap.killTweensOf(panel.querySelectorAll('*'))
  if (calm) return gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.2 })
  gsap.set(panel, { opacity: 1 })
  gsap.fromTo(panel.querySelectorAll('.w > i'), { yPercent: 115, rotate: 7 }, { yPercent: 0, rotate: 0, duration: 1, ease: 'expo.out', stagger: 0.055, delay: 0.1 })
  gsap.fromTo([...panel.querySelectorAll('.copy > p, .copy .row, .copy > .btn, .mags li, footer, .ax')], { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, clearProps: 'all', duration: 0.8, ease: 'expo.out', stagger: 0.06, delay: 0.24 })
  if (key === 'turns') gsap.fromTo('#glyphs span', { yPercent: 130, rotate: () => gsap.utils.random(-50, 50), opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: 0.9, ease: 'back.out(1.7)', stagger: { each: 0.028, from: 'center', grid: [3, 6] } })
  if (key === 'feel') gsap.fromTo('#pad button', { scale: 0, rotate: -90 }, { scale: 1, rotate: 0, clearProps: 'transform', duration: 0.6, ease: 'back.out(2)', stagger: { each: 0.018, from: 'start', grid: [8, 8] } })
  if (key === 'speed') gsap.fromTo('#clock span', { yPercent: 120, fontStretch: '50%' }, { yPercent: 0, fontStretch: '100%', duration: 1, ease: 'expo.out', stagger: 0.07 })
}
function hide(key) {
  const panel = $(`#${key} .panel`); if (!panel.classList.contains('active')) return
  gsap.killTweensOf(panel); gsap.to(panel, { opacity: 0, duration: calm ? 0 : 0.18, onComplete: () => panel.classList.remove('active') })
}

/* ---------- page and cube move alike ---------- */
function kick(m, amt = 1) { // a layer turns: the matching third of the page makes a full lap
  if (calm || !m) return
  const { axis, layer, q } = parse(m), dir = Math.sign(q)
  const [arr, i, d] = axis === 1 ? [slices.r, layer > 0 ? 0 : 2, -dir] : axis === 0 ? [slices.c, layer > 0 ? 2 : 0, dir] : [slices.r, 1, -dir * layer]
  gsap.to(arr, { [i]: Math.round(arr[i]) + d * amt, duration: 1.15, ease: 'expo.out', overwrite: 'auto' })
}
const INTRO = { yaw: -0.12, pitch: 0.12, roll: 0.35, z: 6.2, fx: 0, fy: 0, fz: 27, ox: 0, oy: 0, dof: 1 }
const focus = new THREE.Vector3(), eul = new THREE.Euler()
function applyPose(dt) {
  const c = shot, k = pose.intro, m = (n) => (n in INTRO ? (n === 'z' ? c.z * (INTRO.z / c.z) ** k : mix(c[n], INTRO[n], k)) : c[n]), v = cube.view
  const unit = (2 * Math.tan((stage.cam.fov * Math.PI) / 360) * 300) / H, z = m('z'), macro = clamp((z - 1.4) / 2)
  const base = (Math.min(H * (narrow ? 0.42 : 0.56), W * (narrow ? 0.62 : 0.36)) * unit) / 86, s = (base * z * (1 + pose.pop * 0.08) * (1 - (pose.rush ?? 0))) / (1 + v.explode * 0.62 + v.scatter * 0.2 + v.slab * 0.25)
  const px = calm ? 0 : pointer.nx, py = calm ? 0 : pointer.ny, idle = calm || cube.drag ? 0 : 1, e = 1 - Math.exp(-dt * 4.5)
  pose.rx = mix(pose.rx ?? 0, py * 0.13 + Math.sin(time * 0.6) * 0.05 * idle, e); pose.ry = mix(pose.ry ?? 0, px * 0.2 + Math.sin(time * 0.41) * 0.11 * idle, e)
  const g = cube.group; g.scale.setScalar(s); g.rotation.copy(eul.set(m('pitch') + pose.rx * (1 - macro * 0.45) + pose.lx, m('yaw') + pose.ry * (1 - macro * 0.35) + pose.ly + pose.spin, m('roll') + pose.jolt + (pose.bank ?? 0) + (calm ? 0 : Math.sin(time * 0.33) * 0.02), 'XYZ'))
  focus.set(m('fx'), m('fy'), m('fz')).multiplyScalar(-s).applyEuler(g.rotation); stage.aim.set(m('ox') * W * unit, m('oy') * H * unit, 0); g.position.copy(stage.aim).add(focus)
  stage.du.uDof.value = m('dof')
  const u = stage.shared; u.uCoatV.value.set(0.94, 0.24, 0.24).normalize().applyEuler(g.rotation); u.uLamp.value = mix(u.uLamp.value, px * 0.75 + Math.sin(time * 0.5) * 0.25, e)
}
const tmpV = new THREE.Vector3()
const toScreen = (v) => { tmpV.copy(v).applyMatrix4(cube.group.matrixWorld).project(stage.cam); return { x: (tmpV.x * 0.5 + 0.5) * W, y: (-tmpV.y * 0.5 + 0.5) * H } }
const rc = new THREE.Raycaster()
function rayAt(x, y) { rc.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), stage.cam); return rc.ray.clone().applyMatrix4(cube.group.matrixWorld.clone().invert()) }

/* ---------- layout ---------- */
function layout() {
  W = innerWidth; H = innerHeight; narrow = W < 861 || W < H
  for (const k of KEYS) { const s = $('#' + k); s.style.height = `${(+s.dataset.h * H) / 100}px` }
  secs = KEYS.map((k) => { const s = $('#' + k); return s.hidden ? null : { k, top: s.offsetTop, h: s.offsetHeight } }).filter(Boolean)
}
/* ---------- scroll drives everything ---------- */
let page = 0, lastPad = ''
function onScroll(y) {
  let i = secs.findIndex((s) => y < s.top + s.h - 0.02 * H); if (i < 0) i = secs.length - 1
  const s = secs[i], n = secs[i + 1], end = s.top + s.h, p = clamp((y - s.top) / (s.h - H * 0.9)), t = n ? clamp((y - (end - 0.95 * H)) / (0.85 * H)) : 0
  onScroll.p = p; page = i + t; stage.setPages(s.k, (n || s).k, t, i % 2 === 1)
  const e = smooth(0.08, 0.92, t); shotAt(s.k, p, narrow, sa); blend(sa, n ? shotAt(n.k, 0, narrow, sb) : sa, e, shot); { const arc = Math.sin(e * Math.PI), d = i % 2 ? -1 : 1; if (!calm) { shot.z *= 1 - 0.2 * arc; shot.yaw += 0.5 * d * arc; shot.pitch += 0.16 * arc; shot.roll += 0.14 * d * arc } }
  // words leave before their part of the page turns, and arrive after it has landed
  const seen = t < 0.26 ? s.k : t > 0.72 ? n.k : ''; if (seen !== onScroll.seen) { if (onScroll.seen) hide(onScroll.seen); if (seen) show(seen); onScroll.seen = seen }
  const key = t > 0.5 ? n.k : s.k
  if (key !== chapter) enter(key)
  // the story: nineteen turns, spent while pages roll
  let want = 0; for (let k = 0; k < Math.min(i, SPEND.length); k++) want += SPEND[k]; if (i < SPEND.length) want += Math.round(SPEND[i] * clamp((t - 0.06) / 0.88)); storyTo = unlocked && i >= SPEND.length ? 20 : Math.min(want, unlocked ? 20 : 19)
  const v = cube.view, u = stage.shared; v.explode = shot.ex; v.axial = shot.ax; v.slab = shot.slab; v.solo = shot.solo; v.far = shot.far; for (let k = 0; k < 4; k++) { v.show[k] = shot[`c${k + 1}`]; v.open[k] = shot[`o${k + 1}`] } v.strip = shot.strip; v.clear = 1 - 0.82 * shot.strip
  v.xray = mix(-60, 52, shot.xr); u.uXray.value = v.xray; u.uWipe.value = shot.strip > 0.001 ? mix(56, -62, shot.strip) : 99; u.uCoatX.value = s.k === 'coat' || n?.k === 'coat' ? mix(44, -52, s.k === 'coat' ? sa.coat : t < 0.3 ? 1 : 0) : -99; u.uGlow.value = shot.glow
  const m = s.k === 'magnets' ? p : 0
  beats.forEach((b) => { const on = s.k === b.sec && t < 0.24 && p >= b.a && p <= b.b; if (on !== b.on) { b.on = on; beat(b.el, on) } })
  const cut = [0.135, 0.305, 0.425, 0.53], step = s.k === 'magnets' ? cut.filter((c) => m > c).length : 0
  if (step !== onScroll.step) { onScroll.step = step; const tot = [0, 48, 68, 88, 100][step]; $$('#mags li').forEach((l, k) => l.classList.toggle('on', k === step - 1)); cube.hlTo = [0, 1, 2, 3].map((k) => (step - 1 === k ? 1 : 0)); gsap.to(onScroll.n, { v: tot, duration: calm ? 0 : 0.7, ease: 'power2.out', overwrite: true, onUpdate() { const x = Math.round(onScroll.n.v); if ($('#magN').textContent !== '' + x) { $('#magN').textContent = x; sound.tick(x) } } }) }
  // a new piece takes the stage: the page spins its row, and it flies in
  if (s.k === 'parts' && t < 0.3) { const at = [shot.c1, shot.c2, shot.c3, shot.c4].findIndex((x) => x > 0.5); if (at !== onScroll.at) { onScroll.at = at; if (at >= 0) { sound.whoosh(at % 2 ? 0.4 : -0.4); if (!calm) gsap.to(slices.r, { [at % 3]: Math.round(slices.r[at % 3]) + 1, duration: 1.3, ease: 'expo.out', overwrite: 'auto' }) } } } else onScroll.at = -1
  // scrolling through the open mechanism works both dials from end to end
  if (s.k === 'feel' && t < 0.1) { const run = (a, b) => Math.min(7, Math.floor(clamp((p - a) / (b - a)) * 8)), want = p < 0.13 ? '' : p > 0.62 ? '3,3' : `${run(0.16, 0.36)},${run(0.38, 0.58)}`; if (want !== onScroll.dial) { onScroll.dial = want; if (want) pickFeel(...want.split(',').map(Number)) } }
  sound.tension(s.k === 'last' || (n?.k === 'last' && t > 0.5) ? (cube.state.solved ? 0 : 1) : 0)
}
onScroll.n = { v: 0 }
const beats = $$('.beats > div').map((el) => ({ el, sec: el.closest('section').id, a: +el.dataset.in, b: +el.dataset.out, on: false }))
function beat(el, on) {
  gsap.killTweensOf([el, ...el.querySelectorAll('i, p')])
  if (!on) return gsap.to(el, { autoAlpha: 0, duration: calm ? 0 : 0.2, onComplete: () => el.classList.remove('on') })
  el.classList.add('on'); gsap.set(el, { autoAlpha: 1 }); if (calm) return
  gsap.fromTo(el.querySelectorAll('.w > i'), { yPercent: 115, rotate: 7 }, { yPercent: 0, rotate: 0, duration: 0.95, ease: 'expo.out', stagger: 0.05 }); gsap.fromTo(el.querySelectorAll('p'), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'expo.out', delay: 0.14 })
}
function enter(key) {
  const prev = chapter; chapter = key; sound.pad(key)
  const b = BOARDS[key], r = document.documentElement.style; r.setProperty('--ink', b.text); r.setProperty('--bg', b.bg); $('meta[name=theme-color]').content = b.bg
  $('#grab').classList.toggle('lock', key === 'last' || key === 'yours'); $('#grab').hidden = ['coat', 'inside', 'parts', 'magnets', 'speed'].includes(key); al.on = false
  $('.count').classList.toggle('gone', ['speed', 'yours', 'magnets', 'coat', 'inside', 'parts'].includes(key))
  if (prev === 'speed') stopRun(); if (prev === 'yours') leaveYours(); if (key === 'speed') setTimeout(() => chapter === 'speed' && run(3.91), calm ? 0 : 700)
  if (key === 'feel') { feel.t = 0.4; pickFeel(feel.x, feel.y, false) }
}

/* ---------- turns ---------- */
function reel(n) {
  const el = $('#reel'); if (!el.children.length) el.innerHTML = [0, 1].map(() => `<span>${[...Array(10).keys()].map((d) => `<b>${d}</b>`).join('')}</span>`).join('')
  ;[Math.floor(n / 10), n % 10].forEach((d, i) => { el.children[i].style.transform = `translateY(${-d * 10}%)`; if (!i) el.children[0].style.opacity = d ? 1 : 0 })
}
function tell() { // keep the cube in step with the scroll
  if (storyTo === story || cube.drag || drag) return
  if (extra.length) { invert(extra).forEach((m) => cube.turn(m, { dur: 0.07, quiet: true })); extra = [] }
  while (story < storyTo) cube.turn(STORY[story++]); while (story > storyTo) cube.turn(inverse(STORY[--story])); reel(20 - story)
}
function play(m, o = {}) { if (chapter === 'last' && !cube.state.solved && m !== 'U') return; extra.push(m); if (extra.length > 1 && extra.at(-2) === inverse(m)) extra.splice(-2); cube.turn(m, o) }
// sound is on unless it was switched off; browsers only let it start with a click, a tap or a key, so the first one anywhere does it
let waiting = localStorage.getItem('audio') !== 'off'
const wake = () => { if (waiting) setSound(true) }
function setSound(v) { waiting = false; const on = sound.toggle(v); $('#sound').setAttribute('aria-pressed', on); $('#sound .lbl').textContent = on ? 'Sound on' : 'Sound off' }
$('#sound .lbl').textContent = waiting ? (coarse ? 'Tap for sound' : 'Click for sound') : 'Sound off'
for (const ev of ['pointerdown', 'pointerup', 'keydown']) addEventListener(ev, (e) => { if (!(ev === 'pointerdown' && e.pointerType !== 'mouse') && !['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(e.key) && !e.target.closest?.('#sound')) wake() }, { capture: true, passive: true })
const LEVELS = ['bare', 'default', 'ultra'], nice = (q) => q[0].toUpperCase() + q.slice(1)
let quality = LEVELS.includes(localStorage.getItem('gfx')) ? localStorage.getItem('gfx') : 'default'
$('#gfx .lbl').textContent = nice(quality)
$('#gfx').onclick = () => { quality = LEVELS[(LEVELS.indexOf(quality) + 1) % 3]; localStorage.setItem('gfx', quality); $('#gfx .lbl').textContent = nice(quality); say(`Graphics: ${quality}`); slow = 0; good = 0; tried = 0; stage?.setQuality(quality); stage?.render() }

/* ---------- 18 glyphs ---------- */
const FULL = { R: 'Right', L: 'Left', U: 'Top', D: 'Bottom', F: 'Front', B: 'Back' }, rowsOf = [['R', 'U', 'F'], ['L', 'D', 'B']]
{
  const order = [0, 1, 2].flatMap((r) => ['', "'", '2'].map((s) => rowsOf[0][r] + s).concat(['', "'", '2'].map((s) => rowsOf[1][r] + s)))
  $('#glyphs').innerHTML = order.map((m) => `<button type="button" data-m="${m}" aria-label="${FULL[m[0]]}, ${m[1] === '2' ? 'half turn' : m[1] ? 'anticlockwise' : 'clockwise'}" style="--c:${m[0] === 'F' ? '#1b1615' : COLORS[m[0]]};--on:${'BDL'.includes(m[0]) ? '#1b1615' : '#fff'}"><span>${m[0]}${m[1] === "'" ? '′' : m[1] ? '<sup>2</sup>' : ''}</span></button>`).join('')
  $('#glyphs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { wake(); play(b.dataset.m) } })
}
const flash = (m) => { const b = $(`#glyphs [data-m="${m}"]`); if (b && chapter === 'turns') { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 260); if (!calm) gsap.fromTo(b.firstChild, { rotate: m.endsWith("'") ? 40 : -40 }, { rotate: 0, duration: 0.8, ease: 'elastic.out(1,.4)' }) } }

/* ---------- 64 set-ups ---------- */
const feel = { x: 3, y: 3, t: 0, n: 0 }
$('#pad').innerHTML = Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = 7 - (i >> 3); return `<button type="button" data-x="${x}" data-y="${y}" style="--k:${((x + y) / 14).toFixed(2)}" aria-label="Tension ${x + 1}, bounce ${y + 1}" tabindex="${x === 3 && y === 3 ? 0 : -1}"></button>` }).join('')
function pickFeel(x, y, go = true) {
  feel.x = clamp(x, 0, 7); feel.y = clamp(y, 0, 7)
  $$('#pad button').forEach((b) => { const on = +b.dataset.x === feel.x && +b.dataset.y === feel.y; b.classList.toggle('on', on); b.tabIndex = on ? 0 : -1; b.setAttribute('aria-pressed', on) })
  $('#read').textContent = `Tension ${feel.x + 1} of 8, bounce ${feel.y + 1} of 8`; $('#tenN').textContent = feel.x + 1; $('#bouN').textContent = feel.y + 1; cube?.setDials(feel.x, feel.y); if (go) feel.t = 0.35
}
$('#pad').addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && !coarse) pickFeel(+b.dataset.x, +b.dataset.y) })
$('#pad').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { wake(); pickFeel(+b.dataset.x, +b.dataset.y) } })
$('#pad').addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { e.preventDefault(); pickFeel(feel.x + d[0], feel.y + d[1]); $('#pad .on').focus() } })
function feelTick(dt) {
  if (chapter !== 'feel' || shot.solo > 0.02 || cube.busy || storyTo !== story) return
  feel.t -= dt; if (feel.t > 0) return
  feel.t = 1.1; play(extra.at(-1) === 'R' ? "R'" : 'R', { dur: 0.2 + feel.x * 0.075, ov: feel.y * 0.62, bright: 0.8 + feel.x * 0.06 })
}

/* ---------- magnets do the last bit ---------- */
// a layer is twisted a little off, strains against its magnets, and is let go
const LOOSE = [[1, 1, -0.52], [0, 1, 0.47], [2, 1, -0.5], [1, 1, 0.5]], al = { on: false, t: 0, i: 0, held: false }
function alignTick(dt) {
  const on = chapter === 'magnets' && onScroll.seen === 'magnets' && onScroll.p > 0.745 && onScroll.p < 0.97 && shot.ex < 0.02
  if (on !== al.on) { al.on = on; al.t = -0.35; al.held = false; $('#grab').hidden = !on; if (!on) { cube.letGo(); onScroll.step = -1 } }
  if (!on) return
  cube.hlTo = [cube.hold || cube.drag ? 1 : 0.25, 0, 0, 0]
  if (calm || drag || cube.busy) { if (drag) al.t = -1.6; al.held = false; return }
  const [a, l, to] = LOOSE[al.i % LOOSE.length], was = al.t; al.t += dt; const t = al.t; if (t < 0) return
  if (was < 0) sound.scrape(0.5, 0.7)
  if (t < 1.25) { const e = smooth(0, 0.62, t), strain = smooth(0.62, 1.25, t); cube.tilt(a, l, to * (e - strain * 0.07) + Math.sin(t * 74) * 0.007 * strain); al.held = true } else if (al.held) { cube.letGo(); al.held = false; al.i++; al.t = -1.15 }
}

/* ---------- the last turn ---------- */
const LEFT = Math.sign(parse('U').q), hint = { t: 0, o: 0, tries: 0 }
const arrow = ['halo', ''].map((c) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('class', `swing ${c}`); $('#wires').append(p); return p })
// the top layer tugs twice toward where it wants to go, and an arrow draws the way
const tug = (t, a) => (t < 0 || t > 0.75 ? 0 : t < 0.17 ? a * Math.sin((t / 0.17) * Math.PI * 0.5) : a * Math.exp(-(t - 0.17) * 9) * Math.cos((t - 0.17) * 26))
function hintTick(dt) {
  const near = chapter === 'last' && onScroll.seen === 'last' && !landed, idle = near && !drag && !cube.busy && story === storyTo && !extra.length, was = hint.t
  hint.o = mix(hint.o, idle ? 1 : 0, 1 - Math.exp(-dt * (idle ? 5 : 14))); if (hint.o < 0.01 && !idle) { hint.t = 0; hint.o = 0; if (cube.hold && near) cube.tilt(1, 1, null) }
  if (idle) {
    hint.t += dt; const t = (hint.t - 0.45) % 3, before = (was - 0.45) % 3, hits = (x) => before < x && t >= x
    if (!calm && hint.t > 0.45) { const a = tug(t, 0.15) + tug(t - 0.62, 0.24); cube.tilt(1, 1, Math.abs(a) > 0.0004 ? a * LEFT : null); for (const [x, g] of [[0, 0.5], [0.62, 0.8]]) { if (hits(x + 0.01)) sound.scrape(0.15, g); if (hits(x + 0.24)) sound.magnet(0.22 * g) } }
  }
  if (!hint.o) { if (arrow[0].hasAttribute('d')) arrow.forEach((p) => p.removeAttribute('d')); return }
  const front = V3([0, 0, 1]).transformDirection(new THREE.Matrix4().copy(cube.group.matrixWorld).invert()), mid = Math.atan2(front.x, front.z), t = ((hint.t - 0.45) % 3 + 3) % 3, grow = calm ? 1 : smooth(0, 0.8, t), k = calm ? 1 : 1 - smooth(2.5, 2.95, t)
  const at = (x) => toScreen(V3([Math.sin(mid + 0.72 - x * 1.44) * 47, 21, Math.cos(mid + 0.72 - x * 1.44) * 47])), pts = Array.from({ length: 25 }, (_, i) => at((i / 24) * Math.max(0.04, grow))), b = pts.at(-1), c = pts.at(-3), an = Math.atan2(b.y - c.y, b.x - c.x), L = clamp(H * 0.026, 13, 24), wing = (s) => `M${b.x} ${b.y}L${b.x - Math.cos(an + s) * L} ${b.y - Math.sin(an + s) * L}`
  arrow.forEach((p) => { p.setAttribute('d', 'M' + pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L') + wing(0.62) + wing(-0.62)); p.style.setProperty('--o', hint.o * k) })
}

let landed = false
function solvedNow() {
  if (landed) return; landed = true; story = storyTo = 20; extra = []; reel(0); say('Solved. The rest of the page is open.')
  sound.bloom(); sound.tension(0); unlock(); $('#last h2').innerHTML = '<span class="w"><i>Solved</i></span>'; $('#lastP').textContent = 'Twenty turns. Keep scrolling: there’s a record to beat.'; $('#lastB').hidden = true
  if (calm) return
  gsap.timeline().to(cube.view, { scatter: 1, duration: 0.42, ease: 'expo.out' }).to(stage.u.uFlash, { value: 0.55, duration: 0.05 }, 0).to(stage.u.uFlash, { value: 0, duration: 0.6 }, 0.05).to(cube.view, { scatter: 0, duration: 1.25, ease: 'elastic.out(1,.62)' }, 0.46).add(() => sound.snap(1.3, 0.9), 0.62)
  ;[0, 1, 2].forEach((i) => { gsap.to(slices.r, { [i]: Math.round(slices.r[i]) + (i % 2 ? -3 : 3), duration: 2.4, ease: 'expo.out', delay: i * 0.07, overwrite: 'auto' }) })
}
function unlock() { if (unlocked) return; unlocked = true; $('#speed').hidden = $('#yours').hidden = false; layout(); lenis?.resize(); warm() }
$('#lastB').onclick = () => { wake(); if (!cube.busy && !landed) play('U') }

/* ---------- 3.91 ---------- */
const FORTY = (() => { let s = 391; return randomTurns(40, () => (s = (s * 16807) % 2147483647) / 2147483647) })()
let runT = null
const digits = (t) => { const s = t.toFixed(2).replace('.', ''); $$('#clock span:not(.pt)').forEach((d, i) => { if (d.textContent !== s[i]) d.textContent = s[i] }) }
function stopRun() { gsap.killTweensOf(pose, 'spin'); gsap.to(pose, { spin: 0, duration: 0.4 }); if (!runT) return; runT = null; cube.queue = []; cube.anim = null; cube.reset() }
function run(total) {
  cube.settle(); cube.reset(); runT = { total, t: -1, live: false }; digits(0)
  for (const m of invert(FORTY)) cube.turn(m, { dur: 0.02, quiet: true, mute: true })
  const go = { dur: total / 40, linear: true, soft: true }
  setTimeout(() => { if (runT) { runT.live = true; runT.t = 0; FORTY.forEach((m) => cube.turn(m, { ...go })); if (!calm) { gsap.killTweensOf(pose, 'spin'); pose.spin = 0; gsap.to(pose, { spin: Math.PI * 2, duration: total, ease: 'power1.inOut', onComplete: () => (pose.spin = 0) }) } } }, 1500)
}
$('#again').onclick = () => { wake(); run(3.91) }; $('#slow').onclick = () => { wake(); run(15.64) }

/* ---------- yours ---------- */
let worker, ask = 0
const warm = () => { if (worker) return; worker = new Worker(new URL('./solver.worker.js', import.meta.url), { type: 'module' }); worker.postMessage({ warm: 1 }) }
const you = { scr: [], made: [], phase: 'idle', t: 0 }
const secsText = (t) => t.toFixed(2)
function setYou(phase) { you.phase = phase; $('#solve').disabled = !['armed', 'timing'].includes(phase); $('#share').disabled = !(phase === 'done' && you.scr.length); $('#scramble').disabled = phase === 'busy' }
function leaveYours() { if (you.phase === 'idle') return; cube.queue = []; cube.anim = null; cube.reset(); extra = []; setYou('idle') }
function scramble(list) {
  wake(); cube.settle(); cube.reset(); extra = []; you.scr = list || randomTurns(20); you.made = []; you.t = 0; $('#timer').textContent = '0.00'; setYou('busy')
  you.scr.forEach((m, i) => cube.turn(m, { dur: 0.085, onDone: i === you.scr.length - 1 ? () => setYou('armed') : null })); $('#youP').textContent = 'Drag the layers, or use the keys. The clock starts on your first turn.'
}
function tune(moves, label) { setYou('busy'); you.made = moves; moves.forEach((m, i) => cube.turn(m, { dur: calm ? 0.15 : 0.27, sing: 2.1, onDone: i === moves.length - 1 ? () => finish(label) : null })) }
function finish(text) {
  setYou('done'); $('#youP').textContent = text; say(text); sound.bloom(); extra = []
  if (!calm) gsap.timeline().to(cube.view, { scatter: 0.55, duration: 0.3, ease: 'expo.out' }).to(cube.view, { scatter: 0, duration: 1.1, ease: 'elastic.out(1,.6)' })
}
$('#scramble').onclick = () => scramble()
$('#solve').onclick = () => {
  wake(); warm(); cube.settle(); setYou('busy'); const id = ++ask, before = [...you.made]
  worker.onmessage = ({ data }) => { if (data.id !== id || chapter !== 'yours') return; tune(data.moves, `Solved in ${data.moves.length} turns. That tune is your cube.`); you.made = before.concat(data.moves) }
  worker.postMessage({ id, facelets: cube.state.facelets() })
}
$('#share').onclick = async () => {
  const url = `${location.origin}${location.pathname}#s=${encode(you.scr)}.${encode(you.made.slice(0, 380))}`
  try { await navigator.clipboard.writeText(url); $('#youP').textContent = 'Copied. Whoever opens it hears this solve.' } catch { history.replaceState(null, '', url); $('#youP').textContent = 'The link is in your address bar. Copy it from there.' }
}

/* ---------- pointer and keys ---------- */
const grab = $('#grab')
grab.addEventListener('pointerdown', (e) => {
  if (e.button || (cube.queue.length && chapter !== 'turns') || you.phase === 'busy' && chapter === 'yours') return
  const hit = cube.pick(rayAt(e.clientX, e.clientY)); if (!hit) return
  drag = { hit, x: e.clientX, y: e.clientY, id: e.pointerId, v: 0, lt: performance.now(), la: 0 }; grab.setPointerCapture(e.pointerId); grab.classList.add('held'); wake()
})
grab.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (!cube.drag) { if (Math.hypot(dx, dy) < 7) return; const last = chapter === 'last' && !landed
    // for the last turn any sideways drag will do, wherever it starts
    const pl = last ? { ...((drag.hit.a !== 1 && cube.plan(drag.hit, dx, dy, toScreen, { axis: 1, layer: 1 })) || { axis: 1, layer: 1, sign: -LEFT, ux: 1, uy: 0, perMm: Math.abs(toScreen(V3([0, 0, 0]).addScaledVector(V3([1, 0, 0]).transformDirection(new THREE.Matrix4().copy(cube.group.matrixWorld).invert()), 10)).x - toScreen(V3([0, 0, 0])).x) / 10 }), way: LEFT } : cube.plan(drag.hit, dx, dy, toScreen, null); if (!pl) return; cube.grab(pl); sound.scrape(0.25) }
  cube.move(dx, dy); const now = performance.now(), dt = (now - drag.lt) / 1000; if (dt > 0.012) { drag.v = mix(drag.v, (cube.drag.angle - drag.la) / dt, 0.5); drag.la = cube.drag.angle; drag.lt = now }
})
const drop = () => {
  if (!drag) return; const v = performance.now() - drag.lt > 90 ? 0 : drag.v, had = !!cube.drag; drag = null; grab.classList.remove('held'); if (!had) return
  const last = chapter === 'last' && !landed, m = cube.release(clamp(v, -14, 14), last ? 0.28 : chapter === 'magnets' ? 0.8 : 0.42)
  if (last && !m) { hint.t = 0; $('#lastP').textContent = ++hint.tries > 1 ? 'Further: a quarter turn, all the way to the left.' : 'Nearly. Keep dragging to the left until it clicks.' }
  if (!m) return
  if (chapter === 'last' && !landed && m !== 'U') { cube.turn(inverse(m)); $('#lastP').textContent = 'Close. Same layer, the other way: swing it to the left.'; return }
  extra.push(m)
}
grab.addEventListener('pointerup', drop); grab.addEventListener('pointercancel', drop)
addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY, nx: (e.clientX / W) * 2 - 1, ny: (e.clientY / H) * 2 - 1, in: true } }, { passive: true })
document.addEventListener('pointerleave', () => (pointer.in = false))
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !'rludfb'.includes(e.key.toLowerCase()) || e.key.length > 1 || (['speed', 'coat', 'inside', 'parts', 'magnets'].includes(chapter) || shot.solo > 0.05) || (chapter === 'yours' && you.phase === 'busy')) return
  wake(); play(e.key.toUpperCase() + (e.shiftKey ? "'" : ''))
})
$('#sound').onclick = () => { const v = waiting || !sound.on; localStorage.setItem('audio', v ? 'on' : 'off'); setSound(v) }
document.addEventListener('visibilitychange', () => sound.hush(document.hidden))
const go = (id) => { const s = secs.find((x) => x.k === id); if (s) lenis ? lenis.scrollTo(s.top + 2, { duration: 1.6, force: true }) : scrollTo(0, s.top + 2) }
function skipTo() { cube.settle(); cube.reset(); extra = []; landed = true; story = storyTo = 20; reel(0); $('#last h2').innerHTML = '<span class="w"><i>Solved</i></span>'; $('#lastP').textContent = 'Scroll on: there’s a record to beat.'; $('#lastB').hidden = true; unlock(); const s = secs.at(-1); lenis ? lenis.scrollTo(s.top + 2, { immediate: true, force: true }) : scrollTo(0, s.top + 2) }
$('[data-skip]').onclick = (e) => { e.preventDefault(); skipTo(); setTimeout(() => $('#scramble').focus(), 300) }

/* ---------- camera reactions and one-off sounds ---------- */
// lean round so the face being turned is the one you see
const LEAN = { R: [0, -0.34], L: [0.02, 1.02], U: [0.24, 0], D: [-0.98, 0.1], F: [-0.1, 0.42], B: [0.1, -1.5] }
function lean(m) { if (calm || !m || !['turns', 'yours'].includes(chapter)) return; const [x, y] = LEAN[m[0]], k = chapter === 'turns' ? 1 : 0.12; gsap.timeline({ overwrite: true }).to(pose, { lx: x * k, ly: y * k, duration: 0.5, ease: 'power3.out', overwrite: 'auto' }).to(pose, { lx: 0, ly: 0, duration: 1.3, ease: 'power3.inOut' }, 1.0) }
const cue = { ex: 0, slab: 0, xr: 0, strip: 0 }
function fx() { // parts parting, meeting and being scanned all make a noise
  const v = shot, pass = (k, lv) => (cue[k] < lv) !== (v[k] < lv), out = v.ex > cue.ex
  if (['inside', 'magnets'].includes(chapter)) { for (let i = 1; i < 9; i++) if (pass('ex', i / 9)) sound.part(i % 3 ? 'capsule' : 'shell', out, (i % 2 ? 0.5 : -0.5) * (i / 9), i % 4); if (pass('slab', 0.5)) sound.part('shell', v.slab > cue.slab); if (pass('ex', 0.015)) sound.snap(1, 0.9); for (let i = 1; i < 10; i++) if (pass('strip', i / 10)) sound.tick(i) }
  Object.assign(cue, { ex: v.ex, slab: v.slab, xr: v.xr, strip: v.strip })
  fx.scan = Math.max((fx.scan ?? 0) * 0.93, Math.min(1, Math.abs(v.xr - (fx.xr ?? 0)) * 60)); fx.xr = v.xr
}

/* ---------- callouts ---------- */
// where each label sits, from the middle of the screen: [x, y] on wide screens
const TAGS = {
  all: { cap: [-0.31, 0.3], shell: [0.34, 0.31], cup: [-0.36, 0.04], core: [0.36, 0], capsule: [0.33, -0.27] },
  corner: { cap: [0.34, 0.3], shell: [-0.16, 0.36], capsule: [-0.24, 0.12], magnet: [0.26, -0.36] },
  edge: { cap: [0.36, 0.2], shell: [-0.14, 0.36], capsule: [0.3, 0.38], magnet: [-0.24, 0.08] },
  center: { arm: [-0.12, 0.37], shell: [-0.05, -0.36], dial: [0.03, 0.4], cup: [0.12, -0.36], ring: [0.19, 0.4], button: [0.3, -0.33], cap: [0.4, 0.33] },
  dials: { a: [-0.2, 0.4], b: [0.09, 0.4] },
}
const NTAG = { cap: [-0.3, 0.36], shell: [0.3, 0.36], cup: [-0.32, 0.2], core: [0.32, 0.13], capsule: [0.3, -0.09] }, NARROW = {
  corner: { cap: [0.3, 0.33], shell: [-0.3, 0.385], capsule: [-0.3, 0.35], magnet: [0.24, -0.1] }, edge: { cap: [0.3, 0.33], shell: [-0.3, 0.385], capsule: [0.16, -0.1], magnet: [-0.3, 0.33] },
  center: { arm: [-0.3, -0.02], shell: [-0.05, -0.085], dial: [-0.1, 0.36], cup: [0.05, -0.085], ring: [0.04, 0.385], button: [0.3, -0.02], cap: [0.3, 0.335] }, dials: { a: [-0.26, 0.385], b: [0.3, 0.12] },
}
const tags = $$('.tags li').map((el) => { const s = 'http://www.w3.org/2000/svg', set = el.parentNode.dataset.set, path = document.createElementNS(s, 'path'), halo = document.createElementNS(s, 'path'), dot = document.createElementNS(s, 'circle'); dot.setAttribute('r', 4); halo.classList.add('halo'); $('#wires').append(halo, path, dot); return { el, set, k: el.dataset.at, i: [...el.parentNode.children].indexOf(el), path, halo, dot } })
const V3 = (v) => new THREE.Vector3(...v)
function anchor(t) {
  if (t.set !== 'all') {
    // several parts share a name: keep to the one nearest the label
    const near = (all) => { if (t.pick && all.includes(t.pick) && t.o > 0.02) return t.pick; const q = new THREE.Vector3(), d = (s) => { const a = toScreen(q.setFromMatrixPosition(s.m)); return Math.hypot(a.x - t.lx, a.y - t.ly) }; return (t.pick = all.reduce((a, b) => (d(b) < d(a) ? b : a))) }
    if (t.k === 'arm') return V3([0, 0, 21.5]).applyMatrix4(cube.coreMat)
    const dial = t.set === 'dials' ? (t.k === 'a' ? 0 : 1) : t.k === 'dial' ? 0 : t.k === 'cup' ? 1 : -1, f = dial >= 0 ? cube.find('center', dial ? 'cup' : 'dial') : cube.find(t.set, t.k, t.k === 'ring' ? null : near); if (!f) return V3([0, 0, 0])
    // hold on to the rim, not the hole, and stay put while the dial turns
    if (dial >= 0) { const up = V3([0, 1, 0]).transformDirection(new THREE.Matrix4().multiplyMatrices(cube.group.matrixWorld, f.s.m).invert()), a = Math.atan2(up.y, up.x); return V3([Math.cos(a) * 6.4, Math.sin(a) * 6.4, dial ? 23.6 : 19.1]).applyMatrix4(f.s.m) } if (t.k === 'ring') return V3([0, 3, f.c.z]).applyMatrix4(f.s.m)
    const c = t.k === 'cap' && t.set !== 'center' ? V3(t.set === 'corner' ? [27.7, 20, 20] : [27.7, 20, 0]) : t.k === 'shell' && t.set !== 'center' ? V3(t.set === 'corner' ? [10, 20, 14] : [20, 10, 0]) : f.c; return c.clone().applyMatrix4(f.s.m)
  }
  const f = (pred) => cube.pieces.find(pred), P = (o, v) => v.applyMatrix4(o.mat), has = (o, a) => o.p.pos.every((x, i) => x === a[i]), front = f((o) => o.kind === 'center' && has(o, [0, 0, 1]))
  return t.k === 'cap' ? P(front, V3([-5, 5, 27.5 + 17 * cube.view.axial])) : t.k === 'cup' ? P(front, V3([-6, 0, 23 + 5.5 * cube.view.axial])) : t.k === 'core' ? V3([4, 3, 8]) : t.k === 'shell' ? P(f((o) => has(o, [1, 1, 1])), V3([14, 14, 14])) : P(f((o) => has(o, [1, -1, 0])), V3([22.6, 22.6, 9]))
}
function tagTick() {
  const page = (k) => (chapter === k && onScroll.seen === k ? 1 : 0), on = { all: page('inside') * smooth(0.8, 1, shot.ax), corner: page('parts') * smooth(0.7, 1, shot.o1 * shot.c1), edge: page('parts') * smooth(0.7, 1, shot.o2 * shot.c2), center: page('parts') * smooth(0.75, 1, shot.o3 * shot.c3), dials: page('feel') * smooth(0.85, 1, shot.o3 * shot.c3) }
  tags.forEach((t) => {
    const o = clamp(on[t.set] * 1.9 - t.i * 0.16); if (o === t.o && !o) return; t.o = o
    const cfg = narrow ? (t.set === 'all' ? NTAG : NARROW[t.set])[t.k] : TAGS[t.set][t.k], w = t.w || (t.w = t.el.offsetWidth), left = cfg[0] < 0, x = left ? Math.max(w + 12, W * (0.5 + cfg[0])) : Math.min(W - w - 12, W * (0.5 + cfg[0])), y = H * (0.5 - cfg[1]); t.lx = x; t.ly = y; const a = toScreen(anchor(t))
    t.el.style.opacity = o; t.el.style.transform = `translate3d(${left ? x - w : x}px,${y - 22 + (1 - o) * 16}px,0)`; t.el.style.textAlign = left ? 'right' : 'left'
    // leave from the side or the bottom of the label, whichever faces the part
    const over = a.x > (left ? x - w : x) - 20 && a.x < (left ? x : x + w) + 20, sx = over ? clamp(a.x, (left ? x - w : x) + 16, (left ? x : x + w) - 16) : left ? x + 8 : x - 8, sy = over ? y + (a.y > y ? 20 : -20) : y, mx = over ? sx : mix(sx, a.x, 0.35)
    const line = `M${sx} ${sy}L${mix(sx, mx, o)} ${sy}L${mix(mx, a.x, o)} ${mix(sy, a.y, o)}`; t.path.setAttribute('d', line); t.halo.setAttribute('d', line); t.halo.style.setProperty('--o', o); t.dot.setAttribute('cx', mix(mx, a.x, o)); t.dot.setAttribute('cy', mix(sy, a.y, o)); t.path.style.setProperty('--o', o); t.dot.style.setProperty('--o', o)
  })
}

/* ---------- frame ---------- */
let slow = 0, good = 0, tried = 0, frames = 0, lastY = 0
function frame(t, ms) {
  const dt = Math.min(0.05, ms / 1000); time += dt; lenis?.raf(t * 1000)
  const y = lenis ? lenis.scroll : scrollY; if (y !== lastY || frames < 3) onScroll(y); sound.scene({ near: clamp((shot.z - 1.4) / 3.5), wind: ((y - lastY) / Math.max(dt, 0.004)) * 0.016, uv: shot.glow ?? 0, scan: fx.scan ?? 0 }); { const vel = clamp((y - lastY) / Math.max(dt, 0.004) / H, -3, 3), e = 1 - Math.exp(-dt * 5); pose.bank = mix(pose.bank ?? 0, calm ? 0 : vel * 0.05, e); pose.rush = mix(pose.rush ?? 0, calm ? 0 : Math.abs(vel) * 0.03, e) } lastY = y
  tell(); feelTick(dt); fx(); alignTick(dt); hintTick(dt)
  if (runT?.live) { runT.t = Math.min(runT.total, runT.t + dt); digits((runT.t / runT.total) * 3.91); if (runT.t >= runT.total && !cube.busy) { runT = null; sound.bloom(); if (!calm) gsap.fromTo('#clock span', { fontStretch: '150%' }, { fontStretch: '100%', duration: 1.2, ease: 'elastic.out(1,.4)', stagger: 0.03 }) } }
  if (you.phase === 'timing') { you.t += ms / 1000; $('#timer').textContent = secsText(you.t) }
  { // your pointer is an inspection lamp; with no pointer it drifts by itself
    const free = coarse || !pointer.in || calm, e = 1 - Math.exp(-dt * (free ? 1.4 : 9)), gx = calm ? 0.24 : free ? 0.5 + 0.42 * Math.sin(time * 0.55) : pointer.x / W, gy = calm ? 0.24 : free ? 0.4 + 0.32 * Math.cos(time * 0.43) : pointer.y / H
    hand.x = mix(hand.x, gx, e); hand.y = mix(hand.y, gy, e)
  }
  applyPose(dt); cube.group.updateMatrixWorld(true)
  // pieces lean away from the cursor when the cube is open
  const open = cube.view.explode * (1 - shot.solo), g = new THREE.Vector3()
  const near = open > 0.15 && shot.z < 2.6 && pointer.in && !calm ? (o) => { const s = toScreen(g.setFromMatrixPosition(o.mat).addScaledVector(o.dir, 18)); const dx = s.x - pointer.x, dy = s.y - pointer.y, d = Math.hypot(dx, dy), r = H * 0.2; return g.copy(o.dir).normalize().multiplyScalar(d < r ? (1 - d / r) ** 2 * 2600 * open : 0) } : null
  cube.update(dt, time, near)
  stage.shared.uClosed.value = clamp(1 - cube.view.explode * 2.2 - cube.view.scatter * 2 - cube.view.strip * 2 - cube.view.slab * 1.2 - shot.xr * 1.4 - shot.solo * 2); cube.clearMat.uniforms.uAmt.value = cube.view.clear
  const u = stage.u; u.uTime.value = time; u.uRow.value.set(...slices.r); u.uCol.value.set(...slices.c); u.uShadow.value = 1 - 0.5 * cube.view.strip
  const c = toScreen(g.set(0, 0, 0)), d = u.uDpr.value; u.uMag.value.set(hand.x * W * d, (1 - hand.y) * H * d); u.uShift.value.set((hand.x - 0.5) * 0.022, (0.5 - hand.y) * 0.016); stage.shared.uHand.value.set((hand.x - 0.5) * 2.3, (0.5 - hand.y) * 1.9, -0.34).normalize(); u.uHub.value.set(c.x * d, (H - c.y) * d)
  // where can the cube be touched
  const size = Math.abs(toScreen(g.set(0, 0, 0)).x - W / 2) * 0 + Math.min(W, 92 * cube.group.scale.x / ((2 * Math.tan((stage.cam.fov * Math.PI) / 360) * 300) / H)); grab.style.width = grab.style.height = `${size}px`; grab.style.transform = `translate3d(${c.x - size / 2}px,${c.y - size / 2}px,0)`; grab.style.visibility = shot.solo > 0.05 ? 'hidden' : ''
  // shed resolution before shedding frames; resizing wipes the canvas, so it comes before the drawing
  frames++; if (!document.hidden && frames > 40) { slow += ms > 24 ? 1 : ms < 18 ? -0.5 : 0; slow = Math.max(-1, slow); const floor = stage.q.floor
    if (slow > 40 && stage.scale > floor) { stage.scale = Math.max(floor, stage.scale * 0.85); stage.resize(); slow = 0; if (good < 240) tried++; good = 0 }
    // a hiccup should not cost sharpness for good: after a calm spell take it back, unless that has already failed twice
    good = ms < 20 ? good + 1 : 0; if (good > 300 && stage.scale < 1 && tried < 3) { stage.scale = Math.min(1, stage.scale / 0.85); stage.resize(); good = 0 } }
  tagTick(); stage.render()
}

/* ---------- start ---------- */
async function boot() {
  layout(); reel(20)
  const lite = coarse || Math.min(W, H) < 700, load = $('#load b'), prog = { v: 0 }
  stage = new Stage($('#gl'), { lite, calm, quality }); history.scrollRestoration = 'manual'; if (!location.hash.startsWith('#s=')) scrollTo(0, 0)
  const bar = gsap.to(prog, { v: 88, duration: 1.4, ease: 'power2.out', onUpdate: () => (load.textContent = Math.round(prog.v)) })
  const [parts] = await Promise.all([loadParts(`${import.meta.env.BASE_URL}models/v11${lite ? '-lite' : ''}.glb`), document.fonts.load('900 80px "Anybody Variable"'), document.fonts.load('400 16px "Rubik Variable"')])
  stage.drawBoards(W, H); cube = new Cube(parts, stage.shared); cube.calm = calm; cube.reset(invert(STORY)); stage.setCube(cube); await stage.warm()
  cube.on.start = (a) => { if (a.move) { if (!a.mute) { sound.turn(a.dur * 0.5, a.quiet ? 0.35 : a.soft ? 0.6 : 0.95, a.bright || 1); if (!a.quiet) sound.note(a.move, a.sing || (a.soft ? 0.55 : 0.8), a.soft ? 0.35 : 0.9) } if (!a.quiet && !a.soft) kick(a.move); flash(a.move); if (!a.quiet && !a.soft && !a.mute) lean(a.move); if (a.soft && !calm) gsap.fromTo(pose, { jolt: (Math.random() - 0.5) * 0.05 }, { jolt: 0, duration: 0.25, overwrite: 'auto' }) }
    if (chapter === 'yours' && you.phase === 'armed' && (a.user || extra.length)) { setYou('timing'); you.made = [] } if (chapter === 'yours' && you.phase === 'timing' && a.move) you.made.push(a.move) }
  const panOf = (p) => clamp((toScreen(p).x / W) * 2 - 1, -1, 1) * 0.7
  let heard = 0, heardAt = 0
  cube.on.part = (s, out) => { if (time - heardAt > 0.03) { heardAt = time; heard = 0 } if (heard++ < 5) sound.part(s.snd, out, panOf(new THREE.Vector3().setFromMatrixPosition(s.piece ? s.piece.mat : cube.coreMat).add(s.out)), s.n ?? 0) }
  cube.on.dial = (which, level) => { sound.detent(which, clamp(level, 0, 7), which ? -0.15 : 0.15); if (!calm) gsap.fromTo(which ? '#bouN' : '#tenN', { yPercent: -45, scaleY: 1.35 }, { yPercent: 0, scaleY: 1, duration: 0.28, ease: 'back.out(3)', overwrite: true }) }
  cube.on.snap = (a) => { if (a.mag) sound.align(clamp(Math.abs(a.from) * 1.9, 0.2, 1)); else if (!a.mute) sound.snap(a.quiet ? 0.35 : a.soft ? 0.6 : 0.95, a.bright || 1) }
  cube.on.done = (a) => { if (a.mag || cube.queue.length || !cube.state.solved) return; if (chapter === 'last') solvedNow(); if (chapter === 'yours' && you.phase === 'timing') finish(`Solved in ${secsText(you.t)} seconds and ${you.made.length} turns.`) }
  if (!calm) { lenis = new Lenis({ autoRaf: false, lerp: 0.095, wheelMultiplier: 0.9 }); gsap.ticker.lagSmoothing(0) }
  onScroll(0)
  gsap.ticker.add(frame)
  bar.kill(); load.textContent = '100'; $('#load').hidden = true
  if (!calm) { // the page arrives scrambled and rolls into place
    slices.r = [-1.6, 2.3, -2.7]; gsap.to(slices.r, { 0: 0, 1: 0, 2: 0, duration: 2, ease: 'expo.out', stagger: 0.1 }); cube.view.scatter = 0.9; gsap.to(cube.view, { scatter: 0, duration: 1.5, ease: 'expo.inOut', delay: 0.35 }); gsap.to(pose, { intro: 0, duration: 2.2, ease: 'expo.inOut' })
  }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const w = innerWidth; if (coarse && w === W && Math.abs(innerHeight - H) < 160) return; layout(); stage.resize(); stage.drawBoards(W, H); tags.forEach((t) => (t.w = 0)); onScroll(lenis ? lenis.scroll : scrollY); stage.render() }, 120) })
  const sh = location.hash.match(/^#s=([a-r]*)\.([a-r]*)$/), a = sh && decode(sh[1]), b = sh && decode(sh[2])
  if (a?.length && b?.length && new CubeState().apply(a).apply(b).solved) { skipTo(); $('#youP').textContent = 'Someone sent you a solve. Press play to hear it.'; const s = $('#scramble span'); s.textContent = 'Play it'; $('#scramble').onclick = () => { s.textContent = 'Scramble'; $('#scramble').onclick = () => scramble(); scramble(a); cube.queue.at(-1).onDone = () => tune(b, `That was ${b.length} turns. Now make your own.`) } }
  window.__eighteen = { cube, stage, sound, go, secs: () => secs, lenis: () => lenis, state: () => ({ chapter, story, storyTo, extra, landed, unlocked, you, scale: stage.scale }) }
}
boot().catch((e) => { console.error(e); document.documentElement.classList.add('flat'); $('#speed').hidden = $('#yours').hidden = false; $$('.panel').forEach((p) => p.classList.add('active')) })
