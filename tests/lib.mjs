import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' }
export const serve = (dir) => new Promise((ok) => { const s = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(join(dir, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type': types[extname(p) || '.html'] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } }); s.listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })) })
export const launch = () => chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
/** Opens the game and returns helpers that act in 1280x720 design coordinates through real pointer events. */
export async function open(browser, url, { w = 1280, h = 720, locale = 'zh-TW', touch = false, save } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale, hasTouch: touch }), page = await ctx.newPage(), errors = []
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  if (save) await ctx.addInitScript((s) => { if (!localStorage.getItem('blossom-jam-save')) localStorage.setItem('blossom-jam-save', s) }, save)
  await page.goto(url + '?debug'); await page.waitForFunction(() => window.bj && !document.getElementById('boot'), null, { timeout: 20000 })
  const s = Math.min(w / 1280, h / 720), ox = (w - 1280 * s) / 2, oy = (h - 720 * s) / 2, X = (x) => ox + x * s, Y = (y) => oy + y * s
  return { ctx, page, errors, tap: (x, y) => page.mouse.click(X(x), Y(y)), swipe: async (pts, steps = 5) => { await page.mouse.move(X(pts[0][0]), Y(pts[0][1])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(X(p[0]), Y(p[1]), { steps }); await page.mouse.up() }, shot: (n) => page.screenshot({ path: `/tmp/shots/${n}.png` }), state: () => page.evaluate(() => JSON.parse(JSON.stringify(window.bj.core.s))), wait: (ms) => page.waitForTimeout(ms) }
}
