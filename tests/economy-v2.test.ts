import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BAL } from '../src/core/data'
import { Game } from '../src/core/game'
import { newGame } from '../src/core/save'
import { playDay } from './bot'
// C-1: days 4 to 9 for two kinds of player, thirty seeds each. The first is set up like the owner's own days 4 and 5
// (no combo to speak of, guests kept waiting, every plot full of the dearest seeds) and checked against them.
// Houses first; from the sixth day on the coins are kept until the seed parcel is within reach. WRITE=1 saves the table.
const SEEDS = 30, DAYS = 9, PLAYED = { 4: 336, 5: 341 } as Record<number, number>
const PLAYERS = [['實玩型（比照使用者第 4、5 天的玩法）', 3000, 'stroll', true], ['穩定型（照訂單種、順手交付）', 2500, true, false]] as const
type Row = Record<'gross' | 'market' | 'seeds' | 'tip' | 'net' | 'purse' | 'spent', number> & { can: boolean; bought: boolean }
function run(seed: number, step: number, how: true | 'stroll', double: boolean) {
  const g = new Game(newGame(1e12, seed * 7919), { now: () => 1e12, today: () => 'd' + seed }), rows: Row[] = []
  for (let d = 1; d <= DAYS; d++) {
    const from = g.s.coins; playDay(g, step, how); g.closeShop(); if (!(double && d >= 4 && g.doubleTip())) g.takeTip()
    const c = g.s.stats.coins as Record<string, number>, purse = g.s.coins; let bought = false
    if (d < 6) while (g.town.next && g.town.build(g.town.next)); else if (!g.packOpen) while (g.town.next && g.town.build(g.town.next)); else bought = g.buyPack()
    const { seeds = 0, market = 0, tip = 0, ...rest } = c, spent = purse - g.s.coins
    rows.push({ gross: Object.entries(rest).filter(([k]) => !['repair', 'grow', 'decor', 'pack'].includes(k)).reduce((a, [, n]) => a + n, 0), market, seeds, tip, net: purse - from, purse, spent, can: d > 5 && purse >= BAL.packPrice, bought }); g.nextDay()
  }
  return rows
}
it('C-1 days four to nine: every day earns, and the seed parcel comes into reach around day seven or eight', () => {
  const out: string[] = []
  for (const [name, step, how, double] of PLAYERS) {
    const all = Array.from({ length: SEEDS }, (_, i) => run(i + 1, step, how, double)), m = (d: number, k: Exclude<keyof Row, 'can' | 'bought'>) => Math.round(all.reduce((a, r) => a + r[d - 1][k], 0) / SEEDS)
    out.push(`\n## ${name}\n`, '| 天 | 每日毛收 | 行情加成 | 小費 | 種子支出 | 淨收入（最低～最高） | 實玩淨收入 | 打烊時金幣 | 當晚花掉 |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|')
    for (let d = 4; d <= DAYS; d++) {
      const nets = all.map((r) => r[d - 1].net), real = how === 'stroll' ? PLAYED[d] : 0
      out.push(`| ${d} | ${m(d, 'gross')} | ${m(d, 'market')} | ${m(d, 'tip')} | ${m(d, 'seeds')} | ${m(d, 'net')}（${Math.min(...nets)}～${Math.max(...nets)}） | ${real ? `${real}（誤差 ${Math.round((m(d, 'net') / real - 1) * 100)}%）` : ''} | ${m(d, 'purse')} | ${m(d, 'spent')} |`)
      expect.soft(Math.min(...nets), name + ' day ' + d).toBeGreaterThan(0); if (real) expect.soft(Math.abs(m(d, 'net') / real - 1)).toBeLessThanOrEqual(0.2)
    }
    const first = all.map((r) => r.findIndex((x) => x.bought) + 1), sorted = first.map((x) => x || 99).sort((a, b) => a - b), days = [4, 5, 6].map((d) => m(d, 'net')).reduce((a, b) => a + b) / 3
    out.push(`\n第一次買得起季節種子包（${BAL.packPrice} 金幣）：` + [...new Set(first)].sort().map((d) => `${d ? `第 ${d} 天` : '第 9 天之後'} ${first.filter((x) => x === d).length} 組`).join('、') + `。價格約為第 4–6 天平均淨收入的 ${(BAL.packPrice / days).toFixed(1)} 天。`)
    if (how === 'stroll') { expect.soft(sorted[SEEDS / 2]).toBeGreaterThanOrEqual(7); expect.soft(sorted[SEEDS / 2]).toBeLessThanOrEqual(8) }
  }
  console.log(out.join('\n'))
  if (process.env.WRITE) { mkdirSync('docs/fix-v2.0', { recursive: true }); writeFileSync('docs/fix-v2.0/經濟模擬.md', `# 第 4–9 天經濟模擬（C-1）\n\n每種玩法 ${SEEDS} 組固定亂數，每天選第一張行情。第 1–5 天錢夠就修房子，第 6 天起先存錢買種子包，買完再修。\n「實玩型」每 3 秒一個動作、田地隨時種滿較貴的種子、讓客人等到愛心用完、第 4 天起小費加倍，與使用者 2026-12-28 的兩天實玩對照。\n` + out.join('\n') + '\n') }
}, 60000)
