import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import { BAL, CROPS, DECOR, RECIPES, crop, orderPrice, ordersForDay, recipe } from '../src/core/data'

const rand = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
function make(seed = 1) { const c = { t: 1e12 }; const g = new Game(newGame(c.t), { now: () => c.t, random: rand(seed), today: () => 'd' + Math.floor(c.t / 864e5) }); return { g, c } }
function toDay(g: Game, day: number) { g.s.day = day; g.s.phase = 'SERVICE' }

describe('data follows the design rules', () => {
  it('prices', () => {
    for (const r of RECIPES) {
      const cost = Object.entries(r.inputs).reduce((a, [k, n]) => a + crop(k).sell * n, 0)
      expect(r.basePrice).toBe(Math.round(cost * (Object.keys(r.inputs).length > 1 ? 2 : 1.6)))
    }
    expect(RECIPES.map((r) => orderPrice(r.id, 1))).toEqual([20, 32, 60, 72, 62, 130, 120, 125])
  })
  it('sinks add up to 8,650 coins', () => {
    expect(DECOR.reduce((a, d) => a + d.price, 0) + 300 + 1200 + 600 + 900).toBe(8650)
    expect(DECOR.filter((d) => d.price > 0)).toHaveLength(12)
  })
})
describe('garden', () => {
  it('starts with six ripe daisies and gives one dew for a five combo', () => {
    const { g } = make()
    for (let i = 0; i < 6; i++) expect(g.harvest(i, i + 1)).toBe(true)
    expect(g.s.inventory.daisy).toBe(6); expect(g.s.dew).toBe(1)
  })
  it('caps dew at four a day', () => { const { g, c } = make(); for (let k = 0; k < 7; k++) { for (let i = 0; i < 6; i++) g.harvest(i, i + 1); g.replantAll(); c.t += 20000 } expect(g.s.dew).toBe(4) })
  it('grows by timestamps through three stages', () => { const { g, c } = make(); g.harvest(0, 1); g.plant(0, 'strawberry'); expect(g.stage(0)).toBe('sprout'); c.t += 12000; expect(g.stage(0)).toBe('bud'); c.t += 13000; expect(g.stage(0)).toBe('ripe') })
  it('rejects locked plots and crops', () => { const { g } = make(); expect(g.plant(6, 'daisy')).toBe(false); g.harvest(0, 1); expect(g.plant(0, 'peony')).toBe(false) })
})
describe('crafting and shelf', () => {
  it('uses ingredients, waits, then fills the shelf', () => {
    const { g, c } = make(); g.s.inventory.daisy = 5
    expect(g.craft('spring_posy')).toBe(true); expect(g.s.inventory.daisy).toBe(3); expect(g.craft('spring_posy')).toBe(false)
    c.t += 3000; expect(g.craft('spring_posy')).toBe(true); expect(g.s.shelf[0]).toEqual({ recipe: 'spring_posy', tier: 1 })
  })
  it('keeps the finished product when the shelf is full', () => { const { g, c } = make(); g.s.shelf.fill({ recipe: 'spring_posy', tier: 1 }); g.s.inventory.daisy = 2; g.craft('spring_posy'); c.t += 9e3; expect(g.collect('bench', 0)).toBe(false); expect(g.s.jobs.bench[0]).not.toBeNull(); g.sellShelf(3); expect(g.collect('bench', 0)).toBe(true) })
  it('merges only equal tier one goods, from day five', () => { const { g } = make(); g.s.shelf[0] = g.s.shelf[1] = { recipe: 'spring_posy', tier: 1 }; expect(g.merge(0, 1)).toBe(false); toDay(g, 5); expect(g.merge(0, 1)).toBe(true); expect(g.s.shelf[1]!.tier).toBe(2); g.s.shelf[0] = { recipe: 'spring_posy', tier: 2 }; expect(g.merge(0, 1)).toBe(false) })
})
describe('orders', () => {
  it('pays by mood match', () => {
    const { g } = make(); toDay(g, 3)
    const o = { uid: 1, customer: 'poppy', kind: 'mood' as const, mood: 'cheer' as const, tier: 1 as const, line: 0 }
    g.s.orders[0] = { ...o }; g.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; g.deliver(0, 0); expect([g.s.coins, g.s.hearts]).toEqual([20, 2])
    g.s.orders[0] = { ...o }; g.s.shelf[0] = { recipe: 'strawberry_jam', tier: 1 }; g.deliver(0, 0); expect([g.s.coins, g.s.hearts]).toEqual([46, 3])
  })
  it('refuses the wrong named product without losing it', () => { const { g } = make(); g.spawnOrder(); g.s.shelf[0] = { recipe: 'strawberry_jam', tier: 1 }; expect(g.deliver(1, 0)).toBe(false); expect(g.s.shelf[0]).not.toBeNull() })
  it('tells stories at 5, 15, 30 and gives the keepsake', () => {
    const { g } = make(); toDay(g, 3); const steps: number[] = []; g.on((e) => { if (e.type === 'story') steps.push(e.step) })
    for (let i = 0; i < 30; i++) { g.s.orders[0] = { uid: i, customer: 'mochi', kind: 'item', recipe: 'spring_posy', tier: 1 }; g.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; g.deliver(0, 0) }
    expect(steps).toEqual([1, 2, 3]); expect(g.s.decor.owned).toContain('ground_catbed')
  })
  it('only asks for moods that can be answered', () => { for (let seed = 0; seed < 40; seed++) { const { g } = make(seed); toDay(g, 3 + (seed % 9)); for (let i = 0; i < 3; i++) { g.spawnOrder(); const o = g.s.orders[i]!; expect(o.kind === 'item' ? recipe(o.recipe!).unlockDay <= g.s.day : g.recipes.some((r) => r.moods.includes(o.mood!))).toBe(true) } expect(new Set(g.s.orders.map((o) => o!.customer)).size).toBe(3) } })
  it('gives one sticker per real day', () => { const { g, c } = make(5); toDay(g, 4); const wishes = () => { g.s.ordersSpawned = 0; g.s.orders = [null, null, null]; for (let i = 0; i < 3; i++) g.spawnOrder(); return g.s.orders.find((o) => o?.wish) }; const w = wishes()!; expect(w).toBeTruthy(); const sl = g.s.orders.indexOf(w); g.s.shelf[0] = { recipe: g.recipes.find((r) => r.moods.includes(w.mood!))!.id, tier: 1 }; g.deliver(sl, 0); expect(g.s.stickers[w.mood!]).toBe(1); expect(wishes()).toBeFalsy(); c.t += 864e5; expect(wishes()).toBeTruthy() })
})
describe('saving', () => {
  it('round-trips', () => { const { g } = make(); g.harvest(0, 1); expect(parseSave(JSON.stringify(g.s), 1e12)).toEqual(g.s) })
  it('refuses broken or newer saves', () => { expect(parseSave('{oops', 1)).toBeNull(); expect(parseSave('{"version":99,"plots":[]}', 1)).toBeNull() })
  it('basket after four hours, nothing when the clock runs backwards', () => { const { g, c } = make(); g.s.lastIncome = 400; c.t += 4 * 3600e3; expect(g.offlineBasket()).toEqual({ dew: 1, coins: 40 }); c.t -= 9e9; expect(g.offlineBasket()).toBeNull() })
})
/** A simple steady player: harvest, replant what open orders need, craft, deliver. */
export function playDay(g: Game, c: { t: number }, step = 1500) {
  let ticks = 0
  while (!g.dayFinished) {
    if (++ticks > 4000) throw new Error('stuck on day ' + g.s.day + JSON.stringify(g.s.orders) + JSON.stringify(g.s.shelf))
    c.t += step; g.spawnOrder()
    const orders = g.s.orders.map((o, i) => ({ o, i })).filter((x) => x.o)
    const want = orders.map(({ o }) => ({ r: o!.kind === 'item' ? o!.recipe! : g.recipes.find((r) => r.moods.includes(o!.mood!))!.id, tier: o!.tier }))
    let did = false
    for (const { o, i } of orders) { const k = g.s.shelf.findIndex((p) => p && (o!.kind === 'item' ? p.recipe === o!.recipe && p.tier === o!.tier : recipe(p.recipe).moods.includes(o!.mood!))); if (k >= 0) { did = g.deliver(i, k); break } }
    if (did) continue
    for (const w of want) if (w.tier === 2) { const a = g.s.shelf.findIndex((p) => p?.recipe === w.r && p.tier === 1), b = g.s.shelf.findIndex((p, i) => i > a && p?.recipe === w.r && p.tier === 1); if (a >= 0 && b >= 0) { did = g.merge(a, b); break } }
    if (did) continue
    for (const st of ['bench', 'pot'] as const) for (const k of [0, 1]) if (!did && g.jobProgress(st, k) >= 1) did = g.collect(st, k)
    if (did) continue
    const queue = want.flatMap((w) => Array(w.tier === 2 ? 2 : 1).fill(w.r) as string[])
    for (const p of [...g.s.shelf, ...g.s.jobs.bench, ...g.s.jobs.pot]) if (p) { const k = queue.indexOf(p.recipe); if (k >= 0) queue.splice(k, 1) }
    for (const q of queue) if (g.canCraft(recipe(q)) && g.craft(q)) { did = true; break }
    if (did) continue
    const ripe = g.s.plots.map((_, i) => i).filter((i) => g.stage(i) === 'ripe')
    if (ripe.length) { ripe.forEach((i, k) => g.harvest(i, k + 1)); continue }
    const need: Record<string, number> = {}
    for (const q of queue) for (const [k, n] of Object.entries(recipe(q).inputs)) need[k] = (need[k] ?? 0) + n
    for (const [k, n] of Object.entries(g.s.inventory)) if (need[k]) need[k] -= n
    for (const p of g.s.plots) if (p.crop && need[p.crop]) need[p.crop]--
    for (let i = 0; i < g.s.plotCount; i++) if (!g.s.plots[i].crop) { const k = Object.keys(need).find((x) => need[x] > 0) ?? g.crops[(i + ticks) % g.crops.length].id; if (need[k]) need[k]--; g.plant(i, k) }
  }
  return ticks * step / 1000
}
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
    expect(avg).toBeGreaterThan(6500); expect(avg).toBeLessThan(13000)
    expect(ordersForDay(14)).toBe(15); expect(BAL.shelfSlots).toBe(8); expect(CROPS).toHaveLength(6)
  })
})
