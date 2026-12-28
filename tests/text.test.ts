import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CROPS, CUSTOMERS, DECOR, FRIENDS, MOODS, RECIPES } from '../src/core/data'
import { MARKETS } from '../src/core/market'
import { LOTS, SEASONS, TASKS, TOWN } from '../src/core/town'
import { t } from '../src/i18n'
import { en } from '../src/i18n/en'
import { zh } from '../src/i18n/zh'

const GUIDES = ['item', 'mood', 'big', 'gift', 'wish', 'pal']
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !p.includes('i18n') ? [p] : [] })
const src = files('src').map((f) => readFileSync(f, 'utf8')).join('\n')
/** Every text whose key is put together while the game runs. */
const built = [
  ...CROPS.flatMap((c) => ['crop.' + c.id, 'lang.' + c.id]), ...RECIPES.map((r) => 'prod.' + r.id), ...MOODS.flatMap((m) => ['mood.' + m, 'hint.' + m, 'wrong.' + m]),
  ...CUSTOMERS.flatMap((c) => ['cust.' + c.id, 'bio.' + c.id]), ...FRIENDS.flatMap((c) => [1, 2, 3].map((n) => `story.${c.id}.${n}`)), ...DECOR.map((d) => 'dec.' + d.id), ...new Set(DECOR.flatMap((d) => (d.theme ? ['theme.' + d.theme] : []))), ...new Set(DECOR.map((d) => 'decor.' + d.slot)),
  ...LOTS.flatMap((l) => ['lot.' + l, 'lot.none.' + l, 'built.' + l, 'perk.' + l, 'perk.none.' + l]), ...SEASONS.flatMap((s) => ['season.' + s, 'morning.season.' + s, 'letter.season/' + s]),
  ...FRIENDS.flatMap((c) => ['letter.' + c.id, 'scene.' + c.id]), ...['drop', 'blocks'].flatMap((g) => ['title', 'how', 'power', 'over'].map((k) => `${g}.${k}`)), ...Array.from({ length: 10 }, (_, i) => 'fruit.' + i), ...TASKS.map((k) => 'quest.' + k), ...RECIPES.map((r) => 'short.' + r.id), ...MARKETS.flatMap((m) => ['market.' + m, `market.${m}.do`]), ...GUIDES.flatMap((k) => ['guide.' + k, `guide.${k}.text`, `guide.${k}.tip`]), ...['queued', 'making', 'done'].map((k) => 'job.' + k), ...['item', 'big', 'gift', 'pal'].map((k) => 'ask.' + k), ...[1, 2, 3].map((k) => 'tale.' + k), ...['rew.1', 'rew.2', 'rew.3', 'tale.next', 'tale.start', 'helper.sub.1', 'helper.sub.2', 'helper.sub.max', 'fx.patience', 'fx.jar', 'fx.combo', 'fx.fresh', 'fx.grow'], ...SEASONS.flatMap((s) => ['only.' + s, 'seasoncard.text.' + s]),
  ...['water', 'sprinkler', 'tip', 'basket', 'games'].map((k) => 'sum.dew.' + k), ...['bench', 'pot', 'tea'].map((k) => 'way.' + k), ...['bruno', 'hamster'].flatMap((k) => ['return.' + k, `return.${k}.here`]), ...['reset', 'day'].flatMap((k) => [`sure.${k}Desc`, `sure.${k}.gone`, `sure.${k}.keep`]),
]
describe('texts', () => {
  it('has a text for every key that is built at run time', () => expect(built.filter((k) => !(k in en))).toEqual([]))
  it('has a text for every key written in the code', () => { const keys = [...src.matchAll(/\bt\('([\w./]+)'/g)].map((m) => m[1]).filter((k) => !k.endsWith('.')); expect(keys.length).toBeGreaterThan(150); expect(keys.filter((k) => !(k in en))).toEqual([]) })
  it('names only pictures that exist', () => { const names = new Set([...readFileSync('src/assets/atlas.json', 'utf8').matchAll(/"([a-z]\w*)"\s*:/g)].map((m) => m[1])), used = [...src.matchAll(/(?:icon|img)\((?:x, y, |[^'()]*, )?'([a-z]\w*)'/g)].map((m) => m[1]).filter((n) => !n.endsWith('_')); expect(used.length).toBeGreaterThan(30); expect(used.filter((n) => !names.has(n))).toEqual([]) })
  it('answers every gift a letter accepts', () => expect(Object.keys(en).filter((k) => k.startsWith('reply.')).length).toBeGreaterThanOrEqual(18))
  it('picks singular and plural in English', () => { expect(t('toast.seed', { n: 1 })).toContain('1 more coin '); expect(t('toast.seed', { n: 3 })).toContain('3 more coins ') })
  it('never mentions ads', () => { for (const [l, x] of [['en', en], ['zh', zh]] as const) expect(Object.values(x).filter((v) => /\bads?\b|advert|sponsor|廣告/i.test(v)), l).toEqual([]) })
  it('keeps the two languages side by side', () => { expect(Object.keys(zh)).toEqual(Object.keys(en)); expect(TOWN.lots.length).toBe(7) })
})
