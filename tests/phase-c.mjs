// Phase C 驗收：開場與主角、熟客里程碑、修復與來信、季節卡與貼紙。用法：bun run phase-c [篩選字]
import { launch, open, report, serve, KEY } from './lib.mjs'
const { ok, end } = report(), s = await serve('dist'), b = await launch(), only = process.argv[2] ?? ''
const run = async (name, f) => { if (only && !name.includes(only)) return; try { await f() } catch (e) { ok(name + ' 執行', false, String(e).slice(0, 220)) } }
const put = (g, code) => g.eval((c) => { const { core, ui, scene } = bj; new Function('core', 's', 'T', 'ui', c)(core, core.s, core.s.town, ui); scene.syncAll(); ui.renderAll() }, code)
const NEAR = "core.save.visit.day=1e6;s.tutorial=9;s.day=8;s.coins=900;T.open=T.visited=true;T.petals=120;s.ordersSpawned=core.total;s.orders=[null,null,null];"

await run('C-1', async () => {
  for (const [locale, name] of [['zh-TW', '小莓'], ['en-US', 'Mei']]) {
    const g = await open(b, s.url, { locale, cards: true })
    ok(`C-1 新存檔先看到三格開場（${locale}）`, (await g.text('.tale p')).includes(name)); if (locale === 'zh-TW') await g.shot('c1_開場1')
    await g.click('.tale .btn'); if (locale === 'zh-TW') await g.shot('c1_開場2'); await g.click('.tale .btn'); if (locale === 'zh-TW') await g.shot('c1_開場3'); else await g.shot('c1_開場3_en')
    await g.click('.tale [data-v=end]'); await g.wait(500)
    ok(`C-1 跳過後教學照常（${locale}）`, !(await g.has('.tale')) && await g.has('.coach'), await g.text('.coach'))
    ok(`C-1 一開始就看得到主線進度（${locale}）`, (await g.text('.chips.goal')).includes('0/7'))
    if (locale === 'zh-TW') { await g.wait(1800); await g.shot('c1_主畫面'); await g.swipe([g.plot(0), g.plot(3)]); ok('C-1 採收時主角有反應', await g.eval(() => new Promise((r) => { let m = 0, n = 0; bj.core.harvest(4, 1); const f = () => { m = Math.max(m, 478 - bj.scene.girl.y); if (++n > 40) r(m > 3); else requestAnimationFrame(f) }; f() }))) }
    await g.page.reload(); await g.booted(); await g.wait(400); ok(`C-1 重新載入不再播放（${locale}）`, !(await g.has('.tale'))); ok(`C-1 沒有錯誤（${locale}）`, !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
  }
  const g = await open(b, s.url, { cards: true }); const t0 = Date.now(); await g.until(() => !document.querySelector('.tale')); ok('C-1 不點任何東西也會自己進店', true, ((Date.now() - t0) / 1000).toFixed(1) + ' 秒'); await g.ctx.close()
})
await run('C-1 進度', async () => {
  const g = await open(b, s.url); await put(g, NEAR); const a = await g.text('.chips.goal'); await g.click('.chips.goal'); await g.wait(300); await g.shot('c1_大計畫'); await g.page.keyboard.press('Escape')
  await g.eval(() => { bj.core.town.build('post'); bj.core.town.build('fountain') }); await g.wait(200); const c = await g.text('.chips.goal'); ok('C-1 修復後進度往前', a.includes('0/7') && c.includes('2/7'), `${a.trim()} → ${c.trim()}`); await g.ctx.close()
})
await run('C-2', async () => {
  const g = await open(b, s.url, { cards: true }); await g.click('.tale [data-v=end]'); await put(g, NEAR + "core.save.seen.push('item','mood','big','gift','wish');")
  const before = await g.eval(() => bj.scene.wall.length); await g.eval(() => { for (const [k, n] of [['fox', 5], ['duck', 15], ['poppy', 30], ['mochi', 30]]) bj.core.love(k, n) }); await g.wait(200)
  ok('C-2 30 顆愛心後店裡掛上合照', before === 0 && await g.eval(() => bj.scene.wall.length) === 3)
  ok('C-2 15 顆愛心拿到專屬裝飾', (await g.state()).decor.owned.includes('mat_music'))
  await put(g, "s.orders=[{uid:900,customer:'duck',kind:'item',recipe:'new_day',pal:true,arrivedAt:s.guest},null,{uid:902,customer:'poppy',kind:'item',recipe:'cherry_letter',arrivedAt:s.guest}];")
  await g.until(() => document.querySelector('.guide h2')); const title = await g.text('.guide h2'); ok('C-2 老友訂單第一次出現有說明', title === '老友訂單', title); await g.shot('c2_老友訂單說明'); await g.click('.guide .btn'); await g.wait(900); await g.shot('c2_合照與老友訂單')
  await g.eval(() => { bj.ui.panels.tab.codex = 'friends'; bj.ui.open('codex') }); await g.wait(300); await g.shot('c2_熟客預覽')
  const cells = await g.eval(() => [...document.querySelectorAll('.friend')].map((f) => [...f.querySelectorAll('.rew')].map((r) => r.classList.contains('on') ? '有' : r.innerText.split('\n').pop()))); ok('C-2 每位熟客都看得到三個里程碑', cells.length === 7 && cells.slice(0, 5).every((c) => c.length === 3), JSON.stringify(cells)); await g.page.keyboard.press('Escape')
  for (const k of [1, 2, 3]) { await g.eval((k) => { bj.ui.panels.stories = [{ customer: 'duck', step: k, gift: k === 2 ? 'mat_music' : undefined }]; bj.ui.open('story') }, k); await g.wait(250); await g.shot('c2_里程碑' + k); await g.eval(() => { bj.ui.panels.stories = []; bj.ui.close() }) }
  await g.eval(() => bj.ui.go('town')); await g.wait(1500); ok('C-2 小鎮多了燈籠', await g.eval(() => bj.scenes.town.extras.filter((e) => e.frame.name === 'lantern').length) === 2); await g.shot('c2_小鎮燈籠'); ok('C-2 沒有錯誤', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await run('C-3', async () => {
  const seen = {}
  for (const gift of ['spring_posy', 'letter']) {
    const g = await open(b, s.url); await put(g, NEAR + `s.shelf[0]={recipe:'${gift}',tier:1,at:s.guest};`); await g.eval(() => bj.ui.go('town')); await g.wait(1200)
    const a = await g.state(); await g.eval(() => bj.ui.act('lot', 'post', document.body)); await g.wait(300); if (gift === 'letter') await g.shot('c3_修復前'); await g.click('[data-a=build]'); await g.wait(2600); const c = await g.state()
    if (gift === 'letter') { ok('C-3 修復扣款正確', a.coins - c.coins === 30 && a.town.petals - c.town.petals === 3, `金幣 −${a.coins - c.coins}、花瓣 −${a.town.petals - c.town.petals}`); ok('C-3 修復後說明新功能', await g.has('.note'), await g.text('.note')); await g.shot('c3_新功能') }
    await g.click('.note'); await g.wait(900); if (gift === 'letter') { ok('C-3 選之前提示會有影響', (await g.text('.choice')).includes('影響'), await g.text('.choice')); await g.shot('c3_選擇前') }
    await g.click(`.offer[data-v=${gift}]`); await g.click('[data-a=send]'); await g.wait(1000); await g.shot('c3_回信_' + gift); const d = await g.state(); await g.click('[data-a=replied]'); await g.wait(1300); await g.shot('c3_小鎮_' + gift)
    seen[gift] = [d.friendship.poppy, d.town.petals - c.town.petals, await g.eval(() => bj.scenes.town.extras.map((e) => e.frame.name).join())]; await g.ctx.close()
  }
  const [x, y] = Object.values(seen); ok('C-3 兩種選擇的好感、花瓣、街景都不同', x.every((v, i) => v !== y[i]), JSON.stringify(seen))
  const g = await open(b, s.url); await put(g, NEAR + 'T.lots.post=T.lots.fountain=1;s.coins=2000;'); await g.eval(() => bj.ui.go('town')); await g.wait(1200)
  for (const l of ['kitchen', 'greenhouse', 'mill', 'bakery', 'cafe']) { await g.eval((l) => { bj.ui.note(''); bj.core.town.build(l) }, l); await g.wait(2300); ok('C-3 新功能說明：' + l, await g.has('.note'), (await g.text('.note')).replaceAll('\n', ' ')) }
  await g.click('.note'); await g.wait(400); ok('C-3 沒有錯誤', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await run('C-4', async () => {
  const g = await open(b, s.url, { cards: true }); await g.click('.tale [data-v=end]'); await put(g, NEAR + "core.save.seen.push('item','mood','big','gift','wish','pal');T.lots.post=T.lots.fountain=1;T.points=100;s.phase='CLOSING';s.inventory.daisy=6;"); await g.eval(() => bj.ui.go('town')); await g.wait(1300)
  await g.click('[data-a=lot][data-v=fountain]'); await g.click('[data-v=festival]'); await g.click('[data-a=celebrate]'); await g.wait(800); await g.click('.partyskip'); await g.wait(500); await g.click('[data-a=season]'); await g.wait(400); ok('C-4 花祭後仍是春天', (await g.state()).town.season === 0); await g.eval(() => { bj.core.s.town.seasonFrom = bj.core.s.day - 9; return bj.ui.go('shop') }); await g.wait(900); if (await g.has('[data-a=tip]')) await g.click('[data-a=tip]'); await g.click('[data-a=night]'); await g.until(() => document.querySelector('.season')); await g.wait(500)
  const txt = await g.text('.season'); ok('C-4 換季後出現季節卡', txt.includes('夏天來了') && txt.includes('限定種子') && txt.includes('換季後暫停販售'), txt.replaceAll('\n', ' ').slice(0, 90)); await g.shot('c4_季節卡'); await g.click('.season .btn'); await g.wait(300); ok('C-4 看過就關閉', !(await g.has('.season')))
  await g.eval(() => { bj.ui.panels.tab.codex = 'stickers'; bj.ui.open('codex') }); await g.wait(300); await g.shot('c4_貼紙條件'); const st = await g.eval(() => [...document.querySelectorAll('.stick')].map((x) => x.innerText.replaceAll('\n', '：'))); ok('C-4 未獲得寫條件，已獲得寫日期', st.length === 15 && st.some((x) => /\d{4}\/\d+\/\d+ 獲得/.test(x)) && st.some((x) => x.includes('每日願望')), st[11]); await g.eval(() => { document.querySelector('.scroll').scrollTop = 9999 }); await g.wait(200); await g.shot('c4_印章日期'); await g.page.keyboard.press('Escape')
  await g.wait(300); await g.start(); await put(g, "s.orders=[{uid:900,customer:'duck',kind:'item',recipe:'berry_smoothie',arrivedAt:s.guest},null,null];"); await g.wait(1000); ok('C-4 限定種子有標示', (await g.text('.only')) === '夏限定'); await g.tap(...g.guest(0)); await g.wait(300); ok('C-4 限定訂單寫明期間', (await g.text('.pick')).includes('夏天限定')); await g.shot('c4_限定訂單')
  await g.page.reload(); await g.booted(); await g.wait(900); ok('C-4 重新載入不再出現季節卡', !(await g.has('.season'))); ok('C-4 沒有錯誤', !g.errors.length, g.errors[0] ?? ''); await g.ctx.close()
})
await b.close(); s.close(); end()
