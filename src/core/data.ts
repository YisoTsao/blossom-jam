import crops from '../data/crops.json'
import recipes from '../data/recipes.json'
import decor from '../data/decor.json'
import customers from '../data/customers.json'
import balance from '../data/balance.json'
import type { Crop, Customer, Decor, Mood, Recipe } from './types'
export const CROPS = crops as Crop[]
export const RECIPES = recipes as unknown as Recipe[]
export const DECOR = decor as Decor[]
export const CUSTOMERS = customers as Customer[]
export const BAL = balance
export const MOODS: Mood[] = ['cheer', 'thanks', 'blessing', 'love', 'calm', 'miss']
export const crop = (id: string) => CROPS.find((c) => c.id === id)!
export const recipe = (id: string) => RECIPES.find((r) => r.id === id)!
export const decorItem = (id: string) => DECOR.find((d) => d.id === id)!
export const customer = (id: string) => CUSTOMERS.find((c) => c.id === id)!
export const ordersForDay = (day: number) => BAL.ordersPerDay[Math.min(day, BAL.ordersPerDay.length) - 1]
export const featuredMood = (day: number): Mood | null =>
  day < BAL.featuredFromDay ? null : MOODS[Math.floor((day - BAL.featuredFromDay) / BAL.featuredEvery) % MOODS.length]
/** Prices follow the design rule: order = floor(base x 1.25), refined = base x 2.5. */
export const basePrice = (id: string, tier: 1 | 2) => Math.floor(recipe(id).basePrice * (tier === 2 ? BAL.refinedMultiplier : 1))
export const orderPrice = (id: string, tier: 1 | 2) => Math.floor(recipe(id).basePrice * (tier === 2 ? BAL.refinedMultiplier : 1) * BAL.orderMultiplier)
