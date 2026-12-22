// Simplify + compress raw parts into one GLB. usage: node pack.mjs RAW OUT.glb error [shadow-error]
// With a shadow error, every solid part also gets a coarse `_far` twin, positions only, for the shadow map.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptSimplifier as S, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
const f32 = (p) => { const b = readFileSync(p); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
// error budget per part: caps carry the reflections, small hidden hardware does not
const WEIGHT = { corner_cap: 0.3, edge_cap: 0.3, center_cap: 0.6, corner_clear: 0.6, edge_clear: 0.7, center_clear: 0.9, core_clear: 0.7, magnet: 1.6, ring: 0.45, capsule: 1.6, dial: 0.55, center_cup: 0.8, center_button: 0.5 }
// how much a wrong normal counts: high for parts with broad flat rims, where long thin triangles would show as dents
const SHADE = { dial: 0.1, center_cup: 0.18, center_button: 0.18, magnet: 0.15, ring: 0.15, corner_clear: 0.1, edge_clear: 0.1, center_clear: 0.1, core_clear: 0.1 }
function simplify({ n, raw, err, far }) {
  const pos = f32(`${raw}/${n}.pos`), nrm = f32(`${raw}/${n}.nrm`), idx = new Uint32Array(f32(`${raw}/${n}.idx`).buffer)
  const lim = err * (WEIGHT[n] ?? 1)
  const [si, e] = far ? S.simplify(idx, pos, 3, 90, lim, []) : S.simplifyWithAttributes(idx, pos, 3, nrm, 3, Array(3).fill(SHADE[n] ?? 0.05), null, 300, lim, [])
  const thk = !far && existsSync(`${raw}/${n}.thk`) ? f32(`${raw}/${n}.thk`) : null, T = [] // plastic under each point, in 1/32 mm
  const map = new Map(), P = [], N = [], I = new Uint32Array(si.length)
  si.forEach((v, i) => { let k = map.get(v); if (k === undefined) { k = map.size; map.set(v, k); for (let j = 0; j < 3; j++) { P.push(pos[v * 3 + j]); N.push(nrm[v * 3 + j]) } if (thk) T.push(Math.min(255, Math.round(thk[v] * 32))) } I[i] = k })
  return { n: far ? n + '_far' : n, P: new Float32Array(P), N: new Float32Array(N), T: thk && new Uint8Array(T), I, e }
}
if (!isMainThread) { await S.ready; parentPort.postMessage(simplify(workerData)); process.exit(0) }
const [raw, out, err = '0.0012', far] = process.argv.slice(2)
await Promise.all([S.ready, MeshoptEncoder.ready, MeshoptDecoder.ready])
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene()
const names = readdirSync(raw).filter((f) => f.endsWith('.pos')).map((f) => f.slice(0, -4)).sort()
const jobs = names.flatMap((n) => [{ n, raw, err: +err }, ...(far && !n.endsWith('_clear') ? [{ n, raw, err: +far, far: true }] : [])]), queue = [...jobs], done = []
await Promise.all(Array.from({ length: 5 }, async () => {
  while (queue.length) {
    const j = queue.shift()
    done[jobs.indexOf(j)] = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: j }).once('message', ok).once('error', no))
  }
}))
let total = 0
for (const { n, P, N, T, I, e } of done) {
  total += I.length / 3
  console.log(n.padEnd(14), 'tris', I.length / 3, 'verts', P.length / 3, 'err', e.toFixed(5))
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(I).setBuffer(buf))
  if (!n.endsWith('_far')) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf))
  if (T) prim.setAttribute('_THICK', doc.createAccessor().setType('SCALAR').setArray(T).setNormalized(true).setBuffer(buf))
  scene.addChild(doc.createNode(n).setMesh(doc.createMesh(n).addPrimitive(prim)))
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 12 }))
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
await io.write(out, doc)
console.log('unique tris', total, 'KB', (readFileSync(out).length / 1024).toFixed(0))
