// Everything heard is synthesised here. A turn is three things: plastic scrape, magnet snap, and its own note.
import { ALL_TURNS } from './moves.js'
const DEG = { D: 0, B: 3, L: 5, F: 7, R: 10, U: 14 }
const hz = (n) => 146.83 * 2 ** (n / 12) // D3
export const noteOf = (m) => DEG[m[0]] + (m[1] === '2' ? 24 : m[1] === "'" ? 12 : 0)
const PADS = { hero: [0, 7, 15], turns: [0, 7, 14], coat: [-2, 8, 14], inside: [-4, 8, 15], magnets: [-7, 5, 12], feel: [-2, 5, 14], last: [0, 7], speed: [-5, 7, 14], yours: [0, 10, 15] }
export class Sound {
  on = false
  #init() {
    const c = (this.c = new (window.AudioContext || window.webkitAudioContext)())
    this.master = c.createGain(); this.master.gain.value = 0
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination)
    const n = c.sampleRate * 1.9, ir = c.createBuffer(2, n, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.4 }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.22; this.verb.connect(vg).connect(this.master)
    const nb = (this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.padF = c.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 520; this.padF.Q.value = 0.4
    this.padG = c.createGain(); this.padG.gain.value = 0.05; this.padF.connect(this.padG); this.padG.connect(this.master); this.padG.connect(this.verb)
    this.osc = [0, 1, 2].flatMap((i) => [-4, 5].map((det) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.connect(this.padF); o.start(); return { o, i } }))
    const w = c.createBufferSource(); w.buffer = nb; w.loop = true; this.airF = c.createBiquadFilter(); this.airF.type = 'bandpass'; this.airF.Q.value = 0.8; this.airF.frequency.value = 500
    this.air = c.createGain(); this.air.gain.value = 0; w.connect(this.airF).connect(this.air).connect(this.master); w.start()
    this.pad(this.chapter || 'hero')
  }
  toggle(v = !this.on) {
    if (v && !this.c) try { this.#init() } catch { return false }
    this.on = v; if (this.c) { if (v) this.c.resume(); this.master.gain.setTargetAtTime(v ? 0.9 : 0, this.c.currentTime, 0.06) }
    return this.on
  }
  hush(hidden) { if (this.c && this.on) hidden ? this.c.suspend() : this.c.resume() }
  pad(ch) { this.chapter = ch; if (!this.c) return; const p = PADS[ch]; for (const { o, i } of this.osc) o.frequency.setTargetAtTime(hz(p[i % p.length] - 12), this.c.currentTime, 0.5) }
  tension(x) { if (this.c) { this.padF.frequency.setTargetAtTime(520 + x * 1400, this.c.currentTime, 0.2); this.padG.gain.setTargetAtTime(0.05 * (1 - x * 0.96), this.c.currentTime, 0.5) } }
  wind(v) { if (this.on) { const a = Math.min(1, Math.abs(v) / 60); this.air.gain.setTargetAtTime(a * 0.07, this.c.currentTime, 0.08); this.airF.frequency.setTargetAtTime(300 + a * 1500, this.c.currentTime, 0.1) } }
  #burst(t, f, q, g, len, type = 'bandpass') {
    const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise
    b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + len)
    s.connect(b).connect(a); a.connect(this.master); a.connect(this.verb); s.start(t, Math.random() * 0.8, len + 0.02)
  }
  #ping(t, f, g, len, type = 'sine', send = true) {
    const c = this.c, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t)
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + 0.003); a.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(a); a.connect(this.master); if (send) a.connect(this.verb); o.start(t); o.stop(t + len + 0.02); return o
  }
  scrape(len = 0.2, g = 1) { if (this.on) { const t = this.c.currentTime; this.#burst(t, 2600 + Math.random() * 900, 0.9, 0.05 * g, len); this.#burst(t, 5200, 1.2, 0.022 * g, len * 0.7) } }
  snap(g = 1, bright = 1) {
    if (!this.on) return; const t = this.c.currentTime, r = () => 0.94 + Math.random() * 0.12
    this.#burst(t, 3400 * bright * r(), 1.4, 0.5 * g, 0.022); this.#burst(t + 0.007, 1500 * r(), 2.4, 0.4 * g, 0.034)
    this.#ping(t, 1180 * bright * r(), 0.075 * g, 0.045, 'triangle'); this.#ping(t, 2310 * bright * r(), 0.045 * g, 0.03, 'triangle')
    const o = this.#ping(t, 210, 0.3 * g, 0.075, 'sine', false); o.frequency.exponentialRampToValueAtTime(82, t + 0.07)
  }
  note(m, g = 1, len = 0.9) {
    if (!this.on || !ALL_TURNS.includes(m)) return
    const t = this.c.currentTime, f = hz(noteOf(m)); this.#ping(t, f, 0.17 * g, len); this.#ping(t, f * 3.98, 0.045 * g, len * 0.22); this.#ping(t, f * 2, 0.03 * g, len * 0.5, 'triangle')
  }
  tick(i = 0) { if (this.on) this.#ping(this.c.currentTime, 900 + (i % 8) * 90, 0.03, 0.03, 'triangle') }
  bloom() { if (this.on) [0, 7, 12, 15, 19, 24, 31].forEach((n, i) => { const t = this.c.currentTime + i * 0.055; this.#ping(t, hz(n), 0.13, 2.6); this.#ping(t, hz(n) * 2.003, 0.035, 1.8) }) }
}
