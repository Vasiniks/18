import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { CubeState, parse, notate, inverse } from './moves.js'
import { clearMat, NEUTRAL, SET, LENS } from './shaders.js'
import { peel, TILE } from './peel.js'

export const COLORS = { F: '#F3F3F0', B: '#F8E406', U: '#0060D4', D: '#12BE2C', R: '#D00C0A', L: '#FF6E05' }
const tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3(), sun = new THREE.Vector3(), tmpM = new THREE.Matrix4(), mvp = new THREE.Matrix4(), rot3 = new THREE.Matrix3()
const SHADOW = new THREE.MeshBasicMaterial()
export const SUN = new THREE.Vector3(-0.75, 0.9, 1).normalize()
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10) }
// the piece each close-up is about, by where it sits: corner, edge, centre. The core is nobody's piece.
const FOCUS = { corner: [1, 1, 1], edge: [1, 0, 1], center: [0, 0, 1] }, KINDS = ['corner', 'edge', 'center', 'core']
const V = (a) => new THREE.Vector3(...a)
const AX = [V([1, 0, 0]), V([0, 1, 0]), V([0, 0, 1])]
const faceOf = (v) => { const a = [0, 1, 2].reduce((b, i) => (Math.abs(v.getComponent(i)) > Math.abs(v.getComponent(b)) ? i : b), 0); return [['R', 'L'], ['U', 'D'], ['F', 'B']][a][v.getComponent(a) > 0 ? 0 : 1] }
const along = (p, d) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(AX[2], d.clone().normalize()), new THREE.Vector3(1, 1, 1))
const ROTS = (() => {
  const out = [new THREE.Matrix4()], q = [0, 1, 2].map((i) => new THREE.Matrix4().makeRotationAxis(AX[i], Math.PI / 2)), key = (m) => m.elements.map(Math.round).join()
  const seen = new Set([key(out[0])])
  for (let i = 0; i < out.length; i++) for (const r of q) { const m = r.clone().multiply(out[i]); m.elements.forEach((v, k) => (m.elements[k] = Math.round(v))); if (!seen.has(key(m))) { seen.add(key(m)); out.push(m) } }
  return out
})()

export async function loadParts(url) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), out = {}
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return
    // undo quantisation so the parts sit back in millimetres
    const g = new THREE.BufferGeometry(); g.setIndex(o.geometry.index)
    for (const n of ['position', 'normal']) {
      const a = o.geometry.attributes[n]; if (!a) continue; const f = new Float32Array(a.count * 3)
      for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i) }
      g.setAttribute(n, new THREE.BufferAttribute(f, 3))
    }
    const th = o.geometry.attributes._thick; if (th) g.setAttribute('_thick', new THREE.BufferAttribute(Float32Array.from({ length: th.count }, (_, i) => th.getX(i)), 1))
    g.applyMatrix4(o.matrixWorld); out[o.name || o.parent.name] = g
  })
  return out
}

function emblem() {
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024)
  g.translate(512, 512); g.scale(512 / 270, 512 / 270); g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.lineCap = 'round'
  const rr = (h, r, w) => { g.lineWidth = w; g.beginPath(); g.roundRect(-h, -h, h * 2, h * 2, r); g.stroke() }
  rr(131, 14, 9); rr(110, 9, 7)
  g.save(); g.rotate(Math.PI / 4); g.fillStyle = '#000'; g.beginPath(); g.roundRect(-131, -131, 262, 262, 14); g.fill()
  rr(127, 12, 9.5); rr(109, 5, 7)
  g.lineWidth = 7; g.beginPath(); for (const k of [-38, 38]) { g.moveTo(k, -107); g.lineTo(k, 107); g.moveTo(-107, k); g.lineTo(107, k) } g.stroke(); g.restore()
  // clear a pocket for the numerals, then draw them as single bent strokes
  g.fillStyle = '#000'; g.beginPath(); g.roundRect(-72, -88, 144, 172, 26); g.fill()
  g.lineWidth = 15; g.beginPath(); g.moveTo(-62, -50); g.lineTo(-42, -66); g.lineTo(-42, 70); g.stroke()
  const hex = (cy, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; g.lineTo(28 + Math.cos(a) * r, cy + Math.sin(a) * r) } g.closePath(); g.stroke() }
  hex(-33, 35); hex(36, 38); g.lineWidth = 12; g.beginPath(); g.moveTo(27, -36); g.lineTo(38, -30); g.moveTo(27, 34); g.lineTo(38, 40); g.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; return t
}

export class Cube {
  constructor(parts, shared) {
    this.u = shared // uClosed, uWipe, uBounce
    this.state = new CubeState()
    this.group = new THREE.Group()
    this.view = { explode: 0, axial: 0, clear: 1, scatter: 0, slab: 0, xray: 0, strip: 0, solo: 0, far: 0, show: [0, 0, 0, 0], open: [0, 0, 0, 0] }
    this.coreMat = new THREE.Matrix4(); this.dials = [0, 1].map(() => ({ n: 3, to: 3, dir: 0, u: 0, a: 3, since: 9 }))
    this.hl = [0, 0, 0, 0]; this.hlTo = [0, 0, 0, 0]
    this.queue = []; this.anim = null; this.drag = null; this.hold = null; this.clock = 0
    this.on = { start() {}, snap() {}, done() {}, part() {}, dial() {} }
    this.pieces = this.state.pieces.map((p) => {
      const n = p.home.filter(Boolean).length, kind = n === 3 ? 'corner' : n === 2 ? 'edge' : 'center'
      const canon = V(kind === 'corner' ? [1, 1, 1] : kind === 'edge' ? [1, 1, 0] : [0, 0, 1])
      const rc = ROTS.find((r) => canon.clone().applyMatrix4(r).distanceTo(V(p.home)) < 0.01)
      return { p, kind, rc, home: V(p.home), push: new THREE.Vector3(), vel: new THREE.Vector3(), mat: new THREE.Matrix4(), dir: new THREE.Vector3(), seed: Math.random() * 6.28 }
    })
    this.#build(parts)
  }
  #solid(o, ghost = true) {
    const m = new THREE.MeshPhysicalMaterial(o)
    m.customProgramCacheKey = () => (m.userData.key || 'part') + ghost
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u); m.userData.extend?.(s)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCube, vSet;\n' + (m.userData.vHead || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvCube = (instanceMatrix * vec4(position,1.)).xyz; vSet = mat3(modelViewMatrix) * vCube / length(modelViewMatrix[0].xyz);\n' + (m.userData.vBody || ''))
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nlayout(location=1) out highp vec4 oB0; layout(location=2) out highp vec4 oS0;\nvarying vec3 vCube, vSet; uniform float uClosed, uWipe, uXray, uCoatX, uGlow, uLamp; uniform vec3 uBounce, uCoatV, uHand;\n' + NEUTRAL + SET + LENS + (m.userData.fHead || ''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (ghost ? 'if (vCube.y + sin(vCube.x*.35+vCube.z*.3)*1.2 > uWipe || vCube.x - vCube.z*.3 < uXray) discard;\n' : '') + (m.userData.fBody || ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (m.userData.rBody || '')).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (m.userData.cBody || ''))
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + (m.userData.nBody || ''))
        .replace('#include <opaque_fragment>', `
          float depthIn = 27.75 - max(abs(vCube.x), max(abs(vCube.y), abs(vCube.z)));
          float aoIn = mix(1., exp(-max(depthIn, 0.) * .17), uClosed);
          float rimB = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.);
          outgoingLight = outgoingLight * aoIn + uBounce * (diffuseColor.rgb * .10 + rimB * .22) * aoIn;
          ${m.userData.oBody || ''}
          outgoingLight = neutral(outgoingLight); oB0 = vec4(0., 0., lensOf(vViewPosition.z), 1.); oS0 = vec4(0.); // tone map before the samples are averaged, or bright edges stay jagged
          #include <opaque_fragment>`)
    }
    return m
  }
  #inst(geo, mat, n, layer = 0) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.renderOrder = layer; m.receiveShadow = !layer; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.onBeforeRender = () => (m.count = m.seen)
    // clear plastic adds nothing to the colour buffer, so do not make the GPU blend zeros into it, layer after layer
    if (layer) { const mask = (r, on) => { this.mask ??= r.getContext().getExtension('OES_draw_buffers_indexed') || {}; this.mask.colorMaskiOES?.(0, on, on, on, on) }; m.onBeforeRender = (r) => { m.count = m.seen; mask(r, false) }; m.onAfterRender = (r) => mask(r, true) }
    // shadows come from a coarser twin that shares the same places: the map could not show the difference
    const far = !layer && this.far.get(geo); if (far) { const t = (m.twin = new THREE.InstancedMesh(far, SHADOW, n)); t.instanceMatrix = m.instanceMatrix; t.frustumCulled = false; t.castShadow = true; t.layers.set(1); t.onBeforeShadow = () => (t.count = m.cast); this.group.add(t) }
    this.group.add(m); return m }
  #build(g) {
    this.far = new Map(Object.keys(g).filter((n) => g[n + '_far']).map((n) => [g[n], g[n + '_far']]))
    const by = (k) => this.pieces.filter((p) => p.kind === k), ident = new THREE.Matrix4()
    this.ghosts = []
    this.slots = [] // { mesh, i, piece|null, local, z, group }
    // out: where the part goes when its piece comes apart, in the piece's own frame (mm). ord: when it leaves, 0 first. spin: how far it turns on its axis
    const slot = (mesh, i, piece, local = ident, extra = {}) => (mesh.slots ??= []).push(this.slots[this.slots.push({ mesh, i, piece, local, m: new THREE.Matrix4(), x: 0, away: false, ord: 0, ...extra }) - 1])
    const D3 = V([1, 1, 1]).normalize(), D2 = V([1, 1, 0]).normalize(), Zed = (z) => V([0, 0, z]), capOut = { corner: D3.clone().multiplyScalar(17), edge: D2.clone().multiplyScalar(17), center: Zed(42) }
    const cap = (geo, kind) => {
     const paint = (ghost) => {
      const m = this.#solid({ color: '#fff', roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.3 }, ghost)
      m.userData.key = kind
      m.userData.vHead = 'attribute vec3 aA, aB, aC; varying vec3 vA, vB, vC, vL, vLN, vX, vY;'; m.userData.vBody = 'vA=aA; vB=aB; vC=aC; vL=position; vLN=normal; mat3 mv = mat3(modelViewMatrix) * mat3(instanceMatrix); vX = mv[0]; vY = mv[1];'
      // faces are true planes: snap the shading normal where the surface is flat, so reflections stay dead straight
      if (kind !== 'center') m.userData.nBody = `vec3 fl = vL; ${kind === 'edge' ? 'fl.z = -1e3;' : ''} float hi = max(fl.x, max(fl.y, fl.z)); vec3 ex = normalize(vX), ey = normalize(vY), ez = cross(ex, ey);
        vec3 flatN = fl.x >= hi ? ex : fl.y >= hi ? ey : ez; normal = normalize(mix(normal, flatN, smoothstep(.03, .002, 27.75 - hi))); nonPerturbedNormal = normal;`
      m.userData.fHead = 'varying vec3 vA, vB, vC, vL, vLN, vX, vY; uniform sampler2D tEmblem, tPeel;'
      m.userData.extend = (s) => { s.uniforms.tEmblem = { value: (this.emblem ??= emblem()) }; s.uniforms.tPeel = { value: (this.peel ??= peel()) } }
      m.userData.fBody = kind === 'center'
        ? 'vec3 cc = vA; if (vB.x > .5 && vLN.z > .4) { float e = texture2D(tEmblem, vL.xy / 18.2 + .5).r; cc = mix(cc, vec3(.60,.012,.018), e); } diffuseColor.rgb = cc;'
        : `vec3 q = vL; ${kind === 'edge' ? 'q.z = -1e3;' : ''} vec3 cc; float a1, a2;
           if (q.x >= q.y && q.x >= q.z) { cc = vA; a1 = q.x; a2 = max(q.y, q.z); } else if (q.y >= q.z) { cc = vB; a1 = q.y; a2 = max(q.x, q.z); } else { cc = vC; a1 = q.z; a2 = max(q.x, q.y); }
           float dd = a1 - a2; diffuseColor.rgb = cc * mix(.55, 1., smoothstep(0., max(fwidth(dd) * 1.2, .05), dd));`
      // frosted plastic ahead of the curing lamp, liquid gloss behind it
      m.userData.fHead += `\nfloat hsh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vno(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z); }`
      // a bank of curing tubes: razor sharp in the gloss, a vague glow in the frost
      m.userData.fHead += `\nfloat tubes(float x, float w){ float k = x * 1.9, c = floor(k) + .5, d = abs(k - c) / 1.9; float a = smoothstep(w + .012, w, d); return a * smoothstep(1.3, .2, abs(x)); }`
      m.userData.rBody = `float swell = 0.; float cd = dot(vCube, vec3(.94,.24,.24)) - uCoatX + (vno(vCube * .16) - .5) * 1.6 * uGlow; float ct = smoothstep(-.5, .5, cd); roughnessFactor = mix(.66, roughnessFactor, ct);`
      m.userData.nBody = (m.userData.nBody || '') + `\n {
          float fine = clamp(.22 / max(fwidth(vL.x) + fwidth(vL.y) + fwidth(vL.z), .001) - .6, 0., 1.);
          normal = normalize(normal + (vec3(vno(vL * 6.), vno(vL * 6. + 5.), vno(vL * 6. + 11.)) - .5) * .34 * (1. - ct) * fine);
          normal = normalize(normal + uCoatV * exp(-cd * cd * .55) * cd * .75 * uGlow); 
          // the cured coat follows a very faint Perlin swell, different on every piece, so long reflections are not ruler straight
          vec3 pn = abs(vLN); float who = dot(vA + vB * 2. + vC * 3., vec3(3.1, 5.7, 9.2)); bool px = pn.x > pn.y && pn.x > pn.z, py = !px && pn.y > pn.z;
          vec3 pt = texture2D(tPeel, (px ? vL.yz : py ? vL.zx : vL.xy) / TILE + who).xyz * 2. - 1.; vec3 qx = normalize(vX), qy = normalize(vY), qz = cross(qx, qy);
          normal = normalize(normal - ((px ? qy : py ? qz : qx) * pt.x + (px ? qz : py ? qx : qy) * pt.y) * PEEL * ct * smoothstep(.05, .6, dot(normalize(vViewPosition), normal))); swell = pt.z * ct;
          nonPerturbedNormal = normal; }`.replaceAll('TILE', TILE.toFixed(1)).replaceAll('PEEL', '.010')
      m.userData.cBody = 'material.clearcoat *= ct;'
      m.userData.oBody = `{ vec3 vd = normalize(vViewPosition), rr = reflect(-vd, normal); float nv = clamp(dot(vd, normal), 0., 1.), fr = (.042 + .6 * pow(1. - nv, 5.)) / (1. + 3. * max(dot(fwidth(normal), vec3(1.)) - .2, 0.)), ln = rr.x * .82 + rr.y * .57 - uLamp;
          vec3 pg = uBounce; outgoingLight += (photo(vSet, rr, uHand, pg, mix(38., 1.1, ct)) * fr * (1. + .10 * swell) * mix(.45, 1., ct) + diffuseColor.rgb * .16 * max(dot(normal, uHand) + .25, 0.)) * aoIn;
          outgoingLight += uGlow * (vec3(.42,.16,1.) * (exp(-cd * cd * .05) * .55 + exp(-cd * cd * 1.6) * 1.6) + vec3(.72,.52,1.) * mix(tubes(ln, .10) * .16, tubes(ln, .011) * .55, ct) * (.55 + rimB)); }`
      return m }
      const list = by(kind), geo2 = geo.clone(); this.far.set(geo2, this.far.get(geo)); const at = [0, 1, 2].map(() => new Float32Array(list.length * 3))
      list.forEach((p, i) => {
        if (kind === 'center') { const f = faceOf(p.home); new THREE.Color(COLORS[f]).toArray(at[0], i * 3); at[1][i * 3] = f === 'F' ? 1 : 0 } else for (let k = 0; k < (kind === 'corner' ? 3 : 2); k++) new THREE.Color(COLORS[faceOf(AX[k].clone().applyMatrix4(p.rc))]).toArray(at[k], i * 3)
      })
      ;['aA', 'aB', 'aC'].forEach((n, k) => geo2.setAttribute(n, new THREE.InstancedBufferAttribute(at[k], 3)))
      const mesh = this.#inst(geo2, paint(false), list.length); mesh.whole = mesh.material; mesh.cut = paint(true); mesh.tint = at.map((a) => a.slice()); list.forEach((p, i) => slot(mesh, i, p, ident, { z: kind === 'center' ? 17 : 0, out: capOut[kind], snd: 'cap', spin: kind === 'center' ? 0.7 : 0 })); (this.caps ??= []).push(mesh)
      const geo3 = new THREE.BufferGeometry().setIndex(geo.index); for (const n in geo2.attributes) geo3.setAttribute(n, /^a[ABC]$/.test(n) ? geo2.attributes[n].clone() : geo2.attributes[n]); this.ghosts.push([geo3, kind, list]) // same shape, but its own colours: the two are sorted separately
    }
    cap(g.corner_cap, 'corner'); cap(g.edge_cap, 'edge'); cap(g.center_cap, 'center')

    this.clearMat = new THREE.ShaderMaterial({ ...clearMat, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uXray: this.u.uXray, tStudio: { value: null }, uClosed: this.u.uClosed, uAmt: { value: 1 }, uViewInv: { value: new THREE.Matrix3() } } })
    const variant = (defines) => { const m = this.clearMat.clone(); m.uniforms = this.clearMat.uniforms; m.defines = defines; return m }
    const mid = (x, y, z, more) => variant({ MID: `vec3(${[x, y, z].map((v) => v.toFixed(1))})`, ...more }), walls = { corner: mid(17, 17, 17, { SCALES: 1 }), edge: mid(18, 18, 0), center: mid(0, 0, 18), core: mid(0, 0, 0) }
    for (const [geo, kind, list] of this.ghosts) { const m = this.#inst(geo, variant({ CAP: { center: 1, edge: 2, corner: 3 }[kind] }), list.length, 1); m.tint = this.caps[this.xcaps?.length ?? 0].tint; list.forEach((p, i) => slot(m, i, p, ident, { z: kind === 'center' ? 17 : 0, out: capOut[kind] })); (this.xcaps ??= []).push(m) }
    for (const k of ['corner', 'edge', 'center']) { const l = by(k), m = this.#inst(g[k + '_clear'], walls[k], l.length, 1); l.forEach((p, i) => slot(m, i, p, ident, { snd: 'shell', ord: 0.15, out: k === 'center' ? Zed(11.5) : Zed(0), ...(k === 'center' && { ord: 0.62 }) })) }
    slot(this.#inst(g.core_clear, walls.core, 1, 1), 0, null)

    const C = by('center')
    const mint = { color: '#86DDB6', roughness: 0.38, clearcoat: 0.3 }, orange = { color: '#F09A52', roughness: 0.4, clearcoat: 0.25 }
    for (const [n, o, z, dz, ord, extra] of [
      ['center_button', mint, 13, 37.5, 0.12, { snd: 'button', spin: Math.PI / 2 }], // a quarter turn frees it from the T on the core's arm
      ['center_cup', mint, 5.5, 23, 0.4, { snd: 'cup', dial: 1 }], ['dial', orange, 2.5, 18.5, 0.52, { snd: 'dial', dial: 0 }]]) {
      const m = this.#inst(g[n], this.#solid(o, false), 6); C.forEach((p, i) => slot(m, i, p, ident, { z, out: Zed(dz), ord, ...extra }))
    }
    const steel = () => this.#solid({ color: '#D3D7DB', roughness: 0.2, metalness: 0.92, emissive: '#fff', emissiveIntensity: 0 }, false)
    this.magMats = [steel(), steel(), steel(), steel()]; this.magMats[3].color.set('#C9C3B8')
    // the same ring twice: one in the floor of the cup, one round the button, same poles facing
    const rings = this.#inst(g.ring, this.magMats[3], 12); C.forEach((p, i) => [[19, 9, 30.5, 0.32], [20.95, 10.5, 33.5, 0.22]].forEach(([at, z, dz, ord], k) => slot(rings, i * 2 + k, p, new THREE.Matrix4().makeTranslation(0, 0, at), { z, group: 3, out: Zed(dz), ord, snd: 'ring', n: k, rides: !k })))
    const caps = { corner: [], edge: [] }, feet = [], up = (p, l, d, n) => ({ p, l, d: V(d), n })
    for (const p of by('corner')) { for (let i = 0; i < 3; i++) { const a = [22.6, 22.6, 22.6], d = [0, 0, 0]; a[i] = 9.47; d[i] = -1; caps.corner.push(up(p, along(V(a), V(d)), d, i)) } const u = D3.clone(); feet.push(up(p, along(u.clone().multiplyScalar(11), u.clone().negate()), u.clone().negate().toArray(), 3)) }
    for (const p of by('edge')) { for (const s of [1, -1]) caps.edge.push(up(p, along(V([22.6, 22.6, 9.03 * s]), V([0, 0, s])), [0, 0, s], s > 0 ? 0 : 1)); const u = D2.clone(); feet.push(up(p, along(u.clone().multiplyScalar(12.4), u.clone().negate()), u.clone().negate().toArray(), 2)) }
    for (const [k, col] of [['corner', '#1558D6'], ['edge', '#2BA52A']]) { const m = this.#inst(g.capsule, this.#solid({ color: col, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }, false), 24); caps[k].forEach((c, i) => slot(m, i, c.p, c.l, { group: 0, out: c.d.clone().multiplyScalar(8), ord: 0.35 + c.n * 0.07, spin: 1.5, snd: 'capsule', n: c.n })) }
    const all = [...caps.corner, ...caps.edge], mA = this.#inst(g.magnet, this.magMats[0], 48); all.forEach((c, i) => slot(mA, i, c.p, c.l, { group: 0, out: c.d.clone().multiplyScalar(14.5), ord: 0.5 + c.n * 0.09, spin: 4, snd: 'magnet', n: c.n }))
    const mF = this.#inst(g.magnet, this.magMats[2], 20); feet.forEach((c, i) => slot(mF, i, c.p, c.l, { group: 2, out: c.d.clone().multiplyScalar(8), ord: 0.85, spin: 4, snd: 'magnet', n: c.n }))
    const mC = this.#inst(g.magnet, this.magMats[1], 20); let n = 0; const balls = []
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 1) { const u = V([x, y, z]).normalize(); balls.push(u) }
    balls.sort((a, b) => b.y - a.y || Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)).forEach((u) => { slot(mC, n, null, along(u.clone().multiplyScalar(10.15), u), { group: 1, out: u.clone().multiplyScalar(11), ord: n / 20, spin: 5, snd: 'ball', n }); n++ })
  }

  // ---- turning ----
  get busy() { return !!(this.anim || this.queue.length || this.drag) }
  get solved() { return !this.busy && this.state.solved }
  turn(move, o = {}) { this.queue.push({ move, ...o }); return this }
  settle() { // finish everything at once, quietly
    this.drag = this.hold = null
    if (this.anim) { this.state.turn(this.anim.axis, this.anim.layer, this.anim.q); this.anim = null }
    for (const j of this.queue) this.state.apply(j.move); const left = this.queue; this.queue = []; left.forEach((j) => j.onDone?.(true))
  }
  reset(moves = []) { this.queue = []; this.anim = this.drag = this.hold = null; const s = new CubeState().apply(moves); this.state.pieces.forEach((p, i) => { p.m = s.pieces[i].m; p.pos = s.pieces[i].pos }) }
  // keep a layer a few degrees off its mark without turning it; whatever moves it next carries on from there
  tilt(axis, layer, angle) { if (this.busy) return false; this.hold = angle === null ? null : { axis, layer, angle }; return true }
  #unhold(t) { const h = this.hold; this.hold = null; return h && t && h.axis === t.axis && h.layer === t.layer ? h.angle : 0 }
  // let go of it: the magnets pull harder the closer they get, so it speeds up all the way in, then rings
  letGo() { const h = this.hold; if (!h) return; this.hold = null; this.anim = { axis: h.axis, layer: h.layer, q: 0, t: 0, dur: 0.62, from: h.angle, mag: true, snapped: false, move: null } }
  #step(dt) {
    if (this.drag) { const d = this.drag; d.shown += (d.angle - d.shown) * Math.min(1, dt * 28); return }
    let budget = dt
    while (budget > 0) {
      if (!this.anim) {
        const j = this.queue.shift(); if (!j) return
        const t = parse(j.move), n = this.queue.length
        const dur = j.dur ?? (this.calm ? 0.12 : (0.36 + (Math.abs(t.q) - 1) * 0.12) / (1 + n * 0.32))
        this.anim = { ...t, ...j, dur, t: 0, from: j.from ?? this.#unhold(t), ov: j.ov ?? (n ? 0 : 0.9), snapped: false }
        this.on.start(this.anim)
      }
      const a = this.anim, left = a.dur - a.t, use = Math.min(budget, left); a.t += use; budget -= use
      const x = a.t / a.dur, goal = (a.q * Math.PI) / 2
      const e = a.mag ? (x < 0.36 ? (x / 0.36) ** 2.8 : 1 + 0.085 * Math.sin((x - 0.36) * 42) * Math.exp(-(x - 0.36) * 9)) : a.linear ? x * x * (3 - 2 * x) : 1 + (a.ov + 1) * (x - 1) ** 3 + a.ov * (x - 1) ** 2
      a.angle = a.from + (goal - a.from) * e
      if (!a.snapped && x > (a.mag ? 0.34 : 0.5)) { a.snapped = true; this.on.snap(a) }
      if (a.t >= a.dur - 1e-6) { this.state.turn(a.axis, a.layer, a.q); this.anim = null; a.onDone?.(false); this.on.done(a) }
    }
  }
  // ---- dragging a layer ----
  pick(ray) { // ray in cube space
    const H = 27.75; let best = null
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const d = ray.direction.getComponent(a); if (d * s >= 0) continue
      const t = (s * H - ray.origin.getComponent(a)) / d, p = ray.at(t, new THREE.Vector3())
      if ([0, 1, 2].every((i) => i === a || Math.abs(p.getComponent(i)) <= H) && (!best || t < best.t)) best = { t, p, a, s }
    }
    if (!best) return null
    best.cell = [0, 1, 2].map((i) => (i === best.a ? best.s : Math.max(-1, Math.min(1, Math.round(best.p.getComponent(i) / 18.5)))))
    const pc = this.state.pieces.find((k) => k.pos.every((v, i) => v === best.cell[i])), n = V([0, 0, 0]).setComponent(best.a, best.s)
    const m = pc.m, h = new THREE.Vector3(m[0] * n.x + m[3] * n.y + m[6] * n.z, m[1] * n.x + m[4] * n.y + m[7] * n.z, m[2] * n.x + m[5] * n.y + m[8] * n.z)
    best.face = faceOf(h); return best
  }
  // toScreen(vec3 cube space) -> pixels. returns the layer a drag from `hit` along (dx,dy) would turn
  plan(hit, dx, dy, toScreen, only) {
    const o = toScreen(hit.p); let best = null
    for (let i = 0; i < 3; i++) {
      if (i === hit.a) continue
      const t = AX[i], s = toScreen(hit.p.clone().addScaledVector(t, 5)); s.x = (s.x - o.x) / 5; s.y = (s.y - o.y) / 5
      const axis = new THREE.Vector3().setComponent(hit.a, hit.s).cross(t), ai = [0, 1, 2].find((k) => Math.abs(axis.getComponent(k)) > 0.5), layer = hit.cell[ai] || Math.sign(hit.p.getComponent(ai)) || 1 // a middle piece takes the nearer outer layer with it
      if (!layer || (only && !(only.axis === ai && only.layer === layer))) continue
      const len = Math.hypot(s.x, s.y) || 1e-6, score = Math.abs(dx * s.x + dy * s.y) / len
      if (!best || score > best.score) best = { score, axis: ai, layer, sign: Math.sign(axis.getComponent(ai)), ux: s.x / len, uy: s.y / len, perMm: len }
    }
    return best
  }
  grab(plan) { const h = this.#unhold(plan); this.settle(); this.drag = { ...plan, angle: 0, shown: h, last: 0 } }
  move(dx, dy) { const d = this.drag; if (!d) return; d.angle = (d.sign * (dx * d.ux + dy * d.uy)) / (d.perMm * 27.75 * 1.05); if (d.way && d.angle * d.way < 0) d.angle = d.way * -0.16 * (1 - Math.exp(-Math.abs(d.angle) * 1.5)) } // `way`: it gives a little the wrong way, then holds
  release(velocity = 0, enough = 0.42) { // returns the notation of the completed turn, or null
    const d = this.drag; if (!d) return null; this.drag = null
    let q = Math.round((d.angle + velocity * 0.12) / (Math.PI / 2)); if (!q && Math.abs(d.angle) > enough) q = Math.sign(d.angle)
    q = Math.max(-2, Math.min(2, q))
    const from = d.shown, m = q ? notate(d.axis, d.layer, q) : null
    if (!m) { this.hold = { axis: d.axis, layer: d.layer, angle: from }; this.letGo(); return null }
    this.anim = { axis: d.axis, layer: d.layer, q, t: 0, dur: 0.24, from, ov: 1.2, snapped: false, move: m, user: true }; this.on.start(this.anim)
    return m
  }

  // each dial steps one notch at a time: the tooth climbs slowly, then falls into the next valley
  setDials(x, y) { this.dials[0].to = x; this.dials[1].to = y }
  #turnDials(dt) {
    this.dials.forEach((d, i) => {
      d.since += dt; let left = dt
      while (left > 0) {
        if (!d.dir) { if (d.n === d.to) break; d.dir = Math.sign(d.to - d.n); d.u = 0; d.hit = false }
        const step = this.calm ? 0.02 : 0.13 / (1 + Math.max(0, Math.abs(d.to - d.n) - 1) * 0.35), use = Math.min(left, (1 - d.u) * step); d.u += use / step; left -= use
        if (!d.hit && d.u > 0.66) { d.hit = true; d.since = 0; this.on.dial(i, d.n + d.dir) }
        if (d.u > 0.999) { d.n += d.dir; d.dir = 0; d.u = 0 } else if (use <= 0) break
      }
      const u = d.u, f = u < 0.62 ? 0.22 * (u / 0.62) ** 2 : 0.22 + 0.78 * Math.min(1, (u - 0.62) / 0.2) ** 2
      d.a = d.n + d.dir * f + (this.calm ? 0 : Math.exp(-d.since * 26) * Math.sin(d.since * 95) * 0.09)
    })
  }

  // follow one part of a close-up, for its label
  find(kind, snd, choose) {
    const all = this.slots.filter((s) => s.snd === snd && s.piece?.mine && s.piece.kind === kind); const s = all.length > 1 && choose ? choose(all) : all[0]; if (!s) return null
    const b = s.mesh.geometry; if (!b.boundingBox) b.computeBoundingBox(); return { s, c: b.boundingBox.getCenter(new THREE.Vector3()) }
  }
  update(dt, time, near) {
    this.clock += dt; if (this.view.solo > 0.3 && this.busy) this.settle() // a turn still running would swap the piece on show
    this.#step(dt); this.#turnDials(dt)
    const v = this.view, live = this.drag ? { axis: this.drag.axis, layer: this.drag.layer, angle: this.drag.shown } : this.anim || this.hold
    const rot = new THREE.Matrix4(), turn = new THREE.Matrix4(), tmp = new THREE.Matrix4(), t = new THREE.Vector3()
    if (live) turn.makeRotationAxis(AX[live.axis], live.angle || 0)
    for (const o of this.pieces) {
      const m = o.p.m; rot.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1)
      if (live && o.p.pos[live.axis] === live.layer) rot.premultiply(turn)
      o.dir.copy(o.home).applyMatrix4(rot)
      const k = o.kind === 'corner' ? 13.5 : o.kind === 'edge' ? 12 : 9
      // pieces shy away from the cursor on little springs
      if (near) { const f = near(o); o.vel.addScaledVector(f, dt) }
      o.vel.addScaledVector(o.push, -95 * dt).multiplyScalar(Math.exp(-7 * dt)); o.push.addScaledVector(o.vel, dt)
      // break apart in a wave, top layer first, each piece rolling as it leaves
      const lag = (1 - o.dir.y) * 0.14 + (o.kind === 'corner' ? 0 : o.kind === 'edge' ? 0.1 : 0.2), x = Math.min(1, Math.max(0, v.explode * 1.5 - lag)), ep = x * x * (3 - 2 * x)
      t.copy(o.dir).multiplyScalar(k * ep + v.scatter * (22 + 8 * Math.sin(o.seed))).add(o.push); t.y += o.p.pos[1] * 19 * v.slab
      t.y += Math.sin(time * 0.9 + o.seed) * 0.5 * v.explode * (1 - v.solo)
      o.mat.makeTranslation(t.x, t.y, t.z)
      const roll = Math.sin(ep * Math.PI) * 0.5
      const fi = KINDS.indexOf(o.kind), mine = o.p.pos.every((a, i) => a === FOCUS[o.kind][i]), gone = v.solo * (mine ? 1 - v.show[fi] : 1); o.mine = mine; o.gone = gone
      // everyone else clears the stage: outward, and away
      if (gone > 0.0005) o.mat.premultiply(tmp.makeTranslation(o.dir.x * 34 * gone, o.dir.y * 34 * gone, o.dir.z * 34 * gone))
      const c = tmp2.copy(o.dir).multiplyScalar(18.5)
      if (roll > 0.001 || gone > 0.0005) { o.mat.multiply(tmp.makeTranslation(c.x, c.y, c.z)); if (roll > 0.001) o.mat.multiply(tmp.makeRotationAxis(tmp3.copy(o.dir).normalize(), roll)); if (gone > 0.0005) { const k = Math.max(1e-6, 1 - gone); o.mat.multiply(tmp.makeRotationAxis(tmp3.copy(o.dir).normalize(), gone * 2.4)).multiply(tmp.makeScale(k, k, k)) } o.mat.multiply(tmp.makeTranslation(-c.x, -c.y, -c.z)) }
      o.mat.multiply(rot); if (v.scatter) o.mat.multiply(tmp.makeRotationAxis(o.home.clone().normalize(), v.scatter * 2.2 * Math.sin(o.seed * 3)))
      o.mat.multiply(o.rc)
    }
    this.hl.forEach((h, i) => { this.hl[i] += (this.hlTo[i] - h) * Math.min(1, dt * 6); this.magMats[i].emissiveIntensity = Math.max(0, this.hl[i]) * 0.22 })
    const core = v.solo * (1 - v.show[3]); this.coreMat.makeScale(Math.max(1e-6, 1 - core), Math.max(1e-6, 1 - core), Math.max(1e-6, 1 - core))
    const tens = this.dials[0].a, bounce = this.dials[1].a
    for (const s of this.slots) {
      tmp.copy(s.piece ? s.piece.mat : this.coreMat)
      if (s.z && v.axial) tmp.multiply(rot.makeTranslation(0, 0, s.z * v.axial))
      // this piece's own explosion, part by part
      const op = s.out && (s.piece ? s.piece.mine : true) ? v.open[s.piece ? KINDS.indexOf(s.piece.kind) : 3] : 0
      if (v.far && s.piece?.mine && s.piece.kind === 'center' && (s.snd === 'cap' || s.snd === 'button')) tmp.multiply(rot.makeTranslation(0, 0, 70 * v.far)) // out of the way of the dials
      s.x = op > 0 ? ease(op * 1.75 - s.ord * 0.75) : 0
      if (s.x > 0) tmp.multiply(rot.makeTranslation(s.out.x * s.x, s.out.y * s.x, s.out.z * s.x))
      if (s.snd) { const away = s.away ? s.x > 0.02 : s.x > 0.05; if (away !== s.away) { s.away = away; this.on.part(s, away) } }
      // the stairs: a tighter dial climbs and carries the cup; a bouncier cup climbs again and brings its ring closer to the other
      if (op > 0 && (s.dial !== undefined || s.rides)) tmp.multiply(rot.makeTranslation(0, 0, (tens - 3 + (s.dial === 0 ? 0 : bounce - 3)) * 0.26 * s.x))
      tmp.multiply(s.local)
      if (s.dial !== undefined) tmp.multiply(rot.makeRotationZ((s.dial ? bounce - tens : -tens) * (Math.PI / 8)))
      if (s.spin && s.x > 0 && s.x < 1) tmp.multiply(rot.makeRotationZ(-s.spin * (1 - s.x)))
      if (s.group !== undefined) { const k = 1 + 0.42 * this.hl[s.group]; if (Math.abs(k - 1) > 0.001 && s.group !== 3) tmp.multiply(rot.makeScale(k, k, k)) }
      s.m.copy(tmp)
    }
    const ghosted = v.xray > -59, bare = v.strip > 0.002
    this.xcaps.forEach((m) => (m.visible = ghosted)); this.caps.forEach((m) => { if (m.twin) m.twin.visible = !bare && !ghosted; m.visible = v.strip < 0.998; m.material = bare || ghosted ? m.cut : m.whole }) // a shader that may cut holes cannot skip hidden pixels: only use it while cutting
  }
  // Sort every part into: on screen, off screen but able to throw a shadow into it, and neither. Returns the pixels the cube covers.
  cull(cam, W, H) {
    const vp = tmpM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.group.matrixWorld), reach = 140 * this.group.scale.x, e = mvp.elements, hull = [W, H, 0, 0]
    const shade = sun.copy(SUN).multiplyScalar(-reach).applyMatrix3(rot3.setFromMatrix4(this.group.matrixWorld).invert()) // how far a shadow can travel, in cube space
    this.deep = [1e9, 0] // nearest and farthest point in view
    for (const mesh of this.group.children) {
      if (!mesh.slots) continue
      const g = mesh.geometry, list = mesh.slots, order = (mesh.order ??= []); if (!g.boundingBox) g.computeBoundingBox(); const { min, max } = g.boundingBox
      let on = 0, off = 0; const late = (mesh.late ??= []); late.length = 0
      if (mesh.visible) for (const s of list) {
        const m = s.m.elements; if (m[0] * m[0] + m[1] * m[1] + m[2] * m[2] < 1e-6) continue
        mvp.multiplyMatrices(vp, s.m); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, near = false
        for (let c = 0; c < 8; c++) {
          const x = c & 1 ? max.x : min.x, y = c & 2 ? max.y : min.y, z = c & 4 ? max.z : min.z, w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w < cam.near) { near = true; break }
          const X = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, Y = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w; if (w < this.deep[0]) this.deep[0] = w; if (w > this.deep[1]) this.deep[1] = w; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y
        }
        if (near) { x0 = y0 = -1; x1 = y1 = 1; this.deep[0] = cam.near }
        if (x1 > -1 && x0 < 1 && y1 > -1 && y0 < 1) {
          if (order[on] !== s.i) { order[on] = s.i; mesh.mixed = true } s.m.toArray(mesh.instanceMatrix.array, on++ * 16)
          hull[0] = Math.min(hull[0], (x0 * 0.5 + 0.5) * W); hull[1] = Math.min(hull[1], (y0 * 0.5 + 0.5) * H); hull[2] = Math.max(hull[2], (x1 * 0.5 + 0.5) * W); hull[3] = Math.max(hull[3], (y1 * 0.5 + 0.5) * H)
        } else if (mesh.twin?.visible) { // the shadow falls away from the lamp: does its path cross the screen?
          const q = tmp3.addVectors(min, max).multiplyScalar(0.5).applyMatrix4(s.m).add(shade).applyMatrix4(vp), kx = (x1 - x0) * 0.7, ky = (y1 - y0) * 0.7, ax = Math.min(x0, q.x - kx), bx = Math.max(x1, q.x + kx), ay = Math.min(y0, q.y - ky), by = Math.max(y1, q.y + ky); if (bx > -1 && ax < 1 && by > -1 && ay < 1) late.push(s)
        }
      }
      for (const s of late) { const k = on + off++; if (order[k] !== s.i) { order[k] = s.i; mesh.mixed = true } s.m.toArray(mesh.instanceMatrix.array, k * 16) }
      mesh.seen = on; mesh.cast = on + off; mesh.count = mesh.cast; mesh.instanceMatrix.needsUpdate = on + off > 0
      if (mesh.mixed && mesh.tint) ['aA', 'aB', 'aC'].forEach((n, j) => { const a = g.attributes[n], from = mesh.tint[j]; for (let k = 0; k < on + off; k++) for (let c = 0; c < 3; c++) a.array[k * 3 + c] = from[order[k] * 3 + c]; a.needsUpdate = true })
      mesh.mixed = false
    }
    return [Math.max(0, hull[0]), Math.max(0, hull[1]), Math.min(W, hull[2]), Math.min(H, hull[3])]
  }
}
export { inverse }
