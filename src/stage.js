import * as THREE from 'three'
import { envMat, panoMat, compositeMat, dofMat, shadeMat, edgeMat } from './shaders.js'
import { BOARDS, makeBoard } from './boards.js'

// dpr: sharpest it will draw (over: times the screen's own). budget: most pixels in the canvas. floor: how far it may back off when the machine cannot keep up
const QUALITY = {
  bare: { dpr: 1, over: 1, budget: 1.4e6, samples: 2, taps: 0, smooth: false, shadow: 1024, floor: 0.6 },
  default: { dpr: 2, over: 1, budget: 4.3e6, samples: 4, taps: 24, smooth: true, shadow: 2048, floor: 0.72 },
  ultra: { dpr: 3, over: 1.5, budget: 1e7, samples: 8, taps: 48, smooth: true, shadow: 4096, floor: 1 },
}
export class Stage {
  constructor(canvas, { lite, calm, quality }) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }))
    if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float targets')
    r.debug.checkShaderErrors = import.meta.env.DEV; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false
    this.lite = lite; this.scale = 1; this.q = QUALITY[quality] || QUALITY.default
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(20, 1, 20, 900); this.cam.position.z = 300; this.eye = new THREE.PerspectiveCamera()
    // the studio is drawn once: prefiltered for the solid parts, and as a flat panorama the clear parts can read directly
    const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 48), new THREE.ShaderMaterial({ ...envMat, side: THREE.BackSide })))
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(env, 0, 1, 100, { size: lite ? 256 : 512 }).texture; pm.dispose()
    this.pano = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping })
    const ps = new THREE.Scene(), pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(panoMat)); pq.frustumCulled = false; ps.add(pq); r.setRenderTarget(this.pano); r.render(ps, new THREE.Camera()); r.setRenderTarget(null)
    // broad fill is diffuse only, so colours stay saturated while the studio cards draw the gloss
    const hemi = new THREE.HemisphereLight('#ffffff', '#c6c8d0', 1.16), key = new THREE.DirectionalLight('#fffaf2', 1.4); key.position.set(-0.75, 0.9, 1); this.scene.add(hemi, key, key.target); this.key = key
    if (!lite) { r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; key.castShadow = true; key.shadow.mapSize.setScalar(this.q.shadow); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.25; key.shadow.radius = 3; key.shadow.camera.layers.set(1) }
    this.shared = { uClosed: { value: 1 }, uWipe: { value: 99 }, uBounce: { value: new THREE.Color() }, uXray: { value: -60 }, uCoatX: { value: -99 }, uGlow: { value: 0 }, uLamp: { value: 0 }, uCoatV: { value: new THREE.Vector3() }, uHand: { value: new THREE.Vector3(-0.7, 0.6, -0.3).normalize() } }
    const v2 = () => ({ value: new THREE.Vector2() }), v3 = () => ({ value: new THREE.Vector3() }), c = () => ({ value: new THREE.Color() }), f = (x = 0) => ({ value: x }), t = () => ({ value: null })
    this.u = { tA: t(), tB: t(), tSolid: t(), tBend: t(), tSpec: t(), tShade: t(), uShade: v2(), bgA: c(), toneA: c(), accA: c(), bgB: c(), toneB: c(), accB: c(), uRes: v2(), uOrg: v2(), uSize: v2(), uMag: v2(), uHub: v2(), uT: f(), uVert: f(), uField: f(), uFieldB: f(), uTime: f(), uFade: f(), uDpr: f(1), uCalm: f(calm ? 1 : 0), uShadow: f(1), uFlash: f(), uLampOn: f(1), uClosed: this.shared.uClosed, uShift: v2(), uRow: v3(), uCol: v3(), uSlice: v3() }
    // drawn last: tells the GPU the depth samples are finished with, before it bothers to write them out
    const end = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true })); end.frustumCulled = false; end.renderOrder = 9
    end.onAfterRender = () => { const gl = r.getContext(); gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]) }; this.scene.add(end)
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...compositeMat, uniforms: this.u, depthTest: false, depthWrite: false })); this.quad.frustumCulled = false
    this.du = { tSolid: t(), tBend: t(), tSpec: t(), uOrg: this.u.uOrg, uSize: this.u.uSize, uDof: f(), uDpr: this.u.uDpr }
    this.dofQ = new THREE.Mesh(this.quad.geometry, new THREE.ShaderMaterial({ ...dofMat, glslVersion: THREE.GLSL3, defines: { TAPS: (this.q.taps || 32) >> (lite ? 1 : 0) }, uniforms: this.du, depthTest: false, depthWrite: false })); this.dofQ.frustumCulled = false
    this.ds = new THREE.Scene(); this.ds.add(this.dofQ)
    const pass = (mat, uniforms) => { const q = new THREE.Mesh(this.quad.geometry, new THREE.ShaderMaterial({ ...mat, glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false })), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); return s }
    this.ss = pass(shadeMat, { tSolid: this.u.tSolid, uOrg: this.u.uOrg })
    this.eq = new THREE.Mesh(this.quad.geometry, new THREE.ShaderMaterial({ ...edgeMat, uniforms: { tPic: t(), uRes: this.u.uRes, uOrg: this.u.uOrg, uSize: this.u.uSize } })); this.eq.frustumCulled = false; this.es = new THREE.Scene(); this.es.add(this.eq)
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera()
    this.aim = new THREE.Vector3(); this.boards = {}; this.zero = new THREE.Color(0, 0, 0)
  }
  setQuality(name) {
    const q = (this.q = QUALITY[name] || QUALITY.default), m = this.dofQ.material, s = this.key.shadow; this.scale = 1
    if (q.taps) { m.defines.TAPS = q.taps >> (this.lite ? 1 : 0); m.needsUpdate = true }
    if (!this.lite) { s.mapSize.setScalar(q.shadow); s.map?.dispose(); s.map = null }
    this.resize()
  }
  resize(w = innerWidth, h = innerHeight) {
    this.w = w; this.h = h; const q = this.q
    const dpr = Math.max(0.6, Math.min((devicePixelRatio || 1) * q.over, q.dpr, Math.sqrt((this.lite ? 0.45 : 1) * q.budget / (w * h))) * this.scale); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false)
    const W = (this.W = this.r.domElement.width), H = (this.H = this.r.domElement.height)
    this.solid?.dispose(); this.blur?.dispose(); this.shade?.dispose(); this.pic?.dispose(); this.pic = q.smooth ? new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace }) : null; this.eq.material.uniforms.tPic.value = this.pic?.texture; this.solid = this.rect = null
    this.shade = new THREE.WebGLRenderTarget(Math.ceil(W / 128) * 8, Math.ceil(H / 128) * 8, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    this.u.tShade.value = this.shade.texture; this.u.uShade.value.set(this.shade.width * 16, this.shade.height * 16)
    this.u.uRes.value.set(W, H); this.u.uDpr.value = dpr; this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
  }
  // Only the part of the screen the cube covers is ever rendered: multisampled float targets are far too heavy to spend on empty page.
  // The window sits on a 16 px grid, so the averages taken from it for the soft shadow come out the same wherever it is.
  #frame([x0, y0, x1, y1]) {
    const G = 16, { W, H } = this, pad = G + 16 * this.du.uDof.value * this.du.uDpr.value, a = (v) => Math.floor(v / G) * G, b = (v) => Math.ceil(v / G) * G, size = (v) => Math.max(256, Math.ceil(v / 64) * 64)
    const x = Math.max(0, a(x0 - pad)), y = Math.max(0, a(y0 - pad)); let w = size(Math.min(b(x1 + pad), b(W)) - x), h = size(Math.min(b(y1 + pad), b(H)) - y), r = this.rect
    // shrink only once things have settled, so the buffers are rarely made anew
    const fits = r && w <= r.w && h <= r.h; this.idle = fits && w * h < r.w * r.h * 0.85 ? (this.idle ?? 0) + 1 : 0
    if (!fits || this.idle > 30) {
      if (!fits && r) { w = Math.max(w, r.w); h = Math.max(h, r.h) } this.idle = 0; this.fresh = true
      if (!this.solid) {
        const mip = { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }
        this.solid = new THREE.WebGLRenderTarget(w, h, { ...mip, count: 3, samples: Math.min(this.q.samples, this.r.capabilities.maxSamples), resolveDepthBuffer: false, storeMultisampledDepthBuffer: false })
        this.blur = new THREE.WebGLRenderTarget(w, h, { ...mip, count: 3, depthBuffer: false })
        for (const t of [...this.solid.textures.slice(1), ...this.blur.textures.slice(1)]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter } // only the colour is ever read blurred
        const T = this.solid.textures; this.du.tSolid.value = T[0]; this.du.tBend.value = T[1]; this.du.tSpec.value = T[2];
      } else { this.solid.setSize(w, h); this.blur.setSize(w, h) }
      r = this.rect = { w, h }
    }
    r.x = Math.max(0, Math.min(x, b(W) - r.w)); r.y = Math.max(0, Math.min(y, b(H) - r.h))
    this.u.uOrg.value.set(r.x, r.y); this.u.uSize.value.set(r.w, r.h)
    this.eye.copy(this.cam, false); this.eye.setViewOffset(W, H, r.x, H - r.y - r.h, r.w, r.h); this.eye.updateMatrixWorld()
  }
  drawBoards(w, h) { for (const k in BOARDS) { this.boards[k]?.tex.dispose(); this.boards[k] = makeBoard(k, w, h) } }
  setCube(c) { this.cube = c; c.clearMat.uniforms.tStudio.value = this.pano.texture; this.scene.add(c.group); this.resize() }
  // build every shader now, side by side, instead of one by one on first use. Both kinds of cap are needed: whole, and being cut
  async warm() {
    const { r, cube } = this, set = (k) => cube.caps.forEach((m) => (m.material = m[k])); cube.update(0, 0, null); this.#frame([0, 0, 256, 256]); const jobs = []
    r.setRenderTarget(this.solid); for (const k of ['cut', 'whole']) { set(k); jobs.push(r.compileAsync(this.scene, this.eye)) }
    r.setRenderTarget(this.blur); jobs.push(r.compileAsync(this.ds, this.qc)); r.setRenderTarget(this.shade); jobs.push(r.compileAsync(this.ss, this.qc)); r.setRenderTarget(this.pic); jobs.push(r.compileAsync(this.qs, this.qc)); r.setRenderTarget(null); jobs.push(r.compileAsync(this.es, this.qc))
    await Promise.race([Promise.all(jobs), new Promise((f) => setTimeout(f, 6000))])
  }
  setPages(a, b, t, vertical) {
    const u = this.u, A = this.boards[a], B = this.boards[b]
    u.tA.value = A.tex; u.tB.value = B.tex; u.bgA.value.copy(A.bg); u.toneA.value.copy(A.tone); u.accA.value.copy(A.acc); u.bgB.value.copy(B.bg); u.toneB.value.copy(B.tone); u.accB.value.copy(B.acc)
    u.uField.value = A.field; u.uFieldB.value = B.field; u.uVert.value = vertical ? 1 : 0
    const s = [0, 1, 2].map((i) => { const x = Math.min(1, Math.max(0, t * 1.6 - i * 0.3)); return x * x * (3 - 2 * x) }); u.uSlice.value.set(...s)
    this.shared.uBounce.value.copy(A.bg).lerp(B.bg, t)
  }
  render() {
    const { r, cam } = this; r.info.reset()
    cam.updateMatrixWorld(); this.cube.group.updateMatrixWorld(true); this.#frame(this.cube.cull(cam, this.W, this.H)); this.cube.clearMat.uniforms.uViewInv.value.setFromMatrix4(cam.matrixWorld)
    const g = this.cube.group, s = g.scale.x, k = this.key
    if (!this.lite) { const R = Math.min(68 * s, 105), at = 68 * s > 105 ? this.aim : g.position; k.target.position.copy(at); k.position.copy(at).add(this.kd ??= new THREE.Vector3(-0.75, 0.9, 1).normalize().multiplyScalar(400)); const c = k.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 400 - 68 * s * 1.6; c.far = 400 + 68 * s * 1.6; c.updateProjectionMatrix(); k.shadow.normalBias = 0.22 * s; r.shadowMap.needsUpdate = this.cube.view.strip < 0.9 }
    r.setClearColor(this.zero, 0)
    // when the most blurred point in view would move less than a pixel, the lens pass would hand back what it was given
    const blurAt = (z) => Math.min(Math.max(Math.abs(z - 300) - 5, 0) / z * 95, 15) * this.du.uDof.value * this.du.uDpr.value, soft = this.q.taps > 0 && this.du.uDof.value > 0.02 && Math.max(...this.cube.deep.map(blurAt)) >= 0.75, src = soft ? this.blur.textures : this.solid.textures
    this.solid.textures[0].generateMipmaps = !soft || this.fresh; this.fresh = false // a texture without its first set of mipmaps reads as black
    r.setRenderTarget(this.solid); r.clear(); r.render(this.scene, this.eye)
    if (soft) { r.setRenderTarget(this.blur); r.render(this.ds, this.qc) }
    this.u.tSolid.value = src[0]; this.u.tBend.value = src[1]; this.u.tSpec.value = src[2]
    r.setRenderTarget(this.shade); r.render(this.ss, this.qc)
    r.setRenderTarget(this.pic); r.render(this.qs, this.qc)
    if (this.pic) { r.setRenderTarget(null); r.render(this.es, this.qc) }
  }
}
