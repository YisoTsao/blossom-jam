/** Jam pot: drop fruit, two of a kind melt into the next one. Plain circle physics, no engine, no DOM. */
import { draw } from './rng'
export const POT = { x: 410, w: 460, floor: 664, line: 196, dropY: 112 }
export const RADII = [18, 24, 31, 39, 48, 58, 69, 81, 94, 108]
export const TOP = RADII.length - 1
export interface Fruit { id: number; tier: number; x: number; y: number; vx: number; vy: number; a: number; age: number }
export interface DropRun { fruits: Fruit[]; next: number; after: number; score: number; petals: number; bestTier: number; over: boolean; danger: number; nextId: number; rng: number; shaken?: boolean }
export type DropEvent = { type: 'merge'; x: number; y: number; tier: number; points: number; ids: [number, number]; chain: number } | { type: 'over' }
const STEP = 1 / 120, G = 1500
/** Smaller fruit come up more often, and nothing above a plum is ever dealt. */
const DEAL = [0, 0, 0, 1, 1, 1, 2, 2, 3]
export const dealFruit = (random: () => number) => DEAL[Math.min(DEAL.length - 1, Math.floor(random() * DEAL.length))]
/** The first pair is always two blueberries, so the first merge teaches itself. */
export const newDrop = (seed: number): DropRun => ({ fruits: [], next: 0, after: 0, rng: seed, score: 0, petals: 0, bestTier: 0, over: false, danger: 0, nextId: 1 })
/** Points for making this tier: 3, 6, 10, 15 and so on. */
export const mergePoints = (tier: number) => ((tier + 1) * (tier + 2)) / 2
export const clampX = (x: number, tier: number) => Math.min(POT.x + POT.w - RADII[tier], Math.max(POT.x + RADII[tier], x))

export function dropFruit(r: DropRun, x: number) {
  if (r.over) return null
  const random = () => draw(r)
  const tier = r.next, f: Fruit = { id: r.nextId++, tier, x: clampX(x, tier) + (random() - 0.5) * 0.4, y: POT.dropY, vx: 0, vy: 260, a: 0, age: 0 }
  r.fruits.push(f); r.next = r.after; r.after = dealFruit(random)
  return f
}
/** Tosses everything upwards and sideways to loosen a stuck pile. */
export function shakePot(r: DropRun) { const random = () => draw(r); for (const f of r.fruits) { f.vy -= 380 + random() * 260; f.vx += (random() - 0.5) * 620; f.age = 0 } r.danger = 0 }

let left = 0
/** Advances by dt seconds. Returns what happened, in order. */
export function stepDrop(r: DropRun, dt: number): DropEvent[] {
  const out: DropEvent[] = []
  left = Math.min(0.1, left + dt)
  while (left >= STEP && !r.over) { left -= STEP; tick(r, out) }
  return out
}
function tick(r: DropRun, out: DropEvent[]) {
  const fs = r.fruits, L = POT.x, R = POT.x + POT.w, ox = fs.map((f) => f.x), oy = fs.map((f) => f.y)
  for (const f of fs) { f.age += STEP; f.vy = Math.min(1400, f.vy + G * STEP); f.x += f.vx * STEP; f.y += f.vy * STEP }
  let hit: [Fruit, Fruit] | null = null
  const rub = new Map<Fruit, number>()
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
      const a = fs[i], b = fs[j], dx = b.x - a.x, dy = b.y - a.y, min = RADII[a.tier] + RADII[b.tier]
      if (Math.abs(dx) > min || Math.abs(dy) > min) continue
      const d = Math.hypot(dx, dy) || 0.01, over = min - d
      if (over < -0.6) continue
      if (a.tier === b.tier && !hit) hit = [a, b]
      if (over <= 0) continue
      const ma = RADII[a.tier] ** 2, mb = RADII[b.tier] ** 2, nx = dx / d, ny = dy / d, wa = mb / (ma + mb), push = over * 0.9
      a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push * (1 - wa); b.y += ny * push * (1 - wa)
      rub.set(a, 0.985); rub.set(b, 0.985)
    }
    for (const f of fs) { const q = RADII[f.tier]; if (f.x < L + q) f.x = L + q; if (f.x > R - q) f.x = R - q; if (f.y > POT.floor - q) { f.y = POT.floor - q; rub.set(f, 0.97) } }
  }
  fs.forEach((f, i) => {
    const m = rub.get(f) ?? 0.9995
    f.vx = ((f.x - ox[i]) / STEP) * m; f.vy = ((f.y - oy[i]) / STEP) * (rub.has(f) ? 0.96 : 1)
    const v = Math.hypot(f.vx, f.vy); if (v > 1500) { f.vx *= 1500 / v; f.vy *= 1500 / v }
    f.a += (f.vx * STEP) / RADII[f.tier]
  })
  if (hit) {
    const [a, b] = hit, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, tier = a.tier + 1
    r.fruits = fs.filter((f) => f !== a && f !== b)
    const points = tier > TOP ? 200 : mergePoints(tier)
    if (tier <= TOP) { r.fruits.push({ id: r.nextId++, tier, x: clampX(x, tier), y: Math.min(y, POT.floor - RADII[tier]), vx: (a.vx + b.vx) / 2, vy: Math.min(a.vy, b.vy, 0) * 0.3 - 60, a: a.a, age: 0 }); r.bestTier = Math.max(r.bestTier, tier) }
    r.score += points
    out.push({ type: 'merge', x, y, tier: Math.min(tier, TOP), points, ids: [a.id, b.id], chain: 0 })
  }
  // A fruit that has settled above the line starts the timer; merging it away stops it.
  const high = r.fruits.some((f) => f.age > 1 && f.y - RADII[f.tier] < POT.line && Math.abs(f.vy) < 160)
  r.danger = high ? r.danger + STEP : Math.max(0, r.danger - STEP * 2)
  if (r.danger > 2) { r.over = true; out.push({ type: 'over' }) }
}
