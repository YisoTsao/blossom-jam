import crops from '../data/crops.json'
import recipes from '../data/recipes.json'
import decor from '../data/decor.json'
import customers from '../data/customers.json'
import balance from '../data/balance.json'
import type { Crop, Customer, Decor, Mood, Recipe, StationId } from './types'
export const CROPS = crops as Crop[]
export const RECIPES = recipes as unknown as Recipe[]
export const DECOR = decor as Decor[]
export const CUSTOMERS = customers as Customer[]
/** Neighbours who still visit, in the order their letters arrive. */
export const FRIENDS = CUSTOMERS.filter((c) => !c.away)
export const BAL = balance
export const STATIONS: StationId[] = ['bench', 'pot', 'tea']
export const MOODS: Mood[] = ['cheer', 'thanks', 'blessing', 'love', 'calm', 'miss']
export const crop = (id: string) => CROPS.find((c) => c.id === id)!
export const recipe = (id: string) => RECIPES.find((r) => r.id === id)!
export const decorItem = (id: string) => DECOR.find((d) => d.id === id)!
export const customer = (id: string) => CUSTOMERS.find((c) => c.id === id)!
export const ordersForDay = (day: number) => BAL.ordersPerDay[Math.min(day, BAL.ordersPerDay.length) - 1]
export const featuredMood = (day: number): Mood | null =>
  day < BAL.featuredFromDay ? null : MOODS[Math.floor((day - BAL.featuredFromDay) / BAL.featuredEvery) % MOODS.length]
/** A gift box is worth a little more than its two halves, whole coins only. */
export const priceOf = (id: string, tier: 1 | 2) => Math.floor(recipe(id).price * (tier === 2 ? BAL.giftMultiplier : 1) + 1e-6)
/** Half price, whole coins. Boxes can be taken apart again for free, so selling is the only step that pays and it happens once per gift. */
export const sellPrice = (id: string, tier: 1 | 2) => Math.floor(priceOf(id, tier) * BAL.quickSellMultiplier)
