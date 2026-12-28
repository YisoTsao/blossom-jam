import { describe, expect, it, vi } from 'vitest'
import { BAL, CUSTOMERS, FRIENDS, recipe } from '../src/core/data'
import { Game } from '../src/core/game'
import { HERO } from '../src/core/hero'
import { newGame } from '../src/core/save'
import { SEASONS, TOWN, bedOf } from '../src/core/town'
import { setLocale, t } from '../src/i18n'
import { en } from '../src/i18n/en'
import { zh } from '../src/i18n/zh'

vi.stubGlobal('document', { documentElement: {} })
const make = (day = 8) => { const g = new Game(newGame(1e12), { now: () => 1e12, today: () => '2026-12-28' }); g.s.day = day; g.s.coins = 5000; g.s.town.open = true; g.s.town.petals = 300; return g }

describe('C-1 hero', () => {
  it('her name is written in one place and shows up in letters and friendship stories', () => {
    for (const [l, d] of [['en', en], ['zh', zh]] as const) {
      setLocale(l); const name = HERO[l], all = Object.values(d as Record<string, string>)
      expect(all.some((x) => x.includes(name))).toBe(false)
      for (const f of FRIENDS) { expect(t('letter.' + f.id)).toContain(name); expect(t(`story.${f.id}.1`)).toContain(name) }
      expect(t('tale.1')).toContain(name); expect(t('road.title')).toContain(name)
    }
  })
})
describe('C-2 friendships', () => {
  it('fifteen hearts bring a keepsake and old friend orders that pay more', () => {
    const g = make(); expect(g.forecast().some((o) => o.pal)).toBe(false)
    for (const f of FRIENDS) g.love(f.id, 15)
    for (const f of FRIENDS) expect(g.s.decor.owned).toContain(f.gift)
    const pals = Array.from({ length: 12 }, (_, i) => { g.s.day = 8 + i; return g.forecast().filter((o) => o.pal) }).flat(); expect(pals.length).toBeGreaterThan(8)
    for (const o of pals) expect(CUSTOMERS.find((c) => c.id === o.customer)!.accept).toContain(o.recipe)
    const o = { uid: 1, customer: 'fox', kind: 'item' as const, recipe: 'welcome', arrivedAt: 0 }, p = { recipe: 'welcome', tier: 1 as const, at: 0 }
    const plain = g.quote(o, p), pal = g.quote({ ...o, pal: true }, p); expect(pal.base).toBe(Math.round(plain.base * (1 + BAL.palBonus))); expect(pal.hearts).toBe(2)
    expect(Object.values(pal.parts).reduce((a, b) => a + b, 0)).toBe(pal.coins)
  })
  it('each step keeps the date it was reached, once', () => { const g = make(); g.love('fox', 5); expect(g.s.dates['friend/fox']).toBe('2026-12-28'); expect(g.s.dates['friend/duck']).toBeUndefined() })
})
describe('C-3 repairs and letters', () => {
  it('every house costs coins and petals, and takes exactly that', () => {
    for (const l of TOWN.lots) { expect(l.coins).toBeGreaterThan(0); expect(l.petals).toBeGreaterThan(0) }
    const g = make(), c = g.town.cost('post')!, a = g.s.coins, b = g.s.town.petals; expect(g.town.build('post')).toBe(true); expect(a - g.s.coins).toBe(c.coins); expect(b - g.s.town.petals).toBe(c.petals); expect(g.town.letter).toBeTruthy()
  })
  it('the two gifts lead to different replies, hearts, petals and flowers', () => {
    for (const f of FRIENDS) {
      const [x, y] = f.accept!.map((gift) => { const g = make(9); g.town.build('post'); for (const o of FRIENDS) if (o.id !== f.id) g.s.town.letters[o.id] = { gift: o.accept![0], day: 1 }; g.s.shelf[0] = { recipe: gift, tier: 1 }; expect(g.town.answer(gift)).toBe(true); return { love: g.s.friendship[f.id], petals: g.s.stats.petal.letter, bed: bedOf(gift), reply: t(`reply.${f.id}.${gift}`) } })
      expect(x.love).not.toBe(y.love); expect(x.petals).not.toBe(y.petals); expect(x.bed).not.toBe(y.bed); expect(x.reply).not.toBe(y.reply)
    }
  })
})
describe('C-4 seasons', () => {
  it('seasonal goods are sold in their own season only', () => {
    const g = make(); for (let i = 0; i < 4; i++) { g.s.town.season = i; for (const c of g.crops) if (c.season !== undefined) expect(c.season).toBe(i); expect(g.town.specials.every((r) => recipe(r).season === i)).toBe(true); expect(t('seasoncard.text.' + SEASONS[i])).not.toContain('seasoncard') }
  })
  it('stickers and stamps remember when they came', () => {
    const g = make(); g.town.build('post'); g.town.build('fountain'); g.s.town.points = 100; g.s.phase = 'CLOSING'; g.s.inventory.daisy = 4; expect(g.town.celebrate('spring_posy')).toBe(true); expect(g.s.dates['stamp/0']).toBe('2026-12-28')
  })
})
