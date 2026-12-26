import type { TownState } from './town'
export type Mood = 'cheer' | 'thanks' | 'blessing' | 'love' | 'calm' | 'miss'
export type StationId = 'bench' | 'pot'
export type DecorSlot = 'awning' | 'cloth' | 'lights' | 'sign' | 'ground'
export type Phase = 'MORNING' | 'SERVICE' | 'CLOSING'
export interface Crop { id: string; growSec: number; seed: number; sell: number; unlockDay: number }
export interface Recipe { id: string; station: StationId; craftSec: number; inputs: Record<string, number>; basePrice: number; moods: Mood[]; unlockDay: number }
export interface Decor { id: string; slot: DecorSlot; price: number; theme?: string; gift?: string }
export interface Customer { id: string; regular: boolean; moods: Mood[]; gift?: string }
/** growMs is stored per planting so a sprinkler never changes the past. */
export interface Plot { crop: string | null; plantedAt: number; growMs: number; last: string | null }
export interface Product { recipe: string; tier: 1 | 2 }
export interface Job { recipe: string; startedAt: number }
export interface Order {
  uid: number; customer: string; kind: 'item' | 'mood' | 'big'
  /** Clock time of arrival, for the patience hearts. */
  arrivedAt?: number
  /** Big orders: two gifts, handed over one at a time and paid together. */
  items?: string[]; got?: boolean[]
  recipe?: string; tier: 1 | 2; mood?: Mood; line?: number; wish?: boolean
}
export interface DewLog { close: number; orders: number; friend: number; swipe: number }
export interface DayStats { income: number; tips: number; seeds: number; guests: Record<string, number>; dew: DewLog; tipDoubled: boolean; hearts: number; delivered: number; moodRight: number; friends: Record<string, number>; rawSold: number; tipTaken: boolean; bestCombo: number }
export interface Settings { music: number; sfx: number; reducedMotion: boolean; highContrast: boolean; locale: 'en' | 'zh' | null }
export interface SaveState {
  version: number
  phase: Phase
  day: number
  ordersDone: number
  ordersSpawned: number
  coins: number
  hearts: number
  dew: number
  dewToday: number
  plotCount: number
  shelfOpen: number
  /** Quick deliveries in a row, and when the last one happened. */
  streak: number
  lastDeliverAt: number
  plots: Plot[]
  inventory: Record<string, number>
  shelf: (Product | null)[]
  stations: Record<StationId, number>
  jobs: Record<StationId, (Job | null)[]>
  orders: (Order | null)[]
  nextUid: number
  friendship: Record<string, number>
  decor: { owned: string[]; equipped: Partial<Record<DecorSlot, string>> }
  codex: { crops: string[]; products: string[]; stories: string[]; moods: Mood[] }
  stickers: Partial<Record<Mood, number>>
  wishDate: string
  sprinkler: boolean
  stats: DayStats
  lastIncome: number
  tutorial: number
  settings: Settings
  lastSeenAt: number
  /** Added in version 3: the town map, its two games and the seasons. */
  town: TownState
}
export type GameEvent =
  | { type: 'planted'; plot: number; crop: string; cost: number }
  | { type: 'harvested'; plot: number; crop: string; combo: number }
  | { type: 'dew'; amount: number; slot?: number }
  | { type: 'rescue'; coins: number }
  | { type: 'partial'; slot: number; product: Product; shelf: number }
  | { type: 'craftStarted'; station: StationId; slot: number; recipe: string }
  | { type: 'craftCollected'; station: StationId; slot: number; recipe: string; shelf: number }
  | { type: 'delivered'; slot: number; order: Order; product: Product; result: 'exact' | 'right' | 'other'; coins: number; base: number; tip: number; hearts: number; shelf: number; featured: boolean }
  | { type: 'refused'; slot: number; reason: 'wrong' | 'empty' }
  | { type: 'orderArrived'; slot: number; order: Order }
  | { type: 'merged'; from: number; to: number; recipe: string }
  | { type: 'sold'; shelf: number; coins: number }
  | { type: 'story'; customer: string; step: number; gift?: string }
  | { type: 'sticker'; mood: Mood }
  | { type: 'phase'; phase: Phase }
  | { type: 'upgraded'; what: string }
  | { type: 'decor'; id: string; bought: boolean }
  | { type: 'blocked'; reason: 'ingredients' | 'station' | 'shelf' | 'coins' | 'seed' | 'dew'; crop?: string }
  | { type: 'state' }
