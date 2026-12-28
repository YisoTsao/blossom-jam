import data from '../data/town.json'
import { newBlocks, place, swapHand, type BlocksRun } from './blocks'
import { BAL, DECOR, FRIENDS, RECIPES, crop, priceOf, recipe } from './data'
import { dropFruit, newDrop, shakePot, stepDrop, type DropRun } from './drop'
import type { Game } from './game'
import { perStation } from './market'
import { mix, rng } from './rng'

export type LotId = 'post' | 'fountain' | 'kitchen' | 'greenhouse' | 'mill' | 'bakery' | 'cafe'
export type TaskKind = 'deliver' | 'harvest' | 'craft' | 'bouquet' | 'jam' | 'tea' | 'mood' | 'swipe' | 'combo'
export const TASKS: TaskKind[] = ['deliver', 'harvest', 'craft', 'bouquet', 'jam', 'tea', 'mood', 'swipe', 'combo']
/** Pays by itself the moment it is finished. */
export interface Task { kind: TaskKind; goal: number; have: number; pay: 'coins' | 'petals' | 'dew'; n: number; done?: boolean; made?: string[] }
/** A letter that waits as long as it takes. id is a neighbour, or season/N for the first letter of a new season. */
export interface Letter { id: string; who: string; accept: string[] }
export interface TownState {
  open: boolean; visited: boolean
  petals: number
  /** Seasons gone by. The current one is season % 4. It lasts BAL.seasonDays, whether its feast is held or not. */
  season: number
  /** The shop's day this season began on. */
  seasonFrom: number
  /** The season whose feast was held last, or -1. */
  feast: number
  /** How often each season's feast was held. */
  feasts: number[]
  /** The last day of the seed parcel, or 0. */
  pack: number
  /** Petals earned towards the next feast. Spending never lowers it, and a season that ends without a feast hands them on. */
  points: number
  lots: Record<LotId, number>
  /** Three small things for today. Empty while the evening of an older save is still open. */
  tasks: Task[]
  /** Answered letters: which gift was chosen decides the reply. */
  letters: Record<string, { gift: string; day: number }>
  /** No new neighbour letter before this day. */
  letterDay: number
  /** One more order from the bakery each day. */
  extra: { recipe: string; done: boolean } | null
  best: { drop: number; blocks: number }
  runs: { drop: DropRun | null; blocks: BlocksRun | null }
  total: { delivered: number; drops: number; blocks: number; festivals: number }
}
export type PetalSource = 'drop' | 'blocks' | 'quest' | 'day' | 'order' | 'letter' | 'event' | 'market' | 'rare' | 'codex'
export type TownEvent =
  | { type: 'petals'; amount: number; from: PetalSource }
  | { type: 'built'; lot: LotId; level: number } | { type: 'taskDone'; i: number; task: Task } | { type: 'feast'; season: number; decor: string | null } | { type: 'season'; season: number }
  | { type: 'answered'; letter: Letter; gift: string; coins: number; hearts: number; petals: number } | { type: 'extra'; recipe: string; coins: number }
  | { type: 'opened' } | { type: 'over'; game: 'drop' | 'blocks'; best: boolean } | { type: 'poor'; what: 'coins' | 'petals' | 'dew' | 'gift' }
interface LotData { id: LotId; coins: number; petals: number; needs: LotId | null; perks: number[]; old: number }
export const TOWN = data as unknown as Omit<typeof data, 'lots'> & { lots: LotData[] }
export const LOTS = TOWN.lots.map((l) => l.id)
export const lotData = (l: LotId) => TOWN.lots.find((x) => x.id === l)!
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
/** The flower a neighbour plants after a letter: the one that tells the gift apart from the other choice. */
export const bedOf = (gift: string) => Object.keys(recipe(gift).inputs).filter((c) => c !== 'daisy').at(-1) ?? 'daisy'
export const newTown = (): TownState => ({ open: false, visited: false, petals: 0, season: 0, seasonFrom: 1, feast: -1, feasts: [0, 0, 0, 0], pack: 0, points: 0, lots: { post: 0, fountain: 0, kitchen: 0, greenhouse: 0, mill: 0, bakery: 0, cafe: 0 }, tasks: [], letters: {}, letterDay: 1, extra: null, best: { drop: 0, blocks: 0 }, runs: { drop: null, blocks: null }, total: { delivered: 0, drops: 0, blocks: 0, festivals: 0 } })
export const festivalGoal = (season: number) => TOWN.festival[Math.min(season, TOWN.festival.length - 1)]

/** Everything outside the shop: repairs that last, letters, the seasons, and the two endless games. */
export class Town {
  private listeners: ((e: TownEvent) => void)[] = []
  readonly data = TOWN
  constructor(private g: Game) {
    g.on((e) => {
      if (e.type === 'delivered') { this.t.total.delivered++; this.gain(TOWN.petalsPerOrder, 'order'); this.count('deliver'); if (e.order.kind === 'mood') this.count('mood'); this.reach('combo', g.s.streak); this.unlock() }
      if (e.type === 'delivered' || e.type === 'partial') this.count(({ bench: 'bouquet', pot: 'jam', tea: 'tea' } as const)[recipe(e.product.recipe).station], e.product.tier)
      if (e.type === 'harvested') { this.count('harvest'); this.reach('swipe', e.combo) }
      if (e.type === 'craftStarted') this.count('craft', 1, e.recipe)
      if (e.type === 'phase' && e.phase === 'MORNING') this.unlock()
    })
  }
  /** Fills in what an older or a new save does not have yet. Called once the shop itself is ready to answer. */
  start() { this.unlock(); if (!this.t.tasks.length && this.g.s.phase !== 'CLOSING') this.dealTasks() }
  on(f: (e: TownEvent) => void) { this.listeners.push(f) }
  private emit(e: TownEvent) { for (const f of this.listeners) f(e) }
  get t() { return this.g.s.town }
  private unlock() { if (!this.t.open && (this.g.s.day > 1 || this.g.s.ordersDone >= TOWN.openAfterOrders)) { this.t.open = true; this.emit({ type: 'opened' }) } }
  /** One gift of petals fills the purse and the season at the same time. */
  gain(n: number, from: PetalSource) { if (n > 0) { this.t.petals += n; this.t.points += n; this.g.s.stats.petals += n; this.g.s.stats.petal[from] = (this.g.s.stats.petal[from] ?? 0) + n; this.emit({ type: 'petals', amount: n, from }) } }

  // ---- seasons ----
  get seasonIndex() { return this.t.season % 4 }
  get year() { return Math.floor(this.t.season / 4) + 1 }
  /** Which day of the season it is, from 1. */
  get seasonDay() { return this.g.s.day - this.t.seasonFrom + 1 }
  /** Days until the season turns; 1 on its last day. */
  get seasonLeft() { return Math.max(1, this.t.seasonFrom + BAL.seasonDays - this.g.s.day) }
  /** This season's feast is over. Petals now count towards the next one. */
  get feasted() { return this.t.feast === this.t.season }
  get goal() { return festivalGoal(this.t.season + (this.feasted ? 1 : 0)) }
  get festivalReady() { return !this.feasted && this.t.lots.fountain > 0 && this.t.points >= this.goal }
  /** Called each morning. The calendar moves on by itself; nothing earned is lost. */
  turn() {
    const t = this.t, g = this.g; if (g.s.day < t.seasonFrom + BAL.seasonDays) return false
    t.season++; t.seasonFrom = g.s.day; g.s.paid = g.s.paid.filter((k) => !k.startsWith('year/') || k.startsWith(`year/${this.year}/`))
    this.emit({ type: 'season', season: t.season }); return true
  }
  /** What is still missing for the big plan: coins and petals for the houses, and petals for the first feast. */
  get gap() {
    const T = this.t, open = LOTS.filter((l) => !T.lots[l]), sum = (k: 'coins' | 'petals') => open.reduce((a, l) => a + lotData(l)[k], 0)
    return { houses: open.length, coins: sum('coins'), petals: sum('petals'), coinsShort: Math.max(0, sum('coins') - this.g.s.coins), petalsShort: Math.max(0, sum('petals') - T.petals), feast: T.total.festivals ? 0 : Math.max(0, this.goal - T.points) }
  }
  /** The feast is an evening event: the stall has to be closed first. */
  get canCelebrate() { return this.festivalReady && this.g.s.phase === 'CLOSING' }
  get specials() { return RECIPES.filter((r) => r.season === this.seasonIndex).map((r) => r.id) }
  /** What the player could bring: this season's special, or two daisy posies. Goods first, then ingredients. */
  offers(): { recipe: string; count: number; ready: boolean }[] {
    return [...this.specials.map((r) => ({ recipe: r, count: 1 })), { recipe: 'spring_posy', count: 2 }].map((o) => ({ ...o, ready: this.stock(o.recipe) >= o.count }))
  }
  private stock(id: string) { const s = this.g.s; return s.shelf.reduce((n, p) => n + (p?.recipe === id ? p.tier : 0), 0) + Math.min(...Object.entries(recipe(id).inputs).map(([k, n]) => Math.floor(this.g.have(k) / n))) }
  /** Takes finished gifts first, then makes the rest from ingredients. Only call after stock() said there is enough. */
  private use(id: string, count: number) {
    const s = this.g.s; let left = count
    for (let i = 0; i < s.shelf.length && left > 0; i++) if (s.shelf[i]?.recipe === id && s.shelf[i]!.tier === 1) { s.shelf[i] = null; left-- }
    for (; left > 0 && this.g.canCraft(recipe(id)); left--) { for (const [k, n] of Object.entries(recipe(id).inputs)) s.inventory[k] -= n; this.g.know(id, 1) }
    for (let i = 0; i < s.shelf.length && left > 0; i++) if (s.shelf[i]?.recipe === id) { const p = s.shelf[i]!; if (left >= 2) { s.shelf[i] = null; left -= 2 } else { s.shelf[i] = { ...p, tier: 1 }; left-- } }
    s.bound = Math.min(s.bound, this.g.have('daisy'))
  }
  /** Repairs, coins and spare petals stay. The season goes on until its last day. */
  celebrate(offer: string) {
    const o = this.offers().find((x) => x.recipe === offer), g = this.g
    if (!this.canCelebrate) return false
    if (!o?.ready) { this.emit({ type: 'poor', what: 'gift' }); return false }
    if (!g.once(`year/${this.year}/${SEASONS[this.seasonIndex]}/festival`)) return false
    this.use(o.recipe, o.count); if (!this.t.feasts[this.seasonIndex]) g.dated('stamp/' + this.seasonIndex)
    const prize = DECOR.find((d) => d.season === this.seasonIndex && !g.s.decor.owned.includes(d.id))?.id ?? null
    if (prize) g.s.decor.owned.push(prize); 
    const dew = TOWN.festivalDew * (prize ? 1 : 2); g.s.dew += dew; g.s.stats.dew.fest += dew; this.t.feast = this.t.season; this.t.feasts[this.seasonIndex]++; this.t.points = 0; this.t.total.festivals++
    this.emit({ type: 'feast', season: this.t.season, decor: prize }); return true
  }

  // ---- repairs ----
  get repaired() { return LOTS.filter((l) => this.t.lots[l] > 0).length }
  /** 1 overgrown, 2 sprouting, 3 fragrant, 4 thriving. */
  get stage() { return this.repaired >= 7 ? 4 : this.repaired >= 3 ? 3 : this.t.lots.post ? 2 : 1 }
  /** Levels bought before version 4 keep the strength they had when that was more. */
  perk(l: LotId) { const d = lotData(l), n = this.t.lots[l]; return n ? Math.max(d.perks[Math.min(n, 3) - 1], (this.g.save.legacy.lots?.[l] ?? 0) * d.old) : 0 }
  /** Stamps from seasons finished before version 4, plus the bakery's better windows. */
  get bonus() { return 1 + this.perk('bakery') + TOWN.oldSeasonBonus * (this.g.save.legacy.seasons ?? 0) }
  get dayPetals() { return TOWN.petalsPerDay + this.perk('post') }
  cost(l: LotId) { const k = this.t.lots[l], d = lotData(l); return k >= 3 ? null : k ? { coins: TOWN.upgradeCoins[k - 1], petals: TOWN.upgradePetals[k - 1] } : { coins: d.coins, petals: d.petals } }
  lockedBy(l: LotId) { const n = lotData(l).needs; return n && !this.t.lots[n] ? n : null }
  canBuild(l: LotId) { const c = this.cost(l); return !!c && this.t.open && !this.lockedBy(l) && this.g.s.coins >= c.coins && this.t.petals >= c.petals }
  build(l: LotId) {
    const c = this.cost(l); if (!c || !this.t.open || this.lockedBy(l)) return false
    if (this.t.petals < c.petals) { this.emit({ type: 'poor', what: 'petals' }); return false }
    if (this.g.s.coins < c.coins) { this.emit({ type: 'poor', what: 'coins' }); return false }
    this.g.flow(-c.coins, 'repair'); this.t.petals -= c.petals; this.g.s.stats.petalOut += c.petals; this.t.lots[l]++
    if (l === 'bakery' && !this.t.extra) this.newExtra()
    this.emit({ type: 'built', lot: l, level: this.t.lots[l] }); return true
  }
  /** The whole street stands again and a feast was held on the square. The story is told; the shop simply goes on. */
  get finished() { return this.repaired >= LOTS.length && this.t.total.festivals > 0 }
  /** The one place the map points at. */
  get next(): LotId | null { return LOTS.find((l) => !this.t.lots[l] && !this.lockedBy(l)) ?? null }

  // ---- letters ----
  /** At most one letter is open. Neighbours write one per day; each new season starts with a letter too. */
  get letter(): Letter | null {
    const t = this.t, day = this.g.s.day; if (!t.lots.post) return null
    const s = `season/${t.season}`
    if (t.season > 0 && !t.letters[s] && this.specials.length) return { id: s, who: FRIENDS[t.season % FRIENDS.length].id, accept: [...this.specials, 'spring_posy'] }
    if (day < t.letterDay) return null
    const c = FRIENDS.find((x) => !t.letters[x.id]); if (!c || !c.accept!.some((r) => recipe(r).unlockDay <= day)) return null
    return { id: c.id, who: c.id, accept: c.accept! }
  }
  canMakeNow(id: string) { return this.stock(id) > 0 }
  /** Everything a letter's gift still needs, for the desk. */
  shortFor(id: string) { return Object.entries(recipe(id).inputs).map(([k, n]) => ({ crop: k, need: n, have: this.g.have(k), day: crop(k).unlockDay })) }
  /** The two gifts are both right, and they lead somewhere different: the dearer one touches the writer more, the simple one gets the whole street talking. */
  letterGain(l: Letter, gift: string) { const deep = priceOf(gift, 1) === Math.max(...l.accept.map((r) => priceOf(r, 1))); return deep ? TOWN.letterDeep : TOWN.letterLight }
  answer(gift: string) {
    const l = this.letter, g = this.g; if (!l || !l.accept.includes(gift)) return false
    if (!this.canMakeNow(gift)) { this.emit({ type: 'poor', what: 'gift' }); return false }
    if (!g.once('letter/' + l.id)) return false
    this.use(gift, 1); this.t.letters[l.id] = { gift, day: g.s.day }; if (l.id === l.who) this.t.letterDay = g.s.day + 1
    const coins = priceOf(gift, 1), { hearts, petals } = this.letterGain(l, gift); g.earn(coins, 'letter')
    this.emit({ type: 'answered', letter: l, gift, coins, hearts, petals }); g.love(l.who, hearts); this.gain(petals, 'letter'); return true
  }
  private newExtra() { const g = this.g, open = RECIPES.filter((r) => r.season === undefined && r.unlockDay <= g.s.day), r = rng(mix(g.s.seed, g.s.day, 77)); this.t.extra = { recipe: open[Math.floor(r() * open.length)].id, done: false } }
  /** The bakery's own order: no clock, no queue, a third more coins. */
  fillExtra() {
    const x = this.t.extra; if (!x || x.done || !this.t.lots.bakery) return false
    if (!this.canMakeNow(x.recipe)) { this.emit({ type: 'poor', what: 'gift' }); return false }
    this.use(x.recipe, 1); x.done = true; const coins = Math.round(priceOf(x.recipe, 1) * TOWN.extraBonus); this.g.earn(coins, 'bakery'); this.emit({ type: 'extra', recipe: x.recipe, coins }); this.gain(TOWN.petalsPerOrder, 'order'); return true
  }

  // ---- three small things a day. Each pays by itself when it is done, so the board is never a chore ----
  newDay() { this.dealTasks(); this.t.extra = null; if (this.t.lots.bakery) this.newExtra() }
  /** One for the shop, one for what today's guests really ask for, one for the hands. Drawn from the day's own seed, so a reload never changes them. */
  private dealTasks() {
    const g = this.g, day = g.s.day, r = rng(mix(g.s.seed, day, 55)), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)], orders = g.forecast(), made = perStation(orders), moods = orders.filter((o) => o.kind === 'mood').length
    // One less than the guests ask for, because a wish can change on the way.
    const wish = ([['bouquet', made.bench], ['jam', made.pot], ['tea', made.tea]] as [TaskKind, number][]).filter(([, n]) => n >= 2).map(([k, n]) => [k, Math.min(3, n - 1)] as [TaskKind, number])
    if (moods) wish.push(['mood', Math.min(2, moods)])
    const a = pick<[TaskKind, number]>([['deliver', Math.ceil(orders.length * 0.6)], ['harvest', day === 1 ? 10 : 12]]), b = pick(wish), c = pick<[TaskKind, number]>(day === 1 ? [['craft', 2]] : [['craft', Math.min(3, g.recipes.length)], ['swipe', 5], ['combo', 3]])
    const pay: Pick<Task, 'pay' | 'n'>[] = [{ pay: 'coins', n: Math.min(BAL.taskCoinsMax, BAL.taskCoins + BAL.taskCoinsPerDay * day) }, { pay: 'petals', n: BAL.taskPetals }, { pay: 'dew', n: BAL.taskDew }]
    this.t.tasks = [a, b, c].map(([kind, goal], i) => ({ kind, goal, have: kind === 'deliver' ? Math.min(goal - 1, g.s.ordersDone) : 0, ...pay[i], ...(kind === 'craft' ? { made: [] } : {}) }))
  }
  private count(kind: TaskKind, n = 1, what?: string) {
    this.t.tasks.forEach((q, i) => {
      if (q.done || q.kind !== kind) return
      if (what) { if (q.made!.includes(what)) return; q.made!.push(what) }
      this.settle(i, q.have + n)
    })
  }
  /** For tasks that ask for one good moment rather than a total. */
  private reach(kind: TaskKind, n: number) { this.t.tasks.forEach((q, i) => { if (!q.done && q.kind === kind && n > q.have) this.settle(i, n) }) }
  private settle(i: number, have: number) {
    const q = this.t.tasks[i], g = this.g; q.have = Math.min(q.goal, have)
    if (q.have < q.goal || !g.once(`day/${g.s.day}/task/${i}`)) return
    q.done = true
    if (q.pay === 'petals') this.gain(q.n, 'quest'); else if (q.pay === 'coins') g.flow(q.n, 'task'); else { g.s.dew += q.n; g.s.stats.dew.task += q.n }
    this.emit({ type: 'taskDone', i, task: q })
  }
  /** Called once by closeShop. */
  closeDay() { this.unlock(); this.gain(this.dayPetals, 'day') }
  get waiting() { return this.t.open && (!this.t.visited || this.canCelebrate || !!this.letter || LOTS.some((l) => !this.t.lots[l] && this.canBuild(l))) }

  // ---- the two games. Petals arrive while playing, so stopping early never costs anything ----
  private pay(r: { score: number; petals: number; stars?: number }, every: number, from: 'drop' | 'blocks') { const n = Math.min(TOWN.petalsPerRound, Math.floor(r.score / every) + (r.stars ?? 0)) - r.petals; if (n > 0) { r.petals += n; this.gain(n, from) } }
  private ended(game: 'drop' | 'blocks', score: number) { const best = score > this.t.best[game]; if (best) this.t.best[game] = score; this.t.total[game === 'drop' ? 'drops' : 'blocks']++; this.emit({ type: 'over', game, best }) }
  private keepBest() { for (const k of ['drop', 'blocks'] as const) this.t.best[k] = Math.max(this.t.best[k], this.t.runs[k]?.score ?? 0) }
  private seed(k: number) { const s = this.g.s; return mix(s.seed, s.day, s.time, this.t.total.drops, this.t.total.blocks, k) }
  startDrop() { this.keepBest(); return (this.t.runs.drop = newDrop(this.seed(1))) }
  startBlocks() { this.keepBest(); return (this.t.runs.blocks = newBlocks(this.seed(2))) }
  dropAt(x: number) { const r = this.t.runs.drop; return r && dropFruit(r, x) }
  stepDrop(dt: number) {
    const r = this.t.runs.drop; if (!r || r.over) return []
    const ev = stepDrop(r, dt); if (!ev.length) return ev
    this.pay(r, TOWN.dropPetalEvery, 'drop'); if (r.over) this.ended('drop', r.score)
    return ev
  }
  place(k: number, x: number, y: number) {
    const r = this.t.runs.blocks, p = r && place(r, k, x, y); if (!r || !p) return null
    r.stars = (r.stars ?? 0) + p.stars; this.pay(r, TOWN.blocksPetalEvery, 'blocks')
    if (r.over) this.ended('blocks', r.score)
    return p
  }
  /** Dewdrop help: shake the pot once per round, or trade the pieces in hand. */
  power(game: 'drop' | 'blocks') {
    const r = this.t.runs[game]; if (!r || r.over || (game === 'drop' && ((r as DropRun).shaken || !(r as DropRun).fruits.length))) return false
    if (this.g.s.dew < TOWN.powerDew) { this.emit({ type: 'poor', what: 'dew' }); return false }
    this.g.spendDew(TOWN.powerDew, 'games')
    if (game === 'drop') { shakePot(this.t.runs.drop!); this.t.runs.drop!.shaken = true }
    else { swapHand(this.t.runs.blocks!); if (r.over) this.ended('blocks', r.score) }
    return true
  }
}
/** Keeps only what can be trusted from a stored town. A damaged run is dropped; everything earned stays. */
export function readTown(raw: unknown, day: number): TownState {
  const d = newTown(); if (!raw || typeof raw !== 'object') return d
  const r = raw as Partial<TownState>, num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), n = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) => (num(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min)
  const drop = r.runs?.drop, blocks = r.runs?.blocks, known = (id: unknown) => RECIPES.some((x) => x.id === id), season = n(r.season)
  const seeded = <T extends { rng?: number }>(o: T, k: number) => ({ ...o, rng: num(o.rng) ? o.rng : mix(k, n(r.petals), n(r.season)) })
  return {
    open: !!r.open, visited: !!r.visited, petals: n(r.petals), season, points: n(r.points),
    // Before version 7 a season lasted until its feast. Those get at least three more days of the season they are in.
    seasonFrom: num(r.seasonFrom) ? Math.min(day, Math.max(day - BAL.seasonDays + 1, n(r.seasonFrom, 1))) : season ? day : Math.max(1, day - BAL.seasonDays + 3),
    feast: num(r.feast) ? Math.min(season, Math.floor(r.feast)) : -1, feasts: [0, 1, 2, 3].map((i) => (Array.isArray(r.feasts) ? n(r.feasts[i]) : Math.floor((season + 3 - i) / 4))), pack: n(r.pack), lots: Object.fromEntries(LOTS.map((l) => [l, n(r.lots?.[l], 0, 3)])) as Record<LotId, number>,
    tasks: (Array.isArray(r.tasks) ? r.tasks : []).filter((q) => q && TASKS.includes(q.kind) && num(q.goal) && num(q.have) && num(q.n) && ['coins', 'petals', 'dew'].includes(q.pay)).map((q) => ({ kind: q.kind, goal: n(q.goal, 1), have: n(q.have), pay: q.pay, n: n(q.n), ...(q.done ? { done: true } : {}), ...(q.kind === 'craft' ? { made: Array.isArray(q.made) ? q.made.filter(known) : [] } : {}) })),
    letters: Object.fromEntries(Object.entries(r.letters ?? {}).filter(([, v]) => v && known(v.gift))), letterDay: n(r.letterDay, 1), extra: r.extra && known(r.extra.recipe) ? { recipe: r.extra.recipe, done: !!r.extra.done } : null,
    best: { drop: n(r.best?.drop), blocks: n(r.best?.blocks) }, total: { delivered: n(r.total?.delivered), drops: n(r.total?.drops), blocks: n(r.total?.blocks), festivals: n(r.total?.festivals) },
    runs: {
      drop: drop && Array.isArray(drop.fruits) && num(drop.score) && drop.next in [0, 1, 2, 3] && drop.after in [0, 1, 2, 3] && drop.fruits.every((f) => f && num(f.x) && num(f.y) && num(f.vx) && num(f.vy) && f.tier in Array(10).fill(0)) ? seeded(drop, 11) as DropRun : null,
      blocks: blocks && Array.isArray(blocks.grid) && blocks.grid.length === 64 && Array.isArray(blocks.hand) && blocks.hand.length === 3 && num(blocks.score) ? seeded(blocks, 12) as BlocksRun : null,
    },
  }
}
