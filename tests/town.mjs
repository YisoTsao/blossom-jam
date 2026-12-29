// 小鎮：信件、花祭與換季、任務、麵包坊、兩個小遊戲、收藏與佈置。以存檔起點加真實點擊驗證。
import { launch, open, report, serve } from './lib.mjs'
const s = await serve('dist'), b = await launch(), r = report(), only = process.argv[2]
const start = (g, more = '') => g.eval((more) => { const { core, ui } = bj, s = core.s, T = s.town; s.tutorial = 9; s.day = 8; s.coins = 3000; s.dew = 20; s.plotCount = 8; s.shelfOpen = 6; T.open = T.visited = true; T.petals = 400; Object.assign(T.lots, { post: 1 }); s.inventory = { daisy: 9, strawberry: 6, tulip: 4, peony: 3, lavender: 3, cherry: 4 }; new Function('s', 'T', 'core', more)(s, T, core); ui.renderAll() }, more)
const go = async (g, to) => { await g.eval((to) => bj.ui.go(to), to); await g.until((to) => bj.ui.screen === to, to); await g.wait(900) }
const part = async (name, f) => { if (only && only !== name) return; const g = await open(b, s.url); try { await start(g); await f(g) } catch (e) { r.ok(name + ' 沒有中斷', false, String(e).slice(0, 260)); await g.shot('m3_err_' + name) } r.ok(name + ' 主控台沒有錯誤', !g.errors.length, g.errors.join('\n')); await g.ctx.close() }
const jobs = [
  () => part('修復', async (g) => {
    await go(g, 'town'); await g.shot('m3_town_ruined')
    for (const l of ['fountain', 'kitchen', 'greenhouse', 'mill', 'bakery', 'cafe']) { await g.click(`.place[data-v=${l}]`); await g.wait(250); await g.click('[data-a=build]'); await g.wait(2100) }
    const st = await g.state(); r.ok('六棟建築依序修好，金幣與花瓣確實扣除', Object.values(st.town.lots).every((n) => n > 0) && st.coins < 3000 && st.town.petals < 400, `剩 ${st.coins} 金幣、${st.town.petals} 花瓣`); await g.shot('m3_town_restored')
    r.ok('修好廚房與溫室後改為進入遊戲', (await g.has('.place[data-v=drop]')) && (await g.has('.place[data-v=blocks]')))
    await g.click('.place[data-v=mill]'); await g.wait(300); await g.shot('m3_mill_level2'); await g.page.keyboard.press('Escape'); await g.wait(200)
    await g.eval(() => { bj.core.s.town.extra = { recipe: 'spring_posy', done: false }; bj.ui.renderAll() }); await g.click('.place[data-v=bakery]'); await g.wait(300); const c = (await g.state()).coins; await g.click('[data-a=extra]'); await g.wait(400); r.ok('麵包坊加單付款一次', (await g.state()).coins > c && !(await g.has('[data-a=extra]')))
  }),
  () => part('信件', async (g) => {
    await go(g, 'desk'); const seen = []
    for (let k = 0; k < 6; k++) { const l = await g.eval(() => bj.core.town.letter && { id: bj.core.town.letter.id, who: bj.core.town.letter.who, accept: bj.core.town.letter.accept }); if (!l) { await g.eval(() => { bj.core.s.day++; bj.core.s.inventory = { daisy: 9, strawberry: 9, tulip: 9, peony: 9, lavender: 9, blueberry: 9, cherry: 9 }; const T = bj.core.s.town; for (const k of Object.keys(T)) if (/letter.*Day|answeredDay|lastLetter/i.test(k)) T[k] = -9; bj.ui.renderAll() }); if (!(await g.eval(() => !!bj.core.town.letter))) break; k--; continue }
      await g.wait(500); await g.shot('m3_letter_' + l.id.replace('/', '_')); await g.click(`[data-a=gift][data-v=${l.accept[k % l.accept.length]}]`); if (!(await g.has('[data-a=send]'))) await g.click(`[data-a=gift][data-v=${l.accept[0]}]`); await g.click('[data-a=send]'); await g.wait(900); if (k < 2) await g.shot('m3_reply_' + l.id.replace('/', '_')); seen.push(l.id); await g.click('[data-a=replied]'); await g.until(() => bj.ui.screen === 'town'); await go(g, 'desk') }
    r.ok('五位居民的信都能回，且有各自的回信', ['poppy', 'duck', 'fox', 'mochi', 'lamb'].every((x) => seen.includes(x)), seen.join('、')); await go(g, 'town'); await g.shot('m3_town_after_letters')
  }),
  () => part('花祭', async (g) => {
    await start(g, "Object.assign(T.lots,{fountain:1,kitchen:1,greenhouse:1,mill:1,bakery:1,cafe:1}); T.points=999; s.phase='CLOSING'"); const names = ['spring', 'summer', 'autumn', 'winter']
    for (let k = 0; k < 4; k++) {
      await g.eval(() => { const c = bj.core; c.s.town.points = 999; c.s.phase = 'CLOSING'; c.s.day = Math.max(c.s.day, 12); c.s.inventory = { daisy: 9, strawberry: 9, tulip: 9, peony: 9, lavender: 9, blueberry: 9, cherry: 9, watermelon: 9, apple: 9, winterberry: 9 }; bj.ui.renderAll() })
      await go(g, 'town'); await g.shot('m3_town_' + names[k]); await g.click('.place[data-v=fountain]'); await g.wait(250); await g.click('[data-a=open][data-v=festival]'); await g.wait(350); await g.shot('m3_fest_ask_' + names[k]); await g.click('[data-a=celebrate]'); await g.wait(2600); await g.shot('m3_fest_' + names[k]); await g.click('.partyskip'); await g.wait(500); await g.shot('m3_fest_done_' + names[k]); await g.click('[data-a=season]'); await g.until(() => !document.querySelector('.panel')); r.ok('花祭後仍是同一季：' + names[k], (await g.state()).town.season === k); await g.eval(async (k) => { const c = bj.core; await bj.ui.host.loadSeason((k + 1) % 4); c.s.town.seasonFrom = c.s.day - 9; c.s.phase = 'CLOSING'; c.nextDay(); bj.ui.stack = []; bj.ui.renderAll() }, k); await g.wait(900)
      await g.eval(() => { bj.core.s.phase = 'SERVICE' }); await g.eval(() => bj.ui.go('shop')); await g.wait(1000); await g.shot('m3_shop_' + names[(k + 1) % 4]); await go(g, 'town')
    }
    const st = await g.state(); r.ok('四季花祭各辦一次，進入第 2 年春天', st.town.season === 4, '季節 ' + st.town.season); r.ok('四件季節佈置入手', st.decor.owned.filter((d) => /cherry|sunflower|maple|snow/.test(d)).length === 4, st.decor.owned.join('、')); r.ok('建築等級沒有倒退', Object.values(st.town.lots).every((n) => n === 1))
  }),
  () => part('疊疊鍋', async (g) => {
    await start(g, 'T.lots.fountain=T.lots.kitchen=1'); await go(g, 'drop'); await g.wait(300); await g.click('.panel .btn[data-a=close]'); await g.wait(300); const xs = [560, 720, 640, 600, 690]
    for (let k = 0; k < 26; k++) { await g.tap(xs[k % 5], 210); await g.wait(560) } await g.shot('m3_drop'); let st = await g.state(); r.ok('水果會合成、有分數', st.town.runs.drop.score > 0, st.town.runs.drop.score + ' 分'); const d = st.dew; await g.click('[data-a=power]'); await g.wait(900); st = await g.state(); r.ok('搖一搖扣 3 顆露珠且每場一次', st.dew === d - 3 && st.town.runs.drop.shaken); await g.click('.goback'); await g.until(() => bj.ui.screen === 'town'); r.ok('離開後保留這一場', !!(await g.state()).town.runs.drop)
  }),
  () => part('花磚', async (g) => {
    await start(g, 'T.lots.fountain=T.lots.greenhouse=1'); await go(g, 'blocks'); await g.wait(300); await g.click('.panel .btn[data-a=close]'); await g.wait(300); let placed = 0
    for (let k = 0; k < 14; k++) { const m = await g.eval(() => { const r = bj.core.s.town.runs.blocks; for (let h = 0; h < 3; h++) if (r.hand[h]) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (r.hand[h].cells.every(([a, b]) => x + a < 8 && y + b < 8 && !r.grid[(y + b) * 8 + x + a])) return { h, x, y }; return null }); if (!m) break; await g.eval((m) => bj.core.town.place(m.h, m.x, m.y), m); placed++; await g.wait(180) }
    await g.wait(500); await g.shot('m3_blocks'); r.ok('花磚能放上花圃', placed > 3, placed + ' 塊'); const ds = await g.state(); r.ok('分數隨放置增加', ds.town.runs.blocks.score > 0, ds.town.runs.blocks.score + ' 分')
  }),
  () => part('任務', async (g) => {
    await start(g, "T.tasks=[{kind:'harvest',goal:2,have:0,pay:'petals',n:4},{kind:'mood',goal:1,have:0,pay:'coins',n:20},{kind:'combo',goal:3,have:1,pay:'dew',n:1}]; s.plots.slice(0,4).forEach(p=>{p.crop='daisy';p.plantedAt=-1e6;p.last='daisy'})"); await g.wait(300); const p = (await g.state()).town.petals; await g.click('[data-a=harvest]'); await g.wait(500); r.ok('每日任務完成就入帳，不開視窗', (await g.state()).town.petals === p + 4 && !(await g.has('.veil'))); await g.click('.top[data-v=board]'); await g.wait(400); await g.shot('m3_tasks')
    await g.page.keyboard.press('Escape'); await g.click('[data-v=decor]'); await g.click('[data-v="decor.lights"]'); const c = (await g.state()).coins; await g.click('.tile[data-v]:not(.on)'); await g.wait(200); r.ok('先預覽不扣款', (await g.state()).coins === c); await g.click('.preview [data-a=decor]'); await g.wait(300); r.ok('確認後才扣款並換上', (await g.state()).coins < c); await g.shot('m3_decor')
  }),
]
// 一次開兩頁，避免軟體繪圖太慢影響動畫時間。
await Promise.all([0, 1].map(async () => { while (jobs.length) await jobs.shift()() }))
await b.close(); s.close(); r.end()
