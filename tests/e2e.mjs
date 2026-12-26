// Plays the built game with real pointer events, sped-up clock. Runs stretches of days side by side.
// Usage: npm run build && npm run e2e
import { launch, open, serve } from './lib.mjs'
import { mkdirSync } from 'node:fs'
mkdirSync('/tmp/shots', { recursive: true })
const site = await serve(new URL('../dist', import.meta.url).pathname), browser = await launch()
const plot = (i) => [100 + (i % 4) * 128, 230 + Math.floor(i / 4) * 129], slot = (i) => [708 + (i % 4) * 87.3, i < 4 ? 470 : 550], cust = (i) => [754 + i * 205, 320]
const view = (p) => p.evaluate(() => { const { core: c, ui, scene } = window.bj, s = c.s; return { day: s.day, phase: s.phase, paused: ui.paused(), top: ui.stack.at(-1) ?? null, orders: s.orders.map((o, i) => (o && scene.cust[i] && !scene.cust[i].leaving ? { ...o, ok: o.kind === 'mood' ? c.recipes.filter((r) => r.moods.includes(o.mood)).map((r) => r.id) : c.wants(o).map((w) => w.recipe) } : null)), shelf: s.shelf, open: s.shelfOpen, prices: Object.fromEntries(c.crops.map((x) => [x.id, x.seed])), inv: s.inventory, stage: Array.from({ length: s.plotCount }, (_, i) => c.stage(i)), growing: s.plots.map((p) => p.crop), jobs: ['bench', 'pot'].map((k) => [0, 1].map((i) => (s.jobs[k][i] ? { r: s.jobs[k][i].recipe, p: c.jobProgress(k, i) } : null))), recipes: c.recipes.map((r) => ({ id: r.id, inputs: r.inputs, station: r.station })), crops: c.crops.map((x) => x.id), done: s.ordersDone, coins: s.coins, seed: ui.seedId, plots: s.plotCount } })
async function stretch(name, from, to, opts) {
  const g = await open(browser, site.url, { w: 800, h: 450, ...opts }), t0 = Date.now(), log = []
  const click = async (sel) => { // The closing panel may slide in just before a click; the loop then simply looks again.
    const b = await g.page.locator(sel).first().boundingBox({ timeout: 1500 }).catch(() => null); if (b) await g.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2) }
  // Machines without a GPU draw slowly, so play on a small canvas. Hit areas stay in design coordinates.
  const quick = () => g.page.evaluate(() => { const { game, scene, clock } = window.bj; clock.setSpeed(20); game.scale.resize(320, 180); scene.setQuality(0.25) })
  await quick()
  let v, idle = 0, lastDone = '', reloaded = false
  while (true) {
    v = await view(g.page)
    if (v.day > to) break
    if (Date.now() - t0 > 85000) throw new Error(`${name}: too slow or stuck ${JSON.stringify(v)}`)
    if (v.phase === 'CLOSING' || v.phase === 'MORNING') {
      if (v.top === 'story') await click('[data-a=close]')
      else if (v.top === 'closing') { log.push(`day ${v.day}: ${v.coins} coins`); if (v.plots < 12) await g.page.evaluate(() => { const c = window.bj.core; if (c.s.shelfOpen < 8) c.buyShelf(); c.buyPlots() }); await click('[data-a=night]') }
      else if (v.top === 'morning') await click('[data-a=start]')
      else await g.wait(150)
      continue
    }
    if (v.paused) { await g.wait(60); continue }
    if (!reloaded && v.done === 3 && from === 1) { reloaded = true; const a = await g.state(); await g.page.reload(); await g.page.waitForFunction(() => window.bj && !document.getElementById('boot')); const b = await g.state(); if (a.coins !== b.coins || a.ordersDone !== b.ordersDone || a.day !== b.day) throw new Error('progress lost on reload'); await quick(); log.push('reload kept progress'); continue }
    const key = v.day + ':' + v.done; if (key !== lastDone) { lastDone = key; idle = 0 } else if (++idle > 400) throw new Error(`${name} no progress ${JSON.stringify(v)}`)
    let acted = false
    for (const [i, o] of v.orders.entries()) {
      if (!o) continue
      const k = v.shelf.findIndex((p) => p && o.ok.includes(p.recipe) && p.tier >= o.tier && (o.kind === 'mood' || p.tier === o.tier)); if (k < 0) continue
      if (o.kind === 'mood' && i !== 1) { await g.tap(...cust(i)); await click(`.pick [data-v="${v.shelf.findIndex((p) => p && p.recipe === v.shelf[k].recipe && p.tier === v.shelf[k].tier)}"]`) } // tap route
      else if (i === 1) await g.swipe([slot(k), cust(i)]) // drag route
      else await g.tap(...cust(i))
      acted = true; break
    }
    if (acted) { await g.wait(30); continue }
    const want = v.orders.filter(Boolean).flatMap((o) => Array(o.tier === 2 ? 2 : 1).fill(o.ok[0]).concat(o.kind === 'big' ? o.ok.slice(1) : []))
    const refined = v.orders.find((o) => o?.tier === 2)
    if (refined) { const a = v.shelf.flatMap((p, i) => (p?.recipe === refined.ok[0] && p.tier === 1 ? [i] : [])); if (a.length > 1) { await g.swipe([slot(a[0]), slot(a[1])]); await g.wait(30); continue } }
    if (v.jobs[0].some((j) => j?.p >= 1) && v.shelf.slice(0, v.open).includes(null)) { await g.tap(1090, 520); continue }
    if (v.jobs[1].some((j) => j?.p >= 1) && v.shelf.slice(0, v.open).includes(null)) { await g.tap(1205, 520); continue }
    for (const p of [...v.shelf, ...v.jobs.flat().filter(Boolean).map((j) => ({ recipe: j.r }))]) if (p) { const k = want.indexOf(p.recipe); if (k >= 0) want.splice(k, 1) }
    const next = want.find((id) => { const r = v.recipes.find((x) => x.id === id); return !v.jobs[r.station === 'bench' ? 0 : 1][0] && Object.entries(r.inputs).every(([k, n]) => (v.inv[k] ?? 0) >= n) })
    if (next) { await click(`[data-a=craft][data-v=${next}]`); continue }
    const ripe = v.stage.flatMap((s, i) => (s === 'ripe' ? [i] : []))
    if (ripe.length) { await g.swipe([0, 1, 2].flatMap((r) => ripe.filter((i) => Math.floor(i / 4) === r)).map(plot), 3); continue }
    const empty = v.stage.flatMap((s, i) => (s === 'empty' ? [i] : []))
    if (empty.length) {
      const need = {}; for (const id of want) for (const [k, n] of Object.entries(v.recipes.find((r) => r.id === id).inputs)) need[k] = (need[k] ?? 0) + n
      for (const k in need) need[k] -= (v.inv[k] ?? 0) + v.growing.filter((c) => c === k).length
      const can = v.crops.filter((k) => v.prices[k] <= v.coins); if (!can.length && v.coins >= 3) { await g.wait(80); continue }
      const seed = Object.keys(need).sort((a, b) => need[b] - need[a]).find((k) => need[k] > 0) ?? can[Math.floor(Math.random() * can.length)] ?? 'daisy'
      if (v.seed !== seed) await click(`[data-a=seed][data-v=${seed}]`)
      await g.swipe(empty.slice(0, 3).map(plot).concat(empty.length === 1 ? [plot(empty[0])] : []), 3); continue
    }
    await g.wait(80)
  }
  const small = await g.page.evaluate(() => { const k = document.getElementById('stage').getBoundingClientRect().width / 1280; return [...document.querySelectorAll('#stage *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize) * k).filter((x) => x < 11).length })
  if (small) throw new Error('text under 11px at 800x450')
  if (g.errors.length) throw new Error(name + ' console errors: ' + g.errors.join(' | '))
  const ev = await g.page.evaluate(() => { const c = {}; for (const e of window.bj.analytics) c[e.name] = (c[e.name] ?? 0) + 1; return c })
  await g.ctx.close(); return `${name} ok in ${Math.round((Date.now() - t0) / 1000)}s | ${log.join(', ')} | ${JSON.stringify(ev)}`
}
const save = (day, plotCount) => { const now = Date.now(); return JSON.stringify({ version: 1, phase: 'MORNING', day, plotCount, coins: 500, dew: 6, tutorial: 6, plots: Array.from({ length: 12 }, () => ({ crop: null, plantedAt: 0, growMs: 1, last: null })), inventory: { daisy: 4, strawberry: 4, peony: 4 }, friendship: { mochi: 12, bruno: 4, poppy: 27 }, lastSeenAt: now }) }
const all = [[1, 3, {}], [4, 5, { locale: 'en-US', save: save(4, 9) }], [6, 6, { save: save(6, 12) }], [7, 8, { save: save(7, 12) }], [9, 9, { locale: 'en-US', save: save(9, 12) }], [10, 11, { save: save(10, 12) }]]
// `npm run e2e -- 6 10` runs only the stretches that start on those days. Three at a time keeps small machines honest.
const pickDays = process.argv.slice(2).map(Number), list = all.filter(([d]) => !pickDays.length || pickDays.includes(d)), res = []
for (let i = 0; i < list.length; i += 3) res.push(...await Promise.allSettled(list.slice(i, i + 3).map(([a, b, o]) => stretch(`days${a}-${b}`, a, b, o))))
for (const r of res) console.log(r.status === 'fulfilled' ? r.value : 'FAIL ' + r.reason)
await browser.close(); site.close(); process.exit(res.some((r) => r.status === 'rejected') ? 1 : 0)
