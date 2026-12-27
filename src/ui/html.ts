import { icon } from '../assets'
import { RECIPES, recipe } from '../core/data'
import type { Game } from '../core/game'
import { locale } from '../i18n'
export const num = (n: number) => n.toLocaleString('en-US')
export const pct = (n: number) => Math.round(n * 100)
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const list = (a: string[]) => a.join(locale() === 'zh' ? '、' : ', ')
export const stat = (k: string, v: string, cls = '') => `<div class="stat ${cls}"><span>${k}</span><b>${v}</b></div>`
export const tag = (ic: string, text: string, size = 28, cls = '') => `<span class="tag ${cls}">${icon(ic, size)}${text}</span>`
export const button = (a: string, v: string, label: string, cls = '', attr = '') => `<button class="btn ${cls}" data-a="${a}" data-v="${v}" ${attr}>${label}</button>`
/** What a gift is made of, and what is still missing. */
export const needs = (core: Game, id: string, size = 26) => Object.entries(recipe(id).inputs).map(([k, n]) => { const have = core.have(k); return `<span class="need ${have < n ? 'miss' : ''}">${icon('item_' + k, size)}${Math.min(have, n)}/${n}</span>` }).join('')
export const giving = (mood: string) => RECIPES.filter((r) => (r.moods as string[]).includes(mood))
