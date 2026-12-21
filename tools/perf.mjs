// Frame times while scrolling the whole page. usage: node tools/perf.mjs [WxH] [dpr]
import { chromium } from 'playwright-core'
const [size = '1440x860', dpr = '2'] = process.argv.slice(2), [w, h] = size.split('x').map(Number)
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) })
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +dpr })
await p.goto(process.env.URL || 'http://127.0.0.1:5178/'); await p.waitForFunction(() => window.__eighteen, null, { timeout: 20000 }); await p.waitForTimeout(3500)
console.log(JSON.stringify(await p.evaluate(async () => {
  const e = window.__eighteen, out = {}
  for (const s of e.secs()) {
    e.lenis().scrollTo(s.top, { immediate: true, force: true }); await new Promise((r) => setTimeout(r, 400)); e.lenis().scrollTo(s.top + s.h * 0.95, { duration: 3, force: true, easing: (x) => x })
    const ms = []; let l = performance.now(); const end = l + 3000; while (l < end) { await new Promise(requestAnimationFrame); const n = performance.now(); ms.push(n - l); l = n }
    ms.sort((a, b) => a - b); out[s.k] = [ms.reduce((a, b) => a + b) / ms.length, ms[Math.floor(ms.length * 0.95)]].map((x) => +x.toFixed(1)).concat(+e.state().scale.toFixed(2))
  }
  out.tris = e.stage.r.info.render.triangles; out.calls = e.stage.r.info.render.calls; return out
}))); await b.close()
