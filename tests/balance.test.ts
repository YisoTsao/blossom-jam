import { writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { newGame } from '../src/core/save'
import { playSeason, type Plan, type Report } from './bot'
// Q18: thirty fixed seeds, three kinds of players. Writes the table used in docs/enrich-v1.0.
const NAMES: Record<Plan, string> = { shop: '專心經營', decor: '裝飾優先', games: '迷你遊戲優先' }
it('Q18 thirty seeds, three plans', () => {
  const out = ['| 策略 | 首修日 | 首祭日（最早–最晚） | 首祭前收入 | 種子支出 | 首祭時餘額 | 各來源花瓣 | 每日實際秒數 | 卡關種子 |', '|---|---:|---:|---:|---:|---:|---|---:|---|']
  for (const plan of ['shop', 'decor', 'games'] as Plan[]) {
    const r: Report[] = [], stuck: number[] = []
    for (let seed = 1; seed <= 30; seed++) { const g = new Game(newGame(1e12, seed * 7919), { now: () => 1e12, today: () => 'd' }); try { const x = playSeason(g, plan, 1, 25); if (x.firstFestival) r.push(x); else stuck.push(seed) } catch { stuck.push(seed) } }
    const m = (f: (x: Report) => number) => Math.round(r.reduce((a, x) => a + f(x), 0) / r.length * 10) / 10, f = r.map((x) => x.firstFestival), src = [...new Set(r.flatMap((x) => Object.keys(x.petals)))]
    out.push(`| ${NAMES[plan]} | ${m((x) => x.firstRepair)} | ${m((x) => x.firstFestival)}（${Math.min(...f)}–${Math.max(...f)}） | ${Math.round(m((x) => x.income))} | ${Math.round(m((x) => x.seeds))} | ${Math.round(m((x) => x.coins))} | ${src.map((k) => `${k} ${m((x) => x.petals[k] ?? 0)}`).join('、')} | ${Math.round(m((x) => x.seconds / x.days))} | ${stuck.join(' ') || '無'} |`)
    expect(stuck).toEqual([])
  }
  console.log(out.join('\n')); if (process.env.WRITE) writeFileSync('docs/enrich-v1.0/花祭進度模擬.md', '# 平衡模擬（Q18）\n\n固定 30 組亂數，各跑三種策略到第一次花祭。機器人每 1.5 秒做一個動作，會比真人快；秒數只供比較。\n\n' + out.join('\n') + '\n')
}, 120000)
