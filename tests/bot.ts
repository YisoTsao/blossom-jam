import type { Game } from '../src/core/game'
import { recipe } from '../src/core/data'
export const rand = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** A simple steady player: harvest, replant what open orders need, craft, deliver. */
export function playDay(g: Game, c: { t: number }, step = 1500, spare = true) {
  let ticks = 0
  while (!g.dayFinished) {
    if (++ticks > 4000) throw new Error('stuck on day ' + g.s.day + JSON.stringify(g.s.orders) + JSON.stringify(g.s.shelf))
    c.t += step; g.spawnOrder()
    const orders = g.s.orders.map((o, i) => ({ o, i })).filter((x) => x.o)
    const want = orders.flatMap(({ o }) => (o!.kind === 'mood' ? [{ r: g.recipes.find((r) => r.moods.includes(o!.mood!))!.id, tier: o!.tier }] : g.wants(o!).map((w) => ({ r: w.recipe, tier: w.tier }))))
    let did = false
    for (const { o, i } of orders) { const k = g.s.shelf.findIndex((p) => p && (o!.kind !== 'mood' ? g.wants(o!).some((w) => w.recipe === p.recipe && w.tier === p.tier) : recipe(p.recipe).moods.includes(o!.mood!))); if (k >= 0) { did = g.deliver(i, k); break } }
    if (did) continue
    for (const w of want) if (w.tier === 2) { const a = g.s.shelf.findIndex((p) => p?.recipe === w.r && p.tier === 1), b = g.s.shelf.findIndex((p, i) => i > a && p?.recipe === w.r && p.tier === 1); if (a >= 0 && b >= 0) { did = g.merge(a, b); break } }
    if (did) continue
    for (const st of ['bench', 'pot'] as const) for (const k of [0, 1]) if (!did && g.jobProgress(st, k) >= 1) did = g.collect(st, k)
    if (did) continue
    const queue = want.flatMap((w) => Array(w.tier === 2 ? 2 : 1).fill(w.r) as string[])
    for (const p of [...g.s.shelf, ...g.s.jobs.bench, ...g.s.jobs.pot]) if (p) { const k = queue.indexOf(p.recipe); if (k >= 0) queue.splice(k, 1) }
    for (const q of queue) if (g.canCraft(recipe(q)) && g.craft(q)) { did = true; break }
    if (did) continue
    const ripe = g.s.plots.map((_, i) => i).filter((i) => g.stage(i) === 'ripe')
    if (ripe.length) { ripe.forEach((i, k) => g.harvest(i, k + 1)); continue }
    const need: Record<string, number> = {}
    for (const q of queue) for (const [k, n] of Object.entries(recipe(q).inputs)) need[k] = (need[k] ?? 0) + n
    for (const [k, n] of Object.entries(g.s.inventory)) if (need[k]) need[k] -= n
    for (const p of g.s.plots) if (p.crop && need[p.crop]) need[p.crop]--
    for (let i = 0; i < g.s.plotCount; i++) if (!g.s.plots[i].crop) { const k = Object.keys(need).find((x) => need[x] > 0) ?? (spare ? g.crops[(i + ticks) % g.crops.length].id : null); if (!k) continue; if (need[k]) need[k]--; g.plant(i, k) }
  }
  return ticks * step / 1000
}
