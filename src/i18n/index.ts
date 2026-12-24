import { en, type Key } from './en'
import { zh } from './zh'
let cur: 'en' | 'zh' = 'en'
export const setLocale = (l: 'en' | 'zh') => { cur = l; document.documentElement.lang = l === 'zh' ? 'zh-Hant' : 'en' }
export const locale = () => cur
export const pickLocale = (tag: string | undefined | null): 'en' | 'zh' => (tag?.toLowerCase().startsWith('zh') ? 'zh' : 'en')
export const t = (k: string, v: Record<string, string | number> = {}) => ((cur === 'zh' ? zh : en)[k as Key] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(v[n] ?? ''))
export const productName = (id: string, tier: 1 | 2 = 1) => (tier === 2 ? t('deluxe', { x: t('prod.' + id) }) : t('prod.' + id))
export type { Key }
