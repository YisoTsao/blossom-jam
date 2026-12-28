import { BAL, RECIPES, STATIONS, recipe } from './data'
import type { Order, StationId } from './types'
/** What a day's market can favour. Bouquets, jams and teas, and heart orders are there from the first market on; the rest joins as the shop learns more. */
export type MarketId = 'bouquet' | 'brew' | 'heart' | 'big' | 'gift' | 'season' | 'seeds' | 'petal'
export const MARKETS: MarketId[] = ['bouquet', 'brew', 'heart', 'big', 'gift', 'season', 'seeds', 'petal']
export const isMarket = (v: unknown): v is MarketId => MARKETS.includes(v as MarketId)
export const marketNumber = (id: MarketId) => BAL.market[id]
const LINE: Partial<Record<MarketId, StationId[]>> = { bouquet: ['bench'], brew: ['pot', 'tea'] }
/** How much more one gift pays today, as a share of its price. */
export function marketRate(id: MarketId | null, r: string, kind: Order['kind']): number {
  if (!id) return 0
  const yes = LINE[id]?.includes(recipe(r).station) || (id === 'big' && kind === 'big') || (id === 'gift' && kind === 'gift') || (id === 'season' && recipe(r).season !== undefined)
  return yes ? BAL.market[id] : 0
}
/** Single gifts a named order asks for. Heart orders are up to the player, so they name none. */
export const named = (o: Omit<Order, 'uid'>) => (o.kind === 'item' ? [o.recipe!] : o.kind === 'gift' ? [o.recipe!, o.recipe!] : o.kind === 'big' ? o.items! : [])
/** How often today's orders would use this market. */
export function marketUse(id: MarketId, orders: Omit<Order, 'uid'>[]): number {
  if (id === 'heart') return orders.filter((o) => o.kind === 'mood').length
  if (id === 'big' || id === 'gift') return orders.filter((o) => o.kind === id).length
  if (id === 'seeds' || id === 'petal') return orders.length
  return orders.flatMap(named).filter((r) => marketRate(id, r, 'item') > 0).length
}
export const lineOf = (id: MarketId) => RECIPES.filter((r) => LINE[id]?.includes(r.station) ?? (id === 'season' && r.season !== undefined))
export const perStation = (orders: Omit<Order, 'uid'>[]) => { const all = orders.flatMap(named); return Object.fromEntries(STATIONS.map((s) => [s, all.filter((r) => recipe(r).station === s).length])) as Record<StationId, number> }
