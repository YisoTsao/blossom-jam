import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { newGame } from '../src/core/save'
import { playDay, rand } from './bot'

const table = (r: object[]) => [Object.keys(r[0]).join('\t'), ...r.map((x) => Object.values(x).join('\t'))].join('\n')
/** Average of 200 seeds. step = seconds a player needs per action; spare = also fills unneeded plots. */
function run(step: number, spare: boolean, collect: boolean, days = 3) {
  const N = 200, sum = Array.from({ length: days }, () => ({ base: 0, speedy: 0, raw: 0, seeds: 0, jar: 0, net: 0, total: 0, sec: 0 })), worst = Array(days).fill(Infinity) as number[]
  for (let seed = 0; seed < N; seed++) {
    const c = { t: 1e12 }, g = new Game(newGame(c.t), { now: () => c.t, random: rand(seed), today: () => 'd' })
    for (let d = 0; d < days; d++) {
      const start = g.s.coins, sec = playDay(g, c, step * 1000, spare); g.closeShop(); const st = g.s.stats; if (collect) g.takeTip()
      const r = sum[d], jar = collect ? g.tipAmount : 0
      r.base += st.income - st.tips - st.rawSold; r.speedy += st.tips; r.raw += st.rawSold; r.seeds += st.seeds; r.jar += jar; r.net += st.income - st.seeds + jar; r.total += g.s.coins; r.sec += sec
      expect(g.s.coins - start).toBe(st.income - st.seeds + jar); worst[d] = Math.min(worst[d], g.s.coins)
      if (!collect) st.tipTaken = true
      g.nextDay(); g.openShop()
    }
  }
  return sum.map((r, d) => ({ day: d + 1, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v / N)])), worst: worst[d] })) as (typeof sum[0] & { day: number; worst: number })[]
}
describe('days one to three', () => {
  for (const [name, step, spare, collect] of [['steady', 1.5, true, true], ['slow, plants only what is needed', 5, false, true], ['slow, never opens the tip jar', 5, false, false]] as const)
    it(name, () => { const r = run(step, spare, collect); console.log(name + '\n' + table(r)); expect(r[2].worst).toBeGreaterThanOrEqual(300) })
  it('ten days, against 8,850 coins of things to buy', () => { const r = run(1.5, true, true, 10); console.log('ten days\n' + table(r)) })
})
