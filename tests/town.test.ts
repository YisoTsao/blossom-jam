import { describe, expect, it } from 'vitest'
import { fits, fullLines, spots } from '../src/core/blocks'
import { BAL, FRIENDS } from '../src/core/data'
import { POT, RADII } from '../src/core/drop'
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import { LOTS, TOWN, festivalGoal } from '../src/core/town'
import { playDay, playSeason, rand } from './bot'
import { playBlocks, playDrop } from './townbot'

const make = (seed = 1) => new Game(newGame(1e12, seed), { now: () => 1e12, today: () => 'd' })
const open = (seed = 1) => { const g = make(seed); g.s.town.open = true; g.s.coins = 1e4; g.s.town.petals = 1e3; return g }
const avg = (l: number[]) => Math.round(l.reduce((a, b) => a + b, 0) / l.length)
const again = (g: Game) => { const p = parseSave(JSON.stringify(g.save), 1e12); if (p.state !== 'ok') throw new Error(p.state); return new Game(p.save, { now: () => 1e12, today: () => 'd' }) }

describe('Q10 jam pot', () => {
  it('starts with two blueberries that melt into the next fruit', () => {
    const g = open(), r = g.town.startDrop(); expect([r.next, r.after]).toEqual([0, 0])
    for (let k = 0; k < 2; k++) { g.town.dropAt(640); for (let i = 0; i < 90; i++) g.town.stepDrop(1 / 60) }
    expect(r.fruits.map((f) => f.tier)).toEqual([1]); expect(r.score).toBe(3)
  })
  it('keeps fruit inside, always ends, pays at most ten petals', () => {
    const score: number[] = [], petals: number[] = []
    for (let seed = 0; seed < 8; seed++) {
      const g = open(seed); playDrop(g, rand(seed + 99)); const r = g.s.town.runs.drop!; expect(r.over).toBe(true); expect(g.s.town.petals).toBe(1000 + r.petals); expect(r.petals).toBeLessThanOrEqual(10); expect(g.s.town.best.drop).toBe(r.score)
      for (const f of r.fruits) { expect(f.x).toBeGreaterThan(POT.x + RADII[f.tier] - 3); expect(f.x).toBeLessThan(POT.x + POT.w - RADII[f.tier] + 3); expect(f.y).toBeLessThan(POT.floor - RADII[f.tier] + 3) }
      score.push(r.score); petals.push(r.petals)
    }
    console.log('jam pot: score', avg(score), 'petals', avg(petals))
  }, 60000)
  it('goes on exactly the same after a reload, and shakes once per round', () => {
    const play = (g: Game, n: number) => { for (let k = 0; k < n; k++) { g.town.dropAt(560 + k * 13); for (let i = 0; i < 40; i++) g.town.stepDrop(1 / 60) } }
    const a = open(4); a.town.startDrop(); play(a, 9); const b = again(a); play(a, 9); play(b, 9); expect(b.s.town).toEqual(a.s.town)
    a.s.dew = 9; expect(a.town.power('drop')).toBe(true); expect(a.town.power('drop')).toBe(false); expect(a.s.dew).toBe(6)
  })
})
describe('Q11 flower beds', () => {
  it('clears rows and columns together, counting the crossing once', () => { const g = open(), r = g.town.startBlocks(); r.grid = r.grid.map((_, i) => (Math.floor(i / 8) === 0 || i % 8 === 0) && i !== 0 ? 1 : 0); r.hand = [{ cells: [[0, 0]], color: 2, star: -1 }, null, { cells: [[0, 0]], color: 1, star: -1 }]; expect(g.town.place(0, 0, 0)).toMatchObject({ lines: 2, points: 131, clean: true }); expect(r.grid.every((c) => !c)).toBe(true) })
  it('never overlaps, ends only when nothing fits, never pays twice after a reload', () => {
    const score: number[] = [], petals: number[] = []
    for (let seed = 0; seed < 20; seed++) {
      let g = open(seed); g.town.startBlocks(); playBlocks(g, 12); const p = g.s.town.petals; g = again(g); expect(g.s.town.petals).toBe(p); playBlocks(g); const r = g.s.town.runs.blocks!; expect(r.over).toBe(true)
      expect(r.hand.every((x) => !x || !spots(r.grid, x).length)).toBe(true); expect(fullLines(r.grid)).toEqual({ rows: [], cols: [] }); expect(g.s.town.petals).toBe(1000 + r.petals); expect(r.petals).toBeLessThanOrEqual(10); score.push(r.score); petals.push(r.petals)
    }
    console.log('flower beds: score', avg(score), 'petals', avg(petals)); expect(fits([], { cells: [[0, 0]], color: 0, star: -1 }, 8, 0)).toBe(false)
  })
  it('drops a damaged round and keeps the rest', () => { const g = open(); g.town.startDrop(); g.town.dropAt(600); g.town.startBlocks(); const o = JSON.parse(JSON.stringify(g.save)); o.run.town.runs.drop.fruits[0].tier = 77; o.run.town.runs.blocks.grid = [1]; const p = parseSave(JSON.stringify(o), 1e12); expect(p.state === 'ok' && p.save.run.town).toMatchObject({ petals: 1000, runs: { drop: null, blocks: null } }) })
})
describe('repairs', () => {
  it('open after three deliveries; the flower box is free', () => { const g = make(); expect(g.s.town.open).toBe(false); playDay(g); expect(g.s.town.open).toBe(true); expect(g.town.next).toBe('post'); expect(g.town.build('post')).toBe(true); expect(g.town.stage).toBe(2) })
  it('need the one before, coins and petals', () => { const g = open(); expect(g.town.build('fountain')).toBe(false); g.town.build('post'); g.s.town.petals = 5; expect(g.town.build('fountain')).toBe(false); g.s.town.petals = 6; g.s.coins = 160; expect(g.town.build('fountain')).toBe(true); expect([g.s.coins, g.s.town.petals]).toEqual([0, 0]) })
  it('first repairs cost 1,990 coins and 67 petals, and make the village thrive', () => { expect(TOWN.lots.reduce((a, l) => a + l.coins, 0)).toBe(1990); expect(TOWN.lots.reduce((a, l) => a + l.petals, 0)).toBe(67); const g = open(); while (g.town.next) expect(g.town.build(g.town.next)).toBe(true); expect(g.town.stage).toBe(4); expect(g.s.town.extra).toBeTruthy() })
})
describe('letters', () => {
  it('one a day, in order, each remembers its answer and pays once', () => {
    const g = open(); g.s.day = 10; expect(g.town.letter).toBeNull(); g.town.build('post')
    for (const f of FRIENDS) { const l = g.town.letter!; expect(l.who).toBe(f.id); const gift = l.accept[0], h = g.s.friendship[f.id] ?? 0; g.s.shelf[0] = { recipe: gift, tier: 1 }; expect(g.town.answer(gift)).toBe(true); expect(g.town.answer(gift)).toBe(false); expect(g.s.friendship[f.id]).toBe(h + 8); expect(g.s.town.letters[f.id].gift).toBe(gift); expect(g.town.letter).toBeNull(); g.s.day++ }
    expect(g.s.town.points).toBeGreaterThanOrEqual(20)
  })
  it('can be made from ingredients at the desk', () => { const g = open(); g.s.day = 6; g.town.build('post'); expect(g.town.answer('letter')).toBe(false); g.s.inventory = { tulip: 1, lavender: 1 }; expect(g.town.answer('letter')).toBe(true); expect([g.have('tulip'), g.have('lavender')]).toEqual([0, 0]) })
})
describe('Q08 Q09 seasons', () => {
  it('a feast needs the evening, the fountain, the petals and a gift; repairs stay', () => {
    const g = open(); g.town.build('post'); g.town.build('fountain'); g.town.gain(130, 'event'); expect(g.town.festivalReady).toBe(true); expect(g.town.celebrate('spring_posy')).toBe(false)
    g.s.phase = 'CLOSING'; expect(g.town.celebrate('spring_posy')).toBe(false); g.s.inventory.daisy = 4; const p = g.s.town.petals; expect(g.town.celebrate('spring_posy')).toBe(true)
    expect(g.s.town).toMatchObject({ season: 0, feast: 0, feasts: [1, 0, 0, 0], points: 0, petals: p }); expect(g.s.town.lots.fountain).toBe(1); expect(g.s.decor.owned).toContain('lights_cherry'); expect(g.town.celebrate('spring_posy')).toBe(false); while (g.s.town.season < 1) { g.s.phase = 'CLOSING'; g.nextDay() } expect(g.s.day).toBe(BAL.seasonDays + 1); expect(g.town.letter).toMatchObject({ id: 'season/1' })
  })
  it('winter turns into a new year; old orders can be finished or swapped', () => {
    const g = open(); g.town.build('post'); g.town.build('fountain'); expect([0, 1, 2, 3, 4, 9].map(festivalGoal)).toEqual([100, 110, 120, 130, 130, 130])
    for (let n = 0; n < 4; n++) { g.town.gain(130, 'event'); g.s.phase = 'CLOSING'; g.s.inventory.daisy = 4; if (n === 3) g.s.orders[0] = { uid: 5, customer: 'fox', kind: 'item', recipe: 'winter_tea' }; expect(g.town.celebrate('spring_posy')).toBe(true); const o = g.s.orders; while (g.s.town.season === n) { g.s.phase = 'CLOSING'; g.nextDay() } g.s.orders = o }
    expect(g.town.year).toBe(2); expect(g.town.seasonIndex).toBe(0); g.s.phase = 'SERVICE'; g.s.inventory = {}; expect(g.canSwap(0)).toBe(true); expect(g.swapOrder(0)).toBe(true); expect(g.reachable(g.s.orders[0]!)).toBe(true)
    g.s.orders[0] = { uid: 6, customer: 'fox', kind: 'item', recipe: 'winter_tea' }; g.s.shelf[0] = { recipe: 'winter_tea', tier: 1 }; expect(g.deliver(0, 0)).toBe(true)
  })
  it('spring ends without mini games, with and without the daily task', () => {
    for (let seed = 0; seed < 10; seed++) for (const daily of [true, false]) { const g = make(seed), r = playSeason(g, 'shop', 1, 20, daily); expect(g.s.town.total.festivals).toBe(1); expect(r.petals.drop ?? 0).toBe(0); expect(r.firstFestival).toBeGreaterThanOrEqual(5); expect(r.firstFestival).toBeLessThanOrEqual(9) }
  })
  it('daily events happen once', () => {
    const g = open(); g.s.town.season = 2; g.s.plots[0] = { crop: 'apple', plantedAt: -1e6, growMs: 1, last: 'apple' }; g.s.plots[1] = { ...g.s.plots[0] }; g.harvest(0, 1); g.harvest(1, 2); expect(g.have('apple')).toBe(3)
    const h = open(); h.s.day = BAL.marketDay; h.s.town.season = 3; const p = h.s.town.petals; for (let i = 0; i < 3; i++) { h.s.orders[0] = { uid: 50 + i, customer: 'fox', kind: 'item', recipe: 'winter_tea' }; h.s.shelf[0] = { recipe: 'winter_tea', tier: 1 }; h.deliver(0, 0) } expect(h.s.town.petals).toBe(p + 3 + 2); expect(h.s.decor.owned).toContain('ground_basket')
  })
})
it('lots', () => { expect(LOTS).toEqual(Object.keys(newGame(0).run.town.lots)) })
