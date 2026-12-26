export const W = 1280, H = 720
export const plotX = (i: number) => 100 + (i % 4) * 128
export const plotY = (i: number) => 230 + Math.floor(i / 4) * 129
export function plotAt(x: number, y: number) { const c = Math.floor((x - 36) / 128), r = Math.floor((y - 165) / 129); return c >= 0 && c < 4 && r >= 0 && r < 3 ? r * 4 + c : -1 }
export const custX = (i: number) => 754 + i * 205
export const COUNTER_Y = 400, BUBBLE_Y = 184
export const slotX = (i: number) => 708 + (i % 4) * 87.3
export const slotY = (i: number) => (i < 4 ? 470 : 550)
export function slotAt(x: number, y: number) { const c = Math.floor((x - 664) / 87.3), r = y >= 428 && y < 510 ? 0 : y >= 510 && y < 592 ? 1 : -1; return c >= 0 && c < 4 && r >= 0 ? r * 4 + c : -1 }
export function customerAt(x: number, y: number) { if (y < 126 || y > 424) return -1; const i = Math.floor((x - 652) / 205); return i >= 0 && i < 3 && x < 1268 ? i : -1 }
export const stationX = { bench: 1090, pot: 1205 } as const
export const jobPos = (st: 'bench' | 'pot', slot: number, cap: number) => ({ x: stationX[st] + (cap > 1 ? (slot ? 27 : -27) : 0), y: 459 })
export const seedX = (i: number) => 68 + i * 90, SEED_Y = 652, AGAIN_X = 600
export const recipeX = (i: number) => 694 + i * 75.6, RECIPE_Y = 656
export const SPOT = { mill: [150, 352], post: [420, 352], bakery: [692, 352], cafe: [962, 352], board: [1180, 330], shop: [172, 636], fountain: [470, 636], kitchen: [770, 636], greenhouse: [1086, 636] } as const
export const GRID = { x: 384, y: 112, cell: 64 }
export const HAND = { x: 1092, y: [196, 368, 540], w: 280, h: 164, k: 0.5 }
