import Phaser from 'phaser'
import { loadAssets, loadBack } from './assets'
import { Sound } from './audio'
import { clock } from './clock'
import { Game } from './core/game'
import { newGame, parseSave } from './core/save'
import { pickLocale, setLocale, t } from './i18n'
import { analytics, createPlatform } from './platform'
import { BlocksScene } from './scenes/BlocksScene'
import { DropScene } from './scenes/DropScene'
import { ShopScene } from './scenes/ShopScene'
import { TownScene } from './scenes/TownScene'
import { shopBack, townBack, type PlaceScene, type Screen } from './scenes/base'
import { UI } from './ui/ui'

const KEY = 'blossom-jam-save', BACKUP = KEY + '-unreadable'
const $ = (id: string) => document.getElementById(id)!

async function boot() {
  const platform = await createPlatform(); platform.loadingStart()
  const text = platform.load(KEY), saved = text ? parseSave(text, clock.now()) : null
  if (text && !saved) platform.save(BACKUP, text) // never overwrite progress we could not read
  const core = new Game(saved ?? newGame(clock.now()), { now: clock.now }), scene = new ShopScene()
  await loadAssets(shopBack(core.s.town.season), (k) => { $('bar').style.width = Math.round(k * 100) + '%' })
  setLocale(core.s.settings.locale ?? pickLocale(platform.locale))
  document.documentElement.classList.toggle('calm', core.s.settings.reducedMotion)
  const sound = new Sound(); sound.setVolumes(core.s.settings.music, core.s.settings.sfx); sound.setPlatformMute(platform.muted); platform.onMuteChange((m) => sound.setPlatformMute(m))

  let dead = false, warned = false, last = 0
  const save = () => { if (dead) return; if (!ui.basketWaiting) core.touch(); last = Date.now(); core.settle(); if (!platform.save(KEY, JSON.stringify(core.s)) && !warned) { warned = true; ui.toast(t('toast.save')) } }
  const ui: UI = new UI($('stage'), core, sound, platform, save, () => { dead = true; const s = newGame(clock.now()); s.settings = { ...core.s.settings }; platform.save(KEY, JSON.stringify(s)); location.reload() })
  ui.scene = scene

  // Draw at the real pixel size of the window, between 1x and 2x of the 1280x720 design.
  let k = 0
  const quality = () => { const r = Math.min(innerWidth / 1280, innerHeight / 720) * devicePixelRatio, low = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4; return Math.round(Math.min(low ? 1.25 : 2, Math.max(1, r)) * 4) / 4 }
  k = quality()
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'canvas', width: 1280 * k, height: 720 * k, backgroundColor: '#CFDDC1', banner: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE }, input: { mouse: false, touch: false, keyboard: false, gamepad: false }, render: { antialias: true, powerPreference: 'high-performance' },
  })
  // Screens outside the stall start the first time they are visited and sleep in between.
  const places: Record<Exclude<Screen, 'shop'>, PlaceScene> = { town: new TownScene(), drop: new DropScene(), blocks: new BlocksScene() }, started = new Set<Screen>()
  let now: Screen = 'shop'
  ui.nav = {
    load: (to) => loadBack(to === 'shop' ? shopBack(core.s.town.season) : to === 'town' ? townBack(core.s.town.season) : to === 'drop' ? 'bg_kitchen' : 'bg_greenhouse'),
    show(to) {
      if (now === to) return
      game.scene.sleep(now); game.canvas.style.cursor = 'default'
      if (to === 'shop') { scene.showSeason(); game.scene.wake('shop'); scene.syncAll() }
      else if (started.has(to)) { game.scene.wake(to); places[to].show() }
      else { started.add(to); game.scene.add(to, places[to], true, { core, sound, ui, k }) }
      now = to
    },
    restart: (g) => (places[g] as DropScene | BlocksScene).restart(),
    shaken: () => (places.drop as DropScene).shaken(), blocksChanged: () => (places.blocks as BlocksScene).sync(),
    async season(n) { await Promise.all([loadBack(townBack(n)), loadBack(shopBack(n))]) },
    refresh: () => places.town.show(),
  }
  const fit = () => {
    const s = Math.min(innerWidth / 1280, innerHeight / 720), x = (innerWidth - 1280 * s) / 2, y = (innerHeight - 720 * s) / 2
    $('stage').style.transform = `translate(${x}px,${y}px) scale(${s})`
    Object.assign($('canvas').style, { left: x + 'px', top: y + 'px', width: 1280 * s + 'px', height: 720 * s + 'px' })
    const q = quality(); if (q !== k) { k = q; game.scale.resize(1280 * k, 720 * k); scene.setQuality(k); for (const p of Object.values(places)) p.setQuality(k) }
  }
  fit(); addEventListener('resize', fit)

  const basket = saved ? core.offlineBasket() : null
  game.scene.add('shop', scene, true, {
    core, sound, now: clock.now, ui,
    ready: () => {
      scene.setQuality(k); $('boot').style.opacity = '0'; setTimeout(() => $('boot').remove(), 400); platform.loadingStop()
      if (basket) ui.offerBasket(basket)
      ui.resume()
      if (core.s.phase === 'SERVICE') { ui.play(); if (core.dayFinished) core.closeShop() } else { scene.setTone(core.s.phase === 'CLOSING' ? 'closing' : 'morning'); if (core.s.phase === 'CLOSING') sound.play('night') }
      if (!basket) core.touch()
    },
  })
  const loop = () => { ui.tick(clock.now()); if (Date.now() - last > 10000) save(); requestAnimationFrame(loop) }
  last = Date.now(); requestAnimationFrame(loop)
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { bj: { core, clock, scene, ui, game, analytics, sound, places } })
}
boot().catch((e) => { console.error(e); $('boot').textContent = 'Could not load the game. Please refresh.' })
