import { describe, expect, it } from 'vitest'
import { BAL, DECOR, FRIENDS, recipe } from '../src/core/data'
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import { LOTS } from '../src/core/town'
import { playDay } from './bot'

const make = (day = 6) => { const g = new Game(newGame(1e12), { now: () => 1e12, today: () => 'd' }); g.s.day = day; g.s.coins = 9000; g.s.town.open = true; g.s.ordersSpawned = g.total; return g }
const wear = (g: Game, id: string) => { g.s.decor.owned.push(id); g.s.decor.equipped[DECOR.find((d) => d.id === id)!.slot] = id }

describe('D-1 decorations do what they say', () => {
  it('each kind changes exactly its own number', () => {
    const g = make(), o = { uid: 1, customer: 'fox', kind: 'item' as const, recipe: 'welcome' }, p = { recipe: 'welcome', tier: 1 as const }
    const read = () => { g.s.plots[0].crop = null; g.plant(0, 'daisy'); return { patience: g.patienceTimes(o)[0], jar: g.tipShare, combo: g.comboSec, fresh: g.freshness(p).full, grow: g.s.plots[0].growMs } }, plain = read()
    for (const d of DECOR.filter((x) => x.fx)) {
      const keep = { ...g.s.decor.equipped }; wear(g, d.id); const now = read(), { kind, n } = d.fx!
      const want = { ...plain, [kind]: kind === 'patience' ? plain.patience * (1 + n) : kind === 'grow' ? plain.grow * (1 - n) : plain[kind] + n }
      for (const k of Object.keys(plain) as (keyof typeof plain)[]) expect(now[k], d.id + ' ' + k).toBeCloseTo(want[k], 6)
      g.s.decor.equipped = keep
    }
  })
})
describe('D-1 the hamster', () => {
  it('picks one ripe plot at a time, never makes a combo, and rests when told', () => {
    const g = make(); expect(g.buy('helper')).toBe(true); expect(g.s.coins).toBe(9000 - BAL.helperUpgrades[0].price); expect(g.s.helper).toMatchObject({ level: 1, mode: 1 })
    for (let i = 0; i < 6; i++) if (!g.s.plots[i].crop) g.plant(i, 'daisy'); const full = () => g.s.plots.filter((p) => p.crop).length; expect(full()).toBe(6)
    g.setHelper(0); for (let t = 0; t < 200; t++) g.tick(250); expect(full()).toBe(6)
    g.setHelper(1); for (let t = 0; t < 12; t++) g.tick(250); expect(full()).toBe(5); for (let t = 0; t < 80; t++) g.tick(250); expect(full()).toBe(0); expect(g.s.stats.bestCombo).toBe(0); expect(g.s.dewToday).toBe(0)
  })
  it('on its second level plants again and always leaves some coins', () => {
    const g = make(); g.buy('helper'); g.buy('helper'); expect(g.helperUpgrade).toBeNull(); g.s.coins = BAL.helperKeep + 5
    for (let t = 0; t < 400; t++) g.tick(250); expect(g.s.coins).toBeGreaterThanOrEqual(BAL.helperKeep); expect(g.s.stats.seeds).toBeGreaterThan(0)
    const again = parseSave(JSON.stringify(g.save), 1e12); expect(again.state === 'ok' && again.save.run.helper).toEqual(g.s.helper)
  })
})
describe('D-1 rare seeds', () => {
  it('two a day, dear, slow, and they bring an armful with petals', () => {
    const g = make(); g.s.plots.forEach((p) => { p.crop = null }); const c = g.s.coins; expect(g.plant(0, 'rare')).toBe(true); expect(g.plant(1, 'rare')).toBe(true); expect(g.plant(2, 'rare')).toBe(false); expect(g.s.coins).toBe(c - 90)
    const back = parseSave(JSON.stringify(g.save), 1e12); expect(back.state === 'ok' && back.save.run.plots[0].rare).toBe(true)
    g.tick(29000); expect(g.stage(0)).not.toBe('ripe'); g.tick(1500); const p = g.s.town.petals; expect(g.harvest(0, 1)).toBe(true); expect(g.have('cherry')).toBe(4); expect(g.s.town.petals - p).toBe(6); expect(g.s.plots[0].rare).toBeUndefined()
    expect(make(3).rareLeft).toBe(0)
  })
})
describe('D-2 the book and the ending', () => {
  it('every quarter of the book pays once', () => {
    const g = make(), s = g.s, got: number[] = []; g.on((e) => { if (e.type === 'codex') got.push(e.at) })
    s.codex.crops = ['daisy', 'strawberry', 'peony', 'tulip', 'lavender', 'blueberry', 'cherry', 'watermelon', 'apple', 'winterberry']; s.codex.moods = ['cheer', 'thanks', 'blessing', 'love', 'calm', 'miss']
    const dew = s.dew; s.plots[0].plantedAt = -1e9; g.harvest(0, 1); expect(got).toEqual([25]); expect(s.dew - dew).toBe(5); s.plots[1].plantedAt = -1e9; g.harvest(1, 1); expect(got).toEqual([25])
    s.codex.products = Object.values(FRIENDS).length ? ['spring_posy', 'strawberry_jam', 'celebrate', 'peony_berry_tea', 'new_day', 'welcome', 'sweetheart_bouquet', 'lavender_goodnight_tea', 'letter', 'peony_ceremony_bouquet', 'blueberry_jam', 'moonlight_preserve', 'cherry_letter', 'berry_smoothie', 'apple_jam', 'winter_tea'].flatMap((r) => [recipe(r).id + ':1', r + ':2']) : []
    s.codex.stories = FRIENDS.flatMap((f) => [1, 2, 3].map((k) => `${f.id}:${k}`)); s.plots[2].plantedAt = -1e9; g.harvest(2, 1); expect(got).toEqual([25, 50, 75, 100]); expect(s.decor.owned).toContain('lights_golden')
  })
  it('the story ends with seven houses and one feast, and the shop goes on', () => {
    const g = make(); g.s.town.petals = 500; while (g.town.next) g.town.build(g.town.next); expect(g.town.repaired).toBe(LOTS.length); expect(g.town.finished).toBe(false)
    g.s.phase = 'CLOSING'; g.s.town.points = 100; g.s.inventory.daisy = 4; g.town.celebrate('spring_posy'); expect(g.town.finished).toBe(true)
    const day = g.s.day; g.nextDay(); g.s.ordersDone = g.s.ordersSpawned = 0; playDay(g, 2500); g.closeShop(); g.nextDay(); expect(g.s.day).toBe(day + 2); expect(g.town.festivalReady).toBe(false); expect(g.town.goal).toBeGreaterThan(0)
  })
})
