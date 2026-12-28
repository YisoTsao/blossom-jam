// 最終樣貌的截圖：開 dist-preview，逐一切換場景、季節、時間。用法：bun tests/preview.mjs <輸出資料夾> [只拍哪些]
import { mkdirSync } from 'node:fs'
import { launch, serve } from './lib.mjs'
const [out, only] = process.argv.slice(2), s = await serve('dist-preview'), b = await launch(); mkdirSync(out, { recursive: true })
const page = await b.newPage({ viewport: { width: 1280, height: 778 }, deviceScaleFactor: 1.5, locale: 'zh-TW' }), errors = []
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(s.url); await page.waitForSelector('#look'); await page.waitForFunction(() => document.getElementById('stage').dataset.screen === 'town', null, { timeout: 60000 }); await page.waitForTimeout(1500)
const press = async (k, v) => { await page.click(`#look [data-k=${k}][data-v="${v}"]`); await page.waitForTimeout(1100) }
const shot = async (n) => { if (only && !new RegExp(only).test(n)) return; await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90, clip: { x: 0, y: 58, width: 1280, height: 720 } }) }
const N = ['春', '夏', '秋', '冬']
for (let i = 0; i < 4; i++) { await press('season', i); await shot(`小鎮_${N[i]}`) }
await press('light', 'feast'); await page.waitForTimeout(1200); await shot('小鎮_冬_花祭'); await press('season', 0); await page.waitForTimeout(1200); await shot('小鎮_春_花祭'); await press('light', 'dusk'); await shot('小鎮_春_傍晚'); await press('light', 'day')
await press('lots', 'before'); await shot('小鎮_修復前'); await press('lots', 'after')
await press('go', 'shop'); await page.waitForTimeout(7000)
for (let i = 0; i < 4; i++) { await press('season', i); await shot(`小舖_${N[i]}`) }
await press('season', 0); await press('light', 'feast'); await shot('小舖_春_夜'); await press('light', 'day')
for (const [k, n] of [['desk', '花語桌'], ['drop', '果醬廚房'], ['blocks', '花磚溫室']]) { await press('go', k); await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.evaluate(() => document.getElementById('stage').dataset.screen) !== k) await press('go', k); await shot(n) }
console.log(errors.length ? errors : '沒有錯誤'); await b.close(); s.close()
