import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BAL, RECIPES } from '../src/core/data'
import { Game } from '../src/core/game'
import { dewIn, dewOut, newGame, parseSave } from '../src/core/save'
import { LOTS } from '../src/core/town'
import { playDay } from './bot'

const NOW = 1e12, SEASONAL = RECIPES.filter((r) => r.season !== undefined).map((r) => r.id)
const make = (day = 6, seed = 3) => { const g = new Game(newGame(NOW, seed), { now: () => NOW, today: () => 'd' }); g.s.day = day; g.s.tutorial = 9; g.s.coins = g.s.stats.from = 3000; g.s.dew = g.s.stats.dewFrom = 40; g.s.town.open = true; g.s.town.petals = g.s.stats.petalFrom = 200; return g }
const again = (g: Game) => { const p = parseSave(JSON.stringify(g.save), NOW); if (p.state !== 'ok') throw new Error(p.state); return new Game(p.save, { now: () => NOW, today: () => 'd' }) }
/** What closing time lists for each kind of money must be exactly what the purse shows. */
const books = (g: Game, sown = true) => { const s = g.s, t = s.stats; expect(t.from + Object.values(t.coins).reduce((a, b) => a + b, 0), 'coins').toBe(s.coins); expect(t.dewFrom + dewIn(t) - dewOut(t), 'dew').toBe(s.dew); expect(Object.values(t.petal).reduce((a, b) => a + b, 0)).toBe(t.petals); expect(t.petalFrom + t.petals - t.petalOut, 'petals').toBe(s.town.petals); if (sown) expect(Object.values(t.sown).reduce((a, x) => a + x.coins, 0) + (t.coins.seeds ?? 0), 'seeds').toBe(0) }
const nights = (g: Game, n: number) => { for (let i = 0; i < n; i++) { g.s.phase = 'CLOSING'; g.nextDay() } }

describe('A-2 freshness', () => {
  it('a late gift only loses tip, step by step, and stays on the shelf', () => {
    const g = make(), s = g.s; s.guest = 1e6; const at = (sec: number) => ({ recipe: 'celebrate', tier: 1 as const, at: s.guest - sec * 1000 }), o = { uid: 1, customer: 'fox', kind: 'item' as const, recipe: 'celebrate', arrivedAt: s.guest }
    const q = [1, 140, 5000].map((x) => g.quote(o, at(x))); expect(q[0].base).toBe(q[2].base); expect(q[0].tip).toBeGreaterThan(q[1].tip); expect(q[1].tip).toBeGreaterThanOrEqual(q[2].tip)
    s.shelf[0] = at(80); s.phase = 'SERVICE'; for (let i = 0; i < 400; i++) g.tick(1000); expect(s.shelf[0]).toMatchObject({ recipe: 'celebrate' })
  })
  it('closing splits the tips into fresh and late, and both can be checked by hand', () => { const g = make(); g.s.stats.jar = 480; g.s.stats.jarFresh = 300; expect(g.tipParts).toEqual({ fresh: 60, late: 36 }); g.s.phase = 'CLOSING'; const c = g.s.coins; g.takeTip(); expect(g.s.coins - c).toBe(96) })
})
it('A-3 making something takes the same time on every day', () => { const g = make(1), first = RECIPES.map((r) => g.craftMs(r)); for (let d = 2; d <= 30; d++) { g.s.day = d; expect(RECIPES.map((r) => g.craftMs(r))).toEqual(first) } expect(first).toEqual(RECIPES.map((r) => r.craftSec * 1000)) })
describe('A-4 the books', () => {
  it('coins, petals and dewdrops all add up two days in a row, whatever is bought', () => {
    for (let seed = 1; seed < 12; seed++) {
      const g = make(6, seed)
      for (let d = 0; d < 2; d++) {
        if (g.s.phase === 'MORNING') { g.pickMarket(g.s.market!.options[0]); g.openShop() } g.harvestAll(); for (let i = 0; i < 4; i++) if (!g.s.plots[i].crop) g.plant(i, 'daisy')
        expect(g.ripen(0) || g.ripen(1)).toBe(true); expect(g.useSprinkler()).toBe(true); playDay(g, 2500); g.closeShop(); expect(g.doubleTip()).toBe(true); g.town.build(g.town.next!); books(g)
        expect(g.s.stats.dewOut).toEqual({ water: 2, sprinkler: 5, tip: 5 }); expect(g.s.stats.petalOut).toBeGreaterThan(0); g.nextDay(); books(g)
      }
    }
  })
  it('a restarted day starts its books again', () => { const g = make(); g.s.phase = 'MORNING'; g.openShop(); g.plant(0, 'daisy'); g.ripen(0); g.restartDay(); books(g); expect(dewOut(g.s.stats)).toBe(0); expect(g.s.stats.sown).toEqual({}) })
})
describe('B-1 the calendar', () => {
  it('a season is ten days, counted from the first', () => {
    const g = make(1), seen: string[] = []; g.town.on((e) => { if (e.type === 'season') seen.push(`${g.s.day}:${e.season}`) })
    expect([g.town.seasonDay, g.town.seasonLeft]).toEqual([1, 10]); nights(g, 9); expect([g.town.seasonDay, g.town.seasonLeft, g.town.seasonIndex]).toEqual([10, 1, 0]); nights(g, 1); expect([g.s.day, g.town.seasonDay, g.town.seasonIndex]).toEqual([11, 1, 1]); nights(g, 30); expect(seen).toEqual(['11:1', '21:2', '31:3', '41:4']); expect(g.town.year).toBe(2)
  })
  it('seasonal seeds go, but crops, gifts, petals and recipes in hand stay', () => {
    const g = make(10); g.s.inventory.cherry = 7; g.s.inventory.daisy = 7; g.s.shelf[0] = { recipe: 'cherry_letter', tier: 1 }; g.s.town.points = 64; expect(g.seedOpen('cherry')).toBe(true); g.s.town.seasonFrom = 1; nights(g, 1)
    expect(g.town.seasonIndex).toBe(1); expect(g.seedOpen('cherry')).toBe(false); expect(g.seedOpen('watermelon')).toBe(true); expect([g.have('cherry'), g.s.shelf[0]?.recipe, g.s.town.points, g.s.town.petals]).toEqual([7, 'cherry_letter', 64, 200])
    g.s.phase = 'MORNING'; g.openShop(); expect(g.craft('cherry_letter')).toBe(true); for (const id of SEASONAL) expect(g.forecast().every((o) => o.recipe !== id || RECIPES.find((r) => r.id === id)!.season === 1)).toBe(true)
  })
  it('the feast comes once a season, and later petals wait for the next', () => {
    const g = make(5); g.town.build('post'); g.town.build('fountain'); g.s.town.points = 100; g.s.phase = 'CLOSING'; g.s.inventory.daisy = 9; expect(g.town.celebrate('spring_posy')).toBe(true); expect([g.town.seasonIndex, g.town.feasted, g.town.goal]).toEqual([0, true, 110])
    g.town.gain(115, 'event'); expect(g.town.festivalReady).toBe(false); g.nextDay(); nights(g, 5); expect(g.town.seasonIndex).toBe(1); expect(g.town.festivalReady).toBe(true)
  })
})
it('B-2 the plan is done with seven houses and one feast, in either order', () => {
  for (const feast of [true, false]) { const g = make(6); g.s.coins = 9000; g.s.town.petals = 500; const party = () => { g.s.phase = 'CLOSING'; g.s.town.points = 100; g.s.inventory.daisy = 9; expect(g.town.celebrate('spring_posy')).toBe(true) }, all = () => { while (g.town.next) g.town.build(g.town.next) }; g.town.build('post'); g.town.build('fountain'); expect(g.town.gap).toMatchObject({ houses: 5, feast: 100 }); if (feast) { party(); expect(g.town.finished).toBe(false); all() } else { all(); expect(g.town.finished).toBe(false); party() } expect(g.town.finished).toBe(true); expect(again(g).town.finished).toBe(true); expect(g.town.gap).toMatchObject({ houses: 0, coins: 0, feast: 0 }) }
})
it('B-3 what is promised for tomorrow is there in the morning', () => {
  const g = make(1); for (let d = 1; d < 32; d++) {
    const p = g.tomorrow(), before = g.crops.map((c) => c.id); nights(g, 1)
    for (const c of p.crops) { expect(before).not.toContain(c.id); expect(g.crops.map((x) => x.id)).toContain(c.id) } for (const r of p.recipes) expect(g.recipes.map((x) => x.id)).toContain(r.id)
    expect(g.crops.filter((c) => c.season === undefined && !before.includes(c.id)).map((c) => c.id)).toEqual(p.crops.map((c) => c.id)); if (p.season !== null) expect(g.town.seasonIndex).toBe(p.season); else expect(g.town.seasonDay).not.toBe(1); if (p.featured) expect(g.featured).toBe(p.featured)
  }
})
it('C-1 the seed parcel: one price, two free rare seeds a day for ten days', () => {
  const g = make(6); g.s.phase = 'SERVICE'; const c = g.s.coins; expect(g.buyPack()).toBe(true); expect(c - g.s.coins).toBe(BAL.packPrice); expect(g.buyPack()).toBe(false); g.s.plots.forEach((p) => { p.crop = null }); const all = g.rareLeft; let free = 0
  for (let i = 0; i < all; i++) { const a = g.s.coins; expect(g.plant(i, 'rare')).toBe(true); if (a === g.s.coins) free++ } expect(free).toBe(BAL.packPerDay); expect(all).toBe(BAL.packPerDay + BAL.rarePerDay); expect(again(g).packDaysLeft).toBe(10); expect(again(g).rareFree).toBe(0)
  nights(g, 1); expect([g.packDaysLeft, g.rareFree]).toEqual([9, 2]); nights(g, 9); expect([g.packDaysLeft, g.rareFree, g.packOpen]).toEqual([0, 0, true])
})
describe('saves from version 6', () => {
  for (const name of ['v6-day5-service', 'v6-day9-closing', 'v6-day9-summer']) it(name, () => {
    const text = readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'), old = JSON.parse(text), p = parseSave(text, NOW + 5); if (p.state !== 'ok') throw new Error(p.state); const r = p.save.run
    expect(p.from).toBe(6); for (const k of ['coins', 'dew', 'hearts', 'day', 'phase', 'plots', 'jobs', 'orders', 'shelf', 'friendship', 'decor', 'codex', 'stickers', 'paid', 'market', 'helper'] as const) expect(r[k], k).toEqual(old.run[k]); expect(r.inventory).toEqual(Object.fromEntries(Object.entries(old.run.inventory).filter(([, n]) => n)))
    for (const k of ['season', 'points', 'petals', 'lots', 'letters', 'tasks', 'total', 'best'] as const) expect(r.town[k], k).toEqual(old.run.town[k])
    const g = new Game(p.save, { now: () => NOW, today: () => 'd' }); books(g, false); expect(g.town.seasonLeft).toBeGreaterThanOrEqual(3); expect(g.town.seasonDay).toBeGreaterThanOrEqual(1); expect(parseSave(JSON.stringify(p.save), NOW)).toMatchObject({ state: 'ok', save: p.save })
    if (r.phase === 'CLOSING') g.nextDay(); for (let i = 0; i < 12; i++) { playDay(g); g.closeShop(); g.takeTip(); books(g); g.nextDay() } expect(LOTS.every((l) => g.s.town.lots[l] === old.run.town.lots[l])).toBe(true)
  })
  it('a player who already saw the ending does not see it again', () => { const old = JSON.parse(readFileSync(new URL('./fixtures/v6-day9-closing.json', import.meta.url), 'utf8')); old.run.paid.push('ending'); const p = parseSave(JSON.stringify(old), NOW); expect(p.state === 'ok' && p.save.seen).toContain('ending') })
})
