import type { Game } from '../src/core/game'
import { DECOR, STATIONS, recipe } from '../src/core/data'
import { LOTS } from '../src/core/town'
import { playBlocks, playDrop } from './townbot'
export const rand = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** A simple steady player: deliver, craft, harvest, plant what open orders need. One action every `step` ms. */
/** market: which of today's cards to take, by its place on the table. */
/** spare: true plants whatever is left over with cheap seeds; 'full' is a player who keeps every plot busy with the dearest ones, rare seeds first. 'stroll' does the same, looks after the garden before the counter and lets each guest wait a while: the way the owner of this game played days 4 and 5. */
export function playDay(g: Game, step = 1500, spare: boolean | 'full' | 'stroll' = true, market = 0) {
  let ticks = 0
  if (g.s.phase === 'MORNING') { const m = g.s.market; if (m) g.pickMarket(m.options[market % m.options.length]); g.openShop() }
  while (!g.dayFinished) {
    if (++ticks > 4000) throw new Error('stuck on day ' + g.s.day + JSON.stringify([g.s.orders, g.s.shelf, g.s.jobs, g.s.inventory, g.s.coins]))
    g.tick(step); g.spawnOrder(); act(g, ticks, spare)
    for (const [k, n] of Object.entries(g.s.inventory)) if (n < 0) throw new Error('negative ' + k)
    if (g.s.coins < 0) throw new Error('negative coins')
  }
  return ticks * step / 1000
}
function act(g: Game, ticks: number, spare: boolean | 'full' | 'stroll') {
  const s = g.s, slow = spare === 'stroll', rich = slow || spare === 'full'
  if (slow && g.harvestAll()) return
  for (let i = 0; i < 3; i++) { const m = s.orders[i] && !(slow && s.day > 1 && s.orders[i]!.kind !== 'mood' && g.patience(s.orders[i]!).hearts > 0) ? g.matches(i) : []; if (m.length && g.deliver(i, m[0])) return }
  for (let i = 0; i < 3; i++) if (g.canSwap(i) && !s.orders.some((o) => o && g.reachable(o))) { g.swapOrder(i); return }
  const queue: string[] = []
  for (const o of s.orders) if (o) queue.push(...(o.kind === 'mood' ? [g.recipes.filter((r) => r.moods.includes(o.mood!)).sort((a, b) => a.price - b.price)[0].id] : o.kind === 'gift' ? o.got!.filter((x) => !x).map(() => o.recipe!) : g.wants(o).map((w) => w.recipe)))
  for (const r of [...s.shelf.flatMap((p) => (p ? Array(p.tier).fill(p.recipe) as string[] : [])), ...STATIONS.flatMap((st) => s.jobs[st].map((j) => j.recipe))]) { const k = queue.indexOf(r); if (k >= 0) queue.splice(k, 1) }
  if (g.freeSlot < 0 && queue.length) { g.sellShelf(s.shelf.findIndex(Boolean)); return }
  for (const q of queue) if (g.canCraft(recipe(q)) && s.jobs[recipe(q).station].length < s.work && g.craft(q)) return
  if (g.harvestAll()) return
  const need: Record<string, number> = {}
  for (const q of queue) for (const [k, n] of Object.entries(recipe(q).inputs)) need[k] = (need[k] ?? 0) + n
  for (const k in need) need[k] -= g.have(k) + s.plots.filter((p) => p.crop === k).length
  for (let i = 0; i < s.plotCount; i++) if (!s.plots[i].crop) {
    const k = Object.keys(need).find((x) => need[x] > 0 && g.seedOpen(x) && g.seedPrice(x) <= s.coins); if (k) { if (g.plant(i, k)) need[k]--; continue }
    const open = g.crops.filter((c) => g.seedOpen(c.id)); if (rich) { if (g.rareLeft && s.coins >= 45 && g.plant(i, 'rare')) continue; const k = [...open].sort((a, b) => g.seedPrice(b.id) - g.seedPrice(a.id))[ticks % Math.min(2, open.length)]; if (s.coins > 60) g.plant(i, k.id); continue }
    if (spare && s.coins > 60) g.plant(i, open[(i + ticks) % open.length].id)
  }
}
export type Plan = 'shop' | 'decor' | 'games'
export interface Report { days: number; firstRepair: number; firstFestival: number; springNet: number; income: number; seeds: number; petals: Record<string, number>; coins: number; seconds: number }
/** Plays until a festival (or a number of days), spending the way one kind of player would. */
export function playSeason(g: Game, plan: Plan, seasons = 1, max = 60, daily = true): Report {
  const r: Report = { days: 0, firstRepair: 0, firstFestival: 0, springNet: 0, income: 0, seeds: 0, petals: {}, coins: 0, seconds: 0 }, from = g.s.town.total.festivals
  g.town.on((e) => { if (e.type === 'petals') r.petals[e.from] = (r.petals[e.from] ?? 0) + e.amount; if (e.type === 'built' && e.lot !== 'post' && !r.firstRepair) r.firstRepair = g.s.day; if (e.type === 'feast' && !r.firstFestival) r.firstFestival = g.s.day })
  const start = g.s.coins
  while (g.s.town.total.festivals < from + seasons && r.days < max) {
    r.seconds += playDay(g); r.days++
    if (!daily) for (const q of g.s.town.tasks) q.goal = 1e9
    g.closeShop(); r.income += g.s.stats.income; r.seeds += g.s.stats.seeds; g.takeTip()
    const town = () => { for (const l of LOTS) if (!g.s.town.lots[l]) g.town.build(l) }
    if (plan === 'decor') { if (!g.s.town.lots.post) g.town.build('post'); if (!g.s.town.lots.fountain) g.town.build('fountain'); { const d = DECOR.find((x) => x.price > 0 && !g.s.decor.owned.includes(x.id) && x.price <= g.s.coins); if (d) g.chooseDecor(d.id) } } else town()
    if (plan === 'games') { if (g.s.town.lots.kitchen) playDrop(g, rand(g.s.day), 80); if (g.s.town.lots.greenhouse) playBlocks(g, 80) }
    if (plan === 'shop') { g.buy('plots'); g.buy('work'); g.buy('shelf') }
    const l = g.town.letter; if (l) { const k = l.accept.find((a) => g.town.canMakeNow(a)); if (k) g.town.answer(k) }
    if (g.town.canCelebrate) { let o = g.town.offers().find((x) => x.ready); if (!o) { g.s.inventory.daisy = Math.max(4, g.have('daisy')); o = g.town.offers().find((x) => x.ready) } if (o) g.town.celebrate(o.recipe) }
    g.nextDay()
  }
  r.springNet = g.s.coins - start; r.coins = g.s.coins; return r
}
