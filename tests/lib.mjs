// 瀏覽器測試共用：啟動靜態伺服器、開遊戲、以 1280×720 設計座標送出真實指標事件。
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
export const SHOTS = process.env.SHOTS ?? '/tmp/shots'
mkdirSync(SHOTS, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' }
export const serve = (dir) => new Promise((ok) => { const s = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(join(dir, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type': types[extname(p) || '.html'] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } }); s.listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })) })
const chrome = process.env.CHROME ?? ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome'].find(existsSync)
export const launch = () => chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
export const KEY = 'blossom-jam-save-v4', OLD = 'blossom-jam-save'
/** 收集結果，最後以失敗數決定結束碼。 */
export function report() { let bad = 0; return { ok: (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  （' + info + '）' : ''}`) }, end: () => { console.log(bad ? `\n${bad} 項失敗` : '\n全部通過'); process.exitCode = bad ? 1 : 0 } } }
export async function open(browser, url, { w = 1280, h = 720, locale = 'zh-TW', touch = false, save, query = '', init, dpr = 1, ready = true, sdk, ctx: shared, cards = false } = {}) {
  const ctx = shared ?? await browser.newContext({ viewport: { width: w, height: h }, locale, hasTouch: touch, isMobile: touch, deviceScaleFactor: dpr }), page = await ctx.newPage(), errors = []
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  if (sdk && !shared) await ctx.route('https://sdk.crazygames.com/**', (q) => (sdk === 'blocked' ? q.abort() : q.fulfill({ contentType: 'text/javascript', body: sdk })))
  if (init) await ctx.addInitScript(init)
  if (save) await ctx.addInitScript(([k, s]) => { if (!localStorage.getItem(k) && !sessionStorage.getItem('seeded')) { localStorage.setItem(k, s); sessionStorage.setItem('seeded', '1') } }, [OLD, save])
  // 首次說明卡、開場與來訪小禮會蓋住畫面；只有專門測它們的流程才用 cards: true。
  const quiet = () => page.evaluate(() => { const v = window.bj.core.save; v.seen = [...new Set([...v.seen, 'opening', 'item', 'mood', 'big', 'gift', 'wish', 'pal', ...Array.from({ length: 12 }, (_, i) => 'season/' + i)])]; v.visit.day = 1e6; v.run.paid.push('ending'); if (document.querySelector('.tale')) window.bj.ui.act('tale', 'end', document.body) })
  const booted = async () => { await page.waitForFunction(() => window.bj && !document.getElementById('boot'), null, { timeout: 25000 }); if (!cards) await quiet() }
  await page.goto(url + '?debug' + query); if (ready) await booted()
  const s = Math.min(w / 1280, h / 720), ox = (w - 1280 * s) / 2, oy = (h - 720 * s) / 2, X = (x) => ox + x * s, Y = (y) => oy + y * s
  const g = {
    ctx, page, errors, booted, scale: s, X, Y,
    tap: (x, y) => page.mouse.click(X(x), Y(y)),
    swipe: async (pts, steps = 8) => { await page.mouse.move(X(pts[0][0]), Y(pts[0][1])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(X(p[0]), Y(p[1]), { steps }); await page.mouse.up() },
    shot: (n) => page.screenshot({ path: `${SHOTS}/${n}.png` }), state: () => page.evaluate(() => JSON.parse(JSON.stringify(window.bj.core.s))), wait: (ms) => page.waitForTimeout(ms),
    click: (q) => page.locator(q).first().click({ timeout: 4000 }), has: (q) => page.locator(q).first().isVisible(), text: (q) => page.locator(q).first().innerText(),
    /** 早晨面板：選第一張行情再開店。 */
    start: async (i = 0) => { const m = page.locator('.markets .tile'); if (await m.count()) await m.nth(i).click({ timeout: 4000 }); await page.locator('[data-a=start]').click({ timeout: 4000 }) },
    until: (f, a, ms = 20000) => page.waitForFunction(f, a, { timeout: ms }), eval: (f, a) => page.evaluate(f, a),
    plot: (i) => [113 + (i % 4) * 104, 292 + Math.floor(i / 4) * 88], guest: (i) => [938 + i * 122, 450],
  }
  return g
}
/** 假的 SDK v3：記下每次呼叫，並讓測試切換靜音與帳號。資料以帳號分開存放。 */
export const FAKE_SDK = `(() => { const calls = [], mute = [], auth = [], who = () => localStorage.getItem('fake-user') ?? 'guest'
  const settings = { muteAudio: false }, log = (n) => (...a) => { calls.push(n) }
  window.fake = { calls, mute(v) { settings.muteAudio = v; mute.forEach((f) => f({ muteAudio: v })) }, login(u) { localStorage.setItem('fake-user', u); auth.forEach((f) => f({ username: u })) } }
  window.CrazyGames = { SDK: { environment: 'local', init: async () => {}, game: { settings, gameplayStart: log('gameplayStart'), gameplayStop: log('gameplayStop'), loadingStart: log('loadingStart'), loadingStop: log('loadingStop'), happytime: log('happytime'), addSettingsChangeListener: (f) => mute.push(f) },
    ad: { requestAd: log('requestAd'), hasAdblock: async () => { calls.push('hasAdblock'); return false } }, data: { getItem: (k) => localStorage.getItem(who() + ':' + k), setItem: (k, v) => localStorage.setItem(who() + ':' + k, v) }, user: { systemInfo: { locale: 'en-US', device: { type: 'desktop' } }, addAuthListener: (f) => auth.push(f) } } } })()`
