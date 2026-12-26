import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import { playDay, rand } from './bot'
import { pickLocale } from '../src/i18n'
import { en } from '../src/i18n/en'
import { zh } from '../src/i18n/zh'
import { BAL, CROPS, DECOR, RECIPES, crop, orderPrice, ordersForDay, recipe } from '../src/core/data'

function make(seed = 1, coins = 0) { const c = { t: 1e12 }; const g = new Game(newGame(c.t), { now: () => c.t, random: rand(seed), today: () => 'd' + Math.floor(c.t / 864e5) }); g.s.coins = coins; return { g, c } }
function toDay(g: Game, day: number) { g.s.day = day; g.s.phase = 'SERVICE' }

describe('data follows the design rules', () => {
  it('prices', () => {
    for (const r of RECIPES) {
      const cost = Object.entries(r.inputs).reduce((a, [k, n]) => a + crop(k).sell * n, 0)
      expect(r.basePrice).toBe(Math.round(cost * (Object.keys(r.inputs).length > 1 ? 2 : 1.6)))
    }
    expect(RECIPES.map((r) => orderPrice(r.id, 1))).toEqual([20, 32, 60, 72, 62, 130, 120, 125])
  })
  it('sinks add up to 8,850 coins', () => {
    expect(DECOR.reduce((a, d) => a + d.price, 0) + 300 + 1200 + 600 + 900 + BAL.shelfUpgrade).toBe(8850)
    expect(DECOR.filter((d) => d.price > 0)).toHaveLength(12)
  })
})
describe('garden', () => {
  it('starts with six ripe daisies and gives one dew for a five combo', () => {
    const { g } = make()
    for (let i = 0; i < 6; i++) expect(g.harvest(i, i + 1)).toBe(true)
    expect(g.s.inventory.daisy).toBe(6); expect(g.s.dew).toBe(1)
  })
  it('caps dew at four a day', () => { const { g, c } = make(1, 999); for (let k = 0; k < 7; k++) { for (let i = 0; i < 6; i++) g.harvest(i, i + 1); g.replantAll(); c.t += 20000 } expect(g.s.dew).toBe(4) })
  it('grows by timestamps through three stages', () => { const { g, c } = make(1, 99); g.harvest(0, 1); g.plant(0, 'strawberry'); expect(g.stage(0)).toBe('sprout'); c.t += 12000; expect(g.stage(0)).toBe('bud'); c.t += 13000; expect(g.stage(0)).toBe('ripe') })
  it('rejects locked plots and crops', () => { const { g } = make(); expect(g.plant(6, 'daisy')).toBe(false); g.harvest(0, 1); expect(g.plant(0, 'peony')).toBe(false) })
})
describe('crafting and shelf', () => {
  it('uses ingredients, waits, then fills the shelf', () => {
    const { g, c } = make(); g.s.inventory.daisy = 5
    expect(g.craft('spring_posy')).toBe(true); expect(g.s.inventory.daisy).toBe(3); expect(g.craft('spring_posy')).toBe(false)
    c.t += 3000; expect(g.craft('spring_posy')).toBe(true); expect(g.s.shelf[0]).toEqual({ recipe: 'spring_posy', tier: 1 })
  })
  it('keeps the finished product when the shelf is full', () => { const { g, c } = make(); g.s.shelf.fill({ recipe: 'spring_posy', tier: 1 }, 0, g.s.shelfOpen); g.s.inventory.daisy = 2; g.craft('spring_posy'); c.t += 9e3; expect(g.collect('bench', 0)).toBe(false); expect(g.s.jobs.bench[0]).not.toBeNull(); g.sellShelf(3); expect(g.collect('bench', 0)).toBe(true) })
  it('merges only equal tier one goods, from day five', () => { const { g } = make(); g.s.shelf[0] = g.s.shelf[1] = { recipe: 'spring_posy', tier: 1 }; expect(g.merge(0, 1)).toBe(false); toDay(g, 5); expect(g.merge(0, 1)).toBe(true); expect(g.s.shelf[1]!.tier).toBe(2); g.s.shelf[0] = { recipe: 'spring_posy', tier: 2 }; expect(g.merge(0, 1)).toBe(false) })
})
describe('orders', () => {
  it('pays by mood match', () => {
    const { g, c } = make(); toDay(g, 3)
    const o = { uid: 1, customer: 'poppy', kind: 'mood' as const, mood: 'cheer' as const, tier: 1 as const, line: 0 }
    g.s.orders[0] = { ...o }; g.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; g.deliver(0, 0); expect([g.s.coins, g.s.hearts]).toEqual([20, 2]); c.t += 21e3
    g.s.orders[0] = { ...o }; g.s.shelf[0] = { recipe: 'strawberry_jam', tier: 1 }; g.deliver(0, 0); expect([g.s.coins, g.s.hearts]).toEqual([46, 3])
  })
  it('refuses the wrong named product without losing it', () => { const { g } = make(); g.spawnOrder(); g.s.shelf[0] = { recipe: 'strawberry_jam', tier: 1 }; expect(g.deliver(1, 0)).toBe(false); expect(g.s.shelf[0]).not.toBeNull() })
  it('tells stories at 5, 15, 30 and gives the keepsake', () => {
    const { g } = make(); toDay(g, 3); const steps: number[] = []; g.on((e) => { if (e.type === 'story') steps.push(e.step) })
    for (let i = 0; i < 30; i++) { g.s.orders[0] = { uid: i, customer: 'mochi', kind: 'item', recipe: 'spring_posy', tier: 1 }; g.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; g.deliver(0, 0) }
    expect(steps).toEqual([1, 2, 3]); expect(g.s.decor.owned).toContain('ground_catbed')
  })
  it('only asks for moods that can be answered', () => { for (let seed = 0; seed < 40; seed++) { const { g } = make(seed); toDay(g, 3 + (seed % 9)); for (let i = 0; i < 3; i++) { g.spawnOrder(); const o = g.s.orders[i]!; expect(o.kind === 'item' ? recipe(o.recipe!).unlockDay <= g.s.day : o.kind === 'big' ? o.items!.every((r) => recipe(r).unlockDay <= g.s.day) : g.recipes.some((r) => r.moods.includes(o.mood!))).toBe(true) } expect(new Set(g.s.orders.map((o) => o!.customer)).size).toBe(3) } })
  it('gives one sticker per real day', () => { const { g, c } = make(5); toDay(g, 4); const wishes = () => { g.s.ordersSpawned = 0; g.s.orders = [null, null, null]; for (let i = 0; i < 3; i++) g.spawnOrder(); return g.s.orders.find((o) => o?.wish) }; const w = wishes()!; expect(w).toBeTruthy(); const sl = g.s.orders.indexOf(w); g.s.shelf[0] = { recipe: g.recipes.find((r) => r.moods.includes(w.mood!))!.id, tier: 1 }; g.deliver(sl, 0); expect(g.s.stickers[w.mood!]).toBe(1); expect(wishes()).toBeFalsy(); c.t += 864e5; expect(wishes()).toBeTruthy() })
})
describe('saving', () => {
  it('round-trips', () => { const { g } = make(); g.harvest(0, 1); expect(parseSave(JSON.stringify(g.s), 1e12)).toEqual(g.s) })
  it('refuses broken or newer saves', () => { expect(parseSave('{oops', 1)).toBeNull(); expect(parseSave('{"version":99,"plots":[]}', 1)).toBeNull() })
  it('basket after four hours, nothing when the clock runs backwards', () => { const { g, c } = make(); g.s.lastIncome = 400; c.t += 4 * 3600e3; expect(g.offlineBasket()).toEqual({ dew: 1, coins: 40 }); c.t -= 9e9; expect(g.offlineBasket()).toBeNull() })
})
describe('spec v1.0', () => {
  it('charges every seed, one plot at a time, and never goes negative', () => {
    const { g } = make(1, 10); for (let i = 0; i < 6; i++) g.harvest(i, 1)
    expect(g.plant(0, 'strawberry')).toBe(true); expect(g.s.coins).toBe(5); expect(g.s.stats.seeds).toBe(5)
    expect(g.replantAll()).toEqual({ planted: 1, missed: 4, cost: 3 }); expect(g.s.coins).toBe(2); expect(g.plant(2, 'daisy')).toBe(false); expect(g.s.coins).toBe(2)
  })
  it('lends seed money only when nothing else is left', () => {
    const { g } = make(); for (let i = 0; i < 6; i++) g.harvest(i, 1)
    expect(g.plant(0, 'daisy')).toBe(false); expect(g.s.coins).toBe(0) // six daisies in hand still make a posy
    g.s.inventory = {}; expect(g.plant(0, 'daisy')).toBe(true); expect(g.s.coins).toBe(BAL.rescueCoins - 3)
  })
  it('guest hearts always add up to the day total', () => { for (let seed = 0; seed < 20; seed++) { const { g, c } = make(seed); for (let d = 1; d <= 6; d++) { playDay(g, c); expect(Object.values(g.s.stats.guests).reduce((a, b) => a + b, 0)).toBe(g.s.stats.hearts); g.closeShop(); g.nextDay(); g.openShop() } } })
  it('gives 3 dew on day one, a free jar, and doubles it for 5', () => {
    const { g, c } = make(); playDay(g, c); const swipe = g.s.dew, before = g.s.coins; g.closeShop(); expect(g.s.dew).toBe(swipe + 3)
    const jar = g.tipAmount, base = g.s.coins; expect(base).toBeGreaterThanOrEqual(before); g.takeTip(); expect(g.s.coins).toBe(base + jar); expect(g.takeTip()).toBe(false)
    g.s.dew = 4; expect(g.doubleTip()).toBe(false); g.s.dew = 5; expect(g.doubleTip()).toBe(true); expect([g.s.coins, g.s.dew]).toEqual([base + jar * 2, 0]); expect(g.doubleTip()).toBe(false)
  })
  it('friendship milestones give 3 dew', () => { const { g } = make(); toDay(g, 3); g.s.friendship.mochi = 4; g.s.orders[0] = { uid: 1, customer: 'mochi', kind: 'item', recipe: 'spring_posy', tier: 1 }; g.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; g.deliver(0, 0); expect([g.s.dew, g.s.stats.dew.friend]).toEqual([3, 3]) })
  it('patience only changes the tip, combo stops at 1.5 and resets after 20 seconds', () => {
    const { g, c } = make(); toDay(g, 3); const p = { recipe: 'spring_posy', tier: 1 as const }, o = () => ({ uid: 1, customer: 'fox', kind: 'item' as const, recipe: 'spring_posy', tier: 1 as const, arrivedAt: c.t }), a = o()
    expect(g.quote(a, p).coins).toBe(24); c.t += 41e3; expect(g.quote(a, p).coins).toBe(22); c.t += 80e3; expect(g.quote(a, p)).toMatchObject({ coins: 20, tip: 0, hearts: 1 })
    const mults: number[] = []; for (let i = 0; i < 8; i++) { mults.push(g.combo.mult); g.s.orders[0] = o(); g.s.shelf[0] = { ...p }; g.deliver(0, 0) } expect(mults.map((m) => m.toFixed(1))).toEqual(['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.5', '1.5'])
    c.t += 20001; expect(g.combo).toMatchObject({ n: 0, mult: 1 })
  })
  it('pausing freezes growth, crafting, patience and combo, also across a save', () => {
    const { g, c } = make(1, 50); g.harvest(0, 1); g.harvest(1, 2); g.plant(0, 'daisy'); g.craft('spring_posy'); g.spawnOrder(); c.t += 1000
    const look = () => [g.progress(0), g.jobProgress('bench', 0), g.patience(g.s.orders[1]!).hearts], a = look()
    g.setPaused(true); c.t += 60000; expect(look()).toEqual(a); g.settle(); const saved = parseSave(JSON.stringify({ ...g.s, lastSeenAt: c.t }), c.t)!; expect(new Game(saved, { now: () => c.t }).progress(0)).toBeCloseTo(a[0]); g.setPaused(false); expect(look()).toEqual(a)
  })
  it('restarting the day keeps what was earned', () => { const { g } = make(); g.spawnOrder(); g.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; g.deliver(1, 0); const { coins, hearts } = g.s; expect(g.restartDay()).toBe(true); expect(g.s).toMatchObject({ coins, hearts, day: 1, ordersDone: 0, ordersSpawned: 0 }) })
  it('version 1 saves keep coins, hearts, day, shelf and settings', () => {
    const v1 = { version: 1, phase: 'CLOSING', day: 4, coins: 777, hearts: 31, dew: 2, plotCount: 9, plots: [], shelf: [null, null, null, null, null, { recipe: 'spring_posy', tier: 2 }], friendship: { mochi: 7 }, stats: { hearts: 9, friends: { mochi: 4 } }, settings: { music: 0.1, sfx: 0.2, reducedMotion: true, highContrast: true, locale: 'zh' }, tutorial: 6 }
    const s = parseSave(JSON.stringify(v1), 1e12)!; expect(s).toMatchObject({ version: 2, day: 4, coins: 777, hearts: 31, dew: 5, plotCount: 9, shelfOpen: 8, friendship: { mochi: 7 }, settings: v1.settings, tutorial: 7 }); expect(s.shelf[5]).toEqual({ recipe: 'spring_posy', tier: 2 }); expect(s.stats.guests).toEqual({ mochi: 4, other: 5 })
  })
  it('two special orders on day two, more kinds from day three', () => { for (let seed = 0; seed < 30; seed++) { const { g, c } = make(seed), kinds: string[] = []; g.on((e) => { if (e.type === 'orderArrived' && g.s.day > 1) kinds.push(`${g.s.day}${e.order.kind}`) }); for (let d = 1; d <= 3; d++) { playDay(g, c); g.closeShop(); g.nextDay(); g.openShop() } expect(kinds.filter((k) => k === '2big')).toHaveLength(2); expect(kinds).toContain('3big'); expect(kinds).toContain('3mood') } })
  it('picks the language', () => { expect(['zh', 'zh-TW', 'zh-HK', 'zh-Hant-TW', 'zh-CN', 'en-GB', 'ja', '', undefined].map(pickLocale)).toEqual(['zh', 'zh', 'zh', 'zh', 'en', 'en', 'en', 'en', 'en']) })
  it('has every text in both languages', () => { expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort()); for (const k of Object.keys(en) as (keyof typeof en)[]) { expect(zh[k]).toBeTruthy(); expect((zh[k].match(/\{\w+\}/g) ?? []).sort()).toEqual((en[k].match(/\{\w+\}/g) ?? []).sort()) } })
})
describe('ten days', () => {
  it('can always be finished, with income near the design target', () => {
    const totals: number[] = [], secs: number[][] = []
    for (let seed = 0; seed < 30; seed++) {
      const { g, c } = make(seed); let income = 0; secs.push([])
      for (let d = 1; d <= 12; d++) {
        const t = playDay(g, c); g.closeShop(); if (d <= 10) { income += g.s.stats.income; secs[seed].push(t) }
        if (g.plotUpgrade && g.s.coins >= g.plotUpgrade.price) g.buyPlots()
        g.nextDay(); g.openShop()
      }
      totals.push(income); expect(g.s.day).toBe(13)
    }
    const avg = totals.reduce((a, b) => a + b, 0) / totals.length
    console.log('avg 10-day income', Math.round(avg), 'day seconds', secs[0].map((_, i) => Math.round(secs.reduce((a, s) => a + s[i], 0) / secs.length)).join(' '))
    expect(avg).toBeGreaterThan(6500); expect(avg).toBeLessThan(15500) // was 13,000 before speedy tips and big orders (spec v1.0)
    expect(ordersForDay(14)).toBe(15); expect(BAL.shelfSlots).toBe(8); expect(CROPS).toHaveLength(6)
  })
})
