// Real cost per frame, not capped by the display: draws each view many times and waits for the GPU. usage: node tools/bench.mjs [WxH] [dpr]
import { chromium } from 'playwright-core'
const [size = '1440x860', dpr = '2'] = process.argv.slice(2), [w, h] = size.split('x').map(Number)
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) })
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +dpr }); const t0 = Date.now()
await p.goto(process.env.URL || 'http://127.0.0.1:5178/'); await p.waitForFunction(() => window.__eighteen, null, { timeout: 20000 }); const boot = Date.now() - t0; await p.waitForTimeout(2600)
const at = [['hero', 0.3], ['coat', 0.5], ['inside', 0.25], ['inside', 0.9], ['parts', 0.16], ['parts', 0.66], ['magnets', 0.3], ['magnets', 0.75], ['feel', 0.4], ['last', 0.4]]
const only = process.env.VIEWS?.split(','), rows = [] // VIEWS=inside,coat limits it to those pages
for (const [k, f] of at) if (!only || only.includes(k)) rows.push(await p.evaluate(async ([k, f]) => {
  const e = window.__eighteen, s = e.secs().find((x) => x.k === k); if (!s) return null
  e.lenis().scrollTo(s.top + s.h * f, { immediate: true, force: true }); await new Promise((r) => setTimeout(r, 1500))
  const st = e.stage, gl = st.r.getContext(), px = new Uint8Array(4), sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); st.r.resetState() }
  const runs = []; let cpu = 0; for (let j = 0; j < 5; j++) { sync(); const a = performance.now(); for (let i = 0; i < 16; i++) st.render(); cpu += performance.now() - a; sync(); runs.push((performance.now() - a) / 16) }
  let u = performance.now(); for (let i = 0; i < 60; i++) e.cube.update(0, 1, null); u = (performance.now() - u) / 60
  return { view: `${k} ${f}`, gpu: +runs.sort((a, b) => a - b)[2].toFixed(2), cpuDraw: +(cpu / 80).toFixed(2), update: +u.toFixed(2), tris: st.r.info.render.triangles, calls: st.r.info.render.calls }
}, [k, f]))
if (process.env.SHORT) console.log(rows.map((r) => r.view + ' ' + r.gpu).join(' | ')); else console.table(rows.filter(Boolean)); console.log('ready after', boot, 'ms; mean', (rows.filter(Boolean).reduce((a, r) => a + r.gpu, 0) / rows.filter(Boolean).length).toFixed(2), 'ms'); await b.close()
