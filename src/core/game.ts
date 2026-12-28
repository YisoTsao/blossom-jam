import { BAL, CROPS, DECOR, FRIENDS, MOODS, RECIPES, STATIONS, crop, customer, decorItem, featuredMood, ordersForDay, priceOf, recipe, sellPrice } from './data'
import { MARKETS, lineOf, marketNumber, marketRate, marketUse, type MarketId } from './market'
import { mix, rng } from './rng'
import { emptyStats } from './save'
import { Town } from './town'
import type { BlockReason, CoinSource, DewUse, DecorFx, DecorSlot, GameEvent, Mood, Order, Product, Recipe, RunState, SaveV7, StationId } from './types'

export type Stage = 'empty' | 'sprout' | 'bud' | 'ripe'
export interface GameOptions { now?: () => number; today?: () => string }
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const day = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

/** All rules live here. No Phaser, no DOM, no clock of its own: views send commands, call tick() and listen to events. */
export class Game {
  private listeners: ((e: GameEvent) => void)[] = []
  /** Wall clock. Used only for the daily star and the welcome-back basket. */
  private real: () => number
  private today: () => string
  readonly town: Town
  constructor(public save: SaveV7, o: GameOptions = {}) {
    this.real = o.now ?? Date.now
    this.today = o.today ?? (() => day(this.real()))
    this.town = new Town(this); this.town.start()
    if (this.s.phase === 'MORNING') this.dealMarket()
    this.on((e) => { if (e.type === 'harvested' || e.type === 'craftCollected' || e.type === 'delivered' || e.type === 'merged' || e.type === 'story') this.codexGifts() })
  }
  get s() { return this.save.run }
  get settings() { return this.save.settings }
  on(f: (e: GameEvent) => void) { this.listeners.push(f); return () => { this.listeners = this.listeners.filter((x) => x !== f) } }
  private emit(e: GameEvent) { for (const f of [...this.listeners]) f(e) }
  private block(reason: BlockReason, crop?: string) { this.emit({ type: 'blocked', reason, crop }); return false }
  /** One payment per key. A second call with the same key changes nothing. */
  once(key: string) { if (this.s.paid.includes(key)) return false; this.s.paid.push(key); return true }

  // ---- time ----
  /** Moves the shop forward. guests: false while the player is in town or at a table, so nobody loses patience. */
  tick(ms: number, guests = true) {
    if (!(ms > 0)) return
    const s = this.s; s.time += ms
    if (guests && s.phase === 'SERVICE') s.guest += ms
    for (const st of STATIONS) this.collect(st)
    if (s.helper.mode && s.phase === 'SERVICE' && s.time >= s.helper.at && this.help()) s.helper.at = s.time + BAL.helperMs
  }

  // ---- queries ----
  get total() { return ordersForDay(this.s.day) }
  /** Seasonal seeds are sold in their own season, once the town is open. */
  get crops() { return CROPS.filter((c) => c.unlockDay <= this.s.day && (c.season === undefined || (this.town.t.open && c.season === this.town.seasonIndex))) }
  /** This season's rare seed: dear, slow, and only a few a day. A calm way to turn spare coins into petals. */
  get rareCrop() { return this.town.t.open && this.s.day >= BAL.rareFromDay ? CROPS.find((c) => c.season === this.town.seasonIndex) ?? null : null }
  /** A parcel of seeds pays for the first rare seeds of every day, on top of the ones for sale. */
  get packDaysLeft() { return Math.max(0, this.town.t.pack - this.s.day + 1) }
  get rareFree() { return this.rareCrop && this.packDaysLeft ? Math.max(0, BAL.packPerDay - (this.s.today.free ?? 0)) : 0 }
  get rareLeft() { return this.rareCrop ? BAL.rarePerDay - (this.s.today.rare ?? 0) + this.rareFree : 0 }
  seedOpen(id: string) { return id === 'rare' ? this.rareLeft > 0 : this.crops.some((c) => c.id === id) && !(id === 'strawberry' && this.s.day === 1 && this.s.ordersDone < 1) }
  /** What a seed costs before today's market. */
  private usualSeed(id: string) { if (id === 'rare') return this.rareFree ? 0 : BAL.rareSeed; const c = crop(id); return c.season === undefined ? c.seed : Math.max(1, Math.round(c.seed * (1 - this.town.perk('greenhouse')))) }
  seedPrice(id: string) { const n = this.usualSeed(id); return n && this.market === 'seeds' ? Math.max(1, Math.round(n * (1 - BAL.market.seeds))) : n }
  /** Ingredients keep across seasons, so an old recipe stays open while there is something left to use up. */
  recipeOpen(r: Recipe) { return this.s.codex.products.includes(r.id + ':1') && r.season === undefined || (r.unlockDay <= this.s.day && (r.season === undefined || (this.town.t.open && (r.season === this.town.seasonIndex || Object.keys(r.inputs).every((k) => this.have(k) > 0))))) }
  get recipes() { return RECIPES.filter((r) => this.recipeOpen(r)) }
  get mergeOpen() { return this.s.day >= BAL.giftFromDay }
  get market(): MarketId | null { const m = this.s.market; return m && m.day === this.s.day ? m.pick : null }
  get featured() { return featuredMood(this.s.day) }
  get stations() { return STATIONS.filter((st) => st !== 'tea' || this.s.day >= 2) }
  have(id: string) { return this.s.inventory[id] ?? 0 }
  progress(i: number) { const p = this.s.plots[i]; return p.crop ? Math.min(1, Math.max(0, (this.s.time - p.plantedAt) / p.growMs)) : 0 }
  growLeft(i: number) { const p = this.s.plots[i]; return p.crop ? Math.max(0, (p.plantedAt + p.growMs - this.s.time) / 1000) : 0 }
  stage(i: number): Stage { if (!this.s.plots[i].crop) return 'empty'; const k = this.progress(i); return k >= 1 ? 'ripe' : k >= 0.4 ? 'bud' : 'sprout' }
  craftMs(r: Recipe) { return Math.round(r.craftSec * 1000 * (1 - this.town.perk('mill')) * (r.station === 'pot' ? 1 - this.town.perk('kitchen') : 1)) }
  jobState(j: Job1) { const t = this.s.time - j.at; return t < 0 ? 'queued' as const : t >= j.ms ? 'done' as const : 'making' as const }
  jobProgress(st: StationId, i: number) { const j = this.s.jobs[st][i]; return j ? Math.min(1, Math.max(0, (this.s.time - j.at) / j.ms)) : 0 }
  jobLeft(st: StationId, i: number) { const j = this.s.jobs[st][i]; return j ? Math.max(0, (j.at + j.ms - this.s.time) / 1000) : 0 }
  canCraft(r: Recipe) { return Object.entries(r.inputs).every(([k, n]) => this.have(k) >= n) }
  friendshipStep(id: string) { const f = this.s.friendship[id] ?? 0; return BAL.friendshipSteps.filter((n) => f >= n).length }
  completeTheme(): string | null {
    const c: Record<string, number> = {}
    for (const id of Object.values(this.s.decor.equipped)) { const t = id && decorItem(id).theme; if (t) c[t] = (c[t] ?? 0) + 1 }
    return Object.keys(c).find((t) => c[t] >= 3) ?? null
  }

  // ---- garden ----
  /** Plots with something still growing: the only ones water can help. */
  get growing() { return this.s.plots.flatMap((p, i) => (i < this.s.plotCount && p.crop && this.stage(i) !== 'ripe' ? [i] : [])) }
  plant(i: number, id: string, byHand = true, helper = false) {
    const s = this.s, p = s.plots[i], cost = this.seedPrice(id), rare = id === 'rare', kind = rare ? this.rareCrop?.id ?? '' : id
    if (i >= s.plotCount || p.crop || !this.seedOpen(id)) return false
    if (s.coins < cost) this.rescue()
    if (s.coins < cost) return this.block('seed', id)
    this.flow(-cost, 'seeds'); s.stats.seeds += cost; s.stats.saved += this.usualSeed(id) - cost; if (rare && this.rareFree) s.today.free = (s.today.free ?? 0) + 1; else if (rare) s.today.rare = (s.today.rare ?? 0) + 1; else if (byHand) s.lastSeed = id
    const sown = (s.stats.sown[kind] ??= { n: 0, coins: 0 }); sown.n++; sown.coins += cost
    p.crop = kind; p.last = kind; if (rare) p.rare = true; p.plantedAt = s.time; p.growMs = (rare ? BAL.rareGrowSec : crop(id).growSec) * 1000 * (1 - this.town.perk('fountain')) * (1 - this.decorFx('grow')) * (s.sprinkler ? BAL.sprinklerGrowth : 1)
    this.emit({ type: 'planted', plot: i, crop: kind, cost, ...(helper ? { helper } : {}) })
    return true
  }
  /** Nothing left to sell, grow or make. */
  private get broke() { const s = this.s; return s.coins < Math.min(...CROPS.map((c) => c.seed)) && !s.plots.some((p) => p.crop) && !s.shelf.some((p) => p && !p.bound) && !STATIONS.some((st) => s.jobs[st].length) && !this.recipes.some((r) => this.canCraft(r)) }
  /** Never a dead end: a neighbour lends seed money once a day, and after that hands over two daisies whenever needed. */
  rescue() {
    const s = this.s; if (!this.broke) return false
    if (!s.today.rescue) { s.today.rescue = true; this.flow(BAL.rescueCoins, 'rescue'); this.emit({ type: 'rescue', coins: BAL.rescueCoins }); return true }
    if (s.shelf.some(Boolean)) return false
    this.giveDaisies(); return true
  }
  private giveDaisies() { const s = this.s; s.inventory.daisy = this.have('daisy') + 2; s.bound += 2; this.emit({ type: 'gifted', crop: 'daisy', amount: 2, why: 'bound' }) }
  /**
   * What Replant is about to do, plot by plot, so the button, the preview and the planting always agree.
   * A plot gets its own crop back. New ground gets what the waiting guests lack most, or else the seed last planted by hand.
   */
  replantPlan() {
    const s = this.s, plots = s.plots.slice(0, s.plotCount), own = (i: number) => { const l = plots[i].last; return l && this.seedOpen(l) ? l : null }
    const empty = plots.flatMap((p, i) => (p.crop ? [] : [i])), lack = this.lacking(); for (const i of empty) { const l = own(i); if (l && lack[l]) lack[l]-- }
    const usual = [s.lastSeed, ...plots.filter((p) => p.last).sort((a, b) => b.plantedAt - a.plantedAt).map((p) => p.last), 'daisy'].find((c) => c && this.seedOpen(c))!
    const wish = () => { const c = Object.keys(lack).filter((k) => lack[k] > 0 && this.seedOpen(k)).sort((a, b) => lack[b] - lack[a])[0]; if (c) lack[c]--; return c ?? usual }
    let left = s.coins
    const items = empty.map((plot) => { const crop = own(plot) ?? wish(), price = this.seedPrice(crop), ok = price <= left; if (ok) left -= price; return { plot, crop, price, ok } }), go = items.filter((x) => x.ok)
    return { items, planted: go.length, missed: items.length - go.length, cost: s.coins - left, total: items.reduce((a, x) => a + x.price, 0) }
  }
  /** Crops the waiting guests still need, after everything already made, picked or growing. */
  private lacking() {
    const s = this.s, stock = this.stock, want = s.orders.flatMap((o) => {
      if (!o) return []
      if (o.kind !== 'mood') return this.ordered(o)
      const fit = this.recipes.filter((r) => r.moods.includes(o.mood!)).sort((a, b) => a.price - b.price); return fit.length ? [(fit.find((r) => stock.includes(r.id)) ?? fit[0]).id] : []
    })
    return this.short(want, stock)
  }
  /** Carries out the plan. */
  replantAll() {
    if (this.replantPlan().items.length) this.rescue()
    const p = this.replantPlan(); for (const x of p.items) if (x.ok) this.plant(x.plot, x.crop, false)
    if (p.missed && !p.planted) this.block('seed', p.items[0].crop)
    return { planted: p.planted, missed: p.missed, cost: p.cost }
  }
  /** combo: how many plots this swipe has harvested so far, including this one. */
  harvest(i: number, combo: number, helper = false) {
    if (this.stage(i) !== 'ripe') return false
    const s = this.s, p = s.plots[i], id = p.crop!, town = this.town
    const rare = !!p.rare; p.crop = null; p.last = id; delete p.rare
    let amount = rare ? BAL.rareYield : 1
    if (!rare && id === 'apple' && town.seasonIndex === 2 && !s.today.event) { s.today.event = true; amount = 2 }
    s.inventory[id] = this.have(id) + amount
    if (!s.codex.crops.includes(id)) s.codex.crops.push(id)
    s.stats.bestCombo = Math.max(s.stats.bestCombo, combo)
    this.emit({ type: 'harvested', plot: i, crop: id, combo, amount, ...(helper ? { helper } : {}), ...(rare ? { rare } : {}) })
    if (rare) town.gain(BAL.rarePetals, 'rare')
    if (combo === BAL.comboForDew) {
      if (s.dewToday < BAL.dewPerDay) { s.dewToday++; s.dew++; s.stats.dew.swipe++; this.emit({ type: 'dew', amount: 1 }) }
      if (town.t.open && town.seasonIndex === 0 && !s.today.event) { s.today.event = true; s.inventory.cherry = this.have('cherry') + 1; this.emit({ type: 'gifted', crop: 'cherry', amount: 1, why: 'spring' }) }
    }
    return true
  }
  /** The button for keyboards and single taps: the same rewards as one long swipe. */
  harvestAll() { let n = 0; for (let i = 0; i < this.s.plotCount; i++) if (this.stage(i) === 'ripe') this.harvest(i, ++n); return n }
  /** One small job for the hamster: pick what has been ripe for a while, or put the same seed back while there are coins to spare. */
  private help() {
    const s = this.s, plots = s.plots.slice(0, s.plotCount), ripe = plots.findIndex((p) => p.crop && s.time >= p.plantedAt + p.growMs + BAL.helperWaitMs)
    if (ripe >= 0) return this.harvest(ripe, 0, true)
    if (s.helper.mode < 2) return false
    const lack = this.lacking(), wish = Object.keys(lack).filter((c) => this.seedOpen(c)).sort((a, b) => lack[b] - lack[a])[0]
    const i = plots.findIndex((p) => !p.crop && (wish || (p.last && this.seedOpen(p.last)))), id = i < 0 ? '' : wish ?? plots[i].last!
    return i >= 0 && s.coins - this.seedPrice(id) >= BAL.helperKeep && this.plant(i, id, false, true)
  }
  /** How much the decorations in use add up to. Each one says so in the shop; the rest are there to be pretty. */
  decorFx(kind: DecorFx) { let n = 0; for (const id of Object.values(this.s.decor.equipped)) { const fx = id && decorItem(id).fx; if (fx && fx.kind === kind) n += fx.n } return n }
  /** Two dewdrops ripen one plot. */
  ripen(i: number) {
    const p = this.s.plots[i]; if (!p?.crop || this.stage(i) === 'ripe' || !this.spendDew(BAL.ripenDew, 'water')) return false
    p.plantedAt = this.s.time - p.growMs; this.emit({ type: 'ripened', plot: i }); return true
  }

  // ---- crafting: each station works through its queue, and finished gifts walk to the shelf by themselves ----
  craft(id: string) {
    const s = this.s, r = recipe(id), jobs = s.jobs[r.station]
    if (!this.recipeOpen(r) || !this.stations.includes(r.station)) return false
    if (!this.canCraft(r)) return this.block('ingredients')
    if (jobs.length >= s.work) return this.block(jobs.some((j) => this.jobState(j) === 'done') ? 'shelf' : 'station')
    for (const [k, n] of Object.entries(r.inputs)) s.inventory[k] -= n
    let bound = false
    if (s.bound > this.have('daisy')) { bound = true; s.bound = this.have('daisy') }
    const last = jobs.at(-1), both = this.save.legacy.stations?.includes(r.station)
    jobs.push({ recipe: id, at: !last || both ? s.time : Math.max(s.time, last.at + last.ms), ms: this.craftMs(r), ...(bound ? { bound } : {}) })
    this.emit({ type: 'craftStarted', station: r.station, slot: jobs.length - 1, recipe: id })
    return true
  }
  /** Before work starts everything comes back. After that the ingredients are in the pot. */
  cancel(st: StationId, i: number) {
    const s = this.s, jobs = s.jobs[st], j = jobs[i]; if (!j || this.jobState(j) !== 'queued') return false
    for (const [k, n] of Object.entries(recipe(j.recipe).inputs)) s.inventory[k] = this.have(k) + n
    if (j.bound) s.bound += Math.min(2, recipe(j.recipe).inputs.daisy ?? 0)
    jobs.splice(i, 1)
    for (let k = i; k < jobs.length; k++) jobs[k].at = Math.max(s.time, k ? jobs[k - 1].at + jobs[k - 1].ms : s.time)
    this.emit({ type: 'craftCancelled', station: st, recipe: j.recipe }); return true
  }
  get freeSlot() { return this.s.shelf.findIndex((p, i) => !p && i < this.s.shelfOpen) }
  /** Moves finished work to the shelf while there is room; the rest waits at the station. */
  private collect(st: StationId) {
    const s = this.s, jobs = s.jobs[st]
    for (let i = 0; i < jobs.length;) {
      const j = jobs[i], at = this.freeSlot; if (this.jobState(j) !== 'done' || at < 0) { i++; continue }
      s.shelf[at] = { recipe: j.recipe, tier: 1, at: s.guest, ...(j.bound ? { bound: true } : {}) }; jobs.splice(i, 1); this.know(j.recipe, 1)
      this.emit({ type: 'craftCollected', station: st, recipe: j.recipe, shelf: at })
    }
  }
  know(id: string, tier: 1 | 2) { const k = `${id}:${tier}`; if (!this.s.codex.products.includes(k)) this.s.codex.products.push(k) }
  canMerge(a: number, b: number) { const x = this.s.shelf[a], y = this.s.shelf[b]; return this.mergeOpen && a !== b && !!x && !!y && x.tier === 1 && y.tier === 1 && x.recipe === y.recipe }
  merge(from: number, to: number) {
    if (!this.canMerge(from, to)) return false
    const x = this.s.shelf[from]!, y = this.s.shelf[to]!, bound = x.bound || y.bound
    this.s.shelf[from] = null; this.s.shelf[to] = { recipe: x.recipe, tier: 2, at: Math.min(x.at ?? this.s.guest, y.at ?? this.s.guest), ...(bound ? { bound: true } : {}) }; this.know(x.recipe, 2)
    this.emit({ type: 'merged', from, to, recipe: x.recipe })
    return true
  }
  /** Takes a gift box apart again. Needs one free slot. */
  split(i: number) {
    const p = this.s.shelf[i]; if (!p || p.tier !== 2) return false
    const to = this.freeSlot; if (to < 0) return this.block('shelf')
    this.s.shelf[i] = { ...p, tier: 1 }; this.s.shelf[to] = { ...p, tier: 1 }; this.emit({ type: 'split', from: i, to, recipe: p.recipe }); return true
  }
  /** Fresh gifts earn the full tip. Later the tip fades to nothing over the same time again; the price stays, and the gift is good for as long as it waits. */
  freshness(p: Product) {
    const full = BAL.freshSec[recipe(p.recipe).station] + this.decorFx('fresh'), age = Math.max(0, this.s.guest - (p.at ?? this.s.guest)) / 1000
    return { full, left: Math.max(0, full - age), tip: age <= full ? 1 : Math.max(0, 2 - age / full) }
  }
  moveShelf(from: number, to: number) { const s = this.s.shelf; if (from === to || !s[from] || s[to] || to >= this.s.shelfOpen) return false; s[to] = s[from]; s[from] = null; this.emit({ type: 'state' }); return true }
  /** Always leaves a way out of a full shelf; half price so orders stay the better deal. Emergency gifts are cleared for nothing. */
  sellShelf(i: number) {
    const p = this.s.shelf[i]; if (!p) return false
    const c = p.bound ? 0 : sellPrice(p.recipe, p.tier)
    this.s.shelf[i] = null; this.earn(c, 'sale'); this.emit({ type: 'sold', shelf: i, coins: c }); return true
  }
  /** The only place coins move, so the evening's list always adds up to the purse. */
  flow(n: number, from: CoinSource, run: RunState = this.s) { if (!n) return; run.coins += n; run.stats.coins[from] = (run.stats.coins[from] ?? 0) + n }
  earn(c: number, from: CoinSource) { this.flow(c, from); this.s.stats.income += c }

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
    const o = this.fair(this.makeOrder(s.ordersSpawned, 0)); o.arrivedAt = s.guest
    s.orders[slot] = o; s.ordersSpawned++
    this.emit({ type: 'orderArrived', slot, order: o })
    return true
  }
  /** Coins for the seeds this order still needs, after counting the shelf, the stations, the basket and the garden. */
  costOf(o: Order) {
    const stock = this.stock
    const cheap = (list: Recipe[]) => Math.min(...list.map((r) => this.missingCost([r.id], stock)))
    if (o.kind === 'mood') return cheap(this.recipes.filter((r) => r.moods.includes(o.mood!)))
    return this.missingCost(this.ordered(o), stock)
  }
  /** Single gifts on the shelf or at a station. */
  private get stock() { const s = this.s; return [...s.shelf.flatMap((p) => (p ? Array(p.tier).fill(p.recipe) as string[] : [])), ...STATIONS.flatMap((st) => s.jobs[st].map((j) => j.recipe))] }
  /** Single gifts a named order still waits for. */
  private ordered(o: Order) { return o.kind === 'item' ? [o.recipe!] : o.kind === 'gift' ? [o.recipe!, o.recipe!].slice(o.got!.filter(Boolean).length) : o.items!.filter((_, i) => !o.got![i]) }
  private short(want: string[], stock: string[]) {
    const left = [...stock], need: Record<string, number> = {}
    for (const r of want) { const k = left.indexOf(r); if (k >= 0) left.splice(k, 1); else for (const [c, n] of Object.entries(recipe(r).inputs)) need[c] = (need[c] ?? 0) + n }
    for (const c in need) { need[c] -= this.have(c) + this.s.plots.filter((p) => p.crop === c).length; if (need[c] <= 0) delete need[c] }
    return need
  }
  private missingCost(want: string[], stock: string[]) {
    return Object.entries(this.short(want, stock)).reduce((sum, [c, n]) => sum + (this.seedOpen(c) || (c === 'strawberry' && this.s.day === 1) ? n * this.seedPrice(c) : Infinity), 0)
  }
  reachable(o: Order) { return this.costOf(o) <= this.s.coins }
  private plain(o: Order): Order { return { uid: o.uid, customer: o.customer, kind: 'item', recipe: 'spring_posy' } }
  /** At least one waiting order can always be finished with what the player owns. */
  private fair(o: Order): Order {
    if (this.reachable(o) || this.s.orders.some((x) => x && this.reachable(x))) return o
    const p = o.kind === 'item' && o.recipe === 'spring_posy' ? o : this.plain(o); if (!this.reachable(p)) this.giveDaisies()
    return p
  }
  /** Out of reach, or from a season whose seeds are gone: the guest gladly asks for something else. Free, but only then. */
  canSwap(slot: number) { const o = this.s.orders[slot]; return !!o && !o.first && !this.reachable(o) }
  swapOrder(slot: number) {
    if (!this.canSwap(slot)) return false
    const old = this.s.orders[slot]!, o = this.makeOrder(this.s.ordersSpawned, old.uid + 1), p = this.reachable(o) && o.kind === 'item' ? { ...o, customer: old.customer } : this.plain(old)
    if (!this.reachable(p)) this.giveDaisies()
    p.arrivedAt = this.s.guest; this.s.orders[slot] = p; this.emit({ type: 'orderSwapped', slot, order: p }); return true
  }
  /** Order n of the day, drawn from the day's own seed: reloading or starting the day again brings the same wishes. */
  private makeOrder(n: number, salt: number): Order { const uid = this.s.nextUid++; return { uid, ...this.draft(n, salt) } }
  /** What the whole day is likely to ask for. Nothing is changed or promised: a wish that is out of reach still turns into an easier one. */
  forecast() { return Array.from({ length: this.total }, (_, n) => this.draft(n, 0)) }
  private draft(n: number, salt: number): Omit<Order, 'uid'> {
    const s = this.s, r = rng(mix(s.seed, s.day, n, salt)); for (let i = 0; i < 3; i++) r()
    const pick = <T>(a: T[]): T => a[Math.min(a.length - 1, Math.floor(r() * a.length))]
    const here = s.orders.filter(Boolean).map((o) => o!.customer), roll = r()
    if (s.day === 1) return { customer: ['poppy', 'duck', 'fox', 'mochi', 'lamb'][n], kind: 'item', recipe: n === 2 || n === 4 ? 'strawberry_jam' : 'spring_posy', ...(n ? {} : { first: true }) }
    const free = FRIENDS.filter((c) => !here.includes(c.id)), who = pick(free.length ? free : FRIENDS)
    const open = this.recipes.filter((x) => x.season === undefined && x.unlockDay <= s.day), now = this.recipes.filter((x) => x.season !== undefined && x.season === this.town.seasonIndex)
    // Newer recipes are asked for more often, and one order in four is for this season's special.
    const some = (): string => { if (now.length && r() < BAL.seasonOrderChance) return pick(now).id; const w = open.map((x) => 1 + 3 * Math.max(0, 1 - (s.day - x.unlockDay) / 4)); let k = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < open.length; i++) { k -= w[i]; if (k <= 0) return open[i].id } return open.at(-1)!.id }
    const moods = MOODS.filter((m) => open.some((x) => x.moods.includes(m)))
    const star = s.day >= BAL.starFromDay && n === 2 && s.wishDate !== this.today()
    if (star || (s.day >= BAL.moodFromDay && (n === 2 || (n + 1) % BAL.moodEvery === 0))) {
      const own = who.moods.filter((m) => moods.includes(m)), f = this.featured
      const mood = f && moods.includes(f) && r() < 0.35 ? f : own.length && r() < 0.7 ? pick(own) : pick(moods)
      return { customer: who.id, kind: 'mood', mood, line: Math.floor(r() * BAL.linesPerMood), ...(star ? { wish: true } : {}) }
    }
    if (this.mergeOpen && (n + 1) % BAL.giftEvery === 0) { const known = open.filter((x) => s.codex.products.includes(x.id + ':1')); return { customer: who.id, kind: 'gift', recipe: pick(known.length ? known : open).id, got: [false, false] } }
    if (s.day >= BAL.bigFromDay && roll < BAL.bigChance) { const a = some(); let b = some(); for (let i = 0; i < 6 && b === a; i++) b = some(); return { customer: who.id, kind: 'big', items: [a, b], got: [false, false] } }
    const wish = some(), pal = this.friendshipStep(who.id) >= BAL.palFromStep ? this.favourite(who.id) : null
    return pal && rng(mix(s.seed, s.day, n, salt, 91))() < BAL.palChance ? { customer: who.id, kind: 'item', recipe: pal, pal: true } : { customer: who.id, kind: 'item', recipe: wish }
  }
  /** The best gift this neighbour loves among those that can be made without waiting for a season. */
  favourite(id: string): string | null { return (customer(id).accept ?? []).filter((r) => recipe(r).unlockDay <= this.s.day).sort((a, b) => recipe(b).price - recipe(a).price)[0] ?? null }
  /** What this order still waits for. Mood orders have no fixed answer. */
  wants(o: Order): Product[] {
    if (o.kind === 'mood') return []
    if (o.kind === 'gift') return o.got![0] ? [{ recipe: o.recipe!, tier: 1 }] : [{ recipe: o.recipe!, tier: 2 }]
    return o.kind === 'big' ? o.items!.flatMap((r, i) => (o.got![i] ? [] : [{ recipe: r, tier: 1 as const }])) : [{ recipe: o.recipe!, tier: 1 }]
  }
  accepts(o: Order, p: Product) {
    if (o.kind === 'mood') return recipe(p.recipe).moods.includes(o.mood!)
    if (o.kind === 'gift') return p.recipe === o.recipe && (p.tier === 1 || !o.got![0])
    return p.tier === 1 && this.wants(o).some((w) => w.recipe === p.recipe)
  }
  /** Different gifts on the shelf that would do. One means a tap on the guest is enough; more means the player chooses. */
  matches(slot: number) {
    const o = this.s.orders[slot], seen = new Set<string>(); if (!o) return []
    // Of two alike the fresher one goes first, and between two that are both fresh the older one.
    const tip = (i: number) => this.freshness(this.s.shelf[i]!).tip, at = (i: number) => this.s.shelf[i]!.at ?? this.s.guest, order = this.s.shelf.flatMap((p, i) => (p && this.accepts(o, p) ? [i] : [])).sort((a, b) => tip(b) - tip(a) || at(a) - at(b) || a - b)
    const all = order.filter((i) => { const p = this.s.shelf[i]!, k = p.recipe + p.tier; return !seen.has(k) && !!seen.add(k) }).sort((a, b) => a - b)
    // A box is exactly what a gift order asks for, so loose pieces only count when there is no box, and only as a pair.
    if (o.kind === 'gift') { const box = all.filter((i) => this.s.shelf[i]!.tier === 2); return box.length ? box : all }
    return o.kind === 'big' ? all.slice(0, 1) : all
  }
  /** Who Deliver serves: the guest the player picked, or else the least patient one whose gift is ready. Mood orders are the player's own choice, so they never step in. */
  nextGuest(picked = -1) {
    const s = this.s, ok = s.orders.flatMap((o, i) => (o && o.kind !== 'mood' && this.matches(i).length ? [i] : [])), left = (i: number) => this.patience(s.orders[i]!).hearts
    return ok.find((i) => s.orders[i]!.uid === picked) ?? ok.sort((a, b) => left(a) - left(b) || (s.orders[a]!.arrivedAt ?? 0) - (s.orders[b]!.arrivedAt ?? 0))[0] ?? -1
  }
  /** Why an order cannot be handed over yet. */
  missingStep(o: Order): 'making' | 'make' | 'full' {
    const ok = (r: string) => (o.kind === 'mood' ? recipe(r).moods.includes(o.mood!) : this.wants(o).some((w) => w.recipe === r))
    const jobs = STATIONS.flatMap((st) => this.s.jobs[st]).filter((j) => ok(j.recipe))
    return jobs.some((j) => this.jobState(j) === 'done') ? 'full' : jobs.length ? 'making' : 'make'
  }
  /** Seconds until the first and the second heart run out. */
  patienceTimes(o: Order): [number, number] {
    const list = o.kind === 'mood' ? null : o.kind === 'big' ? o.items! : [o.recipe!]
    const fast = (list ? BAL.patienceBase + Math.max(...list.flatMap((r) => Object.keys(recipe(r).inputs)).map((c) => crop(c).growSec)) + (o.kind === 'big' ? recipe(o.items![1]).craftSec : o.kind === 'gift' ? recipe(o.recipe!).craftSec : 0) : BAL.patienceMood) * (1 + this.town.perk('cafe') + this.decorFx('patience'))
    return [fast, fast * BAL.patienceSlow]
  }
  /** tier 0, 1 or 2 indexes BAL.patienceBonus; hearts runs from 2 down to 0 for the display. Nobody ever leaves. */
  patience(o: Order) {
    if (o.first) return { tier: 2, bonus: 0, hearts: 2 }
    const [a, b] = this.patienceTimes(o), t = o.arrivedAt === undefined ? b : (this.s.guest - o.arrivedAt) / 1000
    const tier = t < a ? 0 : t < b ? 1 : 2
    return { tier, bonus: BAL.patienceBonus[tier], hearts: tier === 0 ? 2 - t / a : tier === 1 ? 1 - (t - a) / (b - a) : 0 }
  }
  get comboSec() { return BAL.comboSec + this.decorFx('combo') }
  /** Quick deliveries in a row; mult is what the next delivery earns. */
  get combo() {
    const left = this.s.streak ? Math.max(0, this.comboSec - (this.s.guest - this.s.lastDeliverAt) / 1000) : 0, n = left > 0 ? this.s.streak : 0
    return { n, left, mult: Math.min(BAL.comboMax, 1 + BAL.comboStep * n) }
  }
  /** What one gift pays before patience and combo, with the town and today's market. */
  fullPrice(r: Recipe) { return Math.round(priceOf(r.id, 1) * this.town.bonus * (1 + marketRate(this.market, r.id, 'item')) + 1e-6) }
  /** One payment, part by part: price, town, market, then what being quick adds, as far as the gift is still fresh. */
  quote(o: Order, p: Product) {
    const right = o.kind === 'mood', featured = right && !!this.featured && o.mood === this.featured, fresh = Math.min(o.fresh ?? 1, this.freshness(p).tip)
    const list = o.kind === 'big' ? o.items!.map((r) => [r, priceOf(r, 1)] as const) : [[p.recipe, o.kind === 'gift' && p.tier === 1 ? priceOf(p.recipe, 1) * 2 : priceOf(p.recipe, o.kind === 'gift' ? p.tier : 1)] as const]
    const plain = list.reduce((a, [, n]) => a + n, 0), lift = list.reduce((a, [r, n]) => a + n * (1 + marketRate(this.market, r, o.kind)), 0), whole = (x: number) => (o.first ? plain : Math.round(x + 1e-6))
    const more = o.pal ? 1 + BAL.palBonus : 1, town = whole(plain * this.town.bonus), fair = whole(lift * this.town.bonus), base = whole(lift * this.town.bonus * more), quick = lift * this.town.bonus * more * (1 + this.patience(o).bonus), most = whole(quick * this.combo.mult) - base, wait = Math.round((whole(quick) - base) * fresh), tip = Math.round(most * fresh)
    return { base, coins: base + tip, tip, fresh, lost: most - tip, parts: { base: plain, town: town - plain, market: fair - town, pal: base - fair, patience: wait, combo: tip - wait }, hearts: (o.pal ? BAL.palHearts : o.kind === 'big' ? BAL.bigHearts : right ? BAL.moodHearts : 1) * (featured ? 2 : 1), featured }
  }
  /** Checks everything first, then changes the state in one go. Views hear about it afterwards. */
  deliver(slot: number, shelf: number) {
    const s = this.s, o = s.orders[slot], p = s.shelf[shelf]
    if (!o || s.phase !== 'SERVICE') return false
    if (!p) { this.emit({ type: 'refused', slot, reason: 'empty' }); return false }
    if (!this.accepts(o, p)) { this.emit({ type: 'refused', slot, reason: o.kind === 'mood' ? 'mood' : 'wrong' }); return false }
    if (o.kind === 'big' || (o.kind === 'gift' && p.tier === 1)) {
      o.got![o.kind === 'big' ? o.items!.findIndex((r, i) => !o.got![i] && r === p.recipe) : o.got!.indexOf(false)] = true
      if (o.got!.includes(false)) { o.fresh = this.freshness(p).tip; s.shelf[shelf] = null; this.emit({ type: 'partial', slot, product: p, shelf }); return true }
    }
    if (!this.once(`day/${s.day}/order/${o.uid}`)) return false
    const q = this.quote(o, p)
    s.streak = this.combo.n + 1; s.lastDeliverAt = s.guest
    s.shelf[shelf] = null; s.orders[slot] = null; s.ordersDone++
    const { parts, fresh, lost: _, ...paid } = q; for (const k of ['base', 'town', 'market', 'pal', 'patience', 'combo'] as const) this.earn(parts[k], k)
    s.stats.orders += q.coins; s.stats.jar += Math.round(q.coins * fresh); if (fresh === 1) s.stats.jarFresh += q.coins; s.stats.tips += q.tip; s.stats.delivered++
    if (o.kind === 'mood') { s.stats.moodRight++; for (const m of recipe(p.recipe).moods) if (!s.codex.moods.includes(m)) s.codex.moods.push(m) }
    this.emit({ type: 'delivered', slot, order: o, product: p, ...paid, shelf })
    if (o.wish) this.star(o.mood!)
    if (this.market === 'heart' && o.kind === 'mood') { s.dew += BAL.market.heart; s.stats.dew.market += BAL.market.heart; this.emit({ type: 'dew', amount: BAL.market.heart, slot }) }
    if (this.market === 'petal') this.town.gain(BAL.market.petal, 'market')
    this.love(o.customer, q.hearts, slot)
    this.dayEvents(o, p)
    return true
  }
  private dayEvents(o: Order, p: Product) {
    const s = this.s, t = this.town
    if (s.day === BAL.marketDay && o.kind === 'item' && (s.today.market ?? 0) < BAL.marketOrders) {
      s.today.market = (s.today.market ?? 0) + 1
      if (s.today.market === BAL.marketOrders) { const own = s.decor.owned.includes('ground_basket'); if (own) t.gain(BAL.marketPetals, 'event'); else s.decor.owned.push('ground_basket'); this.emit({ type: 'market', petals: own ? BAL.marketPetals : 0, decor: own ? undefined : 'ground_basket' }) }
    }
    if (!t.t.open || s.today.event) return
    if (t.seasonIndex === 1 && s.ordersDone === 3) { s.today.event = true; for (const x of s.plots) if (x.crop) { const left = x.plantedAt + x.growMs - s.time; if (left > 0) x.growMs -= left * (1 - t.data.rainSpeed) } this.emit({ type: 'rain' }) }
    if (t.seasonIndex === 3 && p.recipe === 'winter_tea') { s.today.event = true; t.gain(t.data.winterPetals, 'event') }
  }
  /** Hearts belong to one neighbour each. Milestones pay once, because hearts are never spent. */
  love(id: string, n: number, slot?: number) {
    const s = this.s, c = customer(id), before = this.friendshipStep(id)
    s.stats.guests[id] = (s.stats.guests[id] ?? 0) + n; s.stats.hearts += n
    s.hearts += n; s.friendship[id] = (s.friendship[id] ?? 0) + n
    for (let k = before + 1; k <= this.friendshipStep(id); k++) {
      if (!s.codex.stories.includes(`${id}:${k}`)) s.codex.stories.push(`${id}:${k}`)
      if (k === 1) this.dated('friend/' + id)
      const gift = k === 2 ? c.gift : undefined; if (gift && !s.decor.owned.includes(gift)) s.decor.owned.push(gift)
      s.dew += BAL.dewFriend; s.stats.dew.friend += BAL.dewFriend; this.emit({ type: 'dew', amount: BAL.dewFriend, slot }); this.emit({ type: 'story', customer: id, step: k, gift })
    }
  }
  /** Remembers the first time only. */
  dated(key: string, r: RunState = this.s) { r.dates[key] ??= this.today() }
  get dayFinished() { return this.s.phase === 'SERVICE' && this.s.ordersDone >= this.total }

  // ---- rewards tied to the real world ----
  /** Applied to today and, once, to the state a restart returns to: the reward survives, and can not be taken twice. */
  private external(id: string, f: (r: RunState) => void) {
    if (this.save.externalClaims.includes(id)) return false
    this.save.externalClaims.push(id); if (this.save.externalClaims.length > 60) this.save.externalClaims.shift()
    f(this.save.run); if (this.save.opening) f(this.save.opening); return true
  }
  private star(m: Mood) { const d = this.today(); if (this.external('star/' + d, (r) => { r.wishDate = d; if (!r.stickers[m]) this.dated('mood/' + m, r); r.stickers[m] = (r.stickers[m] ?? 0) + 1 })) this.emit({ type: 'sticker', mood: m }) }
  /** Today's sticker is already in the book. The day here is the real one, by the player's own clock. */
  get wishDone() { return this.s.wishDate === this.today() }
  /** Gift waiting after four hours away. Going backwards in time counts as zero. */
  offlineBasket() { const away = this.real() - this.save.seenAt; return away >= BAL.basketHours * 3600e3 ? { id: 'away/' + this.save.seenAt, dew: BAL.basketDew, coins: Math.floor(this.s.lastIncome * BAL.basketShare) } : null }
  claimBasket(b: { id: string; dew: number; coins: number }, triple: boolean) {
    if (this.save.externalClaims.includes(b.id) || (triple && !this.spendDew(BAL.basketTripleDew, 'basket'))) return false
    if (triple && this.save.opening) { const o = this.save.opening, n = Math.min(o.dew, BAL.basketTripleDew); o.dew -= n; o.stats.dewOut.basket = (o.stats.dewOut.basket ?? 0) + n }
    this.external(b.id, (r) => { r.dew += b.dew; r.stats.dew.away += b.dew; this.flow(b.coins * (triple ? 3 : 1), 'basket', r) }); this.touch(); this.emit({ type: 'state' }); return true
  }
  /** Once a real day. Days in a row climb a step; after a gap the step simply stays where it was. Setting the clock back does nothing. */
  visit() {
    const v = this.save.visit, d = new Date(this.real()), now = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); if (!this.town.t.open || now <= v.day) return false
    const step = Math.min(BAL.visitCoins.length, !v.step || now - v.day === 1 ? v.step + 1 : v.step), coins = BAL.visitCoins[step - 1], dew = BAL.visitDew[step - 1]
    if (!this.external('visit/' + now, (r) => { this.flow(coins, 'visit', r); r.dew += dew; r.stats.dew.visit += dew })) return false
    this.save.visit = { day: now, step }; this.emit({ type: 'visit', step, coins, dew }); return true
  }
  /** True the first time only. */
  meet(key: string) { if (this.save.seen.includes(key)) return false; this.save.seen.push(key); return true }
  touch() { this.save.seenAt = Math.max(this.save.seenAt, this.real()) }

  // ---- day cycle ----
  /** Every payment of the evening happens here, once. */
  closeShop() {
    const s = this.s; if (!this.dayFinished || !this.once(`day/${s.day}/close`)) return false
    s.stats.dew.orders = BAL.dewAllOrders; s.dew += BAL.dewAllOrders
    this.town.closeDay()
    s.phase = 'CLOSING'; s.lastIncome = s.stats.income; this.save.opening = null
    this.emit({ type: 'phase', phase: 'CLOSING' }); return true
  }
  nextDay() {
    const s = this.s; if (s.phase !== 'CLOSING') return false
    this.takeTip() // an untouched jar is never lost
    s.day++; s.phase = 'MORNING'; s.ordersDone = 0; s.ordersSpawned = 0; s.orders = [null, null, null]; s.dewToday = 0; s.streak = 0; s.sprinkler = false; s.today = {}; s.stats = emptyStats(s.coins, s.dew, s.town.petals)
    s.paid = s.paid.filter((k) => !k.startsWith('day/')) // that day is closed for good
    this.town.turn(); this.dealMarket(); this.town.newDay()
    this.emit({ type: 'phase', phase: 'MORNING' }); return true
  }
  /** Three cards from the day's own seed: the same three after a reload. The first market always shows the three plain ones; later there is always at least one line of goods. */
  private dealMarket() {
    const s = this.s; if (s.day < BAL.marketFromDay || s.market?.day === s.day) return
    const orders = this.forecast(), r = rng(mix(s.seed, s.day, 33)), use = (m: MarketId) => marketUse(m, orders) > 0
    const open = MARKETS.filter((m) => use(m) && (m === 'big' ? s.day > BAL.bigFromDay : m === 'gift' ? s.day > BAL.giftFromDay : m === 'season' || m === 'petal' ? this.town.t.open && s.day > 3 && (m !== 'season' || this.recipes.some((x) => x.season === this.town.seasonIndex)) : m !== 'seeds' || s.day > 3))
    const take = (from: MarketId[]) => { const m = from[Math.floor(r() * from.length)]; open.splice(open.indexOf(m), 1); return m }
    const first = open.filter((m) => m === 'bouquet' || m === 'brew'), options: MarketId[] = []
    if (s.day === BAL.marketFromDay) options.push(...open.slice(0, 3)); else { if (first.length) options.push(take(first)); while (options.length < 3 && open.length) options.push(take(open)) }
    s.market = { day: s.day, options: MARKETS.filter((m) => options.includes(m)), pick: null }
  }
  /** What each card on the table is worth knowing about: how many of today's likely wishes it touches. */
  marketCards() { const m = this.s.market, orders = this.forecast(); return m && m.day === this.s.day ? m.options.map((id) => ({ id, n: marketNumber(id), use: marketUse(id, orders), goods: lineOf(id).filter((x) => this.recipeOpen(x)).map((x) => x.id) })) : [] }
  /** Free to change while the shop is still closed. Opening makes it final, and it is part of what a restart returns to. */
  pickMarket(id: MarketId) { const m = this.s.market; if (this.s.phase !== 'MORNING' || m?.day !== this.s.day || !m.options.includes(id)) return false; m.pick = id; this.emit({ type: 'state' }); return true }
  openShop() { if (this.s.phase !== 'MORNING') return false; this.s.phase = 'SERVICE'; this.snapshot(); this.emit({ type: 'phase', phase: 'SERVICE' }); return true }
  /** Remembers the whole run as it is right now. The snapshot never contains another snapshot. */
  snapshot() { this.save.opening = copy(this.save.run) }
  get canRestart() { return this.s.phase === 'SERVICE' && !!this.save.opening }
  /** Back to the moment the shop opened: coins, hearts, town, games and all. Settings and real-world rewards stay. */
  restartDay() {
    if (!this.canRestart) return false
    this.save.run = copy(this.save.opening!); this.emit({ type: 'phase', phase: 'SERVICE', restarted: true }); return true
  }
  /** The only place dewdrops leave, so the evening's list adds up for them too. */
  spendDew(n: number, on: DewUse) { if (this.s.dew < n) return this.block('dew'); this.s.dew -= n; const o = this.s.stats.dewOut; o[on] = (o[on] ?? 0) + n; return true }
  /** Halves the time left on everything growing now, and the growing time of whatever is planted later today. */
  useSprinkler() {
    const s = this.s; if (s.phase === 'CLOSING' || s.sprinkler) return false
    const plots = this.growing; if (!plots.length) return this.block('growing')
    if (!this.spendDew(BAL.sprinklerDew, 'sprinkler')) return false
    for (const i of plots) { const p = s.plots[i]; p.growMs -= (p.plantedAt + p.growMs - s.time) * (1 - BAL.sprinklerGrowth) }
    s.sprinkler = true; this.emit({ type: 'upgraded', what: 'sprinkler' }); return true
  }
  /** A fifth of what the guests paid today, as far as their gifts were fresh. Sales, repairs and gifts from the town do not count. */
  get tipShare() { return BAL.tipShare + this.decorFx('jar') }
  /** Two lines in the evening's list, each a share of its own number, so both can be checked by hand. */
  get tipParts() { const { jar, jarFresh } = this.s.stats, of = (n: number) => Math.floor(n * this.tipShare + 1e-6); return { fresh: of(jarFresh), late: of(jar - jarFresh) } }
  get tipAmount() { const p = this.tipParts; return p.fresh + p.late }
  takeTip() { const s = this.s; if (s.phase !== 'CLOSING' || s.stats.tipTaken) return false; s.stats.tipTaken = true; this.flow(this.tipAmount, 'tip'); this.emit({ type: 'upgraded', what: 'tip' }); return true }
  /** Dewdrops double the jar: takes it if needed, then adds the same amount again. */
  doubleTip() { const s = this.s; if (s.phase !== 'CLOSING' || s.stats.tipDoubled || !this.spendDew(BAL.tipDew, 'tip')) return false; this.takeTip(); s.stats.tipDoubled = true; this.flow(this.tipAmount, 'tip'); this.emit({ type: 'upgraded', what: 'tip' }); return true }

  // ---- shop ----
  /** Gardens of nine plots come from version 1 to 3; they go straight to twelve. */
  get plotUpgrade() { const n = this.s.plotCount; return BAL.plotUpgrades.find((u) => u.to > (n === 9 ? 10 : n)) ?? null }
  get shelfUpgrade() { return BAL.shelfUpgrades.find((u) => u.to > this.s.shelfOpen) ?? null }
  get helperUpgrade() { return BAL.helperUpgrades.find((u) => u.to > this.s.helper.level) ?? null }
  /** What the hamster should do from now on. */
  setHelper(mode: number) { const h = this.s.helper; if (mode < 0 || mode > h.level) return false; h.mode = mode; h.at = this.s.time + BAL.helperMs; this.emit({ type: 'state' }); return true }
  get workUpgrade() { return BAL.workUpgrades.find((u) => u.to > this.s.work) ?? null }
  pay(c: number, on: CoinSource) { if (this.s.coins < c) return this.block('coins'); this.flow(-c, on); return true }
  buy(what: 'plots' | 'shelf' | 'work' | 'helper') {
    const u = what === 'helper' ? this.helperUpgrade : what === 'plots' ? this.plotUpgrade : what === 'shelf' ? this.shelfUpgrade : this.workUpgrade; if (!u || !this.pay(u.price, 'grow')) return false
    if (what === 'plots') this.s.plotCount = u.to; else if (what === 'shelf') this.s.shelfOpen = u.to; else if (what === 'work') this.s.work = u.to; else this.s.helper = { level: u.to, mode: u.to, at: this.s.time + BAL.helperMs }
    this.emit({ type: 'upgraded', what }); return true
  }
  /** Seeds for the next days in one parcel. Open to buy again once it is used up. */
  get packOpen() { return this.town.t.open && this.s.day >= BAL.rareFromDay && !this.packDaysLeft }
  buyPack() {
    if (!this.packOpen || !this.pay(BAL.packPrice, 'grow')) return false
    // Bought in the evening it starts the next morning, so no day is wasted.
    this.town.t.pack = this.s.day + BAL.packDays - (this.s.phase === 'CLOSING' ? 0 : 1); this.emit({ type: 'pack', days: BAL.packDays }); return true
  }
  chooseDecor(id: string) {
    const d = decorItem(id), own = this.s.decor.owned.includes(id), eq = this.s.decor.equipped
    if (!own && (d.gift || d.season !== undefined || !this.pay(d.price, 'decor'))) return false
    if (!own) this.s.decor.owned.push(id)
    if (own && (d.slot === 'ground' || d.slot === 'mat') && eq[d.slot] === id) delete eq[d.slot]
    else eq[d.slot as DecorSlot] = id
    this.emit({ type: 'decor', id, bought: !own }); return true
  }
  get codexShare() {
    const s = this.s, have = s.codex.crops.length + s.codex.products.length + s.codex.stories.length + s.codex.moods.length
    return Math.min(1, have / (CROPS.length + RECIPES.length * 2 + FRIENDS.length * 3 + MOODS.length))
  }
  /** Every quarter of the book pays once. Called after anything that can fill a page. */
  private codexGifts() {
    const share = Math.floor(this.codexShare * 100 + 1e-6)
    for (const r of BAL.codexRewards) {
      if (share < r.at || !this.once('codex/' + r.at)) continue
      const decor = r.decor && !this.s.decor.owned.includes(r.decor) ? r.decor : undefined, coins = r.decor && !decor ? r.coins ?? 0 : 0
      if (decor) this.s.decor.owned.push(decor); this.flow(coins, 'codex'); this.s.dew += r.dew ?? 0; this.s.stats.dew.codex += r.dew ?? 0; this.town.gain(r.petals ?? 0, 'codex')
      this.emit({ type: 'codex', at: r.at, dew: r.dew ?? 0, petals: r.petals ?? 0, coins, decor })
    }
  }
  static decorForSale() { return DECOR }
  /** Everything that will be new when the shop opens next. */
  tomorrow() {
    const d = this.s.day + 1, base = (x: { unlockDay: number; season?: number }) => x.unlockDay === d && x.season === undefined, T = this.town, turns = d >= T.t.seasonFrom + BAL.seasonDays
    const orders = ([['mood', BAL.moodFromDay], ['big', BAL.bigFromDay], ['wish', BAL.starFromDay], ['gift', BAL.giftFromDay]] as const).filter(([, n]) => n === d).map(([k]) => k)
    return { crops: CROPS.filter(base), recipes: RECIPES.filter(base), orders, rare: d === BAL.rareFromDay, fair: d === BAL.marketDay, featured: d >= BAL.featuredFromDay && (d - BAL.featuredFromDay) % BAL.featuredEvery === 0 ? featuredMood(d) : null, season: turns ? (T.t.season + 1) % 4 : null, friend: this.nearFriend }
  }
  /** The neighbour who is closest to the next step of their friendship. */
  get nearFriend() {
    const all = FRIENDS.map((f) => { const have = this.s.friendship[f.id] ?? 0, to = BAL.friendshipSteps.find((n) => n > have); return { id: f.id, step: BAL.friendshipSteps.indexOf(to ?? 0) + 1, left: to ? to - have : Infinity, have } }).filter((x) => x.have > 0 && x.left < Infinity)
    return all.sort((a, b) => a.left - b.left)[0] ?? null
  }
}
type Job1 = { at: number; ms: number }
