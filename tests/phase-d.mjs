// Phase D 驗收：裝飾、幫手、珍稀種子、圖鑑獎勵、結局，以及用介面實玩一天和模擬對照。用法：bun run phase-d [篩選字]
import { execFileSync } from 'node:child_process'
import { launch, open, report, serve } from './lib.mjs'
const { ok, end } = report(), s = await serve('dist'), b = await launch(), only = process.argv[2] ?? ''
const run = async (name, f) => { if (only && !name.includes(only)) return; try { await f() } catch (e) { ok(name + ' 執行', false, String(e).slice(0, 260)) } }
const put = (g, code) => g.eval((c) => { const { core, ui, scene } = bj; new Function('core', 's', 'T', 'ui', c)(core, core.s, core.s.town, ui); scene.syncAll(); ui.renderAll() }, code)
const NEAR = "s.tutorial=9;s.day=6;s.coins=5000;T.open=T.visited=true;T.petals=40;T.lots.post=1;s.plotCount=8;s.ordersSpawned=core.total;s.orders=[null,null,null];"

await run('D-1 裝飾', async () => {
  const g = await open(b, s.url); await put(g, NEAR); const line = async (tab) => { await g.eval((t) => { bj.ui.panels.tab.decor = t; bj.ui.panels.look = null; if (!bj.ui.stack.includes('decor')) bj.ui.open('decor'); else bj.ui.renderLayer() }, tab); await g.wait(200); return g.eval(() => [...document.querySelectorAll('.panel .tile')].map((x) => x.innerText.split('\n').slice(0, 2).join('：'))) }
  const all = []; for (const t of ['awning', 'cloth', 'lights', 'sign', 'mat', 'ground']) { const l = await line(t); all.push(...l); if (t === 'lights') await g.shot('d1_裝飾效果') }
  ok('D-1 每件裝飾都寫明效果或純外觀', all.length === 26 && all.every((x) => /純外觀|\+|−/.test(x)), all.filter((x) => !x.includes('純外觀')).length + ' 件有效果，' + all.filter((x) => x.includes('純外觀')).length + ' 件純外觀')
  await line('lights'); const before = await g.eval(() => bj.core.comboSec); await g.click('[data-v=lights_golden]'); await g.click('.preview [data-a=decor]'); ok('D-1 金色燈串實際多 3 秒連擊', await g.eval(() => bj.core.comboSec) - before === 3); ok('D-1 沒有錯誤（裝飾）', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await run('D-1 幫手', async () => {
  const g = await open(b, s.url); await put(g, NEAR); await g.eval(() => bj.ui.open('decor')); await g.wait(250); await g.eval(() => { document.querySelector('.scroll').scrollTop = 999 }); await g.wait(1500); await g.shot('d1_幫手_雇用'); const c0 = (await g.state()).coins
  await g.click('[data-a=grow][data-v=helper]'); ok('D-1 幫手扣 1,500 金幣', c0 - (await g.state()).coins === 1500); await g.shot('d1_幫手_設定'); await g.page.keyboard.press('Escape')
  ok('D-1 關掉面板後照常營業', !(await g.eval(() => bj.ui.reading)), await g.eval(() => bj.ui.stack.join())); await g.until(() => bj.core.s.plots.filter((p) => p.crop).length <= 4, null, 40000); await g.shot('d1_幫手_採收'); ok('D-1 小倉鼠會自己採收', true, '雛菊 ' + (await g.state()).inventory.daisy); ok('D-1 小倉鼠畫在田邊', await g.eval(() => !!bj.scene.ham))
  await g.eval(() => bj.core.buy('helper')); await g.until(() => bj.core.s.stats.seeds > 0, null, 40000); ok('D-1 第二級會補種', true); ok('D-1 沒有錯誤（幫手）', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await run('D-1 珍稀', async () => {
  const g = await open(b, s.url); await put(g, NEAR + 's.plots.forEach(p=>{p.crop=null});'); await g.eval(() => { document.querySelector('.drawer .cards').scrollLeft = 999 }); await g.click('.card.rare'); const a = await g.state(); await g.tap(...g.plot(0)); await g.wait(150); await g.tap(...g.plot(1)); await g.wait(150); const c = await g.state()
  ok('D-1 珍稀種子每天兩顆、每顆 45', a.coins - c.coins === 90 && c.today.rare === 2, `金幣 −${a.coins - c.coins}`); ok('D-1 用完後寫明天再來', (await g.text('.card.rare')).includes('明天')); await g.wait(400); await g.shot('d1_珍稀種子')
  await g.eval(() => { for (const p of bj.core.s.plots) p.plantedAt = -1e9 }); await g.wait(600); const x = await g.state(); await g.tap(...g.plot(0)); await g.wait(400); const y = await g.state(); ok('D-1 收成四份和六片花瓣', y.inventory.cherry - (x.inventory.cherry ?? 0) === 4 && y.town.petals - x.town.petals === 6); await g.shot('d1_珍稀收成'); ok('D-1 沒有錯誤（珍稀）', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await run('D-1 實玩', async () => {
  const sim = JSON.parse(execFileSync('bun', ['tests/mkday.ts', only.match(/\d$/)?.[0] ?? '3'])), g = await open(b, s.url, { save: sim.save }), t0 = Date.now()
  await g.start(0); const from = sim.from; let last = -1e9, n = 0
  // One decision, made on the page with real clicks, every 2.5 seconds of play.
  while (Date.now() - t0 < 260000) {
    const st = await g.eval(() => { const c = bj.core, s = c.s; if (s.phase !== 'SERVICE') return { over: true }
      const queue = s.orders.flatMap((o) => !o ? [] : o.kind === 'mood' ? [c.recipes.filter((r) => r.moods.includes(o.mood)).sort((a, b) => a.price - b.price)[0].id] : o.kind === 'gift' ? o.got.filter((x) => !x).map(() => o.recipe) : c.wants(o).map((w) => w.recipe))
      const give = [0, 1, 2].find((i) => s.orders[i] && c.matches(i).length); for (const r of [...s.shelf.flatMap((p) => p ? Array(p.tier).fill(p.recipe) : []), ...Object.values(s.jobs).flat().map((j) => j.recipe)]) { const k = queue.indexOf(r); if (k >= 0) queue.splice(k, 1) }
      const all = {}; for (const r of c.recipes) all[r.id] = r; const craft = queue.find((q) => c.canCraft(all[q]) && s.jobs[all[q].station].length < s.work), ripe = s.plots.some((_, i) => c.stage(i) === 'ripe' && i < s.plotCount)
      const need = {}; for (const q of queue) for (const [k, v] of Object.entries(all[q].inputs)) need[k] = (need[k] ?? 0) + v; for (const k in need) need[k] -= c.have(k) + s.plots.filter((p) => p.crop === k).length
      const empty = s.plots.map((p, i) => (i < s.plotCount && !p.crop ? i : -1)).filter((i) => i >= 0), plan = []; let left = s.coins
      for (const i of empty) { const k = Object.keys(need).find((x) => need[x] > 0 && c.seedOpen(x) && c.seedPrice(x) <= left); if (k) { need[k]--; left -= c.seedPrice(k); plan.push([i, k]) } }
      const spare = c.crops.map((x) => x.id); for (const i of empty) if (!plan.some((p) => p[0] === i) && left > 60) { const k = spare[(i + s.ordersDone) % spare.length]; left -= c.seedPrice(k); plan.push([i, k]) }
      return { time: s.time, give, craft, ripe, plan, mood: give !== undefined && s.orders[give].kind === 'mood', slot: give !== undefined ? c.matches(give)[0] : -1, stack: bj.ui.stack.length } })
    if (st.over) break; if (st.stack) { await g.page.keyboard.press('Escape'); await g.wait(200); continue } if (st.time - last < 2500) { await g.wait(120); continue } last = st.time; n++
    if (st.give !== undefined) { await g.tap(...g.guest(st.give)); await g.wait(60); const o = g.page.locator('.opts [data-a=give]').first(); if (await o.count()) await g.page.locator(`.opts [data-v="${st.slot}"]`).first().click({ timeout: 3000 }).catch(() => o.click()) }
    else if (st.craft) { await g.click('[data-a=drawer][data-v=recipe]'); await g.click(`.drawer [data-a=craft][data-v=${st.craft}]`) }
    else if (st.ripe) await g.click('[data-a=harvest]')
    else if (st.plan.length) for (const k of [...new Set(st.plan.map((p) => p[1]))]) { await g.click('[data-a=drawer][data-v=seed]'); await g.click(`[data-a=seed][data-v=${k}]`); for (const [i] of st.plan.filter((p) => p[1] === k)) await g.tap(...g.plot(i)) }
  }
  await g.until(() => document.querySelector('.panel.close')); await g.click('[data-a=tip]'); await g.wait(300); const e = await g.state(), net = e.coins - from, off = Math.abs(net - sim.net) / sim.net; await g.shot('d1_實玩一天結算')
  ok(`D-1 第 ${e.day} 天用介面實玩，和模擬相差 ≤ 20%`, off <= 0.2, `模擬淨收 ${sim.net}，實玩 ${net}，相差 ${(off * 100).toFixed(1)}%；${n} 個動作`); console.log('  模擬', JSON.stringify(sim.coins), '\n  實玩', JSON.stringify(e.stats.coins)); ok('D-1 沒有錯誤（實玩）', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await run('D-2', async () => {
  const g = await open(b, s.url, { cards: true }); await g.click('.tale [data-v=end]'); await put(g, NEAR + "core.save.visit.day=1e6;core.save.seen.push('item','mood','big','gift','wish','pal','season/1');s.codex.crops=['daisy','strawberry','peony','tulip','lavender'];s.codex.moods=['cheer','thanks','blessing','love','calm'];s.codex.products=['spring_posy:1','strawberry_jam:1','celebrate:1','new_day:1','welcome:1','letter:1'];s.plots[0].crop='daisy';s.plots[0].plantedAt=-1e9;")
  const a = await g.state(); await g.tap(...g.plot(0)); await g.wait(500); const c = await g.state(); ok('D-2 圖鑑 25% 發露珠', c.dew - a.dew === 5, await g.text('.toast')); await g.shot('d2_圖鑑獎勵提示'); await g.eval(() => bj.ui.open('codex')); await g.wait(300); await g.shot('d2_圖鑑獎勵'); ok('D-2 圖鑑顯示四個階段', await g.page.locator('.mark').count() === 4); await g.page.keyboard.press('Escape')
  await put(g, "for(const l in T.lots)T.lots[l]=1;T.season=1;T.total.festivals=1;T.total.delivered=52;"); await g.eval(() => bj.ui.host.loadSeason(1)); await g.until(() => document.querySelector('.fin')); await g.wait(500); await g.shot('d2_結局'); ok('D-2 結局卡寫明自由經營', (await g.text('.fin')).includes('自由經營')); await g.click('.fin .btn'); await g.wait(400)
  ok('D-2 主線標示改成自由經營', (await g.text('.chips.goal')).includes('自由經營')); await g.shot('d2_自由經營'); await g.click('.chips.goal'); await g.wait(300); await g.shot('d2_自由經營說明'); await g.page.keyboard.press('Escape')
  await g.eval(() => bj.ui.host.save()); await g.page.reload(); await g.booted(); await g.wait(900); ok('D-2 重新載入不再播放，也能繼續營業', !(await g.has('.fin')) && (await g.state()).phase === 'SERVICE'); ok('D-2 沒有錯誤', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await b.close(); s.close(); end()
