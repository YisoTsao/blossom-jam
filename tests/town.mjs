// Plays the town with real pointer events, from a new game to the end of a season and beyond. Prints one line per check.
// Stall days are played by the rules (sped up), everything in town is clicked and dragged. Usage: npm run build && npm run e2e:town [url]
import { launch, open, serve } from './lib.mjs'
import { bestMove } from './townbot.ts'
import { mkdirSync } from 'node:fs'
mkdirSync('/tmp/shots', { recursive: true })
const site = process.argv[2] ? { url: process.argv[2], close() {} } : await serve(new URL('../dist', import.meta.url).pathname), b = await launch()
let bad = 0
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${info === '' ? '' : ' | ' + (typeof info === 'string' ? info : JSON.stringify(info))}`) }
const kit = (g) => ({
  click: async (s) => { const l = g.page.locator(s + ':visible').first(); await l.waitFor({ timeout: 6000 }); const x = await l.boundingBox(); await g.page.mouse.click(x.x + x.width / 2, x.y + x.height / 2) },
  on: (s) => g.page.waitForFunction((s) => window.bj.ui.screen === s && !window.bj.ui.moving && document.querySelector('.fade').hidden, s, { timeout: 15000 }),
  // Machines without a GPU draw slowly: play on a small canvas, take pictures on the full one.
  fast: (on) => g.page.evaluate((on) => { const { game, scene, places } = window.bj, k = on ? 0.25 : 1; game.scale.resize(1280 * k, 720 * k); scene.setQuality(k); for (const p of Object.values(places)) p.setQuality(k) }, on),
  top: (s) => g.page.waitForFunction((s) => (window.bj.ui.stack.at(-1) ?? null) === s, s, { timeout: 8000 }),
  small: () => g.page.evaluate(() => { const k = document.getElementById('stage').getBoundingClientRect().width / 1280; return [...document.querySelectorAll('#stage *')].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).filter((e) => parseFloat(getComputedStyle(e).fontSize) * k < 11).map((e) => e.className + ':' + e.textContent) }),
  // Whole stall days by the rules: guests come, gifts are taken off the shelf the way a player would.
  days: (n) => g.page.evaluate((n) => { const { core: c, clock, ui } = window.bj; for (let d = 0; d < n; d++) { for (let k = 0; k < 900 && !c.dayFinished; k++) { clock.skip(1500); c.spawnOrder(); c.s.orders.forEach((o, i) => { if (!o) return; for (const w of o.kind === 'mood' ? [{ recipe: c.recipes.find((r) => r.moods.includes(o.mood)).id, tier: 1 }] : c.wants(o)) { const j = c.freeSlot; c.s.shelf[j] = { ...w }; c.deliver(i, j) } }) } c.closeShop(); c.takeTip(); c.nextDay(); c.openShop() } ui.stack = []; ui.renderLayer(); document.querySelector('#toasts').innerHTML = '' }, n),
})
async function blocksRun(g, k, onMove) { // every tile dragged with the pointer
  let n = 0
  while (n < 900) {
    const r = (await g.state()).town.runs.blocks; if (r.over) break
    const m = bestMove(r), p = r.hand[m.k], w = Math.max(...p.cells.map((c) => c[0])) + 1, h = Math.max(...p.cells.map((c) => c[1])) + 1
    await g.swipe([[1092, [196, 368, 540][m.k]], [384 + (m.x + w / 2) * 64, 112 + (m.y + h / 2) * 64]], 2)
    const after = (await g.state()).town.runs.blocks; if (after.score <= r.score) throw new Error('a legal drag did not place ' + JSON.stringify(m)); n++; await onMove?.(n, after)
  }
  return n
}

async function story() {
  const g = await open(b, site.url), k = kit(g)
  ok('new game starts in the stall, without a town button', (await g.page.locator('[data-a=go]:visible').count()) === 0)
  await k.days(1); ok('town opens during day one', (await g.state()).town.open)
  await k.click('#hud [data-v=town]'); await k.on('town'); await g.wait(500); await g.shot('t1_town_start')
  await g.page.evaluate(() => { window.bj.core.s.day = 9 }) // later stall days pay for the rebuilding below
  // flower tiles, dragged to the very end
  await k.click('.place[data-v=blocks]'); await k.on('blocks')
  await k.fast(true); let mid = false; const moves = await blocksRun(g, k, async (n, r) => { if (!mid && r.score > 250 && r.grid.filter(Boolean).length > 20) { mid = true; await k.fast(false); await g.wait(700); await g.shot('t2_blocks_play'); await k.fast(true) } })
  await k.fast(false); await k.top('over'); await g.wait(500); await g.shot('t3_blocks_over')
  const s1 = await g.state(); ok('flower tiles played by dragging until nothing fits', s1.town.runs.blocks.over, { moves, score: s1.town.runs.blocks.score, petals: s1.town.petals }); ok('record kept', s1.town.best.blocks === s1.town.runs.blocks.score)
  await k.click('[data-a=round]'); await g.wait(300); ok('play again starts empty', (await g.state()).town.runs.blocks.score === 0)
  await k.click('.goback'); await k.on('town')
  // jam pot: a long stretch by the rules, the rest dropped with the pointer
  await k.click('.place[data-v=drop]'); await k.on('drop')
  await g.tap(640, 400); await g.wait(200); ok('a click drops one fruit', (await g.state()).town.runs.drop.fruits.length === 1)
  const auto = (n) => g.page.evaluate((n) => { const { core: c, ui } = window.bj, r = c.s.town.runs.drop; for (let i = 0; i < n && !r.over; i++) { const tw = r.fruits.filter((f) => f.tier === r.next).sort((a, b) => a.y - b.y)[0]; c.town.dropAt(tw ? tw.x : r.next > 1 ? 450 + Math.random() * 80 : 700 + Math.random() * 150); for (let j = 0; j < 42 && !r.over; j++) c.town.stepDrop(1 / 60) } ui.placeHud(); return r.over }, n)
  await auto(110); await g.wait(500); await g.shot('t4_drop_play')
  for (let i = 0; i < 400 && !(await g.page.evaluate(() => { const r = window.bj.core.s.town.runs.drop; return r.over || r.fruits.some((f) => f.age > 1 && f.y < 270) })); i++) await auto(2)
  await k.fast(true); for (let i = 0; i < 160 && !(await g.state()).town.runs.drop.over; i++) { await g.tap(430 + ((i * 151) % 420), 300); await g.wait(500) }
  await k.fast(false); await k.top('over'); await g.wait(500); await g.shot('t5_drop_over'); const s2 = await g.state(); ok('jam pot ends when fruit stays above the line', s2.town.runs.drop.over, { score: s2.town.runs.drop.score, biggest: s2.town.runs.drop.bestTier + 1 })
  await k.click('.panel [data-a=go]'); await k.on('town')
  // notice board
  await g.page.evaluate(() => { const q = window.bj.core.s.town.quests[0]; q.have = q.goal; window.bj.ui.placeHud() }); await k.click('.place[data-v=board]'); await g.wait(300); const p0 = (await g.state()).town.petals; await k.click('[data-a=claim]'); ok('a finished request pays petals and is replaced', (await g.state()).town.petals > p0 && (await g.state()).town.quests.length === 3); await k.click('.x')
  const results = []
  for (let season = 0; season < 4; season++) {
    for (const lot of ['bakery', 'post', 'cafe', 'fountain', 'mill']) for (let n = 0; n < 3; n++) {
      const s = await g.state()
      if (season < 2 && lot === 'cafe' && n === 1) { await g.wait(700); await g.shot(`t6_town_half_${season}`) }
      // Short of coins or petals: work more stall days and hand in petals at the measured rate of one flower round (25) per day.
      const cost = await g.page.evaluate((l) => window.bj.core.town.cost(l), lot); let days = 0
      while (true) { const v = await g.state(); if (v.coins >= cost.coins && v.town.petals >= cost.petals) break; await k.days(1); await g.page.evaluate(() => { window.bj.core.s.town.petals += 25; window.bj.ui.placeHud() }); if (++days > 40) throw new Error('season too dear') }
      await k.click(`.place[data-v=${lot}]`); await k.click('[data-a=build]'); await g.page.waitForFunction(([l, n]) => window.bj.core.s.town.lots[l] === n, [lot, s.town.lots[lot] + 1], { timeout: 4000 }); await g.wait(120)
    }
    if (season === 0) { await g.wait(900); await g.shot('t7_town_full') }
    await k.top('festival'); await g.wait(900); if (season === 0 || season === 3) await g.shot('t8_festival_' + season)
    results.push('day ' + (await g.state()).day); await k.click('[data-a=season]'); await g.page.waitForFunction((n) => window.bj.core.s.town.season === n && !window.bj.ui.moving && document.querySelector('.fade').hidden, season + 1, { timeout: 15000 })
    ok(`season ${season + 1} ends and the next one opens`, (await g.state()).town.season === season + 1); await g.wait(600); await g.shot('t9_town_season_' + ((season + 1) % 4))
    // late stall: everything bought, in the new season
    await g.page.evaluate(() => { const c = window.bj.core; c.buyShelf(); while (c.plotUpgrade && c.buyPlots()); c.buyStation('bench'); c.buyStation('pot'); for (const d of ['awning_lavender', 'cloth_lavender', 'lights_lavender', 'ground_fountain', 'sign_golden']) if (!c.s.decor.owned.includes(d)) c.chooseDecor(d) })
    await k.click('.place[data-v=shop]'); await k.on('shop')
    await g.page.evaluate(() => { const { core: c, clock } = window.bj; c.s.plots.forEach((p, i) => { if (i < c.s.plotCount) { p.crop = null; c.plant(i, c.crops[(i * 5) % c.crops.length].id) } }); clock.skip(60000); ['moonlight_preserve', 'peony_ceremony_bouquet', 'blueberry_jam', 'sweetheart_bouquet', 'peony_berry_tea'].forEach((r, i) => { c.s.shelf[i] = { recipe: r, tier: i % 2 ? 1 : 2 } }); window.bj.scene.syncAll() })
    await g.wait(3600); await g.shot('ta_shop_season_' + ((season + 1) % 4)); await k.click('#hud [data-v=town]'); await k.on('town')
  }
  const before = await g.state(); await g.page.reload(); await g.page.waitForFunction(() => window.bj && !document.getElementById('boot')); const after = await g.state()
  ok('reload keeps season, buildings, petals and records', ['season', 'lots', 'petals', 'best', 'total', 'quests', 'questsDone'].every((x) => JSON.stringify(before.town[x]) === JSON.stringify(after.town[x])) && before.coins === after.coins); ok('after four seasons year two begins', after.town.season === 4, results.join(', '))
  ok('no console errors', !g.errors.length, g.errors.join(' | ')); await g.ctx.close()
}
async function english() { // smallest frame, English, touch, dewdrop help, guests waiting
  const save = JSON.stringify({ version: 2, phase: 'SERVICE', day: 6, plotCount: 9, coins: 1500, dew: 3, tutorial: 7, hearts: 60, plots: Array.from({ length: 12 }, () => ({ crop: null, plantedAt: 0, growMs: 1, last: null })), inventory: { daisy: 4 }, friendship: { mochi: 12 }, lastSeenAt: Date.now() })
  const g = await open(b, site.url, { w: 800, h: 450, locale: 'en-US', save, touch: true }), k = kit(g), small = []
  await g.wait(1200); await g.page.evaluate(() => { const c = window.bj.core; c.plant(0, 'daisy') }); const heart = await g.page.evaluate(() => { const c = window.bj.core; return c.patience(c.s.orders.find(Boolean)).hearts })
  small.push(...await k.small()); await g.shot('e0_shop'); await k.click('#hud [data-v=town]'); await k.on('town'); small.push(...await k.small()); await g.shot('e1_town')
  await g.page.evaluate(() => window.bj.clock.skip(30000)); await k.click('.place[data-v=post]'); await g.wait(400); small.push(...await k.small()); await g.shot('e2_lot'); await k.click('[data-a=build]'); await g.wait(200); ok('building without petals says why', (await g.page.textContent('#toasts')).includes('petals')); await k.click('.x')
  await k.click('.place[data-v=drop]'); await k.on('drop'); await g.page.touchscreen.tap(400, 250); await g.wait(300); ok('touch drops a fruit', (await g.state()).town.runs.drop.fruits.length === 1); small.push(...await k.small())
  await k.click('[data-a=power]'); await g.wait(200); ok('shaking costs 3 dewdrops', (await g.state()).dew === 0); await k.click('[data-a=power]'); await k.top('dew'); ok('without dewdrops the help panel opens', true); await k.click('.x')
  await g.page.keyboard.press('Space'); await g.wait(200); ok('keyboard drops a fruit', (await g.state()).town.runs.drop.fruits.length === 2); await g.wait(300); await g.shot('e3_drop')
  await k.click('.goback'); await k.on('town'); await k.click('.place[data-v=blocks]'); await k.on('blocks'); await g.wait(300); small.push(...await k.small()); await g.tap(1092, 196); await g.tap(640, 368); await g.wait(200); ok('tap a tile, then tap the bed, also works', (await g.state()).town.runs.blocks.score > 0); await g.shot('e4_blocks')
  const score = (await g.state()).town.runs.blocks.score; await k.click('.goback'); await k.on('town'); await k.click('.place[data-v=blocks]'); await k.on('blocks'); ok('leaving a round and coming back continues it', (await g.state()).town.runs.blocks.score === score)
  await k.click('.goback'); await k.on('town'); await k.click('.place[data-v=shop]'); await k.on('shop'); await g.wait(200)
  ok('back in the stall the daisy has grown and the guest has not lost patience', await g.page.evaluate((h) => { const c = window.bj.core; return c.stage(0) === 'ripe' && h - c.patience(c.s.orders.find(Boolean)).hearts < 0.25 }, heart)); ok('no text under 11px at 800x450', !small.length, small.join(' | ')); ok('no console errors (English)', !g.errors.length, g.errors.join(' | '))
  const wide = await g.page.evaluate(() => { const r = [...document.querySelectorAll('#hud .hud')].map((e) => e.getBoundingClientRect()); return r.some((a, i) => r.some((b, j) => i < j && a.left < b.right && b.left < a.right)) }); ok('top bar groups do not overlap', !wide)
  await g.page.evaluate(() => { const c = window.bj.core; c.s.day = 12; window.bj.ui.renderHud() }); ok('top bar fits with 15 orders', !(await g.page.evaluate(() => { const r = [...document.querySelectorAll('#hud .hud')].map((e) => e.getBoundingClientRect()); return r.some((a, i) => r.some((b, j) => i < j && a.left < b.right && b.left < a.right)) }))); await g.shot('e5_day12'); await g.ctx.close()
}
const res = await Promise.allSettled([story, english].filter((f) => !process.env.ONLY || process.env.ONLY === f.name).map((f) => f())); for (const r of res) if (r.status === 'rejected') { bad++; console.log('FAIL', r.reason?.stack ?? r.reason) }
await b.close(); site.close(); process.exit(bad ? 1 : 0)
