// 報告與送審用截圖：用固定狀態開每個畫面，2 倍解析度。用法：bun tests/shots.mjs <輸出資料夾> [zh-TW|en-US] [只拍哪些]
import { launch, open, serve } from './lib.mjs'
const [out, loc = 'zh-TW', only] = process.argv.slice(2), s = await serve('dist'), b = await launch(), L = loc.slice(0, 2)
const town = "Object.assign(T.lots,{post:1,fountain:1,kitchen:1,greenhouse:1,mill:1,bakery:1,cafe:1});"
const rich = "s.tutorial=9;s.day=9;s.ordersDone=4;s.coins=2476;s.dew=15;s.plotCount=10;s.shelfOpen=6;s.work=2;T.open=T.visited=true;T.petals=124;T.points=62;s.friendship={poppy:12,duck:6,fox:9,mochi:20,lamb:4};s.stats.guests={poppy:2,duck:1,fox:2,mochi:3,lamb:1};Object.assign(s.stats,{income:412,delivered:9,tips:58,seeds:96,petals:14});const C=['daisy','tulip','lavender','peony','daisy','strawberry','blueberry','strawberry','lavender','daisy'];C.forEach((c,i)=>Object.assign(s.plots[i],{crop:c,plantedAt:s.time-(i%4==2?9000:i%5==3?3000:1e6),growMs:2e4,last:c}));s.inventory={daisy:9,strawberry:6,tulip:4,peony:3,lavender:3,blueberry:2,cherry:2};['spring_posy','strawberry_jam','celebrate','lavender_goodnight_tea'].forEach((q,i)=>s.shelf[i]={recipe:q,tier:i==0?2:1,moods:[]});"
const shots = { '01_開場': '', '02_花店': rich + town, '03_待修復的小鎮': rich + 'T.lots.post=1;|town', '04_修復後的小鎮': rich + town + '|town', '05_信件桌': rich + town + '|desk', '06_果醬疊疊鍋': rich + town + '|drop', '07_花磚拼圖': rich + town + '|blocks', '08_打烊': rich + town + "s.phase='CLOSING';", '09_夏天': rich + town + 'T.season=1;|town', '10_秋天': rich + town + 'T.season=2;|town', '11_冬天': rich + town + 'T.season=3;|town', '12_冬天的花店': rich + town + 'T.season=3;', '13_花祭之夜': rich + town + "T.points=999;s.phase='CLOSING';|town" }
let first = true
for (const [name, code] of Object.entries(shots)) {
  if (only && !new RegExp(only).test(name)) continue
  if (loc !== 'zh-TW' && /夏|秋|待修/.test(name)) continue
  const g = await open(b, s.url, { locale: loc, dpr: 2 }), [set, to] = code.split('|'); await g.wait(600)
  if (set) { await g.eval((c) => { const { core } = bj; new Function('s', 'T', c)(core.s, core.s.town); bj.store.save(core.save) }, set); await g.eval(() => bj.store.stop?.()); await g.page.reload(); await g.booted(); await g.wait(500) }
  if (to) { await g.eval((x) => bj.ui.go(x), to); await g.until((x) => bj.ui.screen === x, to); await g.wait(600); if (to === 'drop' || to === 'blocks') { await g.page.keyboard.press('Escape'); await g.wait(200) } }
  if (to === 'drop') { for (let k = 0; k < 34; k++) { await g.tap([560, 720, 640, 600, 690, 540, 740][k % 7], 210); await g.wait(540) } await g.wait(900) }
  if (to === 'blocks') for (let k = 0; k < 7; k++) await g.eval(() => { const r = bj.core.s.town.runs.blocks; for (let h = 0; h < 3; h++) if (r.hand[h]) for (let y = 7; y >= 0; y--) for (let x = 0; x < 8; x++) if (r.hand[h].cells.every(([a, c]) => x + a < 8 && y + c < 8 && !r.grid[(y + c) * 8 + x + a]) && (x + y) % 3) return bj.core.town.place(h, x, y) })
  if (to === 'blocks') { await g.eval(() => bj.ui.go('town')); await g.wait(500); await g.eval(() => bj.ui.go('blocks')); await g.wait(900) }
  if (name.startsWith('13')) { await g.eval(() => bj.ui.act('celebrate', 'spring_posy', document.body)); await g.wait(1200) }
  await g.wait(1300); await g.page.screenshot({ path: `${out}/${L}_${name}.jpg`, type: 'jpeg', quality: 90 }); if (g.errors.length) console.log(name, g.errors); await g.ctx.close()
}
await b.close(); s.close()
