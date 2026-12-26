import { BAL, CROPS, DECOR, RECIPES, ordersForDay } from './data'
import { newTown, readTown } from './town'
import type { DayStats, SaveState } from './types'
export const SAVE_VERSION = 3
export const emptyStats = (): DayStats => ({ income: 0, tips: 0, seeds: 0, guests: {}, dew: { close: 0, orders: 0, friend: 0, swipe: 0 }, tipDoubled: false, hearts: 0, delivered: 0, moodRight: 0, friends: {}, rawSold: 0, tipTaken: false, bestCombo: 0 })

export function newGame(now: number): SaveState {
  return {
    version: SAVE_VERSION, phase: 'SERVICE', day: 1, ordersDone: 0, ordersSpawned: 0, coins: 0, hearts: 0, dew: 0, dewToday: 0,
    plotCount: BAL.startPlots, shelfOpen: BAL.shelfStart, streak: 0, lastDeliverAt: 0,
    // First screen: six daisies already in bloom.
    plots: Array.from({ length: 12 }, (_, i) => ({ crop: i < BAL.startPlots ? 'daisy' : null, plantedAt: now - 60000, growMs: 15000, last: null })),
    inventory: {}, shelf: Array(BAL.shelfSlots).fill(null), stations: { bench: 1, pot: 1 }, jobs: { bench: [null, null], pot: [null, null] },
    orders: [null, null, null], nextUid: 1, friendship: {},
    decor: { owned: DECOR.filter((d) => d.price === 0 && !d.gift).map((d) => d.id), equipped: { awning: 'awning_pink', cloth: 'cloth_plain', lights: 'lights_plain', sign: 'sign_plain' } },
    codex: { crops: [], products: [], stories: [], moods: [] }, stickers: {}, wishDate: '', sprinkler: false, stats: emptyStats(), lastIncome: 0, tutorial: 0,
    settings: { music: 0.6, sfx: 0.9, reducedMotion: false, highContrast: false, locale: null }, lastSeenAt: now, town: newTown(),
  }
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown, d: number, min = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, v) : d)

/** Version 1 (first release) to 2: per-guest hearts, dew log, patience, shelf rows. Never takes anything away. */
function fromV1(raw: Record<string, unknown>) {
  const st = (isObj(raw.stats) ? raw.stats : {}) as Partial<DayStats>, guests: Record<string, number> = { ...st.friends }
  // Version 1 only logged the three regulars. On day one the missing guest is always the hamster.
  const rest = num(st.hearts, 0) - Object.values(guests).reduce((a, b) => a + b, 0)
  if (rest > 0) guests[raw.day === 1 ? 'hamster' : 'other'] = rest
  const dew = emptyStats().dew
  if (raw.phase === 'CLOSING') { dew.close = BAL.dewClose; dew.orders = BAL.dewAllOrders; raw.dew = num(raw.dew, 0) + dew.close + dew.orders }
  raw.stats = { ...st, guests, dew }
  raw.shelfOpen = BAL.shelfSlots // the full shelf was open from the start
  if (num(raw.tutorial, 0) >= 6 && num(raw.day, 1) > 1) raw.tutorial = 7
}

/** Returns null when the text cannot be used; the caller keeps the original string. */
export function parseSave(text: string, now: number): SaveState | null {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return null }
  if (!isObj(raw) || typeof raw.version !== 'number' || raw.version > SAVE_VERSION || !Array.isArray(raw.plots)) return null
  if (raw.version < 2) fromV1(raw)
  // Version 2 to 3 only adds the town, which readTown fills in when it is missing.
  const d = newGame(now)
  const s = { ...d, ...raw, settings: { ...d.settings, ...(raw.settings as object) }, codex: { ...d.codex, ...(raw.codex as object) }, stats: { ...d.stats, ...(raw.stats as object), dew: { ...d.stats.dew, ...(raw.stats as Partial<DayStats> | undefined)?.dew } }, stations: { ...d.stations, ...(raw.stations as object) }, jobs: { ...d.jobs, ...(raw.jobs as object) }, version: SAVE_VERSION, town: readTown(raw.town) } as SaveState
  s.day = Math.floor(num(s.day, 1, 1)); s.coins = Math.floor(num(s.coins, 0)); s.dew = Math.floor(num(s.dew, 0)); s.hearts = Math.floor(num(s.hearts, 0))
  const away = Math.max(0, now - num(s.lastSeenAt, now)) // guests do not lose patience while the game is closed
  const cropIds = new Set(CROPS.map((c) => c.id)), recipeIds = new Set(RECIPES.map((r) => r.id)), decorIds = new Set(DECOR.map((x) => x.id))
  s.plotCount = [6, 9, 12].includes(s.plotCount) ? s.plotCount : BAL.startPlots
  s.shelfOpen = s.shelfOpen >= BAL.shelfSlots || s.shelf?.slice(BAL.shelfStart).some(Boolean) ? BAL.shelfSlots : BAL.shelfStart
  s.plots = Array.from({ length: 12 }, (_, i) => { const p = s.plots[i]; return p && (p.crop === null || cropIds.has(p.crop)) ? { crop: p.crop, plantedAt: Math.min(num(p.plantedAt, now), now), growMs: num(p.growMs, 15000, 1), last: p.last && cropIds.has(p.last) ? p.last : null } : { crop: null, plantedAt: 0, growMs: 1, last: null } })
  s.shelf = Array.from({ length: BAL.shelfSlots }, (_, i) => (s.shelf?.[i] && recipeIds.has(s.shelf[i]!.recipe) ? s.shelf[i] : null))
  for (const k of ['bench', 'pot'] as const) s.jobs[k] = [0, 1].map((i) => { const j = s.jobs[k]?.[i]; return j && recipeIds.has(j.recipe) ? { recipe: j.recipe, startedAt: Math.min(j.startedAt, now) } : null })
  s.orders = [0, 1, 2].map((i) => { const o = s.orders?.[i]; return o && (o.kind === 'mood' || (o.kind === 'big' ? o.items?.length === 2 && o.got?.length === 2 && o.items.every((r) => recipeIds.has(r)) : recipeIds.has(o.recipe ?? ''))) ? { ...o, arrivedAt: Math.min(now, num(o.arrivedAt, now) + away) } : null })
  s.streak = Math.floor(num(s.streak, 0)); s.lastDeliverAt = Math.min(now, num(s.lastDeliverAt, 0) + away)
  s.decor = { owned: (s.decor?.owned ?? []).filter((id) => decorIds.has(id)), equipped: Object.fromEntries(Object.entries(s.decor?.equipped ?? {}).filter(([, id]) => decorIds.has(id as string))) }
  // The count of filled orders is new, so older saves get the number their finished days add up to.
  if (!raw.town) s.town.total.delivered = Array.from({ length: s.day - 1 }, (_, i) => ordersForDay(i + 1)).reduce((a, n) => a + n, 0) + Math.floor(num(s.ordersDone, 0))
  if (!['MORNING', 'SERVICE', 'CLOSING'].includes(s.phase)) s.phase = 'MORNING'
  return s
}
