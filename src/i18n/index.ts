import { en, type Key } from './en'
import { zh } from './zh'
import { HERO } from '../core/hero'
let cur: 'en' | 'zh' = 'en'
export const setLocale = (l: 'en' | 'zh') => { cur = l; document.documentElement.lang = l === 'zh' ? 'zh-Hant' : 'en' }
export const locale = () => cur
/** Traditional Chinese readers get Chinese; everyone else, including an unknown tag, gets English. */
export const pickLocale = (tag: string | undefined | null): 'en' | 'zh' => (/^zh$|^zh[-_](tw|hk|mo|hant)\b/i.test(tag ?? '') ? 'zh' : 'en')
/** {n} is filled in; {n#coin#coins} picks the word that fits the number. */
export const t = (k: string, v: Record<string, string | number> = {}) => ((cur === 'zh' ? zh : en)[k as Key] ?? k).replace(/\{(\w+)#([^#}]*)#([^}]*)\}/g, (_, n, one, many) => (String(v[n]) === '1' ? one : many)).replace(/\{(\w+)\}/g, (_, n) => String(v[n] ?? (n === 'hero' ? HERO[cur] : '')))
export const productName = (id: string, tier: 1 | 2 = 1) => (tier === 2 ? t('deluxe', { x: t('prod.' + id) }) : t('prod.' + id))
export type { Key }
