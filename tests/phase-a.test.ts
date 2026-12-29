import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FRIENDS, crop } from '../src/core/data'
import { Game } from '../src/core/game'
import { SAVE_VERSION, newGame, parseSave, purseChange } from '../src/core/save'
import type { GameEvent, Order } from '../src/core/types'
import type { Read, Storage } from '../src/platform'
import { KEY, Store } from '../src/store'
import { playDay } from './bot'

const make = (seed = 1, coins = 300) => { const g = new Game(newGame(1e12, seed), { now: () => 1e12, today: () => 'd' }), s = g.s; s.day = 4; s.ordersDone = 1; g.flow(coins - s.coins, 'sale'); for (const p of s.plots) { p.crop = null; p.last = null } const seen: GameEvent[] = []; g.on((e) => seen.push(e)); return { g, s, seen } }
const order = (uid: number, o: Partial<Order>): Order => ({ uid, customer: 'mochi', kind: 'item', recipe: 'spring_posy', arrivedAt: 0, ...o })
const adds = (g: Game) => g.s.stats.from + purseChange(g.s.stats)

describe('A-1 water only helps what is growing', () => {
  it('an empty or fully ripe field keeps every dewdrop', () => {
    const { g, s, seen } = make(); s.dew = 10
    for (const phase of ['MORNING', 'SERVICE'] as const) { s.phase = phase; expect(g.useSprinkler()).toBe(false); expect(seen.at(-1)).toEqual({ type: 'blocked', reason: 'growing', crop: undefined }) }
    g.plant(0, 'daisy'); g.tick(5000); expect(g.growing).toEqual([]); expect(g.useSprinkler()).toBe(false); expect(g.ripen(0)).toBe(false); expect(g.ripen(1)).toBe(false); expect(s.dew).toBe(10)
  })
  it('halves what is left on growing plots, and later seeds too', () => {
    const { g, s } = make(); s.dew = 10; g.plant(0, 'peony'); g.plant(1, 'daisy'); g.tick(4000); expect(g.growing).toEqual([0, 1])
    expect(g.useSprinkler()).toBe(true); expect(s.dew).toBe(5); expect(g.growLeft(0)).toBe(5); expect(g.growLeft(1)).toBe(0.5); g.plant(2, 'peony'); expect(g.growLeft(2)).toBe(7); expect(g.useSprinkler()).toBe(false); expect(s.dew).toBe(5)
  })
})
describe('A-2 replant does what it says', () => {
  it('fills all eight plots and costs what the plan costs', () => {
    const { g, s } = make(); s.plotCount = 8; for (let i = 0; i < 6; i++) s.plots[i].last = 'strawberry'; s.orders = [order(1, { recipe: 'celebrate' }), null, null]
    const p = g.replantPlan(); expect(p.items.map((x) => x.crop)).toEqual([...Array(6).fill('strawberry'), 'peony', 'peony']); expect(p.cost).toBe(6 * crop('strawberry').seed + 2 * crop('peony').seed)
    const before = s.coins; expect(g.replantAll()).toEqual({ planted: 8, missed: 0, cost: p.cost }); expect(before - s.coins).toBe(p.cost); expect(s.plots.slice(0, 8).every((x) => x.crop)).toBe(true)
  })
  it('new ground takes the last seed planted by hand when nobody lacks anything', () => { const { g, s } = make(); s.plotCount = 8; g.plant(0, 'tulip'); expect(g.replantPlan().items.map((x) => x.crop)).toEqual(Array(7).fill('tulip')); g.replantAll(); expect(s.lastSeed).toBe('tulip') })
  it('short of coins: plants exactly the plots marked in the plan', () => {
    for (let coins = 0; coins <= 60; coins++) { const { g, s } = make(1, coins); s.plotCount = 8; ['daisy', 'peony', 'strawberry', 'tulip'].forEach((c, i) => { s.plots[i].last = c }); s.shelf[0] = { recipe: 'spring_posy', tier: 1 }
      const p = g.replantPlan(), r = g.replantAll(); expect(r).toEqual({ planted: p.planted, missed: p.missed, cost: p.cost }); expect(s.coins).toBe(coins - p.cost); expect(s.coins).toBeGreaterThanOrEqual(0); expect(s.plots.flatMap((x, i) => (x.crop ? [i] : []))).toEqual(p.items.filter((x) => x.ok).map((x) => x.plot)) }
  })
})
describe('A-4 the evening list adds up', () => {
  it('for every seed, on every day, whatever was bought', () => {
    for (let seed = 1; seed <= 12; seed++) { const g = new Game(newGame(1e12, seed * 7919), { now: () => 1e12, today: () => 'd' }); g.s.dew = 40
      for (let d = 1; d <= 9; d++) {
        const start = g.s.coins; expect(g.s.stats.from).toBe(start); playDay(g); expect(adds(g)).toBe(g.s.coins); g.closeShop(); if (d % 2) g.takeTip(); else g.doubleTip()
        g.buy('plots'); g.chooseDecor('mat_blossom'); g.town.build('post'); g.town.build('fountain'); const l = g.town.letter; if (l) g.town.answer(l.accept[0]); if (g.s.shelf[0]) g.sellShelf(0)
        const st = g.s.stats; expect(purseChange(st)).toBe(g.s.coins - start); expect(purseChange(st, ['base', 'town', 'market', 'pal', 'patience', 'combo'])).toBe(st.orders); expect(purseChange(st, ['tip'])).toBe(Math.floor(st.orders * 0.2) * (st.tipDoubled ? 2 : 1))
        expect(FRIENDS.reduce((a, x) => a + (st.guests[x.id] ?? 0), 0)).toBe(st.hearts); expect(Object.values(st.petal).reduce((a, b) => a + b, 0)).toBe(st.petals); g.nextDay()
      } }
  })
  it('splits patience and combo', () => { const { g, s } = make(); s.shelf[0] = s.shelf[1] = { recipe: 'celebrate', tier: 1 }; s.orders = [order(1, { recipe: 'celebrate' }), order(2, { recipe: 'celebrate' }), null]; g.deliver(0, 0); g.deliver(1, 1); expect(s.stats.coins).toMatchObject({ base: 84, patience: 16, combo: 5 }) })
  it('restart takes the list back too, and the basket stays on it', () => { const { g, s } = make(); s.phase = 'MORNING'; g.openShop(); g.plant(0, 'daisy'); g.claimBasket({ id: 'x', dew: 1, coins: 30 }, false); g.restartDay(); expect(g.s.stats.coins.basket).toBe(30); expect(g.s.stats.coins.seeds).toBeUndefined(); expect(g.s.stats.dew.away).toBe(1); expect(adds(g)).toBe(g.s.coins) })
})
describe('A-5 who gets the gift', () => {
  const three = () => { const x = make(); x.s.guest = 40000; x.s.orders = [order(1, { kind: 'mood', mood: 'cheer', line: 0, recipe: undefined, arrivedAt: 0 }), order(2, { customer: 'duck', arrivedAt: 39000 }), order(3, { customer: 'poppy', arrivedAt: 10000 })]; x.s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; return x }
  it('the least patient guest first, never a mood order', () => { const { g } = three(); expect(g.nextGuest()).toBe(2) })
  it('or the one the player picked, while they can be served', () => { const { g, s } = three(); expect(g.nextGuest(2)).toBe(1); s.orders[1]!.recipe = 'celebrate'; expect(g.nextGuest(2)).toBe(2); s.shelf[0] = null; expect(g.nextGuest(2)).toBe(-1) })
})
describe('saves from version 4 and 5', () => {
  for (const name of ['v4-day3-closing', 'v4-day4-service', 'v5-day5-service', 'v5-day7-morning', 'v5-day8-closing']) it(name, () => {
    const text = readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'), old = JSON.parse(text), p = parseSave(text, 2e12); if (p.state !== 'ok') throw new Error(p.state); const r = p.save.run
    expect(p.from).toBe(old.version); expect(p.save.version).toBe(SAVE_VERSION); expect(p.save.settings).toEqual({ ...old.settings, tips: true }); expect(p.save.legacy).toEqual(old.legacy); expect(r.tutorial).toBe(9)
    for (const k of ['coins', 'hearts', 'dew', 'day', 'phase', 'plotCount', 'shelfOpen', 'work', 'plots', 'jobs', 'orders', 'friendship', 'decor', 'codex', 'stickers', 'paid'] as const) expect(r[k], k).toEqual(old.run[k])
    expect(r.inventory).toEqual(Object.fromEntries(Object.entries(old.run.inventory).filter(([, n]) => n)))
    const q = old.run.town.daily, late = q && !q.done && q.have >= q.goal && old.run.phase !== 'CLOSING' ? q.petals : 0; expect(r.shelf.map((x) => x && { recipe: x.recipe, tier: x.tier })).toEqual(old.run.shelf.map((x: { recipe: string; tier: number } | null) => x && { recipe: x.recipe, tier: x.tier }))
    for (const k of ['open', 'season', 'lots', 'letters', 'letterDay', 'extra', 'best', 'total', 'runs'] as const) expect(r.town[k], k).toEqual(old.run.town[k]); expect([r.town.petals, r.town.points]).toEqual([old.run.town.petals + late, old.run.town.points + late])
    const g = new Game(p.save, { now: () => 2e12, today: () => 'd' }); expect(adds(g)).toBe(old.run.coins); expect(g.s.stats.from).toBeGreaterThanOrEqual(0); expect(parseSave(JSON.stringify(p.save), 2e12)).toMatchObject({ state: 'ok', from: SAVE_VERSION, save: p.save })
    if (r.phase === 'CLOSING') g.nextDay(); for (let i = 0; i < 3; i++) { playDay(g); g.closeShop(); expect(adds(g)).toBe(g.s.coins); g.nextDay() }
    const data = new Map([[KEY, text]]), disk: Storage = { read: (k): Read => ({ ok: true, value: data.get(k) ?? null }), write: (k, v) => { data.set(k, v); return true } }; const st = new Store(disk, () => 2e12), l = st.load(); expect(st.save(l.save!)).toBe(true); expect(data.get(KEY + '-from' + old.version)).toBe(text)
  })
})
