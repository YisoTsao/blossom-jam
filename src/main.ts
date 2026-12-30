import Phaser from 'phaser'
import { loadAssets, loadBacks, loadLate } from './assets'
import { Sound } from './audio'
import { clock } from './clock'
import { Game } from './core/game'
import { newGame } from './core/save'
import type { SaveV7 } from './core/types'
import { pickLocale, setLocale, t } from './i18n'
import { analytics, createPlatform, track } from './platform'
import { BAR, PREVIEW, finished, inMemory, previewBar } from './preview'
import { BlocksScene } from './scenes/BlocksScene'
import { DeskScene } from './scenes/DeskScene'
import { DropScene } from './scenes/DropScene'
import { ShopScene } from './scenes/ShopScene'
import { TownScene } from './scenes/TownScene'
import { backsFor, type PlaceScene, type Screen } from './scenes/base'
import { Store, brief, claimTab } from './store'
import { gate, gateOpen } from './ui/gate'
import { num } from './ui/html'
import { UI } from './ui/ui'

const $ = (id: string) => document.getElementById(id)!
const when = (ms: number) => new Date(ms).toLocaleString(document.documentElement.lang === 'zh-Hant' ? 'zh-TW' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const card = (title: string, s: SaveV7) => { const b = brief(s); return `<div class="box"><b>${t(title)}</b><p>${t('save.brief', { day: b.day, coins: num(b.coins), at: when(b.at) })}</p></div>` }
const freeze = () => new Promise<never>(() => {})

/** Finds the player's save. Anything other than "there is none" asks before going on. */
async function openSave(store: Store): Promise<{ save: SaveV7; known: boolean }> {
  for (;;) {
    const r = store.load(); if (r.save) return { save: r.save, known: true }
    if (r.state === 'new') return { save: newGame(clock.now()), known: false }
    const retry = { id: 'retry', label: t('load.retry') }, practice = { id: 'practice', label: t('load.practice'), soft: true }
    const pick = r.state === 'damaged'
      ? await gate('load.damaged', t('load.damagedText'), [...(r.backup ? [{ id: 'backup', label: t('load.backup', { n: r.backup.run.day }) }] : [retry]), { id: 'new', label: t('load.new'), soft: true }])
      : await gate(r.state === 'future' ? 'load.future' : 'load.unavailable', t(r.state === 'future' ? 'load.futureText' : 'load.unavailableText'), [retry, practice])
    if (pick === 'practice') return { save: store.practice(), known: false }
    if (pick === 'backup' || pick === 'new') { const s = store.recover(pick === 'backup' ? r.backup! : null); if (s) return { save: s, known: pick === 'backup' }; await gate('load.unavailable', t('load.unavailableText'), [retry]) }
    if (pick === 'retry' && store.state !== 'practice' && r.state !== 'damaged') location.reload()
  }
}

async function boot() {
  const platform = PREVIEW ? inMemory(await createPlatform()) : await createPlatform(); platform.loadingStart(); setLocale(pickLocale(platform.locale))
  const lost = () => { stopped = true; store.stop(); void gate('tab.moved', t('tab.movedText'), [{ id: 'here', label: t('tab.here') }]).then(() => location.reload()) }
  let stopped = false
  const store = new Store(platform, clock.now)
  if (!PREVIEW && !(await claimTab(lost))) { await gate('tab.other', t('tab.otherText'), [{ id: 'here', label: t('tab.here') }]); if (!(await claimTab(lost, true))) await freeze() }
  const { save: first, known } = PREVIEW ? { save: finished(clock.now()), known: true } : await openSave(store)
  setLocale(first.settings.locale ?? pickLocale(platform.locale))
  await loadAssets(backsFor('shop', first.run.town.season), (k) => { $('bar').style.width = Math.round(k * 100) + '%' })
  const core = new Game(first, { now: clock.now }), scene = new ShopScene(), sound = new Sound()
  const motion = (calm: boolean) => document.documentElement.classList.toggle('calm', calm)
  motion(core.settings.reducedMotion)
  sound.setVolumes(core.settings.music, core.settings.sfx); sound.setPlatformMute(platform.muted); platform.onMuteChange((m) => sound.setPlatformMute(m))

  // ---- saving: at once after anything that pays, every ten seconds, and when the page is hidden ----
  let last = Date.now(), asking = false
  const save = () => { if (stopped) return; last = Date.now(); if (!ui.basketWaiting) core.touch(); store.save(core.save) }
  store.on(async (s) => {
    ui.setSaveState(s); if (s === 'failed') track('save_error', { code: 'write' })
    if (s !== 'conflict' || asking) return
    asking = true; const pick = (await gate('conflict.title', t('conflict.text'), [{ id: 'other', label: t('conflict.other') }, { id: 'mine', label: t('conflict.mine'), soft: true }], card('conflict.other', store.other!) + card('conflict.mine', core.save))) as 'mine' | 'other'
    asking = false; if (!store.resolve(core.save, pick)) { ui.setSaveState('failed'); return } if (pick === 'other') { stopped = true; location.reload() }
  })
  platform.onAccountChange(() => { stopped = true; store.stop(); void gate('account.title', t('account.text'), [{ id: 'go', label: t('account.go') }]).then(() => location.reload()) })

  const ui = new UI($('stage'), core, sound, platform); ui.scene = scene
  core.on((e) => { if (e.type === 'phase' && e.phase === 'SERVICE' && !e.restarted) store.backup(core.save) })

  // Draw at the real pixel size of the window, between 1x and 2x of the 1280x720 design.
  const quality = () => { const r = Math.min(innerWidth / 1280, innerHeight / 720) * devicePixelRatio, low = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4; return Math.round(Math.min(low ? 1.25 : 2, Math.max(1, r)) * 4) / 4 }
  let k = quality()
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'canvas', width: 1280 * k, height: 720 * k, backgroundColor: '#DDE9E2', banner: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE }, input: { mouse: false, touch: false, keyboard: false, gamepad: false }, render: { antialias: true, powerPreference: 'high-performance' },
  })
  // Each screen starts the first time it is visited and sleeps in between.
  const town = new TownScene(), desk = new DeskScene(), drop = new DropScene(), blocks = new BlocksScene()
  const scenes: Record<Screen, PlaceScene> = { shop: scene, town, desk, drop, blocks }, started = new Set<Screen>(['shop'])
  let now: Screen = 'shop'
  const need = (s: Screen) => Promise.all([s === 'shop' ? null : loadLate(), loadBacks(backsFor(s, core.s.town.season))])
  ui.host = {
    load: need,
    show(to) {
      if (now === to) return
      scenes[now].cancelInput(); game.scene.sleep(now); game.canvas.style.cursor = 'default'; now = to
      if (started.has(to)) { game.scene.wake(to); scenes[to].show() } else { started.add(to); game.scene.add(to, scenes[to], true, { core, sound, ui, k }) }
    },
    restart: (g) => (g === 'drop' ? drop : blocks).restart(), shaken: () => drop.shaken(), blocksChanged: () => blocks.sync(),
    loadSeason: (n) => loadBacks([...backsFor('town', n), ...backsFor('shop', n)]),
    seasonChanged: () => { if (now === 'town') town.show(); else scene.show() },
    party: () => town.party(true), built: (l) => { if (now === 'town') town.repaired(l) }, gift: (id) => desk.setGift(id),
    save, motion, wipe() { stopped = true; store.reset(core.save); location.reload() },
  }
  const fit = () => {
    const tall = innerHeight - BAR, s = Math.min(innerWidth / 1280, tall / 720), x = (innerWidth - 1280 * s) / 2, y = BAR + (tall - 720 * s) / 2
    $('stage').style.transform = `translate(${x}px,${y}px) scale(${s})`; $('stage').classList.toggle('tiny', s < 0.66); $('stage').classList.toggle('phone', s < 0.6)
    Object.assign($('canvas').style, { left: x + 'px', top: y + 'px', width: 1280 * s + 'px', height: 720 * s + 'px' })
    const q = quality(); if (q !== k) { k = q; game.scale.resize(1280 * k, 720 * k); for (const p of Object.values(scenes)) p.setQuality(k) }
  }
  fit(); addEventListener('resize', fit)

  // ---- one clock: play time stops while the page is hidden, unfocused, upright, or asking something ----
  let away = false
  const upright = matchMedia('(orientation:portrait) and (pointer:coarse)')
  const syncOrientation = () => ui.setGameplayBlocked(upright.matches)
  upright.addEventListener('change', syncOrientation); syncOrientation()
  // Nothing ages before the player can see it: the clock starts once the loading picture is gone, and a shop that was already open waits for the first touch, or five seconds.
  let live = false
  const running = () => live && !document.hidden && !away && !gateOpen() && !upright.matches && !stopped
  const leave = () => { away = true; for (const p of Object.values(scenes)) p.cancelInput(); sound.setAway(true); $('stage').classList.add('away') }
  const back = () => { away = false; sound.setAway(false); $('stage').classList.remove('away') }
  addEventListener('blur', leave); addEventListener('focus', back); addEventListener('pointerdown', () => { if (away) back() }, true)
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { for (const p of Object.values(scenes)) p.cancelInput(); save() } })
  let tick = performance.now()
  const loop = () => {
    requestAnimationFrame(loop) // asked for first, so one bad frame never stops the clock
    const at = performance.now(), dt = Math.min(250, at - tick); tick = at
    if (running() && core.s.phase === 'SERVICE') { if (!ui.reading) core.tick(dt * clock.speed, ui.guestsWait); store.dirty() }
    ui.tick(); if (Date.now() - last > 10000 && !gateOpen()) save()
  }

  game.events.once('ready', () => {
    game.scene.add('shop', scene, true, { core, sound, ui, k })
    requestAnimationFrame(() => {
      $('boot').style.opacity = '0'; setTimeout(() => {
        $('boot').remove(); const go = () => { if (live) return; live = true; ui.waiting = false; ui.play(); removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true) }
        if (!known || PREVIEW || core.s.phase !== 'SERVICE') { go(); return }
        ui.toast(t('back.wait'), 'ui_sun'); addEventListener('pointerdown', go, true); addEventListener('keydown', go, true); setTimeout(go, 5000)
      }, 400); platform.loadingStop(); track('ready')
      const basket = known ? core.offlineBasket() : null; if (basket) ui.offerBasket(basket); else core.touch()
      // The opening comes before anything counts as play.
      if (!core.save.seen.includes('opening')) { if (core.s.day === 1 && !core.s.ordersDone) ui.tale(); else core.meet('opening') }
      ui.resume(); if (known && !PREVIEW) setTimeout(() => core.visit(), 1200); scene.setTone(core.s.phase === 'SERVICE' ? 'service' : core.s.phase === 'CLOSING' ? 'closing' : 'morning'); if (core.s.phase === 'CLOSING') sound.play('night')
      if (core.dayFinished) core.closeShop()
      save(); tick = performance.now(); requestAnimationFrame(loop)
      if (PREVIEW) previewBar(core, ui, town, scene)
      // The town is the next place to visit, so its pictures come quietly once the shop is up.
      setTimeout(() => { loadLate().catch(() => {}); loadBacks(backsFor('town', core.s.town.season)).catch(() => {}) }, 1500)
    })
  })
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { bj: { core, clock, scenes, scene, ui, game, analytics, sound, store } })
}
boot().catch((e) => { console.error(e); $('boot').innerHTML = `<b>${t('load.failed')}</b><button class="btn" onclick="location.reload()">${t('load.retry')}</button>` })
