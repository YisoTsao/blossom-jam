import { describe, expect, it } from 'vitest'
import { BAL } from '../src/core/data'
import { Game } from '../src/core/game'
import { marketRate, type MarketId } from '../src/core/market'
import { newGame, parseSave, purseChange } from '../src/core/save'
import type { Order } from '../src/core/types'
import { playDay } from './bot'

const DAY = 864e5, NOW = new Date(2026, 0, 10, 12).getTime()
const make = (seed = 1) => { const at = { now: NOW }, g = new Game(newGame(NOW, seed), { now: () => at.now }); return { g, s: g.s, at } }
const again = (g: Game, now = NOW) => { const p = parseSave(JSON.stringify(g.save), now); if (p.state !== 'ok') throw new Error(p.state); return new Game(p.save, { now: () => now }) }
const dayOf = (day: number, seed = 1) => { const x = make(seed); while (x.g.s.day < day) { playDay(x.g); x.g.closeShop(); x.g.nextDay() } return x }
const order = (uid: number, o: Partial<Order> = {}): Order => ({ uid, customer: 'fox', kind: 'item', recipe: 'spring_posy', arrivedAt: 0, ...o })

describe('B-1 market', () => {
  it('the first market shows the three plain cards, and no day repeats a card', () => {
    const { g } = dayOf(2); expect(g.s.market!.options).toEqual(['bouquet', 'brew', 'heart'])
    const seen = new Set<string>(); for (let seed = 1; seed <= 12; seed++) for (const d of [4, 7]) { const m = dayOf(d, seed).g.s.market!; expect(new Set(m.options).size).toBe(3); expect(m.options.some((x) => x === 'bouquet' || x === 'brew')).toBe(true); m.options.forEach((x) => seen.add(x)) }
    expect([...seen].sort()).toEqual(['big', 'bouquet', 'brew', 'gift', 'heart', 'petal', 'season', 'seeds'])
  })
  it('can change while closed, is final once open, and comes back the same after a reload or a restart', () => {
    const { g } = dayOf(3), m = g.s.market!, [a, b] = m.options; expect(g.market).toBeNull(); expect(g.pickMarket(a)).toBe(true); expect(g.pickMarket(b)).toBe(true); expect(again(g).s.market).toEqual(m)
    expect(g.pickMarket((['big', 'gift', 'season', 'seeds', 'petal', 'heart', 'bouquet', 'brew'] as MarketId[]).find((x) => !m.options.includes(x))!)).toBe(false)
    g.openShop(); expect(g.pickMarket(a)).toBe(false); expect(g.market).toBe(b); expect(again(g).market).toBe(b); g.restartDay(); expect(g.market).toBe(b)
    const c = again(g, NOW + DAY); expect([c.market, c.s.day]).toEqual([b, 3])
  })
  it('adds its share to the right goods only, on its own line', () => {
    const { g, s } = make(); s.day = 9; s.phase = 'SERVICE'; s.market = { day: 9, options: ['bouquet', 'brew', 'big'], pick: 'bouquet' }
    const pay = (o: Order, r: string, tier: 1 | 2 = 1) => g.quote({ ...o, arrivedAt: s.guest - 1e6 }, { recipe: r, tier, at: s.guest })
    expect(pay(order(1), 'spring_posy')).toMatchObject({ coins: 21, parts: { base: 16, market: 5, patience: 0 } }); expect(pay(order(2, { recipe: 'strawberry_jam' }), 'strawberry_jam')).toMatchObject({ coins: 26, parts: { market: 0 } })
    expect(pay(order(3, { kind: 'big', items: ['spring_posy', 'strawberry_jam'], got: [true, true] }), 'strawberry_jam').parts).toMatchObject({ base: 42, market: 5 })
    s.market.pick = 'big'; expect(pay(order(4, { kind: 'big', items: ['spring_posy', 'strawberry_jam'], got: [true, true] }), 'strawberry_jam').parts.market).toBe(11); expect(pay(order(5), 'spring_posy').parts.market).toBe(0)
    s.market.pick = 'gift'; expect(marketRate('gift', 'spring_posy', 'gift')).toBe(0.3); s.market.pick = 'seeds'; s.coins = 50; expect(g.seedPrice('peony')).toBe(7); g.s.plots[0].crop = null; g.plant(0, 'peony'); expect([s.coins, s.stats.saved]).toEqual([43, 3])
    s.market.pick = 'heart'; s.orders[0] = order(6, { kind: 'mood', mood: 'cheer', recipe: undefined }); s.shelf[0] = { recipe: 'spring_posy', tier: 1 }; const dew = s.dew; g.deliver(0, 0); expect(s.dew).toBe(dew + 1); expect(s.stats.dew.market).toBe(1)
  })
  it('every line still adds up to the purse', () => { for (let seed = 1; seed < 9; seed++) { const { g } = make(seed); for (let d = 0; d < 8; d++) { playDay(g, 1500, true, seed + d); g.closeShop(); g.doubleTip(); expect(g.s.stats.from + purseChange(g.s.stats)).toBe(g.s.coins); expect(purseChange(g.s.stats, ['base', 'town', 'market', 'pal', 'patience', 'combo'])).toBe(g.s.stats.orders); g.nextDay() } } })
})
describe('B-2 freshness', () => {
  it('full, then fading, then none; the price never moves and nothing disappears', () => {
    const { g, s } = make(); s.day = 3; s.guest = 1e6; s.streak = 3
    const at = (r: string, sec: number) => { const o = order(1, { recipe: r, arrivedAt: s.guest }); s.lastDeliverAt = s.guest; return g.quote(o, { recipe: r, tier: 1, at: s.guest - sec * 1000 }) }
    const q = [0, 90, 135, 180, 900].map((x) => at('spring_posy', x)); expect(q.map((x) => x.fresh)).toEqual([1, 1, 0.5, 0, 0]); expect(new Set(q.map((x) => x.base))).toEqual(new Set([16])); expect(q.map((x) => x.tip)).toEqual([9, 9, 5, 0, 0])
    expect([180, 270, 360].map((x) => at('strawberry_jam', x).fresh)).toEqual([1, 0.5, 0])
    s.shelf[0] = { recipe: 'spring_posy', tier: 1, at: 0 }; g.tick(3600e3); expect(s.shelf[0]).toMatchObject({ recipe: 'spring_posy' })
  })
  it('goods made ahead earn clearly less in the jar and in tips than goods made to order', () => {
    const run = (age: number) => { const { g, s } = make(); s.day = 3; s.guest = 1e6; s.phase = 'SERVICE'; for (let i = 0; i < 5; i++) { s.orders[0] = order(50 + i, { arrivedAt: s.guest }); s.shelf[0] = { recipe: 'spring_posy', tier: 1, at: s.guest - age * 1000 }; g.deliver(0, 0) } s.phase = 'CLOSING'; return { tips: s.stats.tips, jar: g.tipAmount, base: s.stats.coins.base } }
    const now = run(5), late = run(150), old = run(400); console.log('five posies, made to order / 150 s / 400 s:', now, late, old); expect(old).toEqual({ tips: 0, jar: 0, base: 80 }); expect(late.tips + late.jar).toBeLessThan((now.tips + now.jar) * 0.5)
  })
  it('the player clock, not the town, ages goods; a box is as fresh as its older half; the fresher twin goes first', () => {
    const { g, s } = make(); s.day = 6; s.guest = 5e5; s.shelf[0] = { recipe: 'spring_posy', tier: 1, at: s.guest }; g.tick(200e3, false); expect(g.freshness(s.shelf[0]!).tip).toBe(1)
    s.shelf[1] = { recipe: 'spring_posy', tier: 1, at: s.guest - 120e3 }; s.orders[0] = order(1); expect(g.matches(0)).toEqual([0]); g.merge(0, 1); expect(s.shelf[1]).toMatchObject({ tier: 2, at: s.guest - 120e3 })
    s.orders[1] = order(2, { kind: 'big', items: ['spring_posy', 'strawberry_jam'], got: [false, false], arrivedAt: s.guest }); s.shelf[2] = { recipe: 'spring_posy', tier: 1, at: 0 }; s.shelf[3] = { recipe: 'strawberry_jam', tier: 1, at: s.guest }; s.phase = 'SERVICE'; g.deliver(1, 2); expect(g.quote(s.orders[1]!, s.shelf[3]!).tip).toBe(0)
  })
  it('sizes: bouquets keep 90 s, jams and teas 180 s', () => expect(BAL.freshSec).toEqual({ bench: 90, pot: 180, tea: 180 }))
})
describe('B-3 tasks and visits', () => {
  it('three a day, the same after a reload, new the next morning', () => { const { g } = dayOf(4), a = JSON.stringify(g.s.town.tasks); expect(g.s.town.tasks.map((q) => q.pay)).toEqual(['coins', 'petals', 'dew']); expect(JSON.stringify(again(g).s.town.tasks)).toBe(a); playDay(g); g.closeShop(); g.nextDay(); expect(g.s.town.tasks.every((q) => !q.done && !q.have)).toBe(true) })
  it('pays the moment it is done, once, also after a reload', () => {
    const { g, s } = dayOf(3); g.openShop(); s.friendship.fox = 16; const t = s.town, coins = s.coins, dew = s.dew, petals = t.petals
    t.tasks = [{ kind: 'harvest', goal: 2, have: 0, pay: 'coins', n: 16 }, { kind: 'mood', goal: 1, have: 0, pay: 'petals', n: 4 }, { kind: 'tea', goal: 1, have: 0, pay: 'dew', n: 1 }]
    for (let i = 0; i < 3; i++) s.plots[i] = { crop: 'daisy', plantedAt: -1e9, growMs: 1, last: null }
    g.harvest(0, 1); g.harvest(1, 2); g.harvest(2, 3); expect(s.coins).toBe(coins + 16); s.orders[0] = order(900, { kind: 'mood', mood: 'thanks', recipe: undefined, arrivedAt: s.guest }); s.shelf[0] = { recipe: 'peony_berry_tea', tier: 1 }; g.deliver(0, 0)
    expect([s.dew, t.petals]).toEqual([dew + 1, petals + 5]); const b = again(g); expect(b.s.town.tasks.every((q) => q.done)).toBe(true); b.s.town.tasks[0].done = false; b.s.town.tasks[0].have = 1; b.s.plots[4] = { crop: 'daisy', plantedAt: -1e9, growMs: 1, last: null }; const c = b.s.coins; b.harvest(4, 1); expect(b.s.coins).toBe(c)
  })
  it('a steady player can finish all three on most days', () => { let done = 0, all = 0; for (let seed = 1; seed <= 20; seed++) { const { g } = make(seed); for (let d = 0; d < 7; d++) { playDay(g); all += 3; done += g.s.town.tasks.filter((q) => q.done).length; g.closeShop(); g.nextDay() } } console.log('tasks finished without trying:', Math.round(done / all * 100) + '%'); expect(done / all).toBeGreaterThan(0.6) })
  it('visits climb on days in a row, stay after a gap, and never pay twice', () => {
    const { g, at } = dayOf(2); const coins = () => g.s.coins, step = () => g.save.visit.step
    expect(g.visit()).toBe(true); expect(step()).toBe(1); const c = coins(); expect(g.visit()).toBe(false); expect(coins()).toBe(c)
    at.now += DAY; g.visit(); expect(step()).toBe(2); at.now += DAY; g.visit(); expect([step(), g.save.visit.day]).toEqual([3, g.save.visit.day]); const d = g.s.dew
    at.now += 9 * DAY; const before = coins(); expect(g.visit()).toBe(true); expect(step()).toBe(3); expect(coins()).toBe(before + BAL.visitCoins[2]); expect(g.s.dew).toBe(d + 1)
    at.now -= 5 * DAY; expect(g.visit()).toBe(false); at.now += 5 * DAY; for (let i = 0; i < 9; i++) { at.now += DAY; g.visit() } expect(step()).toBe(7); g.openShop(); const e = coins(); at.now += DAY; g.visit(); g.restartDay(); expect(coins()).toBe(e + 50); expect(again(g, at.now).visit()).toBe(false); expect(g.s.stats.from + purseChange(g.s.stats)).toBe(g.s.coins)
  })
})
describe('B-4 order cards', () => {
  it('each kind is met once and stays met', () => { const { g } = make(); expect(g.meet('item')).toBe(true); expect(g.meet('item')).toBe(false); expect(again(g).meet('item')).toBe(false); g.s.phase = 'MORNING'; g.openShop(); g.meet('big'); g.restartDay(); expect(g.meet('big')).toBe(false) })
})
it('what each choice is worth, by day', () => {
  const rows: string[] = [], per: Record<string, { net: number; dew: number; petals: number; n: number }> = {}
  for (let d = 2; d <= 7; d++) {
    const best: number[] = [], span: number[] = []
    for (let seed = 1; seed <= 30; seed++) {
      const base = dayOf(d, seed * 7919).g, nets = base.s.market!.options.map((m, i) => { const g = again(base); playDay(g, 2500, true, i); g.closeShop(); g.takeTip(); const st = g.s.stats, net = purseChange(st), p = (per[m] ??= { net: 0, dew: 0, petals: 0, n: 0 }); p.net += net; p.n++; p.dew += st.dew.market; p.petals += st.petal.market ?? 0; return net })
      span.push(Math.max(...nets) - Math.min(...nets)); best.push(Math.max(...nets))
    }
    const m = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) / a.length); rows.push(`| ${d} | ${m(best)} | ${m(span)} | ${Math.round(m(span) / m(best) * 100)}% |`); expect(m(span)).toBeGreaterThan(5)
  }
  console.log('| 天 | 最佳選擇的淨收 | 三張之間的差 | 差距占比 |\n|---|---:|---:|---:|\n' + rows.join('\n') + '\n\n| 行情 | 平均淨收 | 額外露珠 | 額外花瓣 | 次數 |\n|---|---:|---:|---:|---:|\n' + Object.entries(per).map(([k, p]) => `| ${k} | ${Math.round(p.net / p.n)} | ${(p.dew / p.n).toFixed(1)} | ${(p.petals / p.n).toFixed(1)} | ${p.n} |`).join('\n'))
}, 60000)
