import { BAL, CROPS, CUSTOMERS, DECOR, MOODS, RECIPES, basePrice, crop, customer, decorItem, featuredMood, orderPrice, ordersForDay, recipe } from './data'
import { emptyStats } from './save'
import { TOWN, Town } from './town'
import type { DecorSlot, GameEvent, Mood, Order, Product, Recipe, SaveState, StationId } from './types'

export type Stage = 'empty' | 'sprout' | 'bud' | 'ripe'
export interface GameOptions { now: () => number; random?: () => number; today?: () => string }

/** All rules live here. No Phaser, no DOM: views send commands and listen to events. */
export class Game {
  private listeners: ((e: GameEvent) => void)[] = []
  private real: () => number
  private pausedAt: number | null = null
  private now = () => this.pausedAt ?? this.real()
  private random: () => number
  private today: () => string
  private growing = false
  readonly town: Town
  constructor(public s: SaveState, o: GameOptions) {
    this.real = o.now
    this.random = o.random ?? Math.random
    this.today = o.today ?? (() => { const d = new Date(o.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` })
    this.town = new Town(this, this.random)
  }
  on(f: (e: GameEvent) => void) { this.listeners.push(f); return () => { this.listeners = this.listeners.filter((x) => x !== f) } }
  private emit(e: GameEvent) { for (const f of [...this.listeners]) f(e) }
  private block(reason: 'ingredients' | 'station' | 'shelf' | 'coins' | 'seed' | 'dew', crop?: string) { this.emit({ type: 'blocked', reason, crop }); return false }

  // ---- pause: growth, crafting, patience and combo all stand still while a panel is open ----
  get isPaused() { return this.pausedAt !== null }
  /** growing: the player is elsewhere in town. Guests and the combo wait, but crops and crafts carry on. */
  setPaused(on: boolean, growing = false) {
    if (on === this.isPaused && growing === this.growing) return
    if (this.isPaused) { this.settle(); this.pausedAt = null }
    if (on) this.pausedAt = this.real()
    this.growing = on && growing
  }
  /** Moves every running timer past the time spent paused, so the state is safe to save at any moment. */
  settle() {
    if (this.pausedAt === null) return
    const ms = this.real() - this.pausedAt, s = this.s; this.pausedAt += ms
    if (!this.growing) { for (const p of s.plots) if (p.crop) p.plantedAt += ms; for (const j of [...s.jobs.bench, ...s.jobs.pot]) if (j) j.startedAt += ms }
    for (const o of s.orders) if (o?.arrivedAt !== undefined) o.arrivedAt += ms
    s.lastDeliverAt += ms
  }

  // ---- queries ----
  get total() { return ordersForDay(this.s.day) }
  get crops() { return CROPS.filter((c) => c.unlockDay <= this.s.day) }
  get recipes() { return RECIPES.filter((r) => r.unlockDay <= this.s.day) }
  get mergeOpen() { return this.s.day >= BAL.mergeFromDay }
  get featured() { return featuredMood(this.s.day) }
  progress(i: number) { const p = this.s.plots[i]; return p.crop ? Math.min(1, Math.max(0, (this.now() - p.plantedAt) / p.growMs)) : 0 }
  stage(i: number): Stage { if (!this.s.plots[i].crop) return 'empty'; const k = this.progress(i); return k >= 1 ? 'ripe' : k >= 0.4 ? 'bud' : 'sprout' }
  private craftSec(id: string) { return recipe(id).craftSec * (1 - this.town.perk('mill')) }
  jobProgress(st: StationId, slot: number) { const j = this.s.jobs[st][slot]; return j ? Math.min(1, Math.max(0, (this.now() - j.startedAt) / (this.craftSec(j.recipe) * 1000))) : 0 }
  jobLeft(st: StationId, slot: number) { const j = this.s.jobs[st][slot]; return j ? Math.max(0, this.craftSec(j.recipe) - (this.now() - j.startedAt) / 1000) : 0 }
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
    if (this.s.coins < c.seed) this.rescue()
    if (this.s.coins < c.seed) return this.block('seed', id)
    this.s.coins -= c.seed; this.s.stats.seeds += c.seed
    p.crop = id; p.last = id; p.plantedAt = this.now(); p.growMs = c.growSec * 1000 * (1 - this.town.perk('fountain')) * (this.s.sprinkler ? BAL.sprinklerGrowth : 1)
    this.emit({ type: 'planted', plot: i, crop: id, cost: c.seed })
    return true
  }
  /** Never a dead end: with no coins, crops, ingredients or gifts left, a neighbour lends a little seed money. */
  private rescue() {
    const s = this.s
    if (s.coins >= Math.min(...CROPS.map((c) => c.seed)) || s.plots.some((p) => p.crop) || s.shelf.some(Boolean) || [...s.jobs.bench, ...s.jobs.pot].some(Boolean) || this.recipes.some((r) => this.canCraft(r))) return
    s.coins += BAL.rescueCoins; this.emit({ type: 'rescue', coins: BAL.rescueCoins })
  }
  /** Empty plots that remember what grew there. */
  get replantable() { return this.s.plots.flatMap((p, i) => (i < this.s.plotCount && !p.crop && p.last ? [i] : [])) }
  /** Plants as many remembered crops as the purse allows. */
  replantAll() {
    let planted = 0, missed = 0, cost = 0
    const list = this.replantable; if (list.length) this.rescue()
    for (const i of list) { const l = this.s.plots[i].last!, c = crop(l).seed; if (this.s.coins < c) missed++; else if (this.plant(i, l)) { planted++; cost += c } }
    if (missed && !planted) this.block('seed', this.s.plots[list[0]].last!)
    return { planted, missed, cost }
  }
  /** combo: how many plots this swipe has harvested so far, including this one. */
  harvest(i: number, combo: number) {
    if (this.stage(i) !== 'ripe') return false
    const p = this.s.plots[i], id = p.crop!
    p.crop = null; p.last = id
    this.s.inventory[id] = (this.s.inventory[id] ?? 0) + 1
    if (!this.s.codex.crops.includes(id)) this.s.codex.crops.push(id)
    this.s.stats.bestCombo = Math.max(this.s.stats.bestCombo, combo)
    this.emit({ type: 'harvested', plot: i, crop: id, combo })
    if (combo === BAL.comboForDew && this.s.dewToday < BAL.dewPerDay) { this.s.dewToday++; this.s.dew++; this.s.stats.dew.swipe++; this.emit({ type: 'dew', amount: 1 }) }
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
  get freeSlot() { return this.s.shelf.findIndex((p, i) => !p && i < this.s.shelfOpen) }
  collect(st: StationId, slot: number) {
    const j = this.s.jobs[st][slot]
    if (!j || this.jobProgress(st, slot) < 1) return false
    const at = this.freeSlot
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
  moveShelf(from: number, to: number) { const s = this.s.shelf; if (from === to || !s[from] || s[to] || to >= this.s.shelfOpen) return false; s[to] = s[from]; s[from] = null; this.emit({ type: 'state' }); return true }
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
    const o = this.makeOrder(s.ordersSpawned); o.arrivedAt = this.now()
    s.orders[slot] = o; s.ordersSpawned++
    this.emit({ type: 'orderArrived', slot, order: o })
    return true
  }
  private pick<T>(a: T[]): T { return a[Math.min(a.length - 1, Math.floor(this.random() * a.length))] }
  /** Newer recipes are asked for more often. */
  private pickRecipe(): Recipe { const l = this.recipes, w = l.map((r) => 1 + 3 * Math.max(0, 1 - (this.s.day - r.unlockDay) / 4)); let k = this.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < l.length; i++) { k -= w[i]; if (k <= 0) return l[i] } return l[l.length - 1] }
  /** The first day with big orders shows two of them; later they come round regularly. */
  private isBigTurn(n: number) { const d = this.s.day; return d === BAL.bigOrderFromDay ? n === 2 || n === 5 : d > BAL.bigOrderFromDay && n % BAL.bigOrderEvery === 3 }
  private makeOrder(n: number): Order {
    const s = this.s, uid = s.nextUid++, here = s.orders.filter(Boolean).map((o) => o!.customer)
    const line = () => Math.min(BAL.linesPerMood - 1, Math.floor(this.random() * BAL.linesPerMood))
    if (s.day === 1) { const c = ['mochi', 'poppy', 'bruno', 'hamster', 'mochi'][n]; return { uid, customer: c, kind: 'item', recipe: n % 2 ? 'strawberry_jam' : 'spring_posy', tier: 1 } }
    const openMoods = MOODS.filter((m) => this.recipes.some((r) => r.moods.includes(m)))
    const regulars = CUSTOMERS.filter((c) => c.regular && !here.includes(c.id)), others = CUSTOMERS.filter((c) => !c.regular && !here.includes(c.id))
    let who = s.day === BAL.festivalDay && n < 3 ? CUSTOMERS[n] : (this.random() < 0.55 && regulars.length) || !others.length ? this.pick(regulars) : this.pick(others)
    if (here.includes(who.id)) who = this.pick(others)
    if (s.day >= BAL.moodOrderFromDay && s.wishDate !== this.today() && n === 2) return { uid, customer: who.id, kind: 'mood', mood: this.pick(openMoods), line: line(), tier: 1, wish: true }
    if (this.isBigTurn(n)) return { uid, customer: who.id, kind: 'big', items: [this.pickRecipe().id, this.pickRecipe().id], got: [false, false], tier: 1 }
    if (s.day >= BAL.moodOrderFromDay && this.random() < BAL.moodOrderChance) {
      const own = who.moods.filter((m) => openMoods.includes(m)), f = this.featured
      const mood = f && this.random() < 0.35 ? f : own.length && this.random() < 0.7 ? this.pick(own) : this.pick(openMoods)
      return { uid, customer: who.id, kind: 'mood', mood, line: line(), tier: 1 }
    }
    return { uid, customer: who.id, kind: 'item', recipe: this.pickRecipe().id, tier: this.mergeOpen && n % BAL.refinedOrderEvery === BAL.refinedOrderEvery - 1 ? 2 : 1 }
  }
  /** What this order still waits for. Mood orders have no fixed answer. */
  wants(o: Order): Product[] { return o.kind === 'mood' ? [] : o.kind === 'big' ? o.items!.flatMap((r, i) => (o.got![i] ? [] : [{ recipe: r, tier: 1 as const }])) : [{ recipe: o.recipe!, tier: o.tier }] }
  accepts(o: Order, p: Product) { return o.kind === 'mood' || (o.kind === 'big' ? this.wants(o).some((w) => w.recipe === p.recipe && p.tier === 1) : o.recipe === p.recipe && p.tier >= o.tier) }
  /** Shelf index that fulfils a named order, or -1. Mood orders never auto-pick. */
  matchFor(slot: number) { const o = this.s.orders[slot]; if (!o) return -1; const w = this.wants(o); return this.s.shelf.findIndex((p) => p && w.some((x) => p.recipe === x.recipe && p.tier === x.tier)) }
  /** Why an order cannot be handed over yet: finished but not shelved, still being made, or not started. */
  missingStep(o: Order): 'shelve' | 'making' | 'make' {
    const w = this.wants(o); let making = false
    for (const st of ['bench', 'pot'] as const) for (const k of [0, 1]) { const j = this.s.jobs[st][k]; if (j && (o.kind === 'mood' || w.some((x) => x.recipe === j.recipe))) { if (this.jobProgress(st, k) >= 1) return 'shelve'; making = true } }
    return making ? 'making' : 'make'
  }
  /** Seconds until the first and the second heart run out. */
  patienceTimes(o: Order): [number, number] {
    const need = o.kind === 'mood' ? null : o.kind === 'big' ? o.items! : [o.recipe!]
    const fast = need ? BAL.patienceBase + Math.max(...need.flatMap((r) => Object.keys(recipe(r).inputs)).map((c) => crop(c).growSec)) : BAL.patienceMood, more = 1 + this.town.perk('cafe')
    return [fast * more, fast * more * BAL.patienceSlow]
  }
  /** tier 0, 1 or 2 indexes BAL.patienceBonus; hearts runs from 2 down to 0 for the display. Nobody ever leaves. */
  patience(o: Order) {
    const [a, b] = this.patienceTimes(o), t = o.arrivedAt === undefined ? b : (this.now() - o.arrivedAt) / 1000
    const tier = t < a ? 0 : t < b ? 1 : 2
    return { tier, bonus: BAL.patienceBonus[tier], hearts: tier === 0 ? 2 - t / a : tier === 1 ? 1 - (t - a) / (b - a) : 0 }
  }
  /** Quick deliveries in a row; mult is what the next delivery earns. */
  get combo() {
    const left = this.s.streak ? Math.max(0, BAL.comboSec - (this.now() - this.s.lastDeliverAt) / 1000) : 0, n = left > 0 ? this.s.streak : 0
    return { n, left, mult: Math.min(BAL.comboMax, 1 + BAL.comboStep * n) }
  }
  /** The bakery plus one stamp for every finished season. */
  get townBonus() { return 1 + this.town.perk('bakery') + TOWN.seasonBonus * this.s.town.season }
  quote(o: Order, p: Product) {
    const right = o.kind === 'mood' && recipe(p.recipe).moods.includes(o.mood!)
    const full = right || (o.kind === 'item' && p.tier === o.tier)
    const featured = !!this.featured && (o.mood ?? null) === this.featured && right
    const plain = o.kind === 'big' ? o.items!.reduce((a, r) => a + orderPrice(r, 1), 0) : full ? orderPrice(p.recipe, p.tier) : basePrice(p.recipe, p.tier)
    const base = Math.floor(plain * this.townBonus + 1e-6)
    const coins = Math.floor(base * (1 + this.patience(o).bonus) * this.combo.mult + 1e-6)
    return { result: (o.kind === 'mood' ? (right ? 'right' : 'other') : 'exact') as 'exact' | 'right' | 'other', base, coins, tip: coins - base, hearts: (o.kind === 'big' ? BAL.bigOrderHearts : right ? 2 : 1) * (featured ? 2 : 1), featured }
  }
  deliver(slot: number, shelf: number) {
    const s = this.s, o = s.orders[slot], p = s.shelf[shelf]
    if (!o || s.phase !== 'SERVICE') return false
    if (!p) { this.emit({ type: 'refused', slot, reason: 'empty' }); return false }
    if (!this.accepts(o, p)) { this.emit({ type: 'refused', slot, reason: 'wrong' }); return false }
    if (o.kind === 'big') {
      o.got![o.items!.findIndex((r, i) => !o.got![i] && r === p.recipe)] = true
      if (o.got!.includes(false)) { s.shelf[shelf] = null; this.emit({ type: 'partial', slot, product: p, shelf }); return true }
    }
    const q = this.quote(o, p)
    s.streak = this.combo.n + 1; s.lastDeliverAt = this.now()
    s.shelf[shelf] = null; s.orders[slot] = null; s.ordersDone++
    this.earn(q.coins); s.stats.tips += q.tip; s.hearts += q.hearts; s.stats.hearts += q.hearts; s.stats.delivered++
    s.stats.guests[o.customer] = (s.stats.guests[o.customer] ?? 0) + q.hearts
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
        s.dew += BAL.dewFriend; s.stats.dew.friend += BAL.dewFriend; this.emit({ type: 'dew', amount: BAL.dewFriend, slot })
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
    s.stats.dew.close = BAL.dewClose; s.stats.dew.orders = s.ordersDone >= this.total ? BAL.dewAllOrders : 0; s.dew += s.stats.dew.close + s.stats.dew.orders
    s.phase = 'CLOSING'; s.lastIncome = s.stats.income; this.emit({ type: 'phase', phase: 'CLOSING' }); return true
  }
  nextDay() {
    const s = this.s; if (s.phase !== 'CLOSING') return false
    this.takeTip() // an untouched jar is never lost
    s.day++; s.phase = 'MORNING'; s.ordersDone = 0; s.ordersSpawned = 0; s.orders = [null, null, null]; s.dewToday = 0; s.streak = 0; s.sprinkler = false; s.stats = emptyStats()
    this.emit({ type: 'phase', phase: 'MORNING' }); return true
  }
  openShop() { if (this.s.phase !== 'MORNING') return false; this.s.phase = 'SERVICE'; this.emit({ type: 'phase', phase: 'SERVICE' }); return true }
  /** Serve today's guests again from the first one. Everything already earned stays. */
  restartDay() {
    const s = this.s; if (s.phase !== 'SERVICE') return false
    s.ordersDone = 0; s.ordersSpawned = 0; s.orders = [null, null, null]; s.streak = 0; s.stats = emptyStats()
    this.emit({ type: 'phase', phase: 'SERVICE' }); return true
  }
  private spendDew(n: number) { if (this.s.dew < n) return this.block('dew'); this.s.dew -= n; return true }
  useSprinkler() {
    const s = this.s; if (s.phase !== 'MORNING' || s.sprinkler || !this.spendDew(BAL.sprinklerDew)) return false
    s.sprinkler = true; const now = this.now()
    for (const p of s.plots) if (p.crop) { const left = p.plantedAt + p.growMs - now; if (left > 0) p.growMs -= left * (1 - BAL.sprinklerGrowth) }
    this.emit({ type: 'upgraded', what: 'sprinkler' }); return true
  }
  get tipAmount() { return Math.floor(this.s.lastIncome * BAL.tipShare) }
  /** Free to take once a day. */
  takeTip() { const s = this.s; if (s.phase !== 'CLOSING' || s.stats.tipTaken) return false; s.stats.tipTaken = true; s.coins += this.tipAmount; this.emit({ type: 'upgraded', what: 'tip' }); return true }
  /** Dewdrops double the jar: takes it if needed, then adds the same amount again. */
  doubleTip() { const s = this.s; if (s.phase !== 'CLOSING' || s.stats.tipDoubled || !this.spendDew(BAL.tipDew)) return false; this.takeTip(); s.stats.tipDoubled = true; s.coins += this.tipAmount; this.emit({ type: 'upgraded', what: 'tip' }); return true }

  // ---- shop ----
  get plotUpgrade() { return BAL.plotUpgrades.find((u) => u.to > this.s.plotCount) ?? null }
  private pay(c: number) { if (this.s.coins < c) return this.block('coins'); this.s.coins -= c; return true }
  buyPlots() { const u = this.plotUpgrade; if (!u || !this.pay(u.price)) return false; this.s.plotCount = u.to; this.emit({ type: 'upgraded', what: 'plots' }); return true }
  buyShelf() { if (this.s.shelfOpen >= BAL.shelfSlots || !this.pay(BAL.shelfUpgrade)) return false; this.s.shelfOpen = BAL.shelfSlots; this.emit({ type: 'upgraded', what: 'shelf' }); return true }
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
  claimBasket(b: { dew: number; coins: number }, triple: boolean) { if (triple && !this.spendDew(BAL.basketTripleDew)) return false; this.s.dew += b.dew; this.s.coins += b.coins * (triple ? 3 : 1); this.s.lastSeenAt = this.real(); this.emit({ type: 'state' }); return true }
  touch() { this.s.lastSeenAt = Math.max(this.s.lastSeenAt, this.real()) }
  get codexShare() {
    const s = this.s, have = s.codex.crops.length + s.codex.products.length + s.codex.stories.length + s.codex.moods.length
    return have / (CROPS.length + RECIPES.length * 2 + 9 + MOODS.length)
  }
  static decorForSale() { return DECOR }
  tomorrow() { const d = this.s.day + 1; return { crop: CROPS.find((c) => c.unlockDay === d) ?? null, recipe: RECIPES.find((r) => r.unlockDay === d) ?? null } }
  moodKnown(m: Mood) { return this.s.codex.moods.includes(m) }
}
