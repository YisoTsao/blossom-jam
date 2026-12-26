import data from '../data/town.json'
import { newBlocks, place, swapHand, type BlocksRun } from './blocks'
import { dropFruit, newDrop, shakePot, stepDrop, type DropRun } from './drop'
import type { Game } from './game'

export type LotId = 'bakery' | 'post' | 'cafe' | 'fountain' | 'mill'
export type QuestKind = 'deliver' | 'harvest' | 'craft' | 'dropTier' | 'dropScore' | 'lines' | 'blocksScore'
export interface Quest { kind: QuestKind; goal: number; have: number; petals: number }
export interface TownState {
  open: boolean; visited: boolean
  petals: number
  /** Seasons finished so far. The current one is season % 4, and it never runs out. */
  season: number; lots: Record<LotId, number>
  quests: Quest[]; questsDone: number
  best: { drop: number; blocks: number }
  runs: { drop: DropRun | null; blocks: BlocksRun | null }
  total: { delivered: number; drops: number; blocks: number }
}
export type TownEvent =
  | { type: 'petals'; amount: number; from: 'drop' | 'blocks' | 'quest' | 'day' }
  | { type: 'built'; lot: LotId; level: number } | { type: 'questDone'; kind: QuestKind } | { type: 'season'; season: number }
  | { type: 'opened' } | { type: 'over'; game: 'drop' | 'blocks'; best: boolean } | { type: 'poor'; what: 'coins' | 'petals' | 'dew' }
export const TOWN = data as unknown as Omit<typeof data, 'lots'> & { lots: { id: LotId; perk: number }[] }
export const LOTS = TOWN.lots.map((l) => l.id)
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
export const newTown = (): TownState => ({ open: false, visited: false, petals: 0, season: 0, lots: { bakery: 0, post: 0, cafe: 0, fountain: 0, mill: 0 }, quests: [], questsDone: 0, best: { drop: 0, blocks: 0 }, runs: { drop: null, blocks: null }, total: { delivered: 0, drops: 0, blocks: 0 } })

/** Everything outside the shop: rebuilding the town, the notice board, and the two endless games. */
export class Town {
  private listeners: ((e: TownEvent) => void)[] = []
  constructor(private g: Game, private random: () => number) {
    g.on((e) => {
      if (e.type === 'delivered') { this.t.total.delivered++; this.count('deliver', 1); this.unlock() }
      if (e.type === 'harvested') this.count('harvest', 1)
      if (e.type === 'craftStarted') this.count('craft', 1)
      if (e.type === 'phase' && e.phase === 'CLOSING') { this.unlock(); this.gain(this.dayPetals, 'day') }
    })
    this.unlock(); this.fillQuests()
  }
  on(f: (e: TownEvent) => void) { this.listeners.push(f) }
  private emit(e: TownEvent) { for (const f of this.listeners) f(e) }
  get t() { return this.g.s.town }
  private unlock() { if (!this.t.open && (this.g.s.day > 1 || this.g.s.ordersDone >= TOWN.openAfterOrders)) { this.t.open = true; this.emit({ type: 'opened' }) } }
  private gain(n: number, from: 'drop' | 'blocks' | 'quest' | 'day') { if (n > 0) { this.t.petals += n; this.emit({ type: 'petals', amount: n, from }) } }

  // ---- rebuilding ----
  get seasonIndex() { return this.t.season % 4 }
  get year() { return Math.floor(this.t.season / 4) + 1 }
  get built() { return LOTS.reduce((n, l) => n + this.t.lots[l], 0) }
  get finished() { return this.built === LOTS.length * 3 }
  perk(l: LotId) { return this.t.lots[l] * TOWN.lots.find((x) => x.id === l)!.perk }
  get dayPetals() { return TOWN.petalsPerDay + this.perk('post') }
  cost(l: LotId) {
    const k = this.t.lots[l]; if (k >= 3) return null
    return { coins: Math.round((TOWN.levelCoins[k] * (1 + TOWN.seasonCoins * this.t.season)) / 10) * 10, petals: Math.round(TOWN.levelPetals[k] * (1 + TOWN.seasonPetals * this.t.season)) }
  }
  canBuild(l: LotId) { const c = this.cost(l); return !!c && this.g.s.coins >= c.coins && this.t.petals >= c.petals }
  build(l: LotId) {
    const c = this.cost(l); if (!c) return false
    if (this.t.petals < c.petals) { this.emit({ type: 'poor', what: 'petals' }); return false }
    if (this.g.s.coins < c.coins) { this.emit({ type: 'poor', what: 'coins' }); return false }
    this.g.s.coins -= c.coins; this.t.petals -= c.petals; this.t.lots[l]++
    this.emit({ type: 'built', lot: l, level: this.t.lots[l] }); return true
  }
  /** Ends a finished season. Coins, petals, shop, decorations and records stay; the next town quarter starts empty. */
  nextSeason() {
    if (!this.finished) return false
    this.t.season++; for (const l of LOTS) this.t.lots[l] = 0
    this.g.s.dew += TOWN.festivalDew
    this.emit({ type: 'season', season: this.t.season }); return true
  }

  // ---- notice board: three requests, and a new one the moment one is handed in ----
  private fillQuests() {
    const q = this.t.quests
    while (q.length < 3) {
      const free = TOWN.quests.filter((d) => !q.some((x) => x.kind === d.kind)), d = free[Math.min(free.length - 1, Math.floor(this.random() * free.length))], step = Math.min(12, Math.floor(this.t.questsDone / 4))
      q.push({ kind: d.kind as QuestKind, goal: Math.min(d.max ?? Infinity, d.base + d.grow * step), have: 0, petals: d.petals + Math.floor(step / 2) })
    }
  }
  private count(kind: QuestKind, n: number, best = false) {
    const q = this.t.quests.find((x) => x.kind === kind); if (!q || q.have >= q.goal) return
    q.have = Math.min(q.goal, best ? Math.max(q.have, n) : q.have + n)
    if (q.have >= q.goal) this.emit({ type: 'questDone', kind })
  }
  get claimable() { return this.t.quests.some((q) => q.have >= q.goal) }
  claim(i: number) { const q = this.t.quests[i]; if (!q || q.have < q.goal) return false; this.t.quests.splice(i, 1); this.t.questsDone++; this.fillQuests(); this.gain(q.petals, 'quest'); return true }
  get waiting() { return this.t.open && (!this.t.visited || this.claimable || this.finished || LOTS.some((l) => this.canBuild(l))) }

  // ---- the two games. Petals arrive while playing, so stopping early never costs anything ----
  private pay(r: { score: number; petals: number }, every: number, from: 'drop' | 'blocks') { const due = Math.floor(r.score / every) - r.petals; if (due > 0) { r.petals += due; this.gain(due, from) } }
  private ended(game: 'drop' | 'blocks', score: number) { const best = score > this.t.best[game]; if (best) this.t.best[game] = score; this.t.total[game === 'drop' ? 'drops' : 'blocks']++; this.emit({ type: 'over', game, best }) }
  private keepBest() { for (const k of ['drop', 'blocks'] as const) this.t.best[k] = Math.max(this.t.best[k], this.t.runs[k]?.score ?? 0) }
  startDrop() { this.keepBest(); return (this.t.runs.drop = newDrop(this.random)) }
  startBlocks() { this.keepBest(); return (this.t.runs.blocks = newBlocks(this.random)) }
  dropAt(x: number) { const r = this.t.runs.drop; return r && dropFruit(r, x, this.random) }
  stepDrop(dt: number) {
    const r = this.t.runs.drop; if (!r || r.over) return []
    const ev = stepDrop(r, dt); if (!ev.length) return ev
    this.pay(r, TOWN.dropPetalEvery, 'drop'); this.count('dropTier', r.bestTier + 1, true); this.count('dropScore', r.score, true)
    if (r.over) this.ended('drop', r.score)
    return ev
  }
  place(k: number, x: number, y: number) {
    const r = this.t.runs.blocks, p = r && place(r, k, x, y, this.random); if (!r || !p) return null
    this.pay(r, TOWN.blocksPetalEvery, 'blocks'); this.gain(p.stars, 'blocks'); this.count('lines', p.lines); this.count('blocksScore', r.score, true)
    if (r.over) this.ended('blocks', r.score)
    return p
  }
  /** Dewdrop help: shake the pot, or trade the pieces in hand. */
  power(game: 'drop' | 'blocks') {
    const r = this.t.runs[game]; if (!r || r.over) return false
    if (this.g.s.dew < TOWN.powerDew) { this.emit({ type: 'poor', what: 'dew' }); return false }
    this.g.s.dew -= TOWN.powerDew
    if (game === 'drop') shakePot(this.t.runs.drop!, this.random)
    else { swapHand(this.t.runs.blocks!, this.random); if (r.over) this.ended('blocks', r.score) }
    return true
  }
}
/** Keeps only what can be trusted from a stored town. A damaged run is dropped; everything earned stays. */
export function readTown(raw: unknown): TownState {
  const d = newTown(); if (!raw || typeof raw !== 'object') return d
  const r = raw as Partial<TownState>, n = (v: unknown, min = 0, max = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min)
  const kinds = TOWN.quests.map((q) => q.kind as string), drop = r.runs?.drop, blocks = r.runs?.blocks, num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  return {
    open: !!r.open, visited: !!r.visited, petals: n(r.petals), season: n(r.season), lots: Object.fromEntries(LOTS.map((l) => [l, n(r.lots?.[l], 0, 3)])) as Record<LotId, number>,
    quests: Array.isArray(r.quests) ? r.quests.filter((q) => q && kinds.includes(q.kind) && num(q.goal) && num(q.have) && num(q.petals)).slice(0, 3) : [], questsDone: n(r.questsDone),
    best: { drop: n(r.best?.drop), blocks: n(r.best?.blocks) }, total: { delivered: n(r.total?.delivered), drops: n(r.total?.drops), blocks: n(r.total?.blocks) },
    runs: {
      drop: drop && Array.isArray(drop.fruits) && num(drop.score) && drop.next in [0, 1, 2, 3] && drop.after in [0, 1, 2, 3] && drop.fruits.every((f) => f && num(f.x) && num(f.y) && num(f.vx) && num(f.vy) && f.tier in Array(10).fill(0)) ? drop : null,
      blocks: blocks && Array.isArray(blocks.grid) && blocks.grid.length === 64 && Array.isArray(blocks.hand) && blocks.hand.length === 3 && num(blocks.score) ? blocks : null,
    },
  }
}
