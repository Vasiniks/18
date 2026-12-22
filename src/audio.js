// Real recordings where a recording exists (magnets meeting, a cube turning), modelled foley for the rest; this file places both in a room and plays the music.
import { ALL_TURNS } from './moves.js'
import { RECIPES, room } from './foley.js'
const DEG = { D: 0, B: 3, L: 5, F: 7, R: 10, U: 14 }
const hz = (n) => 146.83 * 2 ** (n / 12) // D3
export const noteOf = (m) => DEG[m[0]] + (m[1] === '2' ? 24 : m[1] === "'" ? 12 : 0)
const PADS = { hero: [0, 7, 15, 22], turns: [0, 7, 14, 21], coat: [-2, 5, 14, 20], inside: [-4, 8, 15, 19], parts: [-9, 3, 10, 17], magnets: [-7, 5, 12, 19], feel: [-2, 5, 14, 17], last: [0, 7, 12, 19], speed: [-5, 7, 14, 19], yours: [0, 10, 15, 22] }
// back to back in each file: [file, how many, seconds each]. Every turn is a whole one: up to LAND seconds of sliding, the landing, then the ring
const REAL = { magnet: ['magnets', 5, 0.15], turn: ['turns', 12, 0.38] }, LAND = 0.2
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), rand = (a, b) => a + Math.random() * (b - a)
export class Sound {
  on = false; near = 0; last = {}
  #init() {
    const c = (this.c = new (window.AudioContext || window.webkitAudioContext)()), fs = c.sampleRate, G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
    this.master = G(0); const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.12; this.master.connect(comp).connect(c.destination)
    // two spaces: a small treated room for plastic, a long soft hall for notes
    const verb = (ir, g) => { const v = c.createConvolver(), b = c.createBuffer(2, ir[0].length, fs); ir.forEach((d, i) => b.copyToChannel(d, i)); v.buffer = b; v.connect(G(g, this.master)); return v }
    this.room = G(0.5); this.room.connect(verb(room(fs, 0.42), 0.5)); this.hall = verb(room(fs, 2.8, { early: 5, damp: 2.4, seed: 9, gap: 0.06 }), 0.32)
    this.shelf = c.createBiquadFilter(); this.shelf.type = 'highshelf'; this.shelf.frequency.value = 3200; this.shelf.connect(this.master); this.shelf.connect(this.room)
    this.buf = {}; for (const k in RECIPES) this.buf[k] = RECIPES[k](fs).map((d) => { const b = c.createBuffer(1, d.length, fs); b.copyToChannel(d, 0); return b })
    // without them the modelled sounds still cover everything
    for (const k in REAL) { const [file, n, len] = REAL[k]; fetch(`${import.meta.env.BASE_URL}sounds/${file}.flac`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((d) => c.decodeAudioData(d)).then((all) => {
      const d = all.getChannelData(0), sr = all.sampleRate; this.buf[k] = Array.from({ length: n }, (_, i) => { const from = Math.round(i * len * sr), part = d.slice(from, from + Math.round(len * sr)), b = c.createBuffer(1, part.length, sr); b.copyToChannel(part, 0); return b })
    }).catch(() => {}) }
    // turns skip the close-up shelf: it would only sharpen them
    this.cube = G(1, this.master); this.cube.connect(this.room)
    // pad: four soft voices, each a detuned pair, breathing through a slow filter
    this.padF = c.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 620; this.padF.Q.value = 0.3; const lfo = c.createOscillator(), lg = G(170, this.padF.frequency); lfo.frequency.value = 0.07; lfo.connect(lg); lfo.start()
    this.padG = G(0.05, this.master); this.padF.connect(this.padG); this.padG.connect(this.hall)
    this.osc = [0, 1, 2, 3].flatMap((i) => [-6, 5].map((det, k) => { const o = c.createOscillator(), p = c.createStereoPanner(); o.type = i ? 'triangle' : 'sawtooth'; o.detune.value = det; p.pan.value = (k ? 1 : -1) * (0.2 + i * 0.2); o.connect(G(i ? 1 : 0.32, p)); p.connect(this.padF); o.start(); return { o, i } }))
    const nb = c.createBuffer(1, fs, fs), d = nb.getChannelData(0); for (let i = 0; i < fs; i++) d[i] = Math.random() * 2 - 1
    const loop = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = G(0, this.master); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); s.start(); return { f: b.frequency, g: g.gain } }
    this.air = loop('bandpass', 420, 0.7)
    // lamp hum: mains buzz with a fizz on top, for the curing lamp and the x-ray
    const hum = c.createOscillator(), hf = c.createBiquadFilter(); hum.type = 'sawtooth'; hum.frequency.value = 100; hf.type = 'bandpass'; hf.frequency.value = 700; hf.Q.value = 1.4; const hg = G(0, this.master); hum.connect(hf).connect(hg); hum.start(); this.hum = { f: hf.frequency, p: hum.frequency, g: hg.gain, z: loop('bandpass', 6200, 3) }
    this.pad(this.chapter || 'hero')
  }
  toggle(v = !this.on) {
    if (v && !this.c) try { this.#init() } catch { return false }
    this.on = v; if (this.c) { if (v) this.c.resume(); this.master.gain.setTargetAtTime(v ? 0.9 : 0, this.c.currentTime, 0.06) }
    return this.on
  }
  hush(hidden) { if (this.c && this.on) hidden ? this.c.suspend() : this.c.resume() }
  pad(ch) { this.chapter = ch; if (!this.c) return; const p = PADS[ch]; for (const { o, i } of this.osc) o.frequency.setTargetAtTime(hz(p[i] - 12), this.c.currentTime, 0.45) }
  tension(x) { if (this.c && x !== this.tn) { this.tn = x; this.padF.frequency.setTargetAtTime(620 + x * 1300, this.c.currentTime, 0.2); this.padG.gain.setTargetAtTime(0.05 * (1 - x * 0.96), this.c.currentTime, 0.5) } }
  // every frame: how close the lens is, how fast the page moves, which lamp is lit
  scene({ near = 0, wind = 0, uv = 0, scan = 0 }) {
    if (!this.on) return; const t = this.c.currentTime, a = clamp(Math.abs(wind) / 60), set = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k); this.near = near
    set(this.shelf.gain, near * 4.5); set(this.room.gain, 0.5 - near * 0.36); set(this.air.g, a * 0.05); set(this.air.f, 260 + a * 1200)
    const h = Math.max(uv, scan); set(this.hum.g, h * 0.05); set(this.hum.f, 500 + uv * 500 + scan * 1500); set(this.hum.p, scan > uv ? 150 : 100, 0.2); set(this.hum.z.g, h * 0.012)
  }
  // from: seconds into the recording, eased in so the cut is silent. soft: roll off everything above this many Hz
  #play(name, { g = 1, rate = 1, pan = 0, at = 0, wet, bus, len, from = 0, soft } = {}) {
    if (!this.on) return; const c = this.c, list = this.buf[name]; if (!list) return; let i = Math.floor(Math.random() * list.length); if (i === this.last[name] && list.length > 1) i = (i + 1) % list.length; this.last[name] = i
    const s = c.createBufferSource(), a = c.createGain(), p = c.createStereoPanner(), t = c.currentTime + at; s.buffer = list[i]; s.playbackRate.value = rate; a.gain.value = g; p.pan.value = clamp(pan, -0.8, 0.8)
    if (soft) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = soft; f.Q.value = 0.5; s.connect(f).connect(a) } else s.connect(a)
    a.connect(p).connect(bus || this.shelf); if (wet) p.connect(wet); s.start(t, from); if (from) { a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.012) }
    if (len) { a.gain.setValueAtTime(g, t); a.gain.setTargetAtTime(0, t + len * 0.7, len * 0.12); s.stop(t + len * 1.4) } return a
  }
  // a layer sliding without landing: the run-up of a real turn, faded out before it gets there
  scrape(len = 0.2, g = 1) {
    const real = !!this.buf?.turn, a = this.#play(real ? 'turn' : 'slide', { g: 0.0001, rate: real ? clamp(0.17 / len, 0.55, 1) : rand(0.9, 1.15) * clamp(0.24 / len, 0.8, 1.5), len, soft: 3800, bus: this.cube }); if (!a) return
    const t = this.c.currentTime, d = real ? Math.min(len, 0.3) : len; a.gain.cancelScheduledValues(t); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime((real ? 0.34 : 0.16) * g, t + d * 0.45); a.gain.linearRampToValueAtTime(0.0001, t + d)
  }
  // a layer setting off, due to land in `eta` seconds: one whole recorded turn, started so that both land together
  turn(eta, g = 1, bright = 1, pan = 0) {
    if (!this.buf?.turn) return this.scrape(eta * 1.7, g)
    const rate = bright ** 0.6 * rand(0.94, 1.05) * clamp(LAND / eta, 0.86, 1.12), run = LAND / rate
    this.#play('turn', { g: 0.95 * g * rand(0.85, 1), rate, pan, bus: this.cube, at: Math.max(0, eta - run), from: Math.max(0, run - eta) * rate })
  }
  // the moment it lands: weight, and the magnets heard through the plastic
  snap(g = 1, bright = 1, pan = 0) {
    this.#play('thud', { g: 0.1 * g * rand(0.85, 1), rate: bright ** 0.6 * rand(0.95, 1.05), pan, bus: this.cube })
    if (this.buf?.turn) this.#play('magnet', { g: 0.09 * g, rate: rand(0.8, 0.88), pan, soft: 3200, bus: this.cube }); else this.#play('clack', { g: 0.4 * g, rate: 0.9 * bright, pan, soft: 3600, bus: this.cube })
  }
  // two magnets meeting
  magnet(g = 0.6, rate = 1, pan = 0, at = 0, soft) { this.#play(this.buf?.magnet ? 'magnet' : 'clink', { g, rate: rate * rand(0.97, 1.03), pan, at, soft }) }
  // a layer pulled straight: several pairs close within a few milliseconds of each other
  align(g = 1, pan = 0) { [0, 0.007, 0.012, 0.021].forEach((at, i) => this.magnet([0.8, 0.5, 0.34, 0.2][i] * g, 0.94 + i * 0.07, pan + (i % 2 ? 0.18 : -0.18), at, 5200)); this.#play('thud', { g: 0.25 * g, pan, at: 0.004, bus: this.cube }) }
  note(m, g = 1, len = 0.9) { if (ALL_TURNS.includes(m)) this.#bar(noteOf(m), 0.2 * g, len, 0, 0, 3000) }
  #bar(n, g, len, at = 0, pan = 0, soft) { this.#play('bar', { g, soft, rate: hz(n) / 330, pan, at, wet: this.hall, bus: this.master, len: len < 0.6 ? len : 0 }) }
  tick(i = 0) { this.#play('tink', { g: 0.05, rate: 0.8 + (i % 12) * 0.035 }) }
  // one notch of a dial. `level` 0..7; both ends have a hard stop
  detent(which, level, pan = 0) {
    this.#play('detent', { g: 0.7, rate: (which ? 0.8 : 1) * (0.94 + level * 0.022) * rand(0.99, 1.01), pan }); if (level === 0 || level === 7) this.#play('stop', { g: 0.5, rate: which ? 0.9 : 1.05, pan, at: 0.012 })
    this.#bar([0, 3, 5, 7, 10, 12, 15, 17][level] + (which ? 0 : 12), 0.07, 0.3, 0.011, pan)
  }
  // parts leaving and returning
  part(kind, out, pan = 0, i = 0) {
    const p = { pan }, r = rand(0.97, 1.03)
    if (kind === 'cap') out ? this.#play('pop', { ...p, g: 0.62, rate: r }) : (this.#play('clack', { ...p, g: 0.5, rate: 1.18 * r }), this.#play('shell', { ...p, g: 0.25, rate: r }))
    else if (kind === 'shell') this.#play('shell', { ...p, g: 0.4, rate: r * (out ? 1 : 0.9) })
    else if (kind === 'button') { this.#play('detent', { ...p, g: 0.5, rate: 0.72 * r }); this.#play(out ? 'pop' : 'tock', { ...p, g: 0.4, rate: 1.3 * r, at: 0.05 }) } // the quarter turn, then free
    else if (kind === 'cup') this.#play('tock', { ...p, g: 0.42, rate: (out ? 0.9 : 0.8) * r })
    else if (kind === 'capsule') this.#play('tock', { ...p, g: 0.4, rate: (out ? 1.05 : 0.92) * (1 + i * 0.06) })
    else if (kind === 'dial') this.#play('detent', { ...p, g: 0.6, rate: (i ? 0.8 : 1) * r })
    else if (kind === 'ring') out ? this.#play('tink', { ...p, g: 0.2, rate: 0.62 + i * 0.06 }) : this.magnet(0.6, 0.72 + i * 0.05, pan)
    else if (kind === 'ball') { out ? this.#play('tink', { ...p, g: 0.17, rate: 0.85 + i * 0.022 }) : this.magnet(0.34, 0.9 + i * 0.02, pan); if (out) this.#bar([0, 3, 5, 7, 10][i % 5] + 12 * Math.floor(i / 5) + 5, 0.07, 1.2, 0, pan) }
    else out ? this.#play('tink', { ...p, g: 0.2, rate: 0.95 * (1 + i * 0.07) }) : this.magnet(0.6, 1.02 + i * 0.05, pan)
  }
  whoosh(pan = 0) { if (!this.on) return; const a = this.#play('slide', { g: 0.0001, rate: 0.34, pan, wet: this.hall }), t = this.c.currentTime; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.1, t + 0.28); a.gain.linearRampToValueAtTime(0.0001, t + 0.8) }
  bloom() { [0, 7, 12, 15, 19, 24, 27, 31, 36].forEach((n, i) => this.#bar(n, 0.26 - i * 0.012, 3, i * 0.062, (i % 2 ? 1 : -1) * i * 0.07)) }
}
