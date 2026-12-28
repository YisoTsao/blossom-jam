import { BAL, CROPS, CUSTOMERS, DECOR, RECIPES, STATIONS, ordersForDay, recipe } from './data'
import { isMarket, type MarketId } from './market'
import { mix } from './rng'
import { LOTS, festivalGoal, newTown, readTown, type LotId } from './town'
import type { CoinSource, DayStats, Job, Order, Product, RunState, SaveV7, Settings, StationId } from './types'
export const SAVE_VERSION = 7
export const emptyStats = (from: number, dew = 0, petals = 0): DayStats => ({ from, dewFrom: dew, dewOut: {}, petalFrom: petals, petalOut: 0, sown: {}, coins: {}, petal: {}, income: 0, orders: 0, tips: 0, seeds: 0, petals: 0, guests: {}, dew: { orders: 0, friend: 0, swipe: 0, away: 0, fest: 0, market: 0, task: 0, visit: 0, codex: 0, before: 0 }, tipDoubled: false, hearts: 0, delivered: 0, moodRight: 0, tipTaken: false, bestCombo: 0, jar: 0, jarFresh: 0, saved: 0 })
export const defaultSettings = (): Settings => ({ music: 0.6, sfx: 0.9, reducedMotion: false, highContrast: false, tips: true, locale: null })

export function newRun(seed: number): RunState {
  return {
    phase: 'SERVICE', day: 1, seed, time: 60000, guest: 0, ordersDone: 0, ordersSpawned: 0, coins: BAL.startCoins, hearts: 0, dew: 0, dewToday: 0,
    plotCount: BAL.startPlots, shelfOpen: BAL.shelfStart, work: 1, streak: 0, lastDeliverAt: 0,
    // First screen: six daisies already in bloom.
    plots: Array.from({ length: 12 }, (_, i) => ({ crop: i < BAL.startPlots ? 'daisy' : null, plantedAt: 0, growMs: 5000, last: null })),
    inventory: {}, bound: 0, shelf: Array(BAL.shelfSlots).fill(null), jobs: { bench: [], pot: [], tea: [] },
    orders: [null, null, null], nextUid: 1, friendship: {},
    decor: { owned: DECOR.filter((d) => d.price === 0 && !d.gift && d.season === undefined).map((d) => d.id), equipped: { awning: 'awning_pink', cloth: 'cloth_plain', lights: 'lights_plain', sign: 'sign_plain' } },
    codex: { crops: [], products: [], stories: [], moods: [] }, stickers: {}, wishDate: '', dates: {}, helper: { level: 0, mode: 0, at: 0 }, sprinkler: false, today: {}, paid: [], stats: emptyStats(BAL.startCoins), lastIncome: 0, tutorial: 0, lastSeed: null, market: null, town: newTown(),
  }
}
export function newGame(now: number, seed = mix(now, now / 65536)): SaveV7 {
  const run = newRun(seed)
  return { revision: 0, version: SAVE_VERSION, savedAt: now, seenAt: now, run, opening: JSON.parse(JSON.stringify(run)), settings: defaultSettings(), externalClaims: [], seen: [], visit: { day: 0, step: 0 }, legacy: {} }
}
type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown, d: number, min = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(min, v)) : d)
const int = (v: unknown, d = 0, min = 0) => Math.floor(num(v, d, min))
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const counts = (v: unknown) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).map(([k, n]) => [k, int(n)]).filter(([, n]) => (n as number) > 0)) as Record<string, number>
const cropIds = new Set(CROPS.map((c) => c.id)), recipeIds = new Set(RECIPES.map((r) => r.id)), decorIds = new Set(DECOR.map((d) => d.id)), people = new Set(CUSTOMERS.map((c) => c.id))
export type Parsed = { state: 'ok'; save: SaveV7; from: number } | { state: 'damaged' } | { state: 'future' }

/** Reads any version. Never throws, never guesses: text that is not a save is reported, and the caller keeps the original. */
export function parseSave(text: string, now: number): Parsed {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { state: 'damaged' } }
  if (!isObj(raw) || typeof raw.version !== 'number') return { state: 'damaged' }
  if (raw.version > SAVE_VERSION) return { state: 'future' }
  try {
    if (raw.version >= 4) { if (!isObj(raw.run) || !Array.isArray(raw.run.plots)) return { state: 'damaged' }; return { state: 'ok', save: readNew(raw, now), from: raw.version } }
    return Array.isArray(raw.plots) ? { state: 'ok', save: fromOld(raw, now), from: raw.version } : { state: 'damaged' }
  } catch (e) { console.warn('save could not be read', e); return { state: 'damaged' } }
}
/** Kinds of orders somebody who has played this far must have met, for saves from before the cards existed. */
const met = (day: number, season: number) => ['opening', 'item', ...(day > BAL.moodFromDay ? ['mood'] : []), ...(day > BAL.bigFromDay ? ['big'] : []), ...(day > BAL.starFromDay ? ['wish'] : []), ...(day > BAL.giftFromDay ? ['gift'] : []), 'season/' + season]
/** Version 4 is the same shape without the day's ledger, which readStats adds; its hints ended at step 7. Version 5 has no market, freshness, cards or visits yet, and one daily task instead of three. Version 6 had no calendar for the seasons and only listed what came in, not where dewdrops and petals went. */
function readNew(raw: Raw, now: number): SaveV7 {
  const read = (r: Raw) => { const run = readRun(r); if (raw.version === 4 && run.tutorial >= 7) run.tutorial = 9
    const q = isObj(r.town) ? r.town.daily as { have: number; goal: number; petals: number; done?: boolean } | null | undefined : null
    if (q && !q.done && q.have >= q.goal && run.phase !== 'CLOSING') { const n = int(q.petals); run.town.petals += n; run.town.points += n; run.stats.petals += n; run.stats.petal.quest = (run.stats.petal.quest ?? 0) + n } // finished, but not paid yet
    if (raw.version as number < 7) balance(run); return run }
  const st = isObj(raw.settings) ? raw.settings : {}, seen = Math.min(num(raw.seenAt, now), now), run = read(raw.run as Raw), v = isObj(raw.visit) ? raw.visit : {}, texts = (x: unknown) => list(x).filter((y): y is string => typeof y === 'string')
  return {
    revision: int(raw.revision), version: SAVE_VERSION, savedAt: num(raw.savedAt, now), seenAt: seen, run, opening: isObj(raw.opening) && Array.isArray(raw.opening.plots) ? read(raw.opening) : null,
    settings: { ...defaultSettings(), ...st } as Settings, externalClaims: texts(raw.externalClaims),
    seen: [...(Array.isArray(raw.seen) ? texts(raw.seen) : met(run.day, run.town.season)), ...(raw.version as number < 7 && run.paid.includes('ending') ? ['ending'] : []), ...(raw.version as number < 7 ? run.codex.moods.map((m) => 'mood/' + m) : [])], visit: { day: int(v.day), step: Math.min(BAL.visitCoins.length, int(v.step)) }, legacy: isObj(raw.legacy) ? raw.legacy as SaveV7['legacy'] : {},
  }
}
const readOrder = (v: unknown): Order | null => {
  if (!isObj(v)) return null; const o = v as unknown as Order, known = (r: unknown) => recipeIds.has(r as string)
  if (!people.has(o.customer) || !Number.isFinite(o.uid)) return null
  const pair = o.got?.length === 2
  return o.kind === 'mood' ? (typeof o.mood === 'string' ? o : null) : o.kind === 'big' ? (o.items?.length === 2 && pair && o.items.every(known) ? o : null) : o.kind === 'gift' ? (known(o.recipe) && pair ? o : null) : o.kind === 'item' && known(o.recipe) ? o : null
}
/** Goods from before freshness existed count as just made. */
const readShelf = (v: unknown, guest: number) => Array.from({ length: BAL.shelfSlots }, (_, i) => { const p = list(v)[i]; return isObj(p) && recipeIds.has(p.recipe as string) ? { recipe: p.recipe as string, tier: p.tier === 2 ? 2 : 1, at: Math.min(guest, num(p.at, guest)), ...(p.bound ? { bound: true } : {}) } as Product : null })
const signed = (v: unknown) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([, n]) => Number.isFinite(n) && n)) as Record<string, number>
/** Before version 5 a day only knew its totals. What they can not explain is kept as "before", so the purse still adds up. */
function readStats(raw: unknown, purse: number): DayStats {
  const d = emptyStats(purse), st = { ...d, ...(isObj(raw) ? raw : {}) } as DayStats
  const s: DayStats = { ...st, guests: counts(st.guests), dew: { ...d.dew, ...counts(st.dew) }, coins: signed(st.coins), petal: counts(st.petal), from: int(st.from), jar: isObj(raw) && 'jar' in raw ? int(st.jar) : int(st.orders), jarFresh: 0, saved: int(st.saved), dewFrom: int(st.dewFrom), dewOut: counts(st.dewOut), petalFrom: int(st.petalFrom), petalOut: int(st.petalOut), sown: Object.fromEntries(Object.entries(isObj(st.sown) ? st.sown : {}).filter(([k, x]) => cropIds.has(k) && isObj(x)).map(([k, x]) => [k, { n: int(x.n), coins: int(x.coins) }])) }
  s.jarFresh = isObj(raw) && 'jarFresh' in raw ? Math.min(s.jar, int(st.jarFresh)) : s.jar
  if (isObj(raw) && !isObj(raw.coins)) {
    const orders = int(st.orders), tips = Math.min(orders, int(st.tips)), jar = st.tipTaken ? Math.floor(orders * BAL.tipShare) * (st.tipDoubled ? 2 : 1) : 0
    s.coins = signed({ base: orders - tips, before: int(st.income) - orders + tips, tip: jar, seeds: -int(st.seeds) }); s.petal = counts({ before: st.petals })
    s.from = purse - purseChange(s); if (s.from < 0) { s.coins.before = (s.coins.before ?? 0) + s.from; s.from = 0 }
  }
  return s
}
const total = (o: object) => Object.values(o).reduce((a: number, n: number) => a + n, 0)
export const dewIn = (s: DayStats) => total(s.dew)
export const dewOut = (s: DayStats) => total(s.dewOut)
/** Works out what the day began with, from what is there now. Anything an older version did not write down is listed as "before". */
function balance(run: RunState) {
  const s = run.stats; s.dewOut = counts({ sprinkler: run.sprinkler ? BAL.sprinklerDew : 0, tip: s.tipDoubled ? BAL.tipDew : 0 })
  s.dewFrom = run.dew - dewIn(s) + dewOut(s); if (s.dewFrom < 0) { s.dewOut.before = -s.dewFrom; s.dewFrom = 0 }
  const listed = total(s.petal); if (s.petals > listed) s.petal.before = (s.petal.before ?? 0) + s.petals - listed; s.petals = total(s.petal)
  s.petalFrom = run.town.petals - s.petals; s.petalOut = 0; if (s.petalFrom < 0) { s.petalOut = -s.petalFrom; s.petalFrom = 0 }
}
/** All coins that came in and went out today. */
export const purseChange = (s: DayStats, only?: CoinSource[]) => Object.entries(s.coins).reduce((a, [k, n]) => a + (!only || only.includes(k as CoinSource) ? n : 0), 0)
/** Fixes every field on its own, so one bad value never costs the rest. */
function readRun(raw: Raw): RunState {
  const d = newRun(int(raw.seed, 1)), s = { ...d, ...raw } as RunState, time = num(raw.time, d.time)
  const dec = isObj(raw.decor) ? raw.decor as unknown as RunState['decor'] : d.decor, cod = isObj(raw.codex) ? raw.codex as unknown as RunState['codex'] : d.codex, mk = raw.market as Raw | null | undefined
  return {
    ...s, seed: num(raw.seed, 1, -Infinity), time, guest: num(raw.guest, 0), day: int(raw.day, 1, 1), phase: ['MORNING', 'SERVICE', 'CLOSING'].includes(raw.phase as string) ? s.phase : 'MORNING',
    ordersDone: int(raw.ordersDone), ordersSpawned: int(raw.ordersSpawned), coins: int(raw.coins), hearts: int(raw.hearts), dew: int(raw.dew), dewToday: int(raw.dewToday), nextUid: int(raw.nextUid, 1, 1), bound: int(raw.bound), lastIncome: int(raw.lastIncome), tutorial: int(raw.tutorial),
    plotCount: [6, 8, 9, 10, 12].includes(s.plotCount) ? s.plotCount : BAL.startPlots, shelfOpen: [4, 6, 8].includes(s.shelfOpen) ? s.shelfOpen : BAL.shelfStart, work: Math.min(3, int(raw.work, 1, 1)), streak: int(raw.streak), lastDeliverAt: num(raw.lastDeliverAt, 0),
    plots: Array.from({ length: 12 }, (_, i) => { const p = list(raw.plots)[i] as RunState['plots'][number] | undefined; return p && (p.crop === null || cropIds.has(p.crop)) ? { crop: p.crop, plantedAt: Math.min(num(p.plantedAt, time, -Infinity), time), growMs: num(p.growMs, 5000, 1), last: p.last && cropIds.has(p.last) ? p.last : null, ...(p.rare && p.crop ? { rare: true } : {}) } : { crop: null, plantedAt: 0, growMs: 1, last: null } }),
    inventory: counts(raw.inventory), shelf: readShelf(raw.shelf, num(raw.guest, 0)),
    jobs: Object.fromEntries(STATIONS.map((k) => [k, list((raw.jobs as Raw | undefined)?.[k]).filter((j): j is Job => isObj(j) && recipeIds.has(j.recipe as string) && Number.isFinite(j.at) && Number.isFinite(j.ms)).slice(0, 3)])) as Record<StationId, Job[]>,
    orders: [0, 1, 2].map((i) => readOrder(list(raw.orders)[i])), friendship: counts(raw.friendship),
    decor: { owned: [...new Set([...d.decor.owned, ...list(dec.owned) as string[]])], equipped: Object.fromEntries(Object.entries(dec.equipped ?? {}).filter(([, id]) => decorIds.has(id as string))) },
    codex: { crops: list(cod.crops) as string[], products: list(cod.products) as string[], stories: list(cod.stories) as string[], moods: list(cod.moods) as RunState['codex']['moods'] },
    stickers: counts(raw.stickers), wishDate: String(raw.wishDate ?? ''), dates: Object.fromEntries(Object.entries(isObj(raw.dates) ? raw.dates : {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>, sprinkler: !!raw.sprinkler, today: isObj(raw.today) ? raw.today : {}, paid: list(raw.paid).filter((x): x is string => typeof x === 'string'),
    helper: isObj(raw.helper) ? { level: Math.min(2, int(raw.helper.level)), mode: Math.min(int(raw.helper.level), int(raw.helper.mode)), at: num(raw.helper.at, 0) } : { ...d.helper },
    lastSeed: cropIds.has(raw.lastSeed as string) ? raw.lastSeed as string : null,
    market: isObj(mk) && list(mk.options).length && list(mk.options).every(isMarket) ? { day: int(mk.day), options: mk.options as MarketId[], pick: isMarket(mk.pick) ? mk.pick : null } : null,
    stats: readStats(raw.stats, int(raw.coins)), town: readTown(raw.town, int(raw.day, 1, 1)),
  }
}

/** Versions 1 to 3 kept everything in one flat object with wall-clock times. Nothing a player owned gets smaller here. */
function fromOld(raw: Raw, now: number): SaveV7 {
  const v = raw.version as number, save = newGame(now, mix(int(raw.coins), int(raw.day), int(raw.hearts), 17)), seen = Math.min(num(raw.lastSeenAt, now), now)
  const st = (isObj(raw.stats) ? raw.stats : {}) as Record<string, any>, day = int(raw.day, 1, 1), phase = raw.phase as string
  // Version 1 only logged the three regulars. On day one the missing guest is always the hamster.
  const guests = counts(v < 2 ? st.friends : st.guests)
  if (v < 2) { const rest = int(st.hearts) - Object.values(guests).reduce((a, b) => a + b, 0); if (rest > 0) guests[day === 1 ? 'hamster' : 'other'] = rest }
  const dew = int(raw.dew) + (v < 2 && phase === 'CLOSING' ? 3 : 0)
  const old = (isObj(raw.jobs) ? raw.jobs : {}) as Record<string, ({ recipe: string; startedAt: number } | null)[]>, two = (['bench', 'pot'] as const).filter((k) => (raw.stations as Raw | undefined)?.[k] === 2)
  const time = 1e9 // play time counts from here; old wall-clock moments become "this long before now"
  const jobs = Object.fromEntries(STATIONS.map((k) => [k, (old[k] ?? []).filter((j) => j && recipeIds.has(j.recipe)).map((j) => ({ recipe: j!.recipe, ms: recipe(j!.recipe).craftSec * 1000, at: time - Math.max(0, now - num(j!.startedAt, now)) }))]))
  // Bruno and Hamster moved away; whoever was waiting in their place now is a neighbour. Deluxe orders became gift orders.
  const orders = list(raw.orders).map((x) => { if (!isObj(x)) return null; const o = { ...x } as Raw & { arrivedAt?: number }; if (o.customer === 'bruno') o.customer = 'fox'; if (o.customer === 'hamster') o.customer = 'duck'; if (o.kind === 'item' && o.tier === 2) { o.kind = 'gift'; o.got = [false, false] } delete o.tier; o.arrivedAt = time - Math.max(0, seen - num(o.arrivedAt, seen)); return o })
  const seat = new Set<unknown>(); for (const o of orders) if (o) { if (seat.has(o.customer)) o.customer = ['poppy', 'duck', 'fox', 'mochi', 'lamb'].find((c) => !seat.has(c)); seat.add(o.customer) }
  const t = isObj(raw.town) ? raw.town as Raw & Record<string, any> : null, seasons = t ? int(t.season) : 0
  const run = readRun({
    ...raw, seed: save.run.seed, time, guest: time, jobs, orders, dew, bound: 0, paid: [], today: {},
    plots: list(raw.plots).map((p) => { const q = p as Raw; return { ...q, plantedAt: time - Math.max(0, now - num(q?.plantedAt, now)) } }),
    shelfOpen: v < 2 || raw.shelfOpen === 8 || list(raw.shelf).slice(4).some(Boolean) ? 8 : 4, work: Math.min(3, 1 + two.length),
    lastDeliverAt: time - Math.max(0, seen - num(raw.lastDeliverAt, 0)), stats: { ...st, guests, orders: int(raw.lastIncome || st.income), dew: { orders: int(st.dew?.orders), friend: int(st.dew?.friend), swipe: int(st.dew?.swipe) } },
    tutorial: day > 1 || int(raw.tutorial) >= 6 ? 9 : int(raw.tutorial) >= 4 ? 4 : 0, town: { ...t, tasks: [], letters: {}, letterDay: day, points: 0 },
  })
  if (day > 1) run.codex.products = [...new Set([...run.codex.products, ...RECIPES.filter((r) => r.season === undefined && OLD_DAYS[r.id] <= day).map((r) => r.id + ':1')])].filter((k) => v > 0)
  const T = run.town
  if (t) {
    const lots = isObj(t.lots) ? t.lots as Record<string, number> : {}, built = Object.values(lots).reduce((a, n) => a + int(n), 0)
    save.legacy.lots = Object.fromEntries(LOTS.map((l) => [l, int(lots[l])])); save.legacy.seasons = seasons
    // Repairs last now. Finishing a season used to take the whole street, so those streets come back standing.
    if (seasons) for (const l of LOTS) T.lots[l] = Math.max(1, T.lots[l])
    if (T.open || seasons || built) { T.open = true; for (const l of ['kitchen', 'greenhouse'] as LotId[]) T.lots[l] = Math.max(1, T.lots[l]) } // both games were open to everyone
    if (built && !T.lots.post) T.lots.post = 1
    // Building progress turns into season progress, and finished requests pay out.
    T.points = Math.round(Math.min(1, built / 15) * festivalGoal(seasons)); T.total.festivals = seasons
    if (built === 15 && !T.lots.fountain) T.lots.fountain = 1
    for (const q of list(t.quests) as { have: number; goal: number; petals: number }[]) if (q && q.have >= q.goal) { T.petals += int(q.petals); T.points += int(q.petals) }
  } else { // before version 3 nobody counted filled orders, so finished days are added up the way they were played
    const was = [5, 8, 10, 10, 12, 12, 14, 14, 15, 15]; T.total.delivered = Array.from({ length: day - 1 }, (_, i) => was[Math.min(i, 9)]).reduce((a, n) => a + n, 0) + run.ordersDone; T.open = day > 1 || run.ordersDone >= 3
  }
  // Gifts from friends now come at fifteen hearts, and nobody has to earn one twice.
  for (const c of CUSTOMERS) if (c.gift && (run.friendship[c.id] ?? 0) >= BAL.friendshipSteps[1] && !run.decor.owned.includes(c.gift)) run.decor.owned.push(c.gift)
  // A day may now need fewer guests than were already served.
  run.ordersDone = Math.min(run.ordersDone, ordersForDay(day)); run.ordersSpawned = Math.max(run.ordersDone + run.orders.filter(Boolean).length, Math.min(run.ordersSpawned, ordersForDay(day)))
  if (phase === 'CLOSING') { run.stats.dew.orders = int(st.dew?.close) + int(st.dew?.orders) || (v < 2 ? 3 : 0); run.paid = [`day/${day}/close`] }
  balance(run); save.run = run; save.seen = [...met(day, T.season), ...run.codex.moods.map((m) => 'mood/' + m)]; save.opening = null; save.seenAt = seen; save.savedAt = seen; if (isObj(raw.settings)) save.settings = { ...save.settings, ...raw.settings }
  save.legacy = { ...save.legacy, from: v, ...(two.length ? { stations: two } : {}) }
  const lost = { friends: st.friends, stations: raw.stations, quests: t?.quests, questsDone: t?.questsDone }; save.legacy.unknown = JSON.parse(JSON.stringify(lost))
  return save
}
/** Recipes that versions 1 to 3 handed out by this day stay known, even where version 4 teaches them later. */
const OLD_DAYS: Record<string, number> = { spring_posy: 1, strawberry_jam: 1, peony_berry_tea: 2, sweetheart_bouquet: 4, lavender_goodnight_tea: 6, peony_ceremony_bouquet: 7, blueberry_jam: 8, moonlight_preserve: 9 }
