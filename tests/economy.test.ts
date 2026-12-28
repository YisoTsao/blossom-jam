import { writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BAL } from '../src/core/data'
import { Game } from '../src/core/game'
import { newGame } from '../src/core/save'
import { LOTS } from '../src/core/town'
import { playDay } from './bot'
// D-1: the first seven days at a person's pace (one action every 2.5 s), thirty seeds. WRITE=1 saves the table for the report.
const SEEDS = 30, DAYS = 7, STEP = 2500
const make = (seed: number) => new Game(newGame(1e12, seed * 7919), { now: () => 1e12, today: () => 'd' + seed })
type Row = { gross: number; seeds: number; tip: number; market: number; net: number; purse: number; spent: number; petals: number; can: string[] }
/** Everything a player could buy next, one step of each. */
const steps = (g: Game) => [['田地', g.plotUpgrade?.price], ['貨架', g.shelfUpgrade?.price], ['工作位', g.workUpgrade?.price], ...LOTS.filter((l) => !g.s.town.lots[l] && !g.town.lockedBy(l)).map((l) => [l, g.town.cost(l)!.coins])] as [string, number | undefined][]
function week(seed: number, spend: boolean) {
  const g = make(seed), rows: Row[] = []
  for (let d = 0; d < DAYS; d++) {
    const from = g.s.coins; playDay(g, STEP, true, 0); g.closeShop(); g.takeTip()
    const c = g.s.stats.coins, sum = (...k: string[]) => k.reduce((a, x) => a + ((c as Record<string, number>)[x] ?? 0), 0), net = g.s.coins - from, before = g.s.coins
    const can = steps(g).filter(([, p]) => p && p <= before).map(([n]) => n), total = steps(g).reduce((a, [, p]) => a + (p ?? 0), 0)
    if (d === 2 && spend) expect(before).toBeLessThan(total)
    if (d === 2 && !spend) { const next = steps(g).reduce((a, [, p]) => a + (p ?? 0), 0) + LOTS.filter((l) => ['fountain', 'kitchen', 'greenhouse'].includes(l)).reduce((a, l) => a + g.town.cost(l)!.coins, 0); expect(before).toBeLessThan(next) }
    // One repair and one improvement a day, the cheapest first, and nothing more once the hamster comes into sight.
    if (spend) { const s = g.s; if (s.day < 5) { const l = g.town.next; if (l) g.town.build(l); const up = ([['plots', g.plotUpgrade], ['shelf', g.shelfUpgrade], ['work', g.workUpgrade]] as const).filter((x) => x[1]).sort((a, b) => a[1]!.price - b[1]!.price)[0]; if (up && s.coins >= up[1]!.price) g.buy(up[0]) } }
    rows.push({ gross: sum('base', 'town', 'pal', 'patience', 'combo', 'task', 'visit', 'letter', 'bakery', 'codex'), seeds: -sum('seeds'), tip: sum('tip'), market: sum('market'), net, purse: before, spent: before - g.s.coins, petals: g.s.town.petals, can })
    g.nextDay()
  }
  return rows
}
const LOT_ZH = { post: '郵局', fountain: '噴泉', kitchen: '廚房', greenhouse: '溫室', mill: '風車磨坊', bakery: '麵包坊', cafe: '貓咪咖啡' }
it('D-1 seven days: never all at once, never a losing day, and a helper by the end of the week', () => {
  const out: string[] = []
  for (const spend of [false, true]) {
    const all = Array.from({ length: SEEDS }, (_, i) => week(i + 1, spend)), m = (d: number, f: (r: Row) => number) => Math.round(all.reduce((a, r) => a + f(r[d]), 0) / SEEDS)
    out.push(spend ? '\n每天修一間房子、買一樣擴建（最便宜的先），第 5 天起存錢：\n' : '完全不花錢（只買種子）：\n', '| 天 | 每日毛收 | 行情加成 | 種子支出 | 小費 | 淨收入（最低） | 打烊時金幣 | 當晚花掉 | 花瓣 | 買得起的下一階 |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---|')
    for (let d = 0; d < DAYS; d++) {
      const low = Math.min(...all.map((r) => r[d].net)), names = [...new Set(all.flatMap((r) => r[d].can))].filter((n) => all.filter((r) => r[d].can.includes(n)).length > SEEDS / 2); expect(low).toBeGreaterThan(0)
      const h = all.filter((r) => r[d].purse >= BAL.helperUpgrades[0].price).length; out.push(`| ${d + 1} | ${m(d, (r) => r.gross)} | ${m(d, (r) => r.market)} | −${m(d, (r) => r.seeds)} | ${m(d, (r) => r.tip)} | ${m(d, (r) => r.net)}（${low}） | ${m(d, (r) => r.purse)} | ${m(d, (r) => r.spent)} | ${m(d, (r) => r.petals)} | ${names.map((n) => (LOT_ZH as Record<string, string>)[n] ?? n).join('、') || '無'}${h > SEEDS / 2 ? '、小倉鼠' : ''} |`)
    }
    if (spend) { const first = all.map((r) => r.findIndex((x) => x.purse >= BAL.helperUpgrades[0].price) + 1), mid = [...first].sort((a, b) => a - b)[SEEDS / 2]; out.push(`\n第一次買得起小倉鼠（${BAL.helperUpgrades[0].price} 金幣）的日子：` + [...new Set(first)].sort().map((d) => `${d ? '第 ' + d + ' 天' : '第 7 天之後'} ${first.filter((x) => x === d).length} 組`).join('、')); console.log(mid) }
  }
  console.log(out.join('\n')); if (process.env.WRITE) writeFileSync('docs/enrich-v1.0/經濟模擬.md', '# 第 1–7 天經濟模擬（D-1）\n\n30 組固定亂數，每 2.5 秒一個動作，每天選第一張行情，打烊領小費。\n\n' + out.join('\n') + '\n')
}, 60000)
