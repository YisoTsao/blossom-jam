// 送審預覽影片的畫面：把時鐘換成可一格一格推進的版本，以真實操作逐格擷取，30 fps、無加速、無游標、無聲。
// 用法：bun tools/promo/video.mjs <輸出資料夾> <片段名稱…>；再以 tools/promo/video.sh 接成影片。
import { mkdirSync } from 'node:fs'
import { launch, open, serve } from '../../tests/lib.mjs'
const [out, ...want] = process.argv.slice(2), FPS = 30
/** 在頁面裡接管時間。on 之前一切照舊。 */
const CLOCK = `(() => { const R = { raf: requestAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), pn: performance.now.bind(performance), dn: Date.now.bind(Date) }
  let on = false, t = 0, base = 0, id = 1e6; const rafs = new Map(), timers = new Map(), seen = new WeakMap()
  performance.now = () => (on ? t : R.pn()); Date.now = () => (on ? base + t : R.dn())
  window.requestAnimationFrame = (f) => { if (!on) return R.raf(f); rafs.set(++id, f); return id }; const ca = window.cancelAnimationFrame.bind(window); window.cancelAnimationFrame = (i) => { if (!rafs.delete(i)) ca(i) }
  window.setTimeout = (f, ms = 0, ...a) => { if (!on) return R.st(f, ms, ...a); timers.set(++id, { f, a, at: t + (+ms || 0) }); return id }; window.clearTimeout = (i) => { if (!timers.delete(i)) R.ct(i) }
  window.film = { start() { t = R.pn(); base = R.dn() - t; on = true }, step(ms) { t += ms; for (const [i, x] of [...timers].sort((p, q) => p[1].at - q[1].at)) if (x.at <= t && timers.delete(i)) x.f(...x.a); const l = [...rafs]; rafs.clear(); for (const [, f] of l) f(t)
    for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.set(a, t); a.pause() } const e = a.effect.getComputedTiming(), k = t - seen.get(a); if (k >= e.endTime) a.finish(); else a.currentTime = k } } } })()`
const base = "s.tutorial=9;T.open=T.visited=true;s.shelfOpen=8;s.work=3;s.plotCount=12;s.coins=1240;s.dew=12;T.petals=86;s.day=9;s.ordersDone=2;s.friendship={poppy:12,duck:6,fox:8,mochi:10,lamb:7};T.daily=null;"
const P = (i) => [113 + (i % 4) * 104, 292 + Math.floor(i / 4) * 88]
const SHOTS = {
  shop: { set: base + "const C=['daisy','lavender','tulip','peony','daisy','strawberry','blueberry','peony','lavender','tulip','strawberry','blueberry'];C.forEach((c,i)=>Object.assign(s.plots[i],{crop:c,plantedAt:-1e6,growMs:5000,last:c}));Object.assign(T.lots,{post:1,fountain:1,bakery:1,cafe:1,mill:1});s.inventory={daisy:3,lavender:2,tulip:2,peony:2,strawberry:2};const K=['duck','poppy','fox'],Q=['strawberry_jam','spring_posy','celebrate'];s.orders=K.map((c,i)=>({uid:900+i,customer:c,kind:'item',recipe:Q[i],arrivedAt:s.guest??0,mood:null}));Q.forEach((q,i)=>s.shelf[i]={recipe:q,tier:1,moods:[]});['letter','new_day'].forEach((q,i)=>s.shelf[i+4]={recipe:q,tier:1,moods:[]});", go: 'shop', len: 6.6, acts: [
    [0.5, 'down', ...P(0)], [0.75, 'to', ...P(1)], [0.9, 'to', ...P(2)], [1.05, 'to', ...P(3)], [1.25, 'to', ...P(7)], [1.4, 'to', ...P(6)], [1.55, 'to', ...P(5)], [1.7, 'to', ...P(4)], [1.9, 'to', ...P(8)], [2.05, 'to', ...P(9)], [2.2, 'to', ...P(10)], [2.35, 'to', ...P(11)], [2.5, 'up', ...P(11)],
    [2.9, 'js', "document.querySelector('[data-a=drawer][data-v=recipe]').click()"], [3.2, 'js', "document.querySelector('[data-a=craft][data-v=spring_posy]').click()"], [3.6, 'tap', 938, 450], [4.5, 'tap', 1060, 450], [5.4, 'tap', 1182, 450]] },
  town: { set: base + 'Object.assign(T.lots,{post:1});', go: 'town', len: 3.4, acts: [[0.35, 'js', "bj.core.town.build('fountain')"]] },
  drop: { set: base + 'Object.assign(T.lots,{post:1,fountain:1,kitchen:1});', go: 'drop', warm: 24, len: 3.6, acts: [[0.1, 'tap', 600, 210], [0.8, 'tap', 690, 210], [1.5, 'tap', 640, 210], [2.2, 'tap', 575, 210], [2.9, 'tap', 720, 210]] },
  fest: { set: base + "Object.assign(T.lots,{post:1,fountain:1,kitchen:1,greenhouse:1,mill:1,bakery:1,cafe:1});T.points=999;s.phase='CLOSING';s.inventory={daisy:9,cherry:9};", go: 'town', len: 3.6, acts: [[0.2, 'js', "document.querySelector('.fade').hidden=true;bj.ui.act('celebrate','spring_posy',document.body)"]] },
}
const s = await serve('dist'), b = await launch()
for (const n of want.length ? want : Object.keys(SHOTS)) {
  const c = SHOTS[n], g = await open(b, s.url, { w: 1920, h: 1080, dpr: 4 / 3, locale: 'en-US', init: CLOCK }), dir = `${out}/${n}`; mkdirSync(dir, { recursive: true })
  await g.wait(800); await g.eval((code) => { const { core, ui } = bj, s = core.s, T = s.town; new Function('s', 'T', 'core', code)(s, T, core); bj.scene.show(); ui.renderAll() }, c.set)
  if (c.go !== 'shop') { await g.eval((to) => bj.ui.go(to), c.go); await g.until((to) => bj.ui.screen === to, c.go); await g.wait(400); await g.eval(() => { bj.ui.stack.length = 0; bj.ui.renderAll() }) }
  if (c.warm) for (let k = 0; k < c.warm; k++) { await g.tap([560, 640, 720, 600, 690][k % 5], 210); await g.wait(520) }
  await g.wait(1200); await g.eval(() => { bj.ui.toasts.innerHTML = ''; film.start() }); for (let k = 0; k < 6; k++) await g.eval((ms) => film.step(ms), 1000 / FPS)
  const acts = [...c.acts]; let held = false
  for (let f = 0; f < c.len * FPS; f++) {
    while (acts.length && acts[0][0] <= f / FPS) { const [, k, x, y] = acts.shift(); if (k === 'js') await g.eval((q) => { new Function(q)() }, x); else { await g.page.mouse.move(g.X(x), g.Y(y), { steps: held ? 5 : 1 }); if (k === 'down') { held = true; await g.page.mouse.down() } if (k === 'up') { held = false; await g.page.mouse.up() } if (k === 'tap') { await g.page.mouse.down(); await g.page.mouse.up() } } }
    await g.eval((ms) => film.step(ms), 1000 / FPS); await g.page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 })
  }
  console.log(n, 'ok', g.errors.join('\n')); await g.ctx.close()
}
await b.close(); s.close()
