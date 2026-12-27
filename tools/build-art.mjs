// Rasterises tools/art/*.mjs with Chrome, packs atlases, writes WebP + JSON to src/assets.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import * as plants from './art/plants.mjs'
import * as cast from './art/cast.mjs'
import * as shop from './art/shop.mjs'
import * as ui from './art/ui.mjs'
import * as town from './art/town.mjs'
import * as v4 from './art/v4.mjs'
const only = process.argv[2]
const SCALE = 1.5
const all = [plants, cast, shop, ui, town, v4].flatMap((m) => Object.entries(m).filter(([, v]) => Array.isArray(v) && v[0]?.svg).flatMap(([, v]) => v))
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
  const list = (only === 'v4' ? Object.values(v4).filter(Array.isArray).flat() : all).filter((s) => new RegExp(only === 'v4' ? '.' : only).test(s.name)).map((s) => ({ ...s, src: s.svg(false) }))
  await load(list)
  const out = await page.evaluate(async ([list, bg]) => {
    const Wd = 1500; let x = 8, y = 8, rh = 0; const pos = []
    for (const s of list) { const k = Math.min(list.length > 60 ? 1 : 1.5, 1480 / s.w), w = s.w * k, h = s.h * k; if (x + w > Wd) { x = 8; y += rh + 8; rh = 0 } pos.push([s.name, x, y, w, h]); x += w + 8; rh = Math.max(rh, h) }
    const cv = new OffscreenCanvas(Wd, y + rh + 8), c = cv.getContext('2d'); c.fillStyle = bg; c.fillRect(0, 0, Wd, cv.height)
    for (const [n, a, b, w, h] of pos) c.drawImage(window.imgs[n], a, b, w, h)
    return window.b64(cv, 'image/png')
  }, [list.map(({ name, w, h }) => ({ name, w, h })), process.argv[3] ?? '#CBD9BE'])
  writeFileSync('/tmp/sheet.png', Buffer.from(out, 'base64')); await browser.close(); process.exit(0)
}
// Only renders the drawn sprites. tools/art-v4/build.py cuts the masters and packs everything together.
const OUT = '.art-build/vec', last = new Map(jobs.map((j) => [j.name, j])), skip = /^(bg_(?!greenhouse)|town_|place_|girl_|cust_(?!bruno|hamster)|shelf_deco|pot_front|front_leaves|plot_.*_hc)/
mkdirSync(OUT, { recursive: true })
const todo = [...last.values()].filter((j) => !skip.test(j.name))
await load(todo)
for (const j of todo) {
  const out = await page.evaluate(async ([n, w, h]) => { const cv = new OffscreenCanvas(w, h); cv.getContext('2d').drawImage(window.imgs[n], 0, 0, w, h); return window.b64(cv, 'image/png') }, [j.name, Math.ceil(j.w * SCALE), Math.ceil(j.h * SCALE)])
  writeFileSync(`${OUT}/${j.name}.png`, Buffer.from(out, 'base64'))
}
console.log(todo.length, 'sprites')
await browser.close()
