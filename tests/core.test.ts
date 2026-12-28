import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { newGame } from '../src/core/save'
import { playDay } from './bot'
import { pickLocale } from '../src/i18n'
import { en } from '../src/i18n/en'
import { zh } from '../src/i18n/zh'
import { BAL, CROPS, CUSTOMERS, DECOR, FRIENDS, RECIPES, crop, decorItem, ordersForDay, priceOf, recipe } from '../src/core/data'
import type { Order } from '../src/core/types'

const make = (seed = 1, coins?: number) => { const c = { t: 1e12, day: 'd1' }, g = new Game(newGame(c.t, seed), { now: () => c.t, today: () => c.day }); if (coins !== undefined) g.s.coins = coins; return { g, c } }
const toDay = (g: Game, day: number) => { g.s.day = day; g.s.phase = 'SERVICE' }
const posy = () => ({ recipe: 'spring_posy', tier: 1 as const })
const order = (o: Partial<Order>): Order => ({ uid: 900 + Math.floor(Math.random() * 1e6), customer: 'mochi', kind: 'item', recipe: 'spring_posy', ...o })

describe('data', () => {
  it('every reference exists', () => {
    for (const r of RECIPES) for (const k of Object.keys(r.inputs)) { expect(crop(k)).toBeTruthy(); if (r.season === undefined) expect(crop(k).unlockDay).toBeLessThanOrEqual(r.unlockDay) }
    for (const c of CUSTOMERS) { if (c.gift) expect(decorItem(c.gift)).toBeTruthy(); for (const a of c.accept ?? []) expect(recipe(a)).toBeTruthy() }
    for (let n = 0; n < 4; n++) { expect(CROPS.filter((c) => c.season === n)).toHaveLength(1); expect(RECIPES.filter((r) => r.season === n).length).toBeGreaterThan(0); expect(DECOR.filter((d) => d.season === n)).toHaveLength(1) }
    expect(FRIENDS).toHaveLength(5); expect([1, 2, 3, 4, 20].map(ordersForDay)).toEqual([5, 7, 7, 9, 9])
  })
  it('every gift earns more than its seeds', () => { for (const r of RECIPES) expect(priceOf(r.id, 1)).toBeGreaterThan(Object.entries(r.inputs).reduce((a, [k, n]) => a + crop(k).seed * n, 0) * 1.5) })
})
describe('Q01 first minute', () => {
  it('six daisies, one posy, 16 coins, four daisies left, one dewdrop', () => {
    const { g } = make(); g.spawnOrder(); expect(g.s.orders[1]).toMatchObject({ kind: 'item', recipe: 'spring_posy', first: true })
    for (let i = 0; i < 6; i++) expect(g.harvest(i, i + 1)).toBe(true)
    expect(g.craft('spring_posy')).toBe(true); g.tick(2000); expect(g.s.shelf[0]).toMatchObject(posy())
    const before = g.s.coins; expect(g.deliver(1, 0)).toBe(true)
    expect([g.s.coins - before, g.s.inventory.daisy, g.s.dew]).toEqual([16, 4, 1])
  })
  it('strawberry seeds open after the first delivery', () => { const { g } = make(); g.harvest(0, 1); expect(g.plant(0, 'strawberry')).toBe(false); g.s.ordersDone = 1; expect(g.plant(0, 'strawberry')).toBe(true) })
})
describe('garden', () => {
  it('caps dew from swipes at four a day', () => { const { g } = make(1, 999); for (let k = 0; k < 7; k++) { g.harvestAll(); g.replantAll(); g.tick(20000) } expect(g.s.dew).toBe(4) })
  it('grows by play time only, through three stages', () => { const { g, c } = make(1, 99); g.harvest(0, 1); g.plant(0, 'daisy'); c.t += 1e9; expect(g.stage(0)).toBe('sprout'); g.tick(2100); expect(g.stage(0)).toBe('bud'); g.tick(3000); expect(g.stage(0)).toBe('ripe') })
  it('charges one plot at a time and never goes negative', () => {
    const { g } = make(1, 11); g.s.ordersDone = 1; for (let i = 0; i < 6; i++) g.harvest(i, 1)
    expect(g.plant(0, 'strawberry')).toBe(true); expect(g.s.coins).toBe(6); expect(g.replantAll()).toEqual({ planted: 2, missed: 3, cost: 6 }); expect(g.s.coins).toBe(0); expect(g.plant(3, 'daisy')).toBe(false); expect(g.s.coins).toBe(0)
  })
  it('rejects locked plots and crops', () => { const { g } = make(); expect(g.plant(6, 'daisy')).toBe(false); g.harvest(0, 1); expect(g.plant(0, 'peony')).toBe(false) })
})
describe('making', () => {
  it('lines jobs up one after another, and collects by itself', () => {
    const { g } = make(); g.s.inventory.daisy = 6; g.s.work = 2
    expect(g.craft('spring_posy')).toBe(true); expect(g.craft('spring_posy')).toBe(true); expect(g.craft('spring_posy')).toBe(false)
    g.tick(2000); expect(g.s.shelf.filter(Boolean)).toHaveLength(1); expect(g.jobProgress('bench', 0)).toBe(0); g.tick(2000); expect(g.s.shelf.filter(Boolean)).toHaveLength(2)
  })
  it('gives ingredients back only before work starts', () => { const { g } = make(); g.s.inventory.daisy = 4; g.s.work = 2; g.craft('spring_posy'); g.craft('spring_posy'); expect(g.cancel('bench', 0)).toBe(false); expect(g.cancel('bench', 1)).toBe(true); expect(g.have('daisy')).toBe(2) })
  it('merging and taking apart never makes coins', () => {
    const { g } = make(); toDay(g, 5); g.s.shelf[0] = posy(); g.s.shelf[1] = posy(); expect(g.merge(0, 1)).toBe(true); expect(g.s.shelf[1]!.tier).toBe(2); expect(g.split(1)).toBe(true); expect(g.s.shelf.filter(Boolean)).toHaveLength(2)
    for (const r of RECIPES) expect(Math.floor(priceOf(r.id, 2) * 0.5)).toBeLessThan(priceOf(r.id, 1) * 2)
  })
})
describe('orders', () => {
  it('Q02 one delivery pays once, however often it is tapped', () => {
    const { g } = make(); g.spawnOrder(); g.s.shelf[0] = posy(); g.s.shelf[1] = posy(); expect(g.deliver(1, 0)).toBe(true); const c = g.s.coins, h = g.s.hearts
    expect(g.deliver(1, 0)).toBe(false); expect(g.deliver(1, 1)).toBe(false); expect([g.s.coins, g.s.hearts, g.s.ordersDone]).toEqual([c, h, 1]); expect(g.s.shelf[1]).not.toBeNull()
  })
  it('refuses the wrong gift without losing it', () => { const { g } = make(); g.spawnOrder(); g.s.shelf[0] = { recipe: 'strawberry_jam', tier: 1 }; expect(g.deliver(1, 0)).toBe(false); expect(g.s.shelf[0]).not.toBeNull() })
  it('same day, same guests, however often it is loaded', () => { const run = () => { const { g } = make(7); toDay(g, 6); g.s.coins = 9999; const out: unknown[] = []; for (let i = 0; i < 9; i++) { g.spawnOrder(); const k = g.s.orders.findIndex(Boolean); out.push({ ...g.s.orders[k] }); g.s.orders[k] = null } return out }; expect(run()).toEqual(run()) })
  it('gift orders take a box or two of the same', () => {
    const { g } = make(); toDay(g, 5); const o = () => order({ kind: 'gift', got: [false, false] })
    g.s.orders[0] = o(); g.s.shelf[0] = { recipe: 'spring_posy', tier: 2 }; expect(g.deliver(0, 0)).toBe(true); expect(g.s.ordersDone).toBe(1)
    g.s.orders[0] = o(); g.s.shelf[0] = posy(); expect(g.deliver(0, 0)).toBe(true); expect(g.s.ordersDone).toBe(1); g.s.shelf[0] = posy(); g.deliver(0, 0); expect(g.s.ordersDone).toBe(2)
  })
  it('any waiting set has one order that can be finished', () => { for (let seed = 0; seed < 60; seed++) { const { g } = make(seed, seed % 12); toDay(g, 1 + (seed % 12)); g.s.plots.forEach((p) => { p.crop = null }); for (let i = 0; i < 3; i++) g.spawnOrder(); expect(g.s.orders.some((o) => o && g.reachable(o))).toBe(true) } })
  it('patience only changes the tip; the combo stops at 1.5 and ends after 20 seconds', () => {
    const { g } = make(); toDay(g, 3); const o = () => order({ customer: 'fox', arrivedAt: g.s.guest }), a = o()
    expect(g.quote(a, posy()).coins).toBe(19); g.tick(31e3); expect(g.quote(a, posy()).coins).toBe(18); g.tick(60e3); expect(g.quote(a, posy())).toMatchObject({ coins: 16, tip: 0 })
    const m: string[] = []; for (let i = 0; i < 7; i++) { m.push(g.combo.mult.toFixed(1)); g.s.orders[0] = o(); g.s.shelf[0] = posy(); g.deliver(0, 0) } expect(m).toEqual(['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.5']); g.tick(20001); expect(g.combo.n).toBe(0)
  })
  it('stories at 5, 15 and 30 pay once', () => { const { g } = make(); toDay(g, 3); const steps: number[] = []; g.on((e) => { if (e.type === 'story') steps.push(e.step) }); for (let i = 0; i < 40; i++) g.love('mochi', 1); expect(steps).toEqual([1, 2, 3]); expect(g.s.decor.owned).toContain('ground_catbed'); expect(g.s.dew).toBe(9) })
  it('guest hearts add up', () => { const { g } = make(3); for (let d = 1; d <= 8; d++) { playDay(g); expect(Object.values(g.s.stats.guests).reduce((a, b) => a + b, 0)).toBe(g.s.stats.hearts); g.closeShop(); g.nextDay() } })
})
describe('Q05 no dead ends', () => {
  it('no coins, empty fields: a loan once, then daisies that can be given but not sold', () => {
    const { g } = make(1, 0); g.s.plots.forEach((p) => { p.crop = null }); g.s.inventory = {}
    expect(g.plant(0, 'daisy')).toBe(true); expect(g.s.coins).toBe(BAL.rescueCoins - 3)
    g.s.coins = 0; g.s.plots[0].crop = null; g.rescue(); expect(g.have('daisy')).toBe(2); g.rescue(); expect(g.have('daisy')).toBe(2)
    expect(g.craft('spring_posy')).toBe(true); g.tick(3000); g.sellShelf(0); expect(g.s.coins).toBe(0)
    g.spawnOrder(); for (let i = 0; i < 5; i++) { g.rescue(); g.craft('spring_posy'); g.tick(3000) } expect(g.deliver(1, g.s.shelf.findIndex(Boolean))).toBe(true); expect(g.s.coins).toBe(16)
  })
  it('full shelf: finished work waits and something can always go', () => { const { g } = make(); g.s.shelf.fill(posy(), 0, 4); g.s.inventory.daisy = 2; g.craft('spring_posy'); g.tick(9e3); expect(g.s.jobs.bench).toHaveLength(1); g.sellShelf(0); g.tick(1); expect(g.s.jobs.bench).toHaveLength(0) })
})
describe('Q03 Q04 Q07 restart, claims, closing', () => {
  it('four rich mornings and four restarts leave nothing behind', () => {
    const { g } = make(5); playDay(g); g.closeShop(); g.nextDay(); g.s.town.petals = 50; g.s.dew = 20; g.openShop(); const start = JSON.stringify(g.s)
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 6; i++) { g.s.shelf[0] = posy(); g.sellShelf(0) }
      g.earn(500); g.buy('plots'); g.town.build('post'); g.town.build('kitchen'); g.town.startDrop(); g.town.dropAt(600); for (let i = 0; i < 90; i++) g.town.stepDrop(1 / 60); g.love('fox', 6); g.s.shelf[0] = posy(); g.town.answer('letter')
      g.settings.music = 0.1 * k; expect(JSON.stringify(g.s)).not.toBe(start); expect(g.restartDay()).toBe(true); expect(JSON.stringify(g.s)).toBe(start)
    }
    expect(g.settings.music).toBeCloseTo(0.3); expect(JSON.stringify(g.save.opening)).not.toContain('"opening"')
  })
  it('the welcome-back basket survives a restart and pays once, even with the clock turned back', () => {
    const { g, c } = make(); g.s.lastIncome = 400; c.t += 4 * 3600e3; const b = g.offlineBasket()!; expect(b).toMatchObject({ dew: 1, coins: 40 })
    const coins = g.s.coins; expect(g.claimBasket(b, false)).toBe(true); expect(g.claimBasket(b, false)).toBe(false); expect(g.s.coins).toBe(coins + 40)
    g.restartDay(); expect([g.s.coins, g.s.dew]).toEqual([coins + 40, 1]); expect(g.offlineBasket()).toBeNull(); c.t -= 9e9; expect(g.offlineBasket()).toBeNull(); g.touch(); c.t += 9e9; expect(g.offlineBasket()).toBeNull()
  })
  it('one star sticker per real day, also after a restart', () => {
    const { g } = make(5, 999); toDay(g, 4); g.snapshot(); g.s.ordersSpawned = 2; g.spawnOrder(); const k = g.s.orders.findIndex(Boolean), o = g.s.orders[k]!; expect(o.wish).toBe(true)
    g.s.shelf[0] = { recipe: g.recipes.find((r) => r.moods.includes(o.mood!))!.id, tier: 1 }; g.deliver(k, 0); expect(g.s.stickers[o.mood!]).toBe(1)
    g.restartDay(); expect(g.s.stickers[o.mood!]).toBe(1); g.s.ordersSpawned = 2; g.spawnOrder(); expect(g.s.orders.some((x) => x?.wish)).toBe(false)
  })
  it('closing pays once; the jar is never lost and doubles for 5 dewdrops', () => {
    const { g } = make(); playDay(g); expect(g.closeShop()).toBe(true); const { coins, dew } = g.s, petals = g.s.town.petals; expect(g.closeShop()).toBe(false); expect([g.s.coins, g.s.dew, g.s.town.petals]).toEqual([coins, dew, petals]); expect(g.restartDay()).toBe(false)
    const jar = g.tipAmount; expect(jar).toBe(Math.floor(g.s.stats.orders * 0.2)); g.s.dew = 5; expect(g.doubleTip()).toBe(true); expect(g.s.coins).toBe(coins + jar * 2); expect(g.takeTip()).toBe(false); g.nextDay(); expect(g.s.coins).toBe(coins + jar * 2); expect(g.nextDay()).toBe(false)
  })
})
describe('text', () => {
  it('picks the language', () => { expect(['zh', 'zh-TW', 'zh-HK', 'zh-Hant-TW', 'zh-CN', 'en-GB', 'ja', '', undefined].map(pickLocale)).toEqual(['zh', 'zh', 'zh', 'zh', 'en', 'en', 'en', 'en', 'en']) })
  it('has every text in both languages', () => { expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort()); for (const k of Object.keys(en) as (keyof typeof en)[]) { expect(zh[k]).toBeTruthy(); expect((zh[k].match(/\{\w+\}/g) ?? []).sort()).toEqual((en[k].match(/\{\w+\}/g) ?? []).sort()) } })
})
