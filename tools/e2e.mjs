// Drives the real page: desktop, phone, reduced motion and no-WebGL, side by side. usage: node tools/e2e.mjs OUTDIR
import { chromium } from 'playwright-core'
const out = process.argv[2], url = process.env.URL || 'http://127.0.0.1:5178/', exe = process.env.CHROME ? { executablePath: process.env.CHROME } : {}
const gpu = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], b = await chromium.launch({ headless: true, args: gpu, ...exe })
const res = []; const ok = (who, name, pass, info = '') => res.push(`${pass ? 'ok  ' : 'FAIL'} ${who}: ${name} ${info}`)
const open = async (who, opt, hash = '', br = b) => { const c = await br.newContext(opt), p = await c.newPage(); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && ok(who, 'console', false, m.text().slice(0, 200))); p.on('pageerror', (e) => ok(who, 'page error', false, e.message)); await p.goto(url + hash); return p }
const ready = async (p) => { await p.waitForFunction(() => window.__eighteen, null, { timeout: 20000 }); await p.waitForTimeout(2600) }
const at = (p, id, f) => p.evaluate(([id, f]) => { const e = window.__eighteen, s = e.secs().find((x) => x.k === id), y = s.top + s.h * f; e.lenis() ? e.lenis().scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y) }, [id, f])
const st = (p) => p.evaluate(() => { const e = window.__eighteen, s = e.state(); return { ...s, you: { ...s.you }, solved: e.cube.solved, busy: e.cube.busy } })
const idle = (p) => p.waitForFunction(() => !window.__eighteen.cube.busy, null, { timeout: 15000 })
const box = (p, sel) => p.locator(sel).boundingBox()
async function desktop() {
  const w = 'desktop', p = await open(w, { viewport: { width: 1440, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] }); await ready(p)
  ok(w, 'native pointer', (await p.evaluate(() => getComputedStyle(document.body).cursor)) !== 'none')
  const hx = async (x) => { await p.mouse.move(x, 300); await p.waitForTimeout(900); return p.evaluate(() => window.__eighteen.stage.shared.uHand.value.x) }, h0 = await hx(100), h1 = await hx(1340); ok(w, 'lamp follows pointer', h0 < -0.6 && h1 > 0.6, `${h0.toFixed(2)} to ${h1.toFixed(2)}`)
  let g = await box(p, '#grab'), x = g.x + g.width / 2, y = g.y + g.height / 2
  const look = () => p.evaluate(() => JSON.stringify(window.__eighteen.cube.state.pieces.map((k) => k.m))); let hits = 0; const tries = [[-60, 30, 240, 30], [-60, -10, 240, 20], [80, 20, 10, 230], [-70, 90, 240, 40], [90, 60, -240, 60], [-80, 40, 0, -230], [0, -120, 230, 60]]
  for (const [a, c, dx, dy] of tries) { const was = await look(); await p.mouse.move(x + a, y + c); await p.mouse.down(); await p.mouse.move(x + a + dx / 2, y + c + dy / 2, { steps: 6 }); await p.mouse.move(x + a + dx, y + c + dy, { steps: 6 }); await p.mouse.up(); await idle(p); if ((await look()) !== was) hits++ }
  ok(w, 'every drag turns a layer', hits === tries.length, `${hits}/${tries.length}`)
  await p.waitForTimeout(300); ok(w, 'first touch starts sound', await p.evaluate(() => window.__eighteen.sound.on === true))
  await p.click('#sound'); ok(w, 'sound button mutes', await p.evaluate(() => !window.__eighteen.sound.on && localStorage.getItem('sound') === 'off'))
  await at(p, 'turns', 0.3); await p.waitForTimeout(1200); await idle(p); let e0 = (await st(p)).extra.length; await p.keyboard.press('f'); await idle(p); ok(w, 'keyboard turn', (await st(p)).extra.length === e0 + 1); await p.click('#glyphs [data-m="L2"]'); await idle(p); ok(w, 'glyph turn', (await st(p)).extra.at(-1) === 'L2')
  // close-ups: every part leaves its piece and comes home again; dials click once per notch
  await p.evaluate(() => { const c = window.__eighteen.cube, P = c.on.part, D = c.on.dial; window.__log = { out: 0, home: 0, dial: [[], []] }; c.on.part = (s, o) => { window.__log[o ? 'out' : 'home']++; P(s, o) }; c.on.dial = (w, n) => { window.__log.dial[w].push(n); D(w, n) } })
  await at(p, 'parts', 0.4); await p.waitForTimeout(1500); let j = await p.evaluate(() => ({ ...window.__log, busy: window.__eighteen.cube.busy })); ok(w, 'jumping into a close-up keeps one piece on show', j.out === 7 && j.home === 0 && !j.busy, `${j.out} out, ${j.home} home`)
  await at(p, 'parts', 0.02); await p.waitForTimeout(900); await p.evaluate(() => { window.__log.out = window.__log.home = 0 })
  const top0 = await p.evaluate(() => window.__eighteen.secs().find((x) => x.k === 'parts')); await at(p, 'parts', 0.02); await p.waitForTimeout(400)
  for (let i = 0; i <= 44; i++) { await p.evaluate((y) => window.__eighteen.lenis().scrollTo(y, { immediate: true, force: true }), top0.top + top0.h * (0.02 + 0.74 * (i / 44))); await p.waitForTimeout(70) }
  let lg = await p.evaluate(() => window.__log); ok(w, 'corner, edge and centre come apart and close', lg.out === 9 + 7 + 8 && lg.home === lg.out, `${lg.out} parts out, ${lg.home} home`)
  await at(p, 'feel', 0.12); await p.waitForTimeout(900); await p.evaluate(() => (window.__log.dial = [[], []])); await p.click('#pad [data-x="6"][data-y="1"]'); await p.waitForTimeout(1500); lg = await p.evaluate(() => ({ ...window.__log, a: window.__eighteen.cube.dials.map((d) => d.n) })); ok(w, 'dials click once per notch', lg.a.join() === '6,1' && lg.dial.every((l) => l.every((n, i) => !i || Math.abs(n - l[i - 1]) === 1)), `tension ${lg.dial[0]} | bounce ${lg.dial[1]}`)
  await at(p, 'last', 0.55); await p.waitForTimeout(2500); await idle(p); let s = await st(p); ok(w, 'one turn left', s.story === 19 && !s.solved, `story ${s.story}`)
  // the last turn: swing the top layer to the left
  const top = await p.evaluate(() => { const e = window.__eighteen, g = e.cube.group, v = g.position.clone().set(6, 20, 27.7).applyMatrix4(g.matrixWorld).project(e.stage.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight } })
  await p.mouse.move(top.x, top.y); await p.mouse.down(); await p.mouse.move(top.x - 120, top.y - 10, { steps: 8 }); await p.mouse.move(top.x - 330, top.y - 20, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(700); s = await st(p); ok(w, 'last turn by hand solves it', s.landed && s.unlocked && s.solved)
  await p.screenshot({ path: `${out}/e-solved.png` })
  await at(p, 'speed', 0.4); await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/e-speed.png` }); await p.waitForTimeout(4200); ok(w, 'record run ends at 3.91', (await p.locator('#clock').innerText()).replace(/\s/g, '') === '3.91'); ok(w, 'record run ends solved', (await st(p)).solved)
  await at(p, 'yours', 0.2); await p.waitForTimeout(1500); await p.click('#scramble'); await p.waitForFunction(() => window.__eighteen.state().you.phase === 'armed', null, { timeout: 9000 }); ok(w, 'scramble', !(await st(p)).solved)
  await p.keyboard.press('r'); await p.waitForTimeout(700); ok(w, 'clock runs', +(await p.locator('#timer').innerText()) > 0.2)
  await p.click('#solve'); await p.waitForFunction(() => window.__eighteen.state().you.phase === 'done', null, { timeout: 20000 }); s = await st(p); ok(w, 'solver solves it', s.solved, `${s.you.made.length} turns`)
  await p.waitForTimeout(500); await p.click('#share'); const link = await p.evaluate(() => navigator.clipboard.readText()); ok(w, 'share link', link.includes('#s=')); await p.screenshot({ path: `${out}/e-yours.png` })
  const q = await open('shared link', { viewport: { width: 1200, height: 800 } }, link.slice(link.indexOf('#'))); await ready(q); ok('shared link', 'offers the solve', (await q.locator('#scramble').innerText()).includes('Play')); await q.click('#scramble'); await q.waitForFunction(() => window.__eighteen.state().you.phase === 'done', null, { timeout: 20000 }); ok('shared link', 'plays to solved', (await st(q)).solved)
}
async function phone() {
  const w = 'phone', p = await open(w, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await ready(p)
  ok(w, 'no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.screenshot({ path: `${out}/p-hero.png` })
  for (const [id, f] of [['turns', 0.4], ['coat', 0.3], ['inside', 0.12], ['inside', 0.43], ['parts', 0.19], ['parts', 0.62], ['magnets', 0.27], ['feel', 0.27], ['feel', 0.8], ['last', 0.5]]) { await at(p, id, f); await p.waitForTimeout(1700); await p.screenshot({ path: `${out}/p-${id}${[0.43, 0.62, 0.8].includes(f) ? 'b' : ''}.png` }) }
  await idle(p); await p.tap('#lastB'); await p.waitForTimeout(1200); ok(w, 'button makes last turn', (await st(p)).unlocked); for (const id of ['speed', 'yours']) { await at(p, id, 0.4); await p.waitForTimeout(2600); await p.screenshot({ path: `${out}/p-${id}.png` }) }
}
async function calm() {
  const w = 'reduced motion', p = await open(w, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }); await ready(p); ok(w, 'no smooth scroll', await p.evaluate(() => !window.__eighteen.lenis()))
  await p.keyboard.press('Tab'); ok(w, 'first tab stop is the skip link', await p.evaluate(() => !!document.activeElement.closest('[data-skip]')))
  await at(p, 'inside', 0.43); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/c-inside.png` })
  await at(p, 'last', 0.5); await p.waitForTimeout(3000); await idle(p); await p.click('#lastB'); await p.waitForTimeout(900); ok(w, 'last turn', (await st(p)).unlocked)
}
async function flat() { const nb = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-3d-apis'], ...exe }), c = await nb.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(); await p.goto(url); await p.waitForTimeout(3000); ok('no WebGL', 'readable fallback', await p.evaluate(() => document.documentElement.classList.contains('flat') && document.querySelector('#magnets').innerText.length > 40)); await p.screenshot({ path: `${out}/f-flat.png` }); await nb.close() }
await Promise.all([desktop, phone, calm, flat].map((f) => f().catch((e) => ok(f.name, 'ran to the end', false, e.message.slice(0, 300)))))
await b.close(); console.log(res.join('\n')); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0)
