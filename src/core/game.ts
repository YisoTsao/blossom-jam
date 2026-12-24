import { BAL, CROPS, CUSTOMERS, DECOR, MOODS, RECIPES, basePrice, crop, customer, decorItem, featuredMood, orderPrice, ordersForDay, recipe } from './data'
import { emptyStats } from './save'
import type { DecorSlot, GameEvent, Mood, Order, Product, Recipe, SaveState, StationId } from './types'

export type Stage = 'empty' | 'sprout' | 'bud' | 'ripe'
export interface GameOptions { now: () => number; random?: () => number; today?: () => string }

/** All rules live here. No Phaser, no DOM: views send commands and listen to events. */
export class Game {
  private listeners: ((e: GameEvent) => void)[] = []
  private now: () => number
  private random: () => number
  private today: () => string
  constructor(public s: SaveState, o: GameOptions) {
    this.now = o.now
    this.random = o.random ?? Math.random
    this.today = o.today ?? (() => { const d = new Date(o.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` })
  }
  on(f: (e: GameEvent) => void) { this.listeners.push(f); return () => { this.listeners = this.listeners.filter((x) => x !== f) } }
  private emit(e: GameEvent) { for (const f of [...this.listeners]) f(e) }
  private block(reason: 'ingredients' | 'station' | 'shelf' | 'coins' | 'dew') { this.emit({ type: 'blocked', reason }); return false }

  // ---- queries ----
  get total() { return ordersForDay(this.s.day) }
  get crops() { return CROPS.filter((c) => c.unlockDay <= this.s.day) }
  get recipes() { return RECIPES.filter((r) => r.unlockDay <= this.s.day) }
  get mergeOpen() { return this.s.day >= BAL.mergeFromDay }
  get featured() { return featuredMood(this.s.day) }
  progress(i: number) { const p = this.s.plots[i]; return p.crop ? Math.min(1, Math.max(0, (this.now() - p.plantedAt) / p.growMs)) : 0 }
  stage(i: number): Stage { if (!this.s.plots[i].crop) return 'empty'; const k = this.progress(i); return k >= 1 ? 'ripe' : k >= 0.4 ? 'bud' : 'sprout' }
  jobProgress(st: StationId, slot: number) { const j = this.s.jobs[st][slot]; return j ? Math.min(1, Math.max(0, (this.now() - j.startedAt) / (recipe(j.recipe).craftSec * 1000))) : 0 }
  canCraft(r: Recipe) { return Object.entries(r.inputs).every(([k, n]) => (this.s.inventory[k] ?? 0) >= n) }
  friendshipStep(id: string) { const f = this.s.friendship[id] ?? 0; return BAL.friendshipSteps.filter((n) => f >= n).length }
  completeTheme(): string | null {
    const c: Record<string, number> = {}
    for (const id of Object.values(this.s.decor.equipped)) { const t = id && decorItem(id).theme; if (t) c[t] = (c[t] ?? 0) + 1 }
    return Object.keys(c).find((t) => c[t] >= 3) ?? null
  }

  // ---- garden ----
  plant(i: number, id: string) {
    const p = this.s.plots[i], c = crop(id)
    if (i >= this.s.plotCount || p.crop || c.unlockDay > this.s.day) return false
    p.crop = id; p.last = id; p.plantedAt = this.now(); p.growMs = c.growSec * 1000 * (this.s.sprinkler ? BAL.sprinklerGrowth : 1)
    this.emit({ type: 'planted', plot: i, crop: id })
    return true
  }
  replantAll() { let n = 0; for (let i = 0; i < this.s.plotCount; i++) { const l = this.s.plots[i].last; if (!this.s.plots[i].crop && l && this.plant(i, l)) n++ } return n }
  /** combo: how many plots this swipe has harvested so far, including this one. */
  harvest(i: number, combo: number) {
    if (this.stage(i) !== 'ripe') return false
    const p = this.s.plots[i], id = p.crop!
    p.crop = null; p.last = id
    this.s.inventory[id] = (this.s.inventory[id] ?? 0) + 1
    if (!this.s.codex.crops.includes(id)) this.s.codex.crops.push(id)
    this.s.stats.bestCombo = Math.max(this.s.stats.bestCombo, combo)
    this.emit({ type: 'harvested', plot: i, crop: id, combo })
    if (combo === BAL.comboForDew && this.s.dewToday < BAL.dewPerDay) { this.s.dewToday++; this.s.dew++; this.emit({ type: 'dew', amount: 1 }) }
    return true
  }

  // ---- crafting ----
  craft(id: string) {
    const r = recipe(id), jobs = this.s.jobs[r.station], cap = this.s.stations[r.station]
    if (r.unlockDay > this.s.day) return false
    if (!this.canCraft(r)) return this.block('ingredients')
    let slot = jobs.findIndex((j, i) => i < cap && !j)
    if (slot < 0) { // hand over a finished product first, so one tap keeps the bench moving
      const done = jobs.findIndex((_, i) => i < cap && this.jobProgress(r.station, i) >= 1)
      if (done < 0) return this.block('station')
      if (!this.collect(r.station, done)) return false
      slot = done
    }
    for (const [k, n] of Object.entries(r.inputs)) this.s.inventory[k] -= n
    jobs[slot] = { recipe: id, startedAt: this.now() }
    this.emit({ type: 'craftStarted', station: r.station, slot, recipe: id })
    return true
  }
  collect(st: StationId, slot: number) {
    const j = this.s.jobs[st][slot]
    if (!j || this.jobProgress(st, slot) < 1) return false
    const at = this.s.shelf.indexOf(null)
    if (at < 0) return this.block('shelf')
    this.s.shelf[at] = { recipe: j.recipe, tier: 1 }
    this.s.jobs[st][slot] = null
    if (!this.s.codex.products.includes(j.recipe + ':1')) this.s.codex.products.push(j.recipe + ':1')
    this.emit({ type: 'craftCollected', station: st, slot, recipe: j.recipe, shelf: at })
    return true
  }
  canMerge(a: number, b: number) { const x = this.s.shelf[a], y = this.s.shelf[b]; return this.mergeOpen && a !== b && !!x && !!y && x.tier === 1 && y.tier === 1 && x.recipe === y.recipe }
  merge(from: number, to: number) {
    if (!this.canMerge(from, to)) return false
    const id = this.s.shelf[from]!.recipe
    this.s.shelf[from] = null; this.s.shelf[to] = { recipe: id, tier: 2 }
    if (!this.s.codex.products.includes(id + ':2')) this.s.codex.products.push(id + ':2')
    this.emit({ type: 'merged', from, to, recipe: id })
    return true
  }
  moveShelf(from: number, to: number) { const s = this.s.shelf; if (from === to || !s[from] || s[to]) return false; s[to] = s[from]; s[from] = null; this.emit({ type: 'state' }); return true }
  /** Always leaves a way out of a full shelf; half price so orders stay the better deal. */
  sellShelf(i: number) {
    const p = this.s.shelf[i]; if (!p) return false
    const c = Math.floor(basePrice(p.recipe, p.tier) * BAL.quickSellMultiplier)
    this.s.shelf[i] = null; this.earn(c); this.emit({ type: 'sold', shelf: i, coins: c }); return true
  }
  private earn(c: number) { this.s.coins += c; this.s.stats.income += c }

  // ---- orders ----
  get waiting() { return this.s.orders.filter(Boolean).length }
  /** Fills one free counter slot; returns false when nobody else should come yet. */
  spawnOrder() {
    const s = this.s
    if (s.phase !== 'SERVICE' || s.ordersSpawned >= this.total) return false
    const limit = s.day === 1 ? (s.ordersDone === 0 ? 1 : 2) : BAL.maxCustomers
    if (this.waiting >= limit) return false
    const free = s.orders.indexOf(null); if (free < 0) return false
    const slot = s.day === 1 && s.ordersSpawned === 0 ? 1 : free
    const o = this.makeOrder(s.ordersSpawned)
    s.orders[slot] = o; s.ordersSpawned++
    this.emit({ type: 'orderArrived', slot, order: o })
    return true
  }
  private pick<T>(a: T[]): T { return a[Math.min(a.length - 1, Math.floor(this.random() * a.length))] }
  /** Newer recipes are asked for more often. */
  private pickRecipe(): Recipe { const l = this.recipes, w = l.map((r) => 1 + 3 * Math.max(0, 1 - (this.s.day - r.unlockDay) / 4)); let k = this.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < l.length; i++) { k -= w[i]; if (k <= 0) return l[i] } return l[l.length - 1] }
  private makeOrder(n: number): Order {
    const s = this.s, uid = s.nextUid++, here = s.orders.filter(Boolean).map((o) => o!.customer)
    const line = () => Math.min(BAL.linesPerMood - 1, Math.floor(this.random() * BAL.linesPerMood))
    if (s.day === 1) { const c = ['mochi', 'poppy', 'bruno', 'hamster', 'mochi'][n]; return { uid, customer: c, kind: 'item', recipe: n % 2 ? 'strawberry_jam' : 'spring_posy', tier: 1 } }
    const openMoods = MOODS.filter((m) => this.recipes.some((r) => r.moods.includes(m)))
    const regulars = CUSTOMERS.filter((c) => c.regular && !here.includes(c.id)), others = CUSTOMERS.filter((c) => !c.regular && !here.includes(c.id))
    let who = s.day === BAL.festivalDay && n < 3 ? CUSTOMERS[n] : (this.random() < 0.55 && regulars.length) || !others.length ? this.pick(regulars) : this.pick(others)
    if (here.includes(who.id)) who = this.pick(others)
    if (s.day >= BAL.moodOrderFromDay && s.wishDate !== this.today() && n === 2) return { uid, customer: who.id, kind: 'mood', mood: this.pick(openMoods), line: line(), tier: 1, wish: true }
    if (s.day >= BAL.moodOrderFromDay && this.random() < BAL.moodOrderChance) {
      const own = who.moods.filter((m) => openMoods.includes(m)), f = this.featured
      const mood = f && this.random() < 0.35 ? f : own.length && this.random() < 0.7 ? this.pick(own) : this.pick(openMoods)
      return { uid, customer: who.id, kind: 'mood', mood, line: line(), tier: 1 }
    }
    return { uid, customer: who.id, kind: 'item', recipe: this.pickRecipe().id, tier: this.mergeOpen && n % BAL.refinedOrderEvery === BAL.refinedOrderEvery - 1 ? 2 : 1 }
  }
  accepts(o: Order, p: Product) { return o.kind === 'mood' || (o.recipe === p.recipe && p.tier >= o.tier) }
  /** Shelf index that fulfils a named order, or -1. Mood orders never auto-pick. */
  matchFor(slot: number) { const o = this.s.orders[slot]; if (!o || o.kind === 'mood') return -1; const exact = this.s.shelf.findIndex((p) => p && p.recipe === o.recipe && p.tier === o.tier); return exact >= 0 ? exact : -1 }
  quote(o: Order, p: Product) {
    const right = o.kind === 'mood' && recipe(p.recipe).moods.includes(o.mood!)
    const full = right || (o.kind === 'item' && p.tier === o.tier)
    const featured = !!this.featured && (o.mood ?? null) === this.featured && right
    return { result: (o.kind === 'item' ? 'exact' : right ? 'right' : 'other') as 'exact' | 'right' | 'other', coins: full ? orderPrice(p.recipe, p.tier) : basePrice(p.recipe, p.tier), hearts: (right ? 2 : 1) * (featured ? 2 : 1), featured }
  }
  deliver(slot: number, shelf: number) {
    const s = this.s, o = s.orders[slot], p = s.shelf[shelf]
    if (!o || s.phase !== 'SERVICE') return false
    if (!p) { this.emit({ type: 'refused', slot, reason: 'empty' }); return false }
    if (!this.accepts(o, p)) { this.emit({ type: 'refused', slot, reason: 'wrong' }); return false }
    const q = this.quote(o, p)
    s.shelf[shelf] = null; s.orders[slot] = null; s.ordersDone++
    this.earn(q.coins); s.hearts += q.hearts; s.stats.hearts += q.hearts; s.stats.delivered++
    if (o.kind === 'mood') for (const m of recipe(p.recipe).moods) if (!s.codex.moods.includes(m)) s.codex.moods.push(m)
    if (q.result === 'right') s.stats.moodRight++
    this.emit({ type: 'delivered', slot, order: o, product: p, ...q, shelf })
    if (o.wish && q.result === 'right') { s.wishDate = this.today(); s.stickers[o.mood!] = (s.stickers[o.mood!] ?? 0) + 1; this.emit({ type: 'sticker', mood: o.mood! }) }
    const c = customer(o.customer)
    if (c.regular) {
      const before = this.friendshipStep(c.id)
      s.friendship[c.id] = (s.friendship[c.id] ?? 0) + q.hearts
      s.stats.friends[c.id] = (s.stats.friends[c.id] ?? 0) + q.hearts
      for (let k = before + 1; k <= this.friendshipStep(c.id); k++) {
        s.codex.stories.push(`${c.id}:${k}`)
        const gift = k === BAL.friendshipSteps.length ? c.gift : undefined
        if (gift && !s.decor.owned.includes(gift)) s.decor.owned.push(gift)
        this.emit({ type: 'story', customer: c.id, step: k, gift })
      }
    }
    return true
  }
  get dayFinished() { return this.s.phase === 'SERVICE' && this.s.ordersDone >= this.total }

  // ---- day cycle ----
  closeShop() {
    if (!this.dayFinished) return false
    const s = this.s
    for (const c of CROPS) { const extra = (s.inventory[c.id] ?? 0) - BAL.keepIngredients; if (extra > 0) { s.inventory[c.id] -= extra; s.stats.rawSold += extra * c.sell; this.earn(extra * c.sell) } }
    s.phase = 'CLOSING'; s.lastIncome = s.stats.income; this.emit({ type: 'phase', phase: 'CLOSING' }); return true
  }
  nextDay() {
    const s = this.s; if (s.phase !== 'CLOSING') return false
    s.day++; s.phase = 'MORNING'; s.ordersDone = 0; s.ordersSpawned = 0; s.orders = [null, null, null]; s.dewToday = 0; s.sprinkler = false; s.stats = emptyStats()
    this.emit({ type: 'phase', phase: 'MORNING' }); return true
  }
  openShop() { if (this.s.phase !== 'MORNING') return false; this.s.phase = 'SERVICE'; this.emit({ type: 'phase', phase: 'SERVICE' }); return true }
  private spendDew(n: number) { if (this.s.dew < n) return this.block('dew'); this.s.dew -= n; return true }
  /** paid = 'ad' after a finished video, 'dew' to use dewdrops instead. */
  useSprinkler(paid: 'ad' | 'dew') {
    const s = this.s; if (s.phase !== 'MORNING' || s.sprinkler || (paid === 'dew' && !this.spendDew(BAL.sprinklerDew))) return false
    s.sprinkler = true; const now = this.now()
    for (const p of s.plots) if (p.crop) { const left = p.plantedAt + p.growMs - now; if (left > 0) p.growMs -= left * (1 - BAL.sprinklerGrowth) }
    this.emit({ type: 'upgraded', what: 'sprinkler' }); return true
  }
  get tipAmount() { return Math.floor(this.s.lastIncome * BAL.tipShare) }
  takeTip(paid: 'ad' | 'dew') { const s = this.s; if (s.phase !== 'CLOSING' || s.stats.tipTaken || (paid === 'dew' && !this.spendDew(BAL.tipDew))) return false; s.stats.tipTaken = true; s.coins += this.tipAmount; this.emit({ type: 'upgraded', what: 'tip' }); return true }

  // ---- shop ----
  get plotUpgrade() { return BAL.plotUpgrades.find((u) => u.to > this.s.plotCount) ?? null }
  private pay(c: number) { if (this.s.coins < c) return this.block('coins'); this.s.coins -= c; return true }
  buyPlots() { const u = this.plotUpgrade; if (!u || !this.pay(u.price)) return false; this.s.plotCount = u.to; this.emit({ type: 'upgraded', what: 'plots' }); return true }
  buyStation(st: StationId) { if (this.s.stations[st] >= 2 || !this.pay(BAL.stationUpgrades[st])) return false; this.s.stations[st] = 2; this.emit({ type: 'upgraded', what: st }); return true }
  chooseDecor(id: string) {
    const d = decorItem(id), own = this.s.decor.owned.includes(id)
    if (!own && (d.gift || !this.pay(d.price))) return false
    if (!own) this.s.decor.owned.push(id)
    if (own && d.slot === 'ground' && this.s.decor.equipped.ground === id) delete this.s.decor.equipped.ground
    else this.s.decor.equipped[d.slot as DecorSlot] = id
    this.emit({ type: 'decor', id, bought: !own }); return true
  }

  // ---- coming back ----
  /** Gift waiting after four hours away. Going backwards in time counts as zero. */
  offlineBasket() {
    const away = Math.max(0, this.now() - this.s.lastSeenAt)
    return away >= BAL.basketHours * 3600e3 ? { dew: BAL.basketDew, coins: Math.floor(this.s.lastIncome * BAL.basketShare) } : null
  }
  claimBasket(b: { dew: number; coins: number }, triple: 'no' | 'ad' | 'dew') { if (triple === 'dew' && !this.spendDew(BAL.basketTripleDew)) return false; this.s.dew += b.dew; this.s.coins += b.coins * (triple === 'no' ? 1 : 3); this.s.lastSeenAt = this.now(); this.emit({ type: 'state' }); return true }
  touch() { this.s.lastSeenAt = Math.max(this.s.lastSeenAt, this.now()) }
  get codexShare() {
    const s = this.s, have = s.codex.crops.length + s.codex.products.length + s.codex.stories.length + s.codex.moods.length
    return have / (CROPS.length + RECIPES.length * 2 + 9 + MOODS.length)
  }
  static decorForSale() { return DECOR }
  tomorrow() { const d = this.s.day + 1; return { crop: CROPS.find((c) => c.unlockDay === d) ?? null, recipe: RECIPES.find((r) => r.unlockDay === d) ?? null } }
  moodKnown(m: Mood) { return this.s.codex.moods.includes(m) }
}
