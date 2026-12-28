import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import type { SaveV7 } from '../src/core/types'
import type { Read, Storage } from '../src/platform'
import { DAILY, DAMAGED, KEY, OLD_KEY, OTHER, Store } from '../src/store'
import { playDay } from './bot'

const file = (n: string) => readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8')
const ok = (text: string, now: number): SaveV7 => { const p = parseSave(text, now); if (p.state !== 'ok') throw new Error(p.state); return p.save }
class Disk implements Storage {
  data = new Map<string, string>(); down = false; full = false; drop = false; writes: string[] = []
  read(k: string): Read { return this.down ? { ok: false } : { ok: true, value: this.data.get(k) ?? null } }
  write(k: string, v: string) { this.writes.push(k); if (this.down || this.full) return false; if (!this.drop) this.data.set(k, v); return true }
}
const NOW = 2e12
describe('Q12 older saves', () => {
  for (const name of ['v3-day4-service', 'v3-day17-closing', 'v3-day18-year1-summer']) for (const v of [3, 2]) it(`${name} as version ${v} keeps everything the player owned`, () => {
    const old = JSON.parse(file(name)); if (v === 2) { delete old.town; old.version = 2 }
    const s = ok(JSON.stringify(old), NOW), r = s.run
    expect(r.coins).toBe(old.coins); expect(r.hearts).toBe(old.hearts); expect(r.dew).toBeGreaterThanOrEqual(old.dew); expect(r.day).toBe(old.day); expect(r.plotCount).toBe(old.plotCount); expect(r.phase).toBe(old.phase)
    expect(r.inventory).toEqual(Object.fromEntries(Object.entries(old.inventory).filter(([, n]) => n))); expect(r.friendship).toEqual(old.friendship); expect(r.stickers).toEqual(old.stickers)
    for (const id of old.decor.owned) expect(r.decor.owned).toContain(id); expect(r.decor.equipped).toEqual(old.decor.equipped)
    for (const k of ['crops', 'products', 'stories']) for (const id of old.codex[k]) expect(r.codex[k as 'crops']).toContain(id)
    expect(r.shelf.filter(Boolean)).toEqual(old.shelf.filter(Boolean)); expect(r.plots.map((p) => p.crop)).toEqual(old.plots.map((p: { crop: string }) => p.crop)); expect(s.settings).toMatchObject(old.settings)
    expect(r.orders.filter(Boolean)).toHaveLength(old.orders.filter(Boolean).length); expect(s.opening).toBeNull()
    if (v === 3) { expect(r.town.petals).toBeGreaterThanOrEqual(old.town.petals); expect(r.town.season).toBe(old.town.season); expect(r.town.best).toEqual(old.town.best); for (const l in old.town.lots) expect(r.town.lots[l as 'post']).toBeGreaterThanOrEqual(old.town.lots[l]) }
    // and it can be played on, saved and read again
    const g = new Game(s, { now: () => NOW, today: () => 'd' }); expect(ok(JSON.stringify(s), NOW)).toEqual(s)
    if (g.s.phase === 'CLOSING') g.nextDay(); for (let i = 0; i < 3; i++) { playDay(g); g.closeShop(); g.nextDay() } expect(g.s.day).toBe(old.day + (old.phase === 'CLOSING' ? 4 : 3))
  })
  it('version 1', () => {
    const v1 = { version: 1, phase: 'CLOSING', day: 4, coins: 777, hearts: 31, dew: 2, plotCount: 9, plots: [], shelf: [null, null, null, null, null, { recipe: 'spring_posy', tier: 2 }], friendship: { mochi: 7 }, stats: { hearts: 9, friends: { mochi: 4 } }, settings: { music: 0.1, sfx: 0.2, reducedMotion: true, highContrast: true, locale: 'zh' }, tutorial: 6 }
    const s = ok(JSON.stringify(v1), NOW); expect(s.run).toMatchObject({ day: 4, coins: 777, hearts: 31, dew: 5, plotCount: 9, shelfOpen: 8, friendship: { mochi: 7 } }); expect(s.settings).toEqual({ ...v1.settings, tips: true }); expect(s.run.shelf[5]).toMatchObject({ recipe: 'spring_posy', tier: 2 }); expect(s.run.stats.guests).toEqual({ mochi: 4, other: 5 })
    const g = new Game(s, { now: () => NOW }); expect(g.plotUpgrade).toMatchObject({ to: 12 })
  })
  it('stations bought before keep both jobs running side by side', () => { const o = JSON.parse(file('v3-day17-closing')); o.stations = { bench: 2, pot: 1 }; const g = new Game(ok(JSON.stringify(o), NOW), { now: () => NOW }); expect(g.s.work).toBe(2); g.s.jobs.bench = []; g.s.inventory.daisy = 4; g.craft('spring_posy'); g.craft('spring_posy'); expect(g.s.jobs.bench[0].at).toBe(g.s.jobs.bench[1].at) })
  it('old crops and jobs keep the time they already had', () => { const o = JSON.parse(file('v3-day4-service')), at = o.lastSeenAt; o.plots[0] = { crop: 'daisy', plantedAt: at - 3000, growMs: 6000, last: 'daisy' }; const g = new Game(ok(JSON.stringify(o), at), { now: () => at }); expect(g.progress(0)).toBeCloseTo(0.5, 2) })
})
describe('Q12 storage', () => {
  const g = () => new Game(newGame(NOW, 3), { now: () => NOW })
  it('first visit, then goes on where it was', () => { const d = new Disk(), s = new Store(d, () => NOW); expect(s.load().state).toBe('new'); const a = g(); a.earn(5); expect(s.save(a.save)).toBe(true); const l = new Store(d, () => NOW).load(); expect(l.state).toBe('ok'); expect(l.save).toEqual(a.save) })
  it('an old save is read, moved to its own key and left alone', () => { const d = new Disk(), text = file('v3-day17-closing'); d.data.set(OLD_KEY, text); const s = new Store(d, () => NOW), l = s.load(); expect(l).toMatchObject({ state: 'updated', from: 3 }); expect(s.save(l.save!)).toBe(true); expect(d.data.get(OLD_KEY)).toBe(text); expect(new Store(d, () => NOW).load().state).toBe('ok') })
  it('storage that can not be read is never written', () => { const d = new Disk(); d.data.set(KEY, 'x'); d.down = true; const s = new Store(d, () => NOW); expect(s.load().state).toBe('unavailable'); expect(s.save(g().save)).toBe(false); s.practice(); d.down = false; expect(s.save(g().save)).toBe(false); expect(d.writes).toEqual([]) })
  it('a save from a newer version is never touched', () => { const d = new Disk(), t = '{"revision":9,"version":99,"x":1}'; d.data.set(KEY, t); const s = new Store(d, () => NOW); expect(s.load().state).toBe('future'); expect(s.save(g().save)).toBe(false); expect(d.data.get(KEY)).toBe(t) })
  it('a damaged save is put aside before starting over, and the daily copy is offered', () => {
    const d = new Disk(), s = new Store(d, () => NOW); s.load(); const a = g(); a.earn(70); s.save(a.save); s.backup(a.save); d.data.set(KEY, '{"revision":4,"version":4,"ru'); const t = new Store(d, () => NOW), l = t.load()
    expect(l.state).toBe('damaged'); expect(l.backup!.run.coins).toBe(110); expect(t.save(a.save)).toBe(false); const r = t.recover(l.backup!)!; expect(d.data.get(DAMAGED)).toContain('"ru'); expect(t.save(r)).toBe(true); expect(new Store(d, () => NOW).load().save!.run.coins).toBe(110)
  })
  it('a failed or swallowed write is reported and can be tried again', () => { const d = new Disk(), s = new Store(d, () => NOW), a = g(); s.load(); d.full = true; expect(s.save(a.save)).toBe(false); expect(s.state).toBe('failed'); d.full = false; d.drop = true; expect(s.save(a.save)).toBe(false); d.drop = false; expect(s.save(a.save)).toBe(true); expect(s.state).toBe('saved') })
  it('Q13 two tabs: the second writer is told, both saves survive', () => {
    for (const keep of ['mine', 'other'] as const) {
      const d = new Disk(), one = new Store(d, () => NOW), two = new Store(d, () => NOW), a = g(), b = g(); one.load(); two.load(); a.earn(1); b.earn(200); expect(one.save(a.save)).toBe(true)
      expect(two.save(b.save)).toBe(false); expect(two.state).toBe('conflict'); expect(two.other!.run.coins).toBe(41); expect(two.save(b.save)).toBe(false)
      const won = two.resolve(b.save, keep)!; expect(won.run.coins).toBe(keep === 'mine' ? 240 : 41); expect(new Store(d, () => NOW).load().save!.run.coins).toBe(won.run.coins); expect(ok(d.data.get(OTHER)!, NOW).run.coins).toBe(keep === 'mine' ? 41 : 240)
    }
  })
  it('daily copy stays small', () => { const a = g(); for (let i = 0; i < 12; i++) { playDay(a); a.closeShop(); a.nextDay() } a.openShop(); a.town.startDrop(); expect(JSON.stringify(a.save).length).toBeLessThan(60000); expect(DAILY).not.toBe(KEY) })
  it('single bad values are repaired without losing the rest', () => { const a = JSON.parse(JSON.stringify(g().save)); a.run.coins = -5; a.run.hearts = 12; a.run.shelf = [{ recipe: 'nope', tier: 1 }]; a.run.orders = [{ kind: 'item', recipe: 'nope', customer: 'fox', uid: 1 }]; a.run.inventory = { daisy: 3, x: 'y' }; const s = ok(JSON.stringify(a), NOW); expect(s.run).toMatchObject({ coins: 0, hearts: 12, inventory: { daisy: 3 }, orders: [null, null, null] }) })
  it('text that is not a save', () => { for (const t of ['', '{oops', 'null', '[]', '{}', '{"version":3}', '{"version":4}']) expect(parseSave(t, 1).state).toBe('damaged') })
})
