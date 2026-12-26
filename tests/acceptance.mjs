// Walks the developer fix spec v1.0 with real pointer events and prints one line per acceptance check.
// Usage: npm run build && node tests/acceptance.mjs   (screenshots go to /tmp/shots)
import { launch, open, serve } from './lib.mjs'
import { mkdirSync } from 'node:fs'
mkdirSync('/tmp/shots', { recursive: true })
const site = process.argv[2] ? { url: process.argv[2], close() {} } : await serve(new URL('../dist', import.meta.url).pathname), b = await launch()
const cust = (i) => [754 + i * 205, 330], plot = (i) => [100 + (i % 4) * 128, 230 + Math.floor(i / 4) * 129], bench = [1090, 520], pot = [1205, 520]
let bad = 0
const ok = (id, name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${info === '' ? '' : ' | ' + (typeof info === 'string' ? info : JSON.stringify(info))}`) }
const txt = (g, s) => g.page.evaluate((s) => document.querySelector(s)?.textContent ?? null, s)
const click = async (g, s) => { const x = await g.page.locator(s).first().boundingBox(); await g.page.mouse.click(x.x + x.width / 2, x.y + x.height / 2) }
const skip = (g, ms) => g.page.evaluate((ms) => window.bj.clock.skip(ms), ms)
/** Time from the tap to the first visible answer. */
const answer = async (g, sel, act) => { await g.page.evaluate(() => { document.querySelector('#toasts').innerHTML = '' }); const t = Date.now(); await act(); await g.page.waitForSelector(sel, { timeout: 1500 }); return Date.now() - t }
const guestsSum = (s) => Object.values(s.stats.guests).reduce((a, n) => a + n, 0)
const shownSum = (g) => g.page.evaluate(() => [...document.querySelectorAll('.guest b')].reduce((a, e) => a + (parseInt(e.textContent) || 0), 0))
/** Finishes the day through the rules, using the shelf the way a player would. */
const finish = async (g, leave = 0) => { await g.page.evaluate((leave) => { const { core: c, clock } = window.bj; for (let k = 0; k < 900 && c.total - c.s.ordersDone > leave; k++) { clock.skip(1500); c.spawnOrder(); c.s.orders.forEach((o, i) => { if (!o || c.total - c.s.ordersDone <= leave) return; const want = o.kind === 'mood' ? [{ recipe: c.recipes.find((r) => r.moods.includes(o.mood)).id, tier: 1 }] : c.wants(o); for (const w of want) { const j = c.freeSlot; c.s.shelf[j] = { ...w }; c.deliver(i, j) } }) } }, leave) }

// ---- P0-1
for (const [locale, title] of [['en-US', 'Blossom & Jam'], ['ja-JP', 'Blossom & Jam'], ['zh-CN', 'Blossom & Jam'], ['zh-TW', '花語果醬小舖'], ['zh-HK', '花語果醬小舖'], ['zh', '花語果醬小舖']]) { const g = await open(b, site.url, { locale }); ok('P0-1', 'first visit ' + locale, (await g.page.title()) === title, await g.page.title()); await g.ctx.close() }
{ const g = await open(b, site.url, { locale: 'zh-TW' }); await click(g, '[data-v=settings]'); await click(g, '[data-a=lang][data-v=en]'); await g.page.reload(); await g.page.waitForFunction(() => window.bj && !document.getElementById('boot')); ok('P0-1', 'manual choice survives reload', (await g.page.title()) === 'Blossom & Jam' && (await txt(g, '.day span')) === 'Day 1'); await g.ctx.close() }

// ---- new player, day one, following the coach
const g = await open(b, site.url, { locale: 'en-US' })
await g.wait(1500); await g.shot('01-start')
ok('keep', 'zero clicks into play', (await g.page.evaluate(() => window.bj.core.s.phase === 'SERVICE' && !window.bj.ui.paused())), await txt(g, '.coach'))
await g.swipe([plot(0), plot(3)], 10); await g.swipe([plot(4), plot(5)], 6); await g.wait(300)
{ const ms = await answer(g, '.sell.lock', () => g.tap(...plot(6))); ok('P0-5', 'locked plot', ms < 500, `${ms} ms: ${await txt(g, '.sell.lock')}`); await g.shot('02-locked'); await click(g, '.sell.lock'); await g.wait(300); ok('P0-5', 'opens Grow page', (await txt(g, '.tabs .on')) === 'Grow'); await g.shot('03-grow'); await click(g, '.x') }
{ const ms = await answer(g, '.sell.lock', () => g.tap(800, 550)); ok('P2-2', 'closed shelf row', ms < 500, await txt(g, '.sell.lock')) }
{ const ms = await answer(g, '.toast', () => g.tap(...plot(0))); ok('P0-4', 'no coins: refused, never negative', (await g.state()).coins === 0 && !(await g.state()).plots[0].crop, `${ms} ms: ${await txt(g, '.toast')}`) }
await g.wait(200); ok('P0-5', 'coach: craft', /posy/.test(await txt(g, '.coach')), await txt(g, '.coach'))
await click(g, '[data-v=spring_posy]'); await g.wait(700); const c1 = await txt(g, '.coach'); await g.shot('04-timer')
{ const ms = await answer(g, '.toast', () => g.tap(...cust(1))); ok('P0-5', 'still being made', ms < 500, await txt(g, '.toast')) }
await g.wait(3000); const c2 = await txt(g, '.coach'); await g.shot('05-shelve')
{ const ms = await answer(g, '.toast', () => g.tap(...cust(1))); ok('P0-5', 'guest before shelving', ms < 500 && /shelf first/.test(await txt(g, '.toast')), `${ms} ms: ${await txt(g, '.toast')}`); await g.wait(150); await g.shot('06-shelf-first') }
await g.tap(...bench); await g.wait(500); const c3 = await txt(g, '.coach'); await g.shot('07-deliver')
ok('P0-5', 'coach keeps shelving and delivery apart', /Almost/.test(c1) && /Step 1/.test(c2) && /Step 2/.test(c3), [c1, c2, c3])
const pay0 = await g.page.evaluate(() => { const c = window.bj.core; return c.quote(c.s.orders[1], c.s.shelf[0]) })
await g.tap(...cust(1)); await g.wait(450); await g.shot('08-delivered'); { const s = await g.state(); ok('P1-1', 'in time: +30%', s.coins === pay0.coins && pay0.base === 20 && pay0.coins === 26, pay0) }
await g.wait(1500)
ok('P0-5', 'coach: strawberry', /strawberry/.test(await txt(g, '.coach')), await txt(g, '.coach'))
await click(g, '[data-v=strawberry]'); { const a = (await g.state()).coins; await g.swipe([plot(0), plot(3)], 10); await g.wait(120); await g.shot('09-cost'); const s = await g.state(); ok('P0-4', 'four strawberries cost 4 x 5', a - s.coins === 20, `${a} -> ${s.coins}`) }
await g.wait(300); ok('P1-3', 'coach: replant on day one', /Replant/.test(await txt(g, '.coach')), await txt(g, '.coach')); await g.shot('10-replant')
{ const a = (await g.state()).coins; await click(g, '[data-a=again]'); await g.wait(150); await g.shot('11-replanted'); const s = await g.state(); ok('P0-4', 'replant charges per plot', a - s.coins === 6 && s.tutorial === 7, `${a} -> ${s.coins}, float ${await txt(g, '.cost')}`) }
// wrong guest
await g.page.evaluate(() => { const { core: c, scene } = window.bj; c.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; scene.syncAll() }); await g.wait(2200)
{ const i = (await g.state()).orders.findIndex((o) => o?.recipe === 'strawberry_jam'); await g.tap(708, 470); await g.page.evaluate((i) => { const v = window.bj.scene.cust[i], x = v.bubble.x; window.far = 0; const f = () => { window.far = Math.max(window.far, Math.abs(v.bubble.x - x)); requestAnimationFrame(f) }; f() }, i); const ms = await answer(g, '.toast', () => g.tap(...cust(i))); const far = await g.page.evaluate(() => window.far); ok('P0-5', 'wrong guest', ms < 500 && far > 3, `${ms} ms: ${await txt(g, '.toast')}, bubble shook ${far.toFixed(1)} px`); await g.shot('12-wrong') }
// partial replant
await g.page.evaluate(() => { const c = window.bj.core; for (const p of c.s.plots) { p.crop = null; p.last = 'strawberry' } c.s.coins = 12; window.bj.ui.renderHud() }); await click(g, '[data-a=again]'); { const s = await g.state(); ok('P1-3', 'replants only what coins allow', s.coins === 2 && s.plots.filter((p) => p.crop).length === 2, `${s.coins} left: ${await txt(g, '.toast')}`) }
// pause
{ const p = () => g.page.evaluate(() => window.bj.core.progress(0)); await click(g, '[data-v=settings]'); const a = await p(); await skip(g, 60000); await g.wait(100); const c = await p(); await g.shot('13-settings'); await click(g, '.x'); const d = await p(); ok('P1-4', 'settings open 60 s: growth unchanged', a === c && d - a < 0.05, [a, c, d].map((x) => x.toFixed(3))) }
{ await click(g, '[data-v=settings]'); await click(g, '[data-v=sureReset]'); await g.shot('14-reset'); ok('P1-4', 'reset needs a second, explicit tap', (await g.state()).ordersDone === 1, await txt(g, '.panel p')); await click(g, '[data-a=close]:not(.x)'); await click(g, '[data-v=sureDay]'); const a = await g.state(); await click(g, '[data-a=restart]'); const s = await g.state(); ok('P1-4', 'restart today', s.ordersDone === 0 && s.coins === a.coins && s.hearts === a.hearts && s.day === 1 && s.phase === 'SERVICE', { coins: s.coins, hearts: s.hearts, done: s.ordersDone }) }
await finish(g); await g.wait(3000); await g.shot('15-closing1')
{ const s = await g.state(); ok('P0-3', 'day 1 breakdown = total', s.stats.hearts === 5 && guestsSum(s) === 5 && (await shownSum(g)) === 5, s.stats.guests); ok('P0-2', 'day 1 dewdrops', s.dew >= 3, { dew: s.dew, log: s.stats.dew, shown: await g.page.evaluate(() => [...document.querySelectorAll('.box.v .stat')].map((e) => e.textContent)) })
  const ms = await answer(g, '.panel.sm', () => click(g, '[data-a=dew]')); await g.wait(350); await g.shot('16-dewhelp'); ok('P0-2', 'too few dewdrops: explains sources', ms < 500, await txt(g, '.panel.sm p')); await click(g, '.x')
  await click(g, '[data-a=tip]'); const t = await g.state(); ok('P0-2', 'tip jar is free', t.coins - s.coins === Math.floor(s.stats.income / 2) && t.dew === s.dew, `+${t.coins - s.coins}`) 
  await g.page.reload(); await g.page.waitForFunction(() => window.bj && !document.getElementById('boot')); const r = await g.state(); ok('keep', 'closing panel survives reload', r.coins === t.coins && r.hearts === t.hearts && r.dew === t.dew && (await shownSum(g)) === 5) }
await click(g, '[data-a=night]'); await g.page.waitForSelector('[data-a=start]', { timeout: 9000 }); await g.wait(400); await g.shot('17-morning2')
{ const a = await g.state(); await click(g, '[data-a=dew]'); const s = await g.state(); ok('P0-2', 'day 2 speed-up spends 3', a.dew - s.dew === 3 && s.sprinkler, `${a.dew} -> ${s.dew}`) }
await click(g, '[data-a=start]')
// day two: watch orders, wait two minutes
{ const kinds = []; await g.page.evaluate(() => { window.kinds = []; window.bj.core.on((e) => { if (e.type === 'orderArrived') window.kinds.push(e.order.kind) }) })
  await g.wait(4500); await g.shot('18-day2'); await skip(g, 130000); await g.wait(200); const o = await g.state(); await g.shot('19-waited')
  const i = o.orders.findIndex((x) => x?.kind === 'item'), q = await g.page.evaluate((i) => { const c = window.bj.core, o = c.s.orders[i]; c.s.shelf[0] = { recipe: o.recipe, tier: 1 }; window.bj.scene.syncAll(); return { ...c.quote(o, c.s.shelf[0]), tier: c.patience(o).tier } }, i); await g.wait(500); await g.tap(...cust(i)); await g.wait(200); const s = await g.state(); ok('P1-1', 'two minutes later: guest still there, base price and hearts', o.orders.filter(Boolean).length === 3 && q.tip === 0 && s.coins - o.coins === q.base && s.hearts - o.hearts === 1, q)
  ok('P1-1', 'combo shown', /Combo 1 · next ×1\.1/.test(await txt(g, '.streak')), await txt(g, '.streak')); await g.wait(1500)
  const j = (await g.state()).orders.findIndex((x) => x?.kind === 'item'); if (j >= 0) { const q2 = await g.page.evaluate((i) => { const c = window.bj.core, o = c.s.orders[i]; c.s.shelf[0] = { recipe: o.recipe, tier: 1 }; window.bj.scene.syncAll(); return { ...c.quote(o, c.s.shelf[0]), bonus: c.patience(o).bonus, mult: c.combo.mult } }, j); const a = (await g.state()).coins; await g.page.evaluate(() => { const { scene } = window.bj; window.under = 0; window.seenLeave = 0; const f = () => { for (const v of scene.cust) if (v?.c.active) { const b = v.body, bottom = v.c.y - b.displayHeight + (b.isCropped ? b._crop.height : b.frame.height) * b.scaleY; if (v.c.y > 420) window.seenLeave++; window.under = Math.max(window.under, bottom) } requestAnimationFrame(f) }; f() }); await g.tap(...cust(j)); await g.wait(150); await g.shot('20-combo'); const z = (await g.state()).coins; ok('P1-1', 'combo pays what it shows', z - a === Math.floor(q2.base * (1 + q2.bonus) * 1.1 + 1e-6), `${q2.base} x${1 + q2.bonus} x${q2.mult} = ${z - a}`) }
  await g.wait(1700); { const u = await g.page.evaluate(() => [window.under, window.seenLeave]); ok('P2-4', 'guests stay behind the counter while leaving', u[0] <= 435 && u[1] > 0, `lowest visible y ${u[0].toFixed(0)}, counter cloth ends at 435, ${u[1]} frames below the counter`) }
  // big order through the pointer
  await g.page.evaluate(() => { const { core: c, scene, clock } = window.bj; for (let k = 0; k < 60 && !c.s.orders.some((o) => o?.kind === 'big'); k++) { clock.skip(1500); c.spawnOrder(); const i = c.s.orders.findIndex((o) => o?.kind === 'item'); if (!c.s.orders.some((o) => o?.kind === 'big') && i >= 0) { c.s.shelf[0] = { recipe: c.s.orders[i].recipe, tier: 1 }; c.deliver(i, 0) } } const o = c.s.orders.find((o) => o?.kind === 'big'); c.s.shelf[0] = { recipe: o.items[0], tier: 1 }; c.s.shelf[1] = { recipe: o.items[1], tier: 1 }; scene.syncAll() }); await g.wait(900)
  const big = (await g.state()).orders.findIndex((x) => x?.kind === 'big'), a = await g.state(); await g.tap(...cust(big)); await g.wait(600); await g.shot('21-big'); const m = await g.state(); await g.tap(...cust(big)); await g.wait(300); const z = await g.state(); ok('P1-2', 'big order: two hand-overs, one payment', m.coins === a.coins && z.coins > a.coins && z.hearts - a.hearts === 2 && z.ordersDone === a.ordersDone + 1, { paid: z.coins - a.coins, items: a.orders[big].items })
  await finish(g); kinds.push(...await g.page.evaluate(() => window.kinds)); ok('P1-2', 'day 2 has at least 2 special orders', kinds.length === 8 && kinds.filter((k) => k !== 'item').length >= 2, kinds)
  await g.wait(3000); if (await g.page.evaluate(() => window.bj.ui.stack.at(-1) === 'story')) await click(g, '[data-a=close]'); await g.wait(300); await g.shot('22-closing2'); { const h = await g.page.evaluate(() => document.querySelector('.panel').offsetHeight); ok('P0-3', 'closing panel fits with seven guests', h <= 706, h + ' px') } const e = await g.state(); ok('P0-3', 'day 2 breakdown = total', guestsSum(e) === e.stats.hearts && (await shownSum(g)) === e.stats.hearts, { total: e.stats.hearts, ...e.stats.guests }) }
for (const e of g.errors) ok('keep', 'console error', false, e)
await g.ctx.close()

// ---- version 1 save keeps everything
{ const now = Date.now(), v1 = { version: 1, phase: 'CLOSING', day: 1, ordersDone: 5, ordersSpawned: 5, coins: 124, hearts: 5, dew: 0, dewToday: 0, plotCount: 6, plots: Array.from({ length: 12 }, () => ({ crop: null, plantedAt: 0, growMs: 1, last: 'daisy' })), inventory: { daisy: 4 }, shelf: Array(8).fill(null).map((_, i) => (i === 6 ? { recipe: 'spring_posy', tier: 1 } : null)), friendship: { mochi: 2, bruno: 1, poppy: 1 }, stats: { income: 124, hearts: 5, delivered: 5, moodRight: 0, friends: { mochi: 2, bruno: 1, poppy: 1 }, rawSold: 0, tipTaken: false, bestCombo: 4 }, lastIncome: 124, tutorial: 6, settings: { music: 0.2, sfx: 0.4, reducedMotion: true, highContrast: true, locale: 'en' }, lastSeenAt: now }
  const h = await open(b, site.url, { locale: 'zh-TW', save: JSON.stringify(v1) }); await h.wait(500); const s = await h.state(); await h.shot('23-migrated')
  ok('save', 'v1 save migrates', s.version === 2 && s.coins === 124 && s.hearts === 5 && s.day === 1 && s.dew === 3 && s.shelf[6] && s.shelfOpen === 8 && JSON.stringify(s.settings) === JSON.stringify(v1.settings) && (await shownSum(h)) === 5 && (await h.page.title()) === 'Blossom & Jam', { coins: s.coins, hearts: s.hearts, day: s.day, dew: s.dew, guests: s.stats.guests, settings: s.settings }); await h.ctx.close() }

// ---- small window, both languages, no text under 11 px, no wording about ads
for (const locale of ['en-US', 'zh-TW']) {
  const save = JSON.stringify({ version: 2, phase: 'SERVICE', day: 3, plotCount: 9, coins: 7, dew: 1, tutorial: 7, plots: Array.from({ length: 12 }, (_, i) => ({ crop: ['daisy', 'strawberry', 'peony'][i % 3], plantedAt: Date.now() - (i < 3 ? 0 : i < 6 ? 12000 : 90000), growMs: 60000, last: null })), inventory: { daisy: 1, strawberry: 1, peony: 0 }, lastSeenAt: Date.now() })
  const h = await open(b, site.url, { w: 800, h: 450, locale, save }), seen = []; await h.wait(4500); await h.shot('30-small-' + locale)
  const scan = async (where) => { const r = await h.page.evaluate(() => { const k = document.getElementById('stage').getBoundingClientRect().width / 1280, all = [...document.querySelectorAll('#stage *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.offsetParent); const p = document.querySelector('.panel')?.getBoundingClientRect(); return { small: all.filter((e) => parseFloat(getComputedStyle(e).fontSize) * k < 11).map((e) => e.textContent), text: all.map((e) => e.textContent).join(' '), over: p ? p.height > innerHeight : false, raw: all.map((e) => e.textContent).filter((x) => /^[a-z]+\.[a-z.]+$/.test(x)) } }); seen.push(r.text); ok('800x450', `${locale} ${where}`, !r.small.length && !r.over && !r.raw.length, r.small.concat(r.raw).join('|')) }
  await scan('play'); for (const p of ['codex', 'decor', 'settings']) { await click(h, `[data-v=${p}]`); await h.wait(300); await scan(p); await h.shot(`31-${p}-${locale}`); if (p === 'codex') { await click(h, '[data-v="codex.moods"]'); await scan('moods'); await h.shot('31-moods-' + locale) } if (p === 'settings') { await click(h, '[data-v=sureReset]'); await h.wait(300); await scan('reset'); await click(h, '.x') } await click(h, '.x') }
  await finish(h); await h.wait(3200); if (await h.page.evaluate(() => window.bj.ui.stack.at(-1) === 'story')) await click(h, '[data-a=close]'); await h.wait(300); await scan('closing'); await h.shot('32-closing-' + locale)
  ok('ads', locale + ' no ad wording, no links, no full screen button', !/\b(ad|ads|video|watch)\b|廣告|影片|觀看/i.test(seen.join(' ')) && (await h.page.evaluate(() => document.querySelectorAll('a[href],[class*=full]').length)) === 0)
  if (locale === 'en-US') ok('i18n', 'no Chinese left in English', !/[\u4e00-\u9fff]/.test(seen.join(' ').replace(/繁體中文/g, '')))
  for (const e of h.errors) ok('keep', 'console error', false, e); await h.ctx.close() }
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); await b.close(); site.close(); process.exit(bad ? 1 : 0)
