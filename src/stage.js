import * as THREE from 'three'
import { envMat, panoMat, compositeMat, dofMat } from './shaders.js'
import { BOARDS, makeBoard } from './boards.js'

export class Stage {
  constructor(canvas, { lite, calm }) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }))
    if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float targets')
    r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false
    this.lite = lite; this.scale = 1; this.maxDpr = lite ? 1.5 : 2
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(20, 1, 20, 900); this.cam.position.z = 300
    // the studio is drawn once: prefiltered for the solid parts, and as a flat panorama the clear parts can read directly
    const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 48), new THREE.ShaderMaterial({ ...envMat, side: THREE.BackSide })))
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(env, 0, 1, 100, { size: lite ? 256 : 512 }).texture; pm.dispose()
    this.pano = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping })
    const ps = new THREE.Scene(), pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(panoMat)); pq.frustumCulled = false; ps.add(pq); r.setRenderTarget(this.pano); r.render(ps, new THREE.Camera()); r.setRenderTarget(null)
    // broad fill is diffuse only, so colours stay saturated while the studio cards draw the gloss
    const hemi = new THREE.HemisphereLight('#ffffff', '#c6c8d0', 1.16), key = new THREE.DirectionalLight('#fffaf2', 1.4); key.position.set(-0.75, 0.9, 1); this.scene.add(hemi, key, key.target); this.key = key
    if (!lite) { r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.25; key.shadow.radius = 3 }
    this.shared = { uClosed: { value: 1 }, uWipe: { value: 99 }, uBounce: { value: new THREE.Color() }, uXray: { value: -60 }, uCoatX: { value: -99 }, uGlow: { value: 0 }, uLamp: { value: 0 }, uCoatV: { value: new THREE.Vector3() }, uHand: { value: new THREE.Vector3(-0.7, 0.6, -0.3).normalize() } }
    const v2 = () => ({ value: new THREE.Vector2() }), v3 = () => ({ value: new THREE.Vector3() }), c = () => ({ value: new THREE.Color() }), f = (x = 0) => ({ value: x }), t = () => ({ value: null })
    this.u = { tA: t(), tB: t(), tSolid: t(), tBend: t(), tSpec: t(), bgA: c(), toneA: c(), accA: c(), bgB: c(), toneB: c(), accB: c(), uRes: v2(), uMag: v2(), uHub: v2(), uT: f(), uVert: f(), uField: f(), uFieldB: f(), uTime: f(), uFade: f(), uDpr: f(1), uCalm: f(calm ? 1 : 0), uShadow: f(1), uFlash: f(), uLampOn: f(1), uClosed: this.shared.uClosed, uShift: v2(), uRow: v3(), uCol: v3(), uSlice: v3() }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...compositeMat, uniforms: this.u, depthTest: false, depthWrite: false })); this.quad.frustumCulled = false
    this.du = { tSolid: t(), tBend: t(), tSpec: t(), tLens: t(), uRes: this.u.uRes, uDof: f(), uDpr: this.u.uDpr }
    this.dofQ = new THREE.Mesh(this.quad.geometry, new THREE.ShaderMaterial({ ...dofMat, glslVersion: THREE.GLSL3, defines: { TAPS: lite ? 16 : 32 }, uniforms: this.du, depthTest: false, depthWrite: false })); this.dofQ.frustumCulled = false
    this.ds = new THREE.Scene(); this.ds.add(this.dofQ)
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera()
    this.aim = new THREE.Vector3(); this.boards = {}; this.zero = new THREE.Color(0, 0, 0)
  }
  resize(w = innerWidth, h = innerHeight) {
    this.w = w; this.h = h
    const dpr = Math.max(0.6, Math.min(devicePixelRatio || 1, this.maxDpr, Math.sqrt((this.lite ? 1.5e6 : 3.3e6) / (w * h))) * this.scale); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false)
    const W = this.r.domElement.width, H = this.r.domElement.height
    this.solid?.dispose(); this.blur?.dispose()
    this.solid = new THREE.WebGLRenderTarget(W, H, { count: 4, type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    this.solid.textures[3].format = THREE.RGFormat; this.solid.textures[3].generateMipmaps = false; this.solid.textures[3].minFilter = THREE.LinearFilter
    this.blur = new THREE.WebGLRenderTarget(W, H, { count: 3, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const T = this.solid.textures; this.du.tSolid.value = T[0]; this.du.tBend.value = T[1]; this.du.tSpec.value = T[2]; this.du.tLens.value = T[3]
    this.u.uRes.value.set(W, H); this.u.uDpr.value = dpr; this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
  }
  drawBoards(w, h) { for (const k in BOARDS) { this.boards[k]?.tex.dispose(); this.boards[k] = makeBoard(k, w, h) } }
  setCube(c) { this.cube = c; c.clearMat.uniforms.tStudio.value = this.pano.texture; this.scene.add(c.group); this.resize() }
  setPages(a, b, t, vertical) {
    const u = this.u, A = this.boards[a], B = this.boards[b]
    u.tA.value = A.tex; u.tB.value = B.tex; u.bgA.value.copy(A.bg); u.toneA.value.copy(A.tone); u.accA.value.copy(A.acc); u.bgB.value.copy(B.bg); u.toneB.value.copy(B.tone); u.accB.value.copy(B.acc)
    u.uField.value = A.field; u.uFieldB.value = B.field; u.uVert.value = vertical ? 1 : 0
    const s = [0, 1, 2].map((i) => { const x = Math.min(1, Math.max(0, t * 1.6 - i * 0.3)); return x * x * (3 - 2 * x) }); u.uSlice.value.set(...s)
    this.shared.uBounce.value.copy(A.bg).lerp(B.bg, t)
  }
  render() {
    const { r, cam } = this; r.info.reset()
    cam.updateMatrixWorld(); this.cube.group.updateMatrixWorld(true); this.cube.clearMat.uniforms.uViewInv.value.setFromMatrix4(cam.matrixWorld)
    const g = this.cube.group, s = g.scale.x, k = this.key
    if (!this.lite) { const R = Math.min(68 * s, 105), at = 68 * s > 105 ? this.aim : g.position; k.target.position.copy(at); k.position.copy(at).add(this.kd ??= new THREE.Vector3(-0.75, 0.9, 1).normalize().multiplyScalar(400)); const c = k.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 400 - 68 * s * 1.6; c.far = 400 + 68 * s * 1.6; c.updateProjectionMatrix(); k.shadow.normalBias = 0.22 * s; r.shadowMap.needsUpdate = this.cube.view.strip < 0.9 }
    r.setClearColor(this.zero, 0)
    r.setRenderTarget(this.solid); r.clear(); r.render(this.scene, cam)
    const soft = this.du.uDof.value > 0.02, src = soft ? this.blur.textures : this.solid.textures
    if (soft) { r.setRenderTarget(this.blur); r.render(this.ds, this.qc) }
    this.u.tSolid.value = src[0]; this.u.tBend.value = src[1]; this.u.tSpec.value = src[2]
    r.setRenderTarget(null); r.render(this.qs, this.qc)
  }
}
