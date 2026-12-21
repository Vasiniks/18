// Screenshot chapters in parallel browser contexts. usage: node tools/shots.mjs OUTDIR [WxH] [dpr] [name:frac[:clip] ...]
import { chromium } from 'playwright-core'
const [out, size = '1440x860', dpr = '1', ...list] = process.argv.slice(2), [w, h] = size.split('x').map(Number)
const jobs = (list.length ? list : ['hero:0', 'turns:.3', 'inside:.42', 'magnets:.35', 'feel:.3', 'last:.2']).map((s) => s.split(':'))
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) })
const phone = w < 600, log = []
await Promise.all([0, 1, 2, 3, 4].map(async (lane) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +dpr, isMobile: phone, hasTouch: phone, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference' }), p = await ctx.newPage()
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(m.text().slice(0, 300))); p.on('pageerror', (e) => log.push('PAGEERROR ' + e.message))
  await p.goto(process.env.URL || 'http://127.0.0.1:5178/'); await p.waitForFunction(() => window.__eighteen, null, { timeout: 20000 }); await p.waitForTimeout(1500)
  for (const [id, f, clip] of jobs.filter((_, i) => i % 5 === lane)) {
    await p.evaluate(([id, f]) => { const e = window.__eighteen; if (['speed', 'yours'].includes(id) && !e.state().unlocked) document.querySelector('[data-skip]').click(); const s = e.secs().find((x) => x.k === id), y = s.top + s.h * f; e.lenis() ? e.lenis().scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y) }, [id, +f])
    await p.waitForTimeout(id === 'speed' ? 3600 : 1500)
    const c = clip?.split(',').map(Number); await p.screenshot({ path: `${out}/${id}-${f.replace('.', '')}${clip ? '-z' : ''}.png`, ...(c ? { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } } : {}) })
  }
  await ctx.close()
}))
await b.close(); console.log([...new Set(log)].join('\n') || 'clean console')
