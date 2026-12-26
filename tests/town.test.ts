import { describe, expect, it } from 'vitest'
import { fits, fullLines, spots } from '../src/core/blocks'
import { POT, RADII } from '../src/core/drop'
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import { LOTS, TOWN } from '../src/core/town'
import { playDay, rand } from './bot'
import { playBlocks, playDrop } from './townbot'

const make = (seed = 1) => { const c = { t: 1e12 }, g = new Game(newGame(c.t), { now: () => c.t, random: rand(seed), today: () => 'd' }); return { g, c } }
const avg = (l: number[]) => Math.round(l.reduce((a, b) => a + b, 0) / l.length)

describe('jam pot', () => {
  it('melts two equal fruit into the next one and scores it', () => {
    const { g } = make(), r = g.town.startDrop(); r.next = 0; r.after = 0
    g.town.dropAt(640); for (let i = 0; i < 90; i++) g.town.stepDrop(1 / 60)
    g.town.dropAt(640); for (let i = 0; i < 90; i++) g.town.stepDrop(1 / 60)
    expect(r.fruits.map((f) => f.tier)).toEqual([1]); expect(r.score).toBe(3)
  })
  it('keeps fruit inside the pot, always ends, and pays petals on the way', () => {
    const score: number[] = [], petals: number[] = [], tier: number[] = [], drops: number[] = []
    for (let seed = 0; seed < 12; seed++) {
      const { g } = make(seed), n = playDrop(g, rand(seed + 99)), r = g.s.town.runs.drop!
      expect(r.over).toBe(true); expect(g.s.town.petals).toBe(r.petals); expect(g.s.town.best.drop).toBe(r.score)
      for (const f of r.fruits) { expect(f.x).toBeGreaterThan(POT.x + RADII[f.tier] - 3); expect(f.x).toBeLessThan(POT.x + POT.w - RADII[f.tier] + 3); expect(f.y).toBeLessThan(POT.floor - RADII[f.tier] + 3) }
      score.push(r.score); petals.push(r.petals); tier.push(r.bestTier); drops.push(n)
    }
    console.log('jam pot: score', avg(score), 'petals', avg(petals), 'best tier', Math.max(...tier), avg(tier), 'drops', avg(drops))
  }, 60000)
})
describe('flower beds', () => {
  it('clears rows and columns together', () => {
    const { g } = make(), r = g.town.startBlocks(); r.grid = r.grid.map((_, i) => (Math.floor(i / 8) === 0 || i % 8 === 0) && i !== 0 ? 1 : 0)
    r.hand = [{ cells: [[0, 0]], color: 2, star: -1 }, null, { cells: [[0, 0]], color: 1, star: -1 }]
    expect(g.town.place(0, 0, 0)).toMatchObject({ lines: 2, points: 131, clean: true }); expect(r.grid.every((c) => !c)).toBe(true); expect(r.hand[2]).not.toBeNull()
  })
  it('never overlaps, never leaves a full line, and ends only when nothing fits', () => {
    const score: number[] = [], petals: number[] = [], moves: number[] = []
    for (let seed = 0; seed < 25; seed++) {
      const { g } = make(seed), n = playBlocks(g), r = g.s.town.runs.blocks!; expect(r.over).toBe(true)
      expect(r.hand.every((p) => !p || !spots(r.grid, p).length)).toBe(true); expect(fullLines(r.grid)).toEqual({ rows: [], cols: [] })
      score.push(r.score); petals.push(g.s.town.petals); moves.push(n)
    }
    console.log('flower beds: score', avg(score), 'petals', avg(petals), 'moves', avg(moves)); expect(fits([], { cells: [[0, 0]], color: 0, star: -1 }, 8, 0)).toBe(false)
  })
})
describe('town', () => {
  it('opens after three deliveries', () => { const { g, c } = make(); expect(g.s.town.open).toBe(false); playDay(g, c); expect(g.s.town.open).toBe(true) })
  it('charges coins and petals, and refuses without either', () => {
    const { g } = make(); expect(g.town.build('bakery')).toBe(false); g.s.coins = 1000; expect(g.town.build('bakery')).toBe(false); g.s.town.petals = 10
    expect(g.town.build('bakery')).toBe(true); expect([g.s.coins, g.s.town.petals]).toEqual([850, 4]); expect(g.townBonus).toBeCloseTo(1.04)
  })
  it('seasons never run out, get dearer, and leave a lasting bonus', () => {
    const { g } = make(); let last = 0
    for (let n = 0; n < 9; n++) {
      expect(g.town.nextSeason()).toBe(false); let spent = 0
      for (const l of LOTS) for (let k = 0; k < 3; k++) { g.s.coins = 1e6; g.s.town.petals = 1e4; g.town.build(l); spent += 1e6 - g.s.coins }
      expect(spent).toBeGreaterThan(last); last = spent; expect(g.town.finished).toBe(true); expect(g.town.nextSeason()).toBe(true); expect(g.town.built).toBe(0)
    }
    expect(g.s.town.season).toBe(9); expect(g.town.year).toBe(3); expect(g.town.seasonIndex).toBe(1); expect(g.townBonus).toBeCloseTo(1.9)
  })
  it('hands out a new request for each finished one', () => { const { g } = make(3); for (let i = 0; i < 40; i++) { const q = g.s.town.quests; expect(q).toHaveLength(3); expect(new Set(q.map((x) => x.kind)).size).toBe(3); expect(g.town.claim(0)).toBe(false); q[0].have = q[0].goal; expect(g.town.claim(0)).toBe(true) } })
  it('away from the shop, guests wait but crops grow', () => {
    const { g, c } = make(); g.s.coins = 50; g.harvest(0, 1); g.plant(0, 'daisy'); g.spawnOrder(); const h = g.patience(g.s.orders[1]!).hearts
    g.setPaused(true, true); c.t += 60000; g.setPaused(true); c.t += 5000; g.setPaused(false); expect(g.stage(0)).toBe('ripe'); expect(g.patience(g.s.orders[1]!).hearts).toBe(h)
  })
  it('version 2 saves keep everything and find the town open', () => {
    const { g, c } = make(); playDay(g, c); g.closeShop(); g.nextDay(); g.s.dew = 7; const { town, ...old } = JSON.parse(JSON.stringify(g.s)); expect(town).toBeTruthy()
    const s = parseSave(JSON.stringify({ ...old, version: 2 }), c.t)!; const { town: t2, ...rest } = s; expect(rest).toEqual({ ...old, version: 3 }); expect(t2.petals).toBe(0); expect(t2.total.delivered).toBe(5)
    expect(new Game(s, { now: () => c.t }).s.town.open).toBe(true)
  })
  it('keeps running games across a save and drops damaged ones', () => {
    const { g, c } = make(); g.town.startDrop(); g.town.dropAt(600); g.town.startBlocks(); g.s.town.petals = 5
    expect(parseSave(JSON.stringify(g.s), c.t)!.town).toEqual(g.s.town)
    const bad = JSON.parse(JSON.stringify(g.s)); bad.town.runs.drop.fruits[0].tier = 77; bad.town.runs.blocks.grid = [1]; expect(parseSave(JSON.stringify(bad), c.t)!.town).toMatchObject({ petals: 5, runs: { drop: null, blocks: null } })
  })
  it('one season takes a sensible number of days', () => {
    const out: string[] = []
    for (let seed = 0; seed < 6; seed++) {
      const { g, c } = make(seed), days: number[] = []; let games = 0
      while (g.s.town.season < 5 && g.s.day < 150) {
        playDay(g, c); g.closeShop(); g.takeTip()
        if (g.s.shelfOpen < 8) g.buyShelf(); if (g.plotUpgrade) g.buyPlots(); g.buyStation('bench'); g.buyStation('pot')
        if (g.s.town.petals < 40) { playBlocks(g); games++ }
        for (let i = 0; i < 3; i++) g.town.claim(i)
        for (const l of LOTS) g.town.build(l)
        if (g.town.nextSeason()) days.push(g.s.day)
        g.nextDay(); g.openShop()
      }
      expect(g.s.town.season).toBe(5); out.push(`seasons end on days ${days.join(' ')}, games ${games}, coins ${g.s.coins}`)
    }
    console.log(out.join('\n'))
  }, 60000)
  it('data', () => { expect(TOWN.lots.map((l) => l.id)).toEqual(Object.keys(newGame(0).town.lots)) })
})
