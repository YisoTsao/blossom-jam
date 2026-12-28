// 前十分鐘：只用玩家看得到的操作，從第一次打開玩到第 2 天，再重新載入。
import { launch, open, report, serve } from './lib.mjs'
const s = await serve('dist'), b = await launch(), r = report(), lang = process.argv[2] ?? 'zh-TW', pre = lang.startsWith('zh') ? 'm2_zh_' : 'm2_en_'
const g = await open(b, s.url, { locale: lang, cards: true }), t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + ' 秒'
const cards = []
const NEED = { spring_posy: 'daisy', strawberry_jam: 'strawberry', new_day: 'tulip', celebrate: 'peony', letter: 'lavender' }
/** 做一輪：能交就交，能做就做，其他時間種需要的作物。 */
/** 說明卡可能剛好在點擊前跳出來，那一輪就先看卡片。 */
const serveOne = () => serveNow().catch(async (e) => { if (!(await g.has('.guide'))) throw e })
async function serveNow() {
  if (await g.has('.guide')) { cards.push(await g.text('.guide h2')); await g.click('.guide .btn'); await g.wait(200) }
  const st = await g.state(), at = await g.eval(() => bj.core.s.orders.map((o, i) => (o && !o.gone ? bj.core.matches(i).length : 0))), i = at.findIndex((n) => n)
  if (i >= 0) { await g.tap(...g.guest(i)); await g.wait(250); if (await g.has('.opts button')) await g.click('.opts button'); await g.wait(500); return }
  const w = await g.eval(() => { const c = bj.core, o = c.s.orders.find((x) => x && !x.gone); if (!o) return null; const m = c.wants(o)[0]?.recipe ?? c.recipes.find((x) => o.mood && x.moods.includes(o.mood))?.id; return m && { id: m, can: c.canCraft(c.recipes.find((x) => x.id === m)), busy: Object.values(c.s.jobs).some((j) => j.length), miss: Object.entries(c.recipes.find((x) => x.id === m).inputs).find(([k, n]) => c.have(k) < n)?.[0] } })
  if (w?.can && !w.busy) { await g.click('[data-a=drawer][data-v=recipe]'); await g.click(`[data-a=craft][data-v=${w.id}]`); return }
  const f = await g.eval(() => { const c = bj.core, l = c.s.plots.map((_, i) => i).slice(0, c.s.plotCount); return { ripe: l.filter((i) => c.stage(i) === 'ripe'), empty: l.filter((i) => c.stage(i) === 'empty') } })
  if (f.ripe.length) { await g.click('[data-a=harvest]').catch(() => {}); await g.wait(250); return }
  if (f.empty.length && w?.miss) { await g.click('[data-a=drawer][data-v=seed]'); if (await g.has(`[data-a=seed][data-v=${w.miss}]:not(.on)`)) await g.click(`[data-a=seed][data-v=${w.miss}]`); for (const i of f.empty.slice(0, 3)) await g.tap(...g.plot(i)) }
  await g.wait(300)
}
try {
  await g.wait(800); await g.shot(pre + '01_open')
  await g.click('.tale [data-v=end]'); await g.wait(400); await g.shot(pre + '01b_shop'); r.ok('跳過開場就直接能玩，沒有視窗擋住', !(await g.has('.veil')))
  await g.swipe([g.plot(0), g.plot(3)], 12); await g.swipe([g.plot(4), g.plot(5)]); await g.wait(400)
  let st = await g.state(); r.ok('滑動連採六朵雛菊', st.inventory.daisy === 6, sec())
  await g.click('[data-a=craft][data-v=spring_posy]'); await g.wait(500); await g.shot(pre + '02_making')
  await g.until(() => bj.core.s.shelf.some(Boolean)); await g.wait(500); st = await g.state(); const c0 = st.coins, who = st.orders.findIndex(Boolean)
  await g.tap(...g.guest(who)); await g.until(() => bj.core.s.ordersDone === 1); st = await g.state(); r.ok('Q01 第一單拿到 16 金幣、剩 4 朵雛菊', st.coins - c0 === 16 && st.inventory.daisy === 4, `${st.coins - c0} 金幣、${st.inventory.daisy} 朵、${sec()}`)
  await g.wait(300); await g.shot(pre + '03_first'); await g.click('.note'); await g.wait(500); await g.shot(pre + '04_poppy'); await g.click('.panel [data-a=close].btn')
  for (let k = 0; k < 120 && (await g.state()).ordersDone < 3; k++) await serveOne()
  r.ok('三單完成後小鎮開放', (await g.state()).town.open, sec()); await g.wait(500); await g.shot(pre + '05_three')
  await g.click('.top[data-v=town]'); await g.until(() => bj.ui.screen === 'town'); await g.wait(1200); await g.shot(pre + '06_town')
  await g.click('.place[data-v=post]'); await g.wait(400); await g.shot(pre + '07_post'); await g.click('[data-a=build]'); await g.wait(450); await g.shot(pre + '08_repair'); await g.wait(1600); await g.shot(pre + '09_repaired')
  r.ok('修好郵局', (await g.state()).town.lots.post === 1, sec())
  if (await g.has('.note')) await g.click('.note'); else { await g.click('.place[data-v=post]'); await g.click('[data-a=go][data-v=desk]') }
  await g.until(() => bj.ui.screen === 'desk'); await g.wait(900); await g.shot(pre + '10_letter')
  if (await g.has('[data-a=prepare]')) { await g.click('[data-a=prepare]'); await g.until(() => bj.ui.screen === 'shop'); r.ok('材料不夠時帶回花店準備', true); await g.wait(400)
    for (let k = 0; k < 60 && !(await g.eval(() => bj.core.town.canMakeNow('spring_posy'))); k++) { const f = await g.eval(() => ({ ripe: bj.core.s.plots.some((p, i) => bj.core.stage(i) === 'ripe'), empty: bj.core.s.plots.findIndex((p, i) => i < bj.core.s.plotCount && bj.core.stage(i) === 'empty') })); if (f.ripe) await g.click('[data-a=harvest]'); else if (f.empty >= 0) { await g.click('[data-a=drawer][data-v=seed]'); await g.click('[data-a=seed][data-v=daisy]'); await g.tap(...g.plot(f.empty)) } await g.wait(400) }
    await g.click('.top[data-v=town]'); await g.until(() => bj.ui.screen === 'town'); await g.wait(500); await g.click('.place[data-v=post]'); await g.click('[data-a=go][data-v=desk]'); await g.until(() => bj.ui.screen === 'desk'); await g.wait(500) }
  await g.click('[data-a=send]'); await g.wait(1200); await g.shot(pre + '11_reply'); st = await g.state(); r.ok('郵差兔收到花束並回信', !!st.town.letters.poppy, sec())
  await g.click('[data-a=replied]'); await g.wait(700); if ((await g.eval(() => bj.ui.screen)) === 'desk') await g.click('.goback'); await g.until(() => bj.ui.screen === 'town'); await g.click('.shopback'); await g.until(() => bj.ui.screen === 'shop')
  for (let k = 0; k < 200 && (await g.state()).phase === 'SERVICE'; k++) await serveOne()
  await g.until(() => document.querySelector('[data-a=night]')); await g.wait(500); await g.shot(pre + '12_closing'); r.ok('第 1 天打烊', true, sec())
  await g.click('[data-a=tip]'); await g.wait(200); await g.click('[data-a=night]'); await g.wait(700); while (await g.has('.say')) { await g.shot(pre + '12b_story'); await g.click('.say ~ .row .btn'); await g.wait(500) } await g.shot(pre + '13_night'); await g.until(() => bj.core.s.day === 2 && document.querySelector('[data-a=start]')); await g.wait(500); await g.shot(pre + '14_morning')
  await g.start(); await g.until(() => bj.core.s.phase === 'SERVICE'); await g.wait(1500); for (let k = 0; k < 12; k++) await serveOne(); await g.shot(pre + '15_day2')
  await g.wait(1500); const a = await g.state(); await g.page.reload(); await g.booted(); await g.wait(500); const z = await g.state()
  r.ok('重新載入後進度不變', z.day === 2 && z.coins === a.coins && z.town.letters.poppy && z.town.lots.post === 1, `第 ${z.day} 天、${z.coins} 金幣、${sec()}`)
  r.ok('訂單說明卡每種只出現一次', cards.length > 0 && new Set(cards).size === cards.length, cards.join('、'))
} catch (e) { r.ok('流程沒有中斷', false, String(e).slice(0, 300)); await g.shot(pre + 'error'); console.log((await g.state()).orders) }
r.ok('主控台沒有錯誤', !g.errors.length, g.errors.join('\n')); await b.close(); s.close(); r.end()
