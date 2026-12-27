// 真正的 CrazyGames SDK v3（本機模式）與效能量測。需要能連到 sdk.crazygames.com。
import { launch, open, report, serve, KEY } from './lib.mjs'
const s = await serve('dist'), b = await launch(), r = report()
try {
  const g = await open(b, s.url, { query: '&useLocalSdk=true', init: "window.sdkErrors=[]" }); await g.wait(1500)
  r.ok('SDK v3 本機模式載入', await g.eval(() => window.CrazyGames?.SDK?.environment === 'local'), await g.eval(() => window.CrazyGames?.SDK?.environment))
  await g.eval(() => bj.store.save(bj.core.save)); await g.wait(1500); r.ok('SDK Data 讀回存檔', await g.eval((k) => JSON.parse(CrazyGames.SDK.data.getItem(k)).version === 4, KEY)); await g.page.reload(); await g.booted(); r.ok('SDK Data 重開仍在', await g.eval((k) => !!CrazyGames.SDK.data.getItem(k), KEY)); r.ok('SDK 模式沒有錯誤', !g.errors.length, g.errors.join('\n').slice(0, 500)); await g.shot('sdk_local'); await g.ctx.close()
} catch (e) { r.ok('SDK 流程', false, String(e).slice(0, 300)) }
const g = await open(b, s.url, { w: 1280, h: 720 }), size = await g.eval(() => performance.getEntriesByType('resource').reduce((n, x) => n + (x.encodedBodySize || 0), 0)), t = await g.eval(() => Math.round(performance.now())); console.log(`初次載入 ${(size / 1024 / 1024).toFixed(2)} MB，${t} 毫秒可操作（本機、軟體繪圖）`)
const cdp = await g.ctx.newCDPSession(g.page); await cdp.send('Performance.enable'); const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
for (const [n, f] of [['花店', '0'], ['小鎮', "bj.ui.go('town')"], ['疊疊鍋', "bj.core.s.town.lots.kitchen=1;bj.ui.go('drop')"]]) { await g.eval((f) => { new Function(f)() }, f); await g.wait(1500); const a = await m(), c0 = await g.eval(() => bj.game.loop.frame); await g.wait(4000); const z = await m(), c1 = await g.eval(() => bj.game.loop.frame); console.log(`${n}：每張畫面腳本 ${(((z.ScriptDuration - a.ScriptDuration) / (c1 - c0)) * 1000).toFixed(2)} 毫秒、版面與樣式 ${(((z.LayoutDuration + z.RecalcStyleDuration - a.LayoutDuration - a.RecalcStyleDuration) / (c1 - c0)) * 1000).toFixed(2)} 毫秒，${((c1 - c0) / 4).toFixed(0)} fps（軟體繪圖），JS 記憶體 ${(z.JSHeapUsedSize / 1048576).toFixed(0)} MB`) }
const h0 = await g.eval(() => performance.memory?.usedJSHeapSize ?? 0); for (let k = 0; k < 12; k++) { await g.eval((x) => bj.ui.go(x), k % 2 ? 'town' : 'shop'); await g.wait(350) } await cdp.send('HeapProfiler.collectGarbage'); const h1 = (await m()).JSHeapUsedSize; console.log(`切換場景 12 次後 JS 記憶體 ${(h1 / 1048576).toFixed(0)} MB`)
await b.close(); s.close(); r.end()
