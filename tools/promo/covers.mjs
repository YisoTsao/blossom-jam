// 送審封面：以遊戲的分層素材排版，1920×1080、800×1200、800×800。只有遊戲名稱，沒有邊框、圖示或其他文字。
// 用法：先跑 python3 tools/promo/cutouts.py <暫存資料夾> <Fredoka.ttf>，再跑 bun tools/promo/covers.mjs <暫存資料夾> <輸出資料夾>
import { readFileSync } from 'node:fs'
import { launch } from '../../tests/lib.mjs'
const [dir, out] = process.argv.slice(2), png = (n) => `data:image/png;base64,${readFileSync(`${dir}/${n}.png`).toString('base64')}`
const font = `data:font/ttf;base64,${readFileSync(`${dir}/title.ttf`).toString('base64')}`
const img = (n, x, y, w, o = '') => `<img src="${png(n)}" style="left:${x}px;top:${y}px;width:${w}px;${o}">`
const flip = 'transform:scaleX(-1);'
const LAYOUTS = {
  '1920x1080': [1920, 1080, () => img('bg', -40, -20, 2000) + ['mill', 'post', 'cafe', 'greenhouse'].map((h, i) => img('h_' + h, [40, 330, 1240, 1500][i], [270, 330, 330, 420][i], [330, 330, 420, 420][i])).join('') + img('lamb_happy', 1440, 600, 250) + img('mochi_idle', 1690, 730, 220) + img('girl_desk', 640, 330, 700) + img('poppy_happy', 330, 560, 350, flip) + img('fox_happy', 1190, 590, 320) + img('duck_run', 70, 610, 240, flip) + img('fl', 470, 860, 480) + img('fl', 880, 880, 460, flip) + img('fl', -40, 730, 620) + img('fr', 1210, 740, 760), 'top:26px;font-size:196px'],
  '800x1200': [800, 1200, () => img('bg', -720, 120, 1920) + '<i style="left:0;top:0;width:800px;height:122px;background:#9ec2de"></i>' + img('h_mill', -30, 380, 270) + img('h_post', 210, 420, 260) + img('h_cafe', 440, 420, 340) + img('girl_desk', 110, 520, 590) + img('poppy_happy', -10, 720, 290, flip) + img('fox_happy', 560, 730, 260) + img('fl', -60, 910, 520) + img('fr', 280, 940, 600), 'top:60px;font-size:158px;line-height:.92'],
  '800x800': [800, 800, () => img('bg', -560, -60, 1500) + img('h_mill', -20, 190, 220) + img('h_cafe', 520, 210, 300) + img('girl_desk', 150, 262, 500) + img('poppy_happy', 0, 420, 230, flip) + img('fox_happy', 580, 420, 220) + img('fl', -50, 570, 420) + img('fr', 330, 590, 520), 'top:26px;font-size:132px;line-height:.92'],
}
const b = await launch()
for (const [name, [w, h, body, title]] of Object.entries(LAYOUTS)) {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.setContent(`<style>@font-face{font-family:T;src:url(${font})}*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;background:#a4c8e0}img,i{position:absolute;display:block}h1{position:absolute;left:0;right:0;text-align:center;font:700 100px T;color:#d9627c;-webkit-text-stroke:.17em #fffaf1;paint-order:stroke fill;filter:drop-shadow(0 .035em 0 #715b52) drop-shadow(0 0 1px #715b52);letter-spacing:-.01em;${title}}</style>${body()}<h1>Blossom ${w === 800 ? '<br>' : ''}&amp; Jam</h1>`)
  await p.evaluate(async () => { await document.fonts.load('700 100px T'); await Promise.all([...document.images].map((i) => i.decode())) }); await p.screenshot({ path: `${out}/cover_${name}.png` }); await p.close()
}
await b.close()
