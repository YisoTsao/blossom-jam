import type { LotId } from '../core/town'
import type { StationId } from '../core/types'
import { TOWN_POS } from '../assets'
export const W = 1280, H = 720
// ---- shop: garden on the left, work table in the middle, stall and guests on the right ----
export const plotX = (i: number) => 113 + (i % 4) * 104
export const plotY = (i: number) => 292 + Math.floor(i / 4) * 88
export function plotAt(x: number, y: number) { const c = Math.floor((x - 61) / 104), r = Math.floor((y - 246) / 88); return c >= 0 && c < 4 && r >= 0 && r < 3 ? r * 4 + c : -1 }
export const FEET = 520, BUBBLE_Y = 354
export const custX = (i: number) => 938 + i * 122
export function customerAt(x: number, y: number) { if (y < 316 || y > 530) return -1; const i = Math.floor((x - 877) / 122); return i >= 0 && i < 3 ? i : -1 }
export const slotX = (i: number) => 942 + (i % 4) * 84
export const slotY = (i: number) => (i < 4 ? 228 : 278)
export function slotAt(x: number, y: number) { const c = Math.floor((x - 900) / 84), r = y >= 188 && y < 253 ? 0 : y >= 253 && y < 316 ? 1 : -1; return c >= 0 && c < 4 && r >= 0 ? r * 4 + c : -1 }
export const stationX: Record<StationId, number> = { bench: 588, pot: 692, tea: 794 }
export const STATION_Y = 506
export const jobPos = (st: StationId) => ({ x: stationX[st], y: 394 })
export function stationAt(x: number, y: number): StationId | null { if (y < 366 || y > 560) return null; for (const st of ['bench', 'pot', 'tea'] as const) if (Math.abs(x - stationX[st]) < 51) return st; return null }
/** Where harvested goods fly to: the drawer. */
export const DRAWER = { x: 430, y: 650 }
export const COIN = { x: 40, y: 34 }
// ---- town ----
/** The hub of the windmill's blades. */
export const MILL = [165.9, 151.6]
/** Middle of the doorstep of each building. */
export const door = (id: string): [number, number] => { const [x, y, w, h] = TOWN_POS[id]; return [x + w / 2, y + h - 10] }
export const PLACES: (LotId | 'shop' | 'board')[] = ['mill', 'post', 'bakery', 'cafe', 'board', 'shop', 'fountain', 'kitchen', 'greenhouse']
// ---- the two games ----
export const GRID = { x: 384, y: 112, cell: 64 }
export const HAND = { x: 1092, y: [196, 368, 540], w: 280, h: 164, k: 0.5 }
