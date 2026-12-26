// Rasterises tools/art/*.mjs with Chrome, packs atlases, writes WebP + JSON to src/assets.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import * as plants from './art/plants.mjs'
import * as cast from './art/cast.mjs'
import * as shop from './art/shop.mjs'
import * as ui from './art/ui.mjs'
import * as town from './art/town.mjs'
const only = process.argv[2]
const SCALE = 1.75, MAX = 2048, PAD = 3
const all = [plants, cast, shop, ui, town].flatMap((m) => Object.entries(m).filter(([, v]) => Array.isArray(v) && v[0]?.svg).flatMap(([, v]) => v))
const jobs = all.flatMap((s) => [{ ...s, src: s.svg(false) }, ...(s.hc ? [{ ...s, name: s.name + '_hc', src: s.svg(true) }] : [])])
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const page = await browser.newPage()
await page.evaluate(() => {
  window.imgs = {}
  window.load = async (name, svg) => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); window.imgs[name] = i }
  window.b64 = async (cv, type, q) => { const b = await cv.convertToBlob({ type, quality: q }); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
})
const load = (list) => Promise.all(list.map((j) => page.evaluate(([n, s]) => window.load(n, s), [j.name, j.src])))
if (only) { // contact sheet for eyeballing: node tools/build-art.mjs crop_ [bgcolor]
  const list = all.filter((s) => new RegExp(only).test(s.name)).map((s) => ({ ...s, src: s.svg(false) }))
  await load(list)
  const out = await page.evaluate(async ([list, bg]) => {
    const Wd = 1500; let x = 8, y = 8, rh = 0; const pos = []
    for (const s of list) { const k = Math.min(1.5, 1480 / s.w), w = s.w * k, h = s.h * k; if (x + w > Wd) { x = 8; y += rh + 8; rh = 0 } pos.push([s.name, x, y, w, h]); x += w + 8; rh = Math.max(rh, h) }
    const cv = new OffscreenCanvas(Wd, y + rh + 8), c = cv.getContext('2d'); c.fillStyle = bg; c.fillRect(0, 0, Wd, cv.height)
    for (const [n, a, b, w, h] of pos) c.drawImage(window.imgs[n], a, b, w, h)
    return window.b64(cv, 'image/png')
  }, [list.map(({ name, w, h }) => ({ name, w, h })), process.argv[3] ?? '#CBD9BE'])
  writeFileSync('/tmp/sheet.png', Buffer.from(out, 'base64')); await browser.close(); process.exit(0)
}
mkdirSync('src/assets', { recursive: true })
await load(jobs)
const big = jobs.filter((j) => j.name.startsWith('bg_')), small = jobs.filter((j) => !j.name.startsWith('bg_'))
for (const b of big) {
  const out = await page.evaluate(async ([n, w, h]) => { const cv = new OffscreenCanvas(w, h); cv.getContext('2d').drawImage(window.imgs[n], 0, 0, w, h); return window.b64(cv, 'image/webp', .86) }, [b.name, Math.round(b.w * 1.5), Math.round(b.h * 1.5)])
  writeFileSync(`src/assets/${b.name}.webp`, Buffer.from(out, 'base64')); console.log(b.name, (out.length * .75 / 1024) | 0, 'KB')
}
// shelf packing, tallest first
const pages = []
for (const j of small.sort((a, b) => b.h - a.h || b.w - a.w)) {
  const w = Math.ceil(j.w * SCALE), h = Math.ceil(j.h * SCALE)
  let done = false
  for (const p of pages) {
    for (const r of p.rows) if (h <= r.h && r.x + w + PAD <= MAX) { p.items.push({ n: j.name, x: r.x, y: r.y, w, h }); r.x += w + PAD; done = true; break }
    if (!done && p.y + h + PAD <= MAX) { p.items.push({ n: j.name, x: PAD, y: p.y, w, h }); p.rows.push({ x: PAD + w + PAD, y: p.y, h }); p.y += h + PAD; done = true }
    if (done) break
  }
  if (!done) pages.push({ rows: [{ x: PAD + w + PAD, y: PAD, h }], y: PAD + h + PAD, items: [{ n: j.name, x: PAD, y: PAD, w, h }] })
}
const meta = { scale: SCALE, pages: [] }
for (const [i, p] of pages.entries()) {
  const H = Math.min(MAX, p.y)
  const out = await page.evaluate(async ([items, W, H]) => { const cv = new OffscreenCanvas(W, H), c = cv.getContext('2d'); for (const f of items) c.drawImage(window.imgs[f.n], f.x, f.y, f.w, f.h); return window.b64(cv, 'image/webp', .88) }, [p.items, MAX, H])
  writeFileSync(`src/assets/atlas${i}.webp`, Buffer.from(out, 'base64')); console.log('atlas' + i, MAX, H, (out.length * .75 / 1024) | 0, 'KB', p.items.length)
  meta.pages.push({ w: MAX, h: H, frames: Object.fromEntries(p.items.map((f) => [f.n, [f.x, f.y, f.w, f.h]])) })
}
writeFileSync('src/assets/atlas.json', JSON.stringify(meta))
await browser.close()
