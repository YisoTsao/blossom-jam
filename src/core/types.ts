import type { PetalSource, TownState } from './town'
import type { MarketId } from './market'
export type Mood = 'cheer' | 'thanks' | 'blessing' | 'love' | 'calm' | 'miss'
export type StationId = 'bench' | 'pot' | 'tea'
export type DecorSlot = 'awning' | 'cloth' | 'lights' | 'sign' | 'ground' | 'mat'
export type Phase = 'MORNING' | 'SERVICE' | 'CLOSING'
export interface Crop { id: string; growSec: number; seed: number; unlockDay: number; season?: number }
export interface Recipe { id: string; station: StationId; craftSec: number; inputs: Record<string, number>; price: number; moods: Mood[]; unlockDay: number; season?: number }
export interface Decor { id: string; slot: DecorSlot; price: number; theme?: string; gift?: string; season?: number; fx?: { kind: DecorFx; n: number } }
/** patience and grow are shares, jar is added to the tip share, combo and fresh are seconds. */
export type DecorFx = 'patience' | 'jar' | 'combo' | 'fresh' | 'grow'
/** away: characters from earlier versions. Their hearts, stories and gifts stay in the book, but they no longer queue. */
export interface Customer { id: string; moods: Mood[]; gift?: string; accept?: string[]; away?: boolean }
/** plantedAt and Job.at are play time (RunState.time), so nothing grows while the game is in the background. */
export interface Plot { crop: string | null; plantedAt: number; growMs: number; last: string | null
  /** From a rare seed: slower, but a whole armful and extra petals. */
  rare?: boolean }
/** bound: made from emergency flowers, so it can be given away but never sold. */
export interface Product { recipe: string; tier: 1 | 2; bound?: boolean
  /** Guest time when it reached the shelf. Freshness only changes the tip, never the price, and nothing is ever thrown away. */
  at?: number }
export interface Job { recipe: string; at: number; ms: number; bound?: boolean }
export interface Order {
  uid: number; customer: string
  /** item: named. mood: any gift with the right meaning. big: two different things. gift: a gift box, or two of the same. */
  kind: 'item' | 'mood' | 'big' | 'gift'
  /** Guest time of arrival, for the patience hearts. */
  arrivedAt?: number
  items?: string[]; got?: boolean[]
  recipe?: string; mood?: Mood; line?: number; wish?: boolean
  /** An old friend's favourite: pays more and warms the heart twice. From fifteen hearts on. */
  pal?: boolean
  /** The least fresh part handed over so far, for orders that come in two parts. */
  fresh?: number
  /** The very first order never runs a patience clock and always pays the same. */
  first?: boolean
}
export interface DewLog { orders: number; friend: number; swipe: number; away: number; fest: number; market: number; task: number; visit: number; codex: number
  /** What an older save could not explain. */
  before: number }
/** Everything dewdrops can be spent on. */
export type DewUse = 'water' | 'sprinkler' | 'tip' | 'basket' | 'games' | 'before'
/** Every reason coins can move. base to combo are the parts of one payment; before is what an older save could not explain. */
export type CoinSource = 'base' | 'town' | 'patience' | 'combo' | 'sale' | 'letter' | 'bakery' | 'rescue' | 'basket' | 'before' | 'tip' | 'seeds' | 'grow' | 'decor' | 'repair' | 'market' | 'pal' | 'task' | 'visit' | 'codex'
export interface DayStats { income: number; orders: number; tips: number; seeds: number; petals: number; guests: Record<string, number>; dew: DewLog; tipDoubled: boolean; hearts: number; delivered: number; moodRight: number; tipTaken: boolean; bestCombo: number
  /** What the guests paid, counted only as far as each gift was still fresh. The tip jar is a share of this. */
  jar: number
  /** The part of the jar from gifts that were still perfectly fresh. */
  jarFresh: number
  /** Coins the seed market saved. */
  saved: number
  /** Coins when the day began. from plus everything in coins is always the purse. */
  from: number; coins: Partial<Record<CoinSource, number>>
  petal: Partial<Record<PetalSource | 'before', number>>
  /** Dewdrops and petals when the day began, and where they went. From plus everything in minus everything out is always what the player holds. */
  dewFrom: number; dewOut: Partial<Record<DewUse, number>>; petalFrom: number; petalOut: number
  /** Seeds paid for today: how many, and what they cost together. */
  sown: Record<string, { n: number; coins: number }>
}
/** tips: the small reminders. They never stop the game, and one switch turns them all off. */
export interface Settings { music: number; sfx: number; reducedMotion: boolean; highContrast: boolean; tips: boolean; locale: 'en' | 'zh' | null }
/** Everything that "Restart Day" rolls back. */
export interface RunState {
  phase: Phase
  day: number
  seed: number
  /** Milliseconds of play. Crops and crafts run on `time`, patience and the combo on `guest`. */
  time: number; guest: number
  ordersDone: number
  ordersSpawned: number
  coins: number
  hearts: number
  dew: number
  dewToday: number
  plotCount: number
  shelfOpen: number
  /** How many jobs each station can line up. */
  work: number
  streak: number
  lastDeliverAt: number
  plots: Plot[]
  inventory: Record<string, number>
  /** Emergency daisies in the inventory. */
  bound: number
  shelf: (Product | null)[]
  jobs: Record<StationId, Job[]>
  orders: (Order | null)[]
  nextUid: number
  friendship: Record<string, number>
  decor: { owned: string[]; equipped: Partial<Record<DecorSlot, string>> }
  codex: { crops: string[]; products: string[]; stories: string[]; moods: Mood[] }
  stickers: Partial<Record<Mood, number>>
  wishDate: string
  /** The real date each sticker or stamp was first earned. Missing for those from before dates were kept. */
  dates: Record<string, string>
  sprinkler: boolean
  /** Things that happen at most once a day. */
  today: { rescue?: boolean; event?: boolean; market?: number; rare?: number; free?: number }
  /** The hamster: 0 not here yet, 1 picks, 2 also plants again. mode is what the player asks of it, at is when it moves next. */
  helper: { level: number; mode: number; at: number }
  /** Payments already made, by key. Finished days are dropped, because a closed day can never be replayed. */
  paid: string[]
  stats: DayStats
  lastIncome: number
  tutorial: number
  /** What the player last chose to plant by hand. New plots start with it. */
  lastSeed: string | null
  /** Today's market. Dealt in the morning; the choice is final once the shop opens. */
  market: { day: number; options: MarketId[]; pick: MarketId | null } | null
  town: TownState
}
export interface SaveV7 {
  revision: number
  version: 7
  savedAt: number
  /** Last moment the player was here, by the wall clock. Never moves backwards. */
  seenAt: number
  run: RunState
  /** The run as it was when today's shop opened. Null when it is not known, for example right after an update. */
  opening: RunState | null
  settings: Settings
  /** Real-world rewards that a restart must neither remove nor hand out again. */
  externalClaims: string[]
  /** Cards that show themselves once, such as the first order of a kind. Not part of the day, so a restart never repeats them. */
  seen: string[]
  /** Real days in a row. day is a calendar day number, step the reward reached; a gap keeps the step. */
  visit: { day: number; step: number }
  /** What older versions knew and this one does not use, kept word for word. */
  legacy: { from?: number; stations?: StationId[]; lots?: Record<string, number>; seasons?: number; unknown?: Record<string, unknown> }
}
export type BlockReason = 'ingredients' | 'station' | 'shelf' | 'coins' | 'seed' | 'dew' | 'wait' | 'growing'
export type GameEvent =
  | { type: 'planted'; plot: number; crop: string; cost: number; helper?: boolean }
  | { type: 'harvested'; plot: number; crop: string; combo: number; amount: number; helper?: boolean; rare?: boolean }
  | { type: 'dew'; amount: number; slot?: number }
  | { type: 'rescue'; coins: number }
  | { type: 'gifted'; crop: string; amount: number; why: 'bound' | 'spring' }
  | { type: 'rain' }
  | { type: 'market'; petals: number; decor?: string }
  | { type: 'partial'; slot: number; product: Product; shelf: number }
  | { type: 'craftStarted'; station: StationId; slot: number; recipe: string }
  | { type: 'craftCollected'; station: StationId; recipe: string; shelf: number }
  | { type: 'craftCancelled'; station: StationId; recipe: string }
  | { type: 'delivered'; slot: number; order: Order; product: Product; coins: number; base: number; tip: number; hearts: number; shelf: number; featured: boolean }
  | { type: 'refused'; slot: number; reason: 'wrong' | 'empty' | 'mood' }
  | { type: 'orderArrived'; slot: number; order: Order }
  | { type: 'orderSwapped'; slot: number; order: Order }
  | { type: 'merged'; from: number; to: number; recipe: string }
  | { type: 'split'; from: number; to: number; recipe: string }
  | { type: 'sold'; shelf: number; coins: number }
  | { type: 'visit'; step: number; coins: number; dew: number }
  | { type: 'story'; customer: string; step: number; gift?: string }
  | { type: 'sticker'; mood: Mood }
  | { type: 'codex'; at: number; dew: number; petals: number; coins: number; decor?: string }
  | { type: 'phase'; phase: Phase; restarted?: boolean }
  | { type: 'upgraded'; what: string }
  | { type: 'pack'; days: number }
  | { type: 'ripened'; plot: number }
  | { type: 'decor'; id: string; bought: boolean }
  | { type: 'blocked'; reason: BlockReason; crop?: string }
  | { type: 'state' }
