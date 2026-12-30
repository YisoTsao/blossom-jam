// SDK portal candidate: tests the real vendor script on localhost and a mock for exact lifecycle assertions.
// Use CHROME=/path/to/chrome and HTTPS_PROXY (optional) when running in a constrained environment.
import { chromium } from 'playwright-core'
import { FAKE_SDK, KEY, report, serve } from './lib.mjs'
const s = await serve('dist-crazygames'), r = report()
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote','--disable-setuid-sandbox'],
  ...(proxy ? {proxy: {server:proxy,bypass:'localhost,127.0.0.1'}} : {}),
})
const waitBoot = page => page.waitForFunction(() => window.bj && !document.getElementById('boot'),null,{timeout:30000})
const start = async page => { await page.locator('[data-a=tale][data-v=end]').click(); await page.waitForTimeout(700) }
try {
  const real = await b.newContext({viewport:{width:1280,height:720},locale:'en-US',ignoreHTTPSErrors:true})
  const page = await real.newPage(), failed=[], errors=[], resources=[]
  page.on('requestfailed',q=>failed.push([q.url(),q.failure()?.errorText]))
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('response',q=>resources.push([q.status(),q.url()]))
  await page.goto(s.url+'?debug&muteAudio=true')
  await waitBoot(page)
  r.ok('Official SDK loaded in localhost mode without a useLocalSdk query',await page.evaluate(()=>window.CrazyGames?.SDK?.environment==='local'),await page.evaluate(()=>window.CrazyGames?.SDK?.environment))
  r.ok('Official muteAudio query is active',await page.evaluate(()=>CrazyGames.SDK.game.settings.muteAudio===true))
  await start(page)
  await page.waitForTimeout(400)
  r.ok('Opening is playable', await page.locator('#stage').isVisible())
  r.ok('SDK Data stored v7 save',await page.evaluate(k=>JSON.parse(CrazyGames.SDK.data.getItem(k)).version===7,KEY))
  await page.locator('[data-v=settings]').click()
  r.ok('Site mute label visible',/Muted by the site/.test(await page.locator('.panel').innerText()))
  r.ok('Master gain remains muted after unlock',await page.evaluate(()=>bj.sound.master?.gain.value < 0.02))
  await page.reload(); await waitBoot(page)
  r.ok('SDK Data survives refresh',await page.evaluate(k=>JSON.parse(CrazyGames.SDK.data.getItem(k)).version===7,KEY))
  const size = await page.evaluate(()=>performance.getEntriesByType('resource').reduce((n,x)=>n+x.encodedBodySize,0))
  console.log('Cached/reload visible resource bytes (CORS opaque not counted):',size)
  console.log('Official script HTTP response:',JSON.stringify(resources.filter(([_,u])=>u.includes('sdk.crazygames.com'))))
  console.log('Official SDK network failures:',JSON.stringify(failed))
  r.ok('No game page errors',!errors.length,errors.join('; '))
  await real.close()
} catch(e) {r.ok('Official SDK runtime',false,String(e).slice(0,500))}
try {
  const ctx = await b.newContext({viewport:{width:844,height:390},locale:'en-US',hasTouch:true,isMobile:true,deviceScaleFactor:2,ignoreHTTPSErrors:true})
  await ctx.route('https://sdk.crazygames.com/**',q=>q.fulfill({contentType:'text/javascript',body:FAKE_SDK}))
  const p = await ctx.newPage(), calls=()=>p.evaluate(()=>fake.calls.slice()), n=(l,x)=>l.filter(y=>y===x).length
  await p.goto(s.url+'?debug'); await waitBoot(p)
  let l=await calls()
  r.ok('Release boot dispatches loading events; no gameplay before opening ends',n(l,'loadingStart')===1&&n(l,'loadingStop')===1&&n(l,'gameplayStart')===0,l.join(','))
  await start(p); l=await calls();r.ok('Gameplay begins exactly once after opening',n(l,'gameplayStart')===1,l.join(','))
  await p.locator('[data-v=settings]').click(); await p.waitForTimeout(250);l=await calls();r.ok('Settings stops play exactly once',n(l,'gameplayStop')===1)
  await p.keyboard.press('Escape');await p.waitForTimeout(250);l=await calls();r.ok('Closing settings resumes play',n(l,'gameplayStart')===2)
  await p.evaluate(()=>bj.ui.open('board')); await p.waitForTimeout(150); l=await calls();r.ok('Active task board is meaningful gameplay',n(l,'gameplayStop')===1)
  await p.evaluate(()=>bj.ui.close())
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);l=await calls();r.ok('Portrait rotate overlay suspends gameplay',n(l,'gameplayStop')===2 && await p.locator('.turn').isVisible(),l.join(','))
  await p.setViewportSize({width:844,height:390});await p.waitForTimeout(400);l=await calls();r.ok('Returning landscape resumes gameplay',n(l,'gameplayStart')===3 && !(await p.locator('.turn').isVisible()),l.join(','))
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('blur'))});await p.waitForTimeout(300)
  l=await calls();r.ok('Focus loss does not falsely emit gameplayStop',n(l,'gameplayStop')===2)
  r.ok('No Basic Launch ad SDK calls',!n(l,'requestAd')&&!n(l,'hasAdblock'))
  await ctx.close()
} catch(e) {r.ok('Mock SDK lifecycle',false,String(e).slice(0,500))}
await b.close();s.close();r.end()
