// Giant type for each page, drawn once into a mask: red = tone-on-tone ink, green = accent ink.
import * as THREE from 'three'
const lin = (h) => new THREE.Color(h)
export const BOARDS = {
  hero:    { bg: '#C5201B', tone: '#B21813', acc: '#F6C65B', text: '#fff', rows: ['EIGHTEEN', 'EIGHTEEN', 'EIGHTEEN'], accent: [0] },
  turns:   { bg: '#F1F2EF', tone: '#E6E8E4', acc: '#C5201B', text: '#1b1615', rows: ['', '', ''], accent: [] },
  coat:    { bg: '#2B1470', tone: '#35198A', acc: '#B79BFF', text: '#fff', rows: ['WET GLOSS', 'WET GLOSS', 'WET GLOSS'], accent: [] },
  inside:  { bg: '#0B58CF', tone: '#0A4FBC', acc: '#FFFFFF', text: '#fff', rows: ['LOOK RIGHT', 'THROUGH IT', 'LOOK RIGHT'], accent: [0, 1] },
  parts:   { bg: '#17120F', tone: '#251D18', acc: '#C4814F', text: '#fff', rows: ['8 CORNERS', '12 EDGES', '6 CENTRES'], accent: [] },
  magnets: { bg: '#0B7F33', tone: '#0A9A3C', acc: '#FFFFFF', text: '#fff', rows: ['', '', ''], accent: [], field: 1 },
  feel:    { bg: '#F4730F', tone: '#E96606', acc: '#2A1002', text: '#2A1002', rows: ['TIGHT', 'LOOSE', 'BOUNCY'], accent: [] },
  last:    { bg: '#F1F2EF', tone: '#E3E5E1', acc: '#C5201B', text: '#1b1615', rows: ['ONE', 'TURN', 'LEFT'], accent: [0, 1] },
  speed:   { bg: '#FFD00F', tone: '#F6C400', acc: '#211A00', text: '#211A00', rows: ['', '', ''], accent: [] },
  yours:   { bg: '#C5201B', tone: '#B21813', acc: '#F6C65B', text: '#fff', rows: ['YOUR TURN', 'YOUR TURN', 'YOUR TURN'], accent: [0] },
}
const STRETCH = ['ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded', 'extra-expanded']
export function makeBoard(key, w, h) {
  const b = BOARDS[key], k = Math.min(1, 1800 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k)
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  const rh = H / 3
  b.rows.forEach((t, i) => {
    if (!t) return
    const size = (rh * 0.8) / 0.72
    g.textAlign = 'center'; g.font = `900 ${size}px "Anybody Variable"`
    // choose the drawn width closest to the space, then scale the small remainder
    let best = null
    for (const s of STRETCH) { if ('fontStretch' in g) g.fontStretch = s; const m = g.measureText(t).width, r = (W * 0.965) / m; if (!best || Math.abs(Math.log(r)) < Math.abs(Math.log(best.r))) best = { s, r } }
    if ('fontStretch' in g) g.fontStretch = best.s
    const m = g.measureText(t); const cap = m.actualBoundingBoxAscent
    g.save(); g.translate(W / 2, rh * i + rh / 2); g.scale(best.r, (rh * 0.84) / cap)
    g.fillStyle = b.accent.includes(i) ? '#0f0' : '#f00'; g.fillText(t, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, cap / 2); g.restore()
  })
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  return { key, tex, bg: lin(b.bg), tone: lin(b.tone), acc: lin(b.acc), field: b.field || 0 }
}
