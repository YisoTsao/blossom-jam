import Phaser from 'phaser'
import { loadAssets } from './assets'
import { Sound } from './audio'
import { clock } from './clock'
import { Game } from './core/game'
import { newGame, parseSave } from './core/save'
import { pickLocale, setLocale, t } from './i18n'
import { analytics, createPlatform } from './platform'
import { ShopScene } from './scenes/ShopScene'
import { UI } from './ui/ui'

const KEY = 'blossom-jam-save', BACKUP = KEY + '-unreadable'
const $ = (id: string) => document.getElementById(id)!

async function boot() {
  const platform = await createPlatform(); platform.loadingStart()
  await loadAssets((k) => { $('bar').style.width = Math.round(k * 100) + '%' })
  const text = platform.load(KEY), saved = text ? parseSave(text, clock.now()) : null
  if (text && !saved) platform.save(BACKUP, text) // never overwrite progress we could not read
  const core = new Game(saved ?? newGame(clock.now()), { now: clock.now })
  setLocale(core.s.settings.locale ?? pickLocale(platform.locale))
  document.documentElement.classList.toggle('calm', core.s.settings.reducedMotion)
  const sound = new Sound(); sound.setVolumes(core.s.settings.music, core.s.settings.sfx); sound.setPlatformMute(platform.muted); platform.onMuteChange((m) => sound.setPlatformMute(m))

  let dead = false, warned = false, last = 0
  const save = () => { if (dead) return; if (!ui.basketWaiting) core.touch(); last = Date.now(); core.settle(); if (!platform.save(KEY, JSON.stringify(core.s)) && !warned) { warned = true; ui.toast(t('toast.save')) } }
  const ui: UI = new UI($('stage'), core, sound, platform, save, () => { dead = true; const s = newGame(clock.now()); s.settings = { ...core.s.settings }; platform.save(KEY, JSON.stringify(s)); location.reload() })
  const scene = new ShopScene(); ui.scene = scene

  // Draw at the real pixel size of the window, between 1x and 2x of the 1280x720 design.
  let k = 0
  const quality = () => { const r = Math.min(innerWidth / 1280, innerHeight / 720) * devicePixelRatio, low = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4; return Math.round(Math.min(low ? 1.25 : 2, Math.max(1, r)) * 4) / 4 }
  k = quality()
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'canvas', width: 1280 * k, height: 720 * k, backgroundColor: '#CFDDC1', banner: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE }, input: { mouse: false, touch: false, keyboard: false, gamepad: false }, render: { antialias: true, powerPreference: 'high-performance' },
  })
  const fit = () => {
    const s = Math.min(innerWidth / 1280, innerHeight / 720), x = (innerWidth - 1280 * s) / 2, y = (innerHeight - 720 * s) / 2
    $('stage').style.transform = `translate(${x}px,${y}px) scale(${s})`
    Object.assign($('canvas').style, { left: x + 'px', top: y + 'px', width: 1280 * s + 'px', height: 720 * s + 'px' })
    const q = quality(); if (q !== k) { k = q; game.scale.resize(1280 * k, 720 * k); scene.setQuality(k) }
  }
  fit(); addEventListener('resize', fit)

  const basket = saved ? core.offlineBasket() : null
  game.scene.add('shop', scene, true, {
    core, sound, now: clock.now, ui,
    ready: () => {
      scene.setQuality(k); $('boot').style.opacity = '0'; setTimeout(() => $('boot').remove(), 400); platform.loadingStop()
      if (basket) ui.offerBasket(basket)
      ui.resume()
      if (core.s.phase === 'SERVICE') { if (!basket) platform.gameplayStart(); if (core.dayFinished) core.closeShop() } else { scene.setTone(core.s.phase === 'CLOSING' ? 'closing' : 'morning'); if (core.s.phase === 'CLOSING') sound.play('night') }
      if (!basket) core.touch()
    },
  })
  const loop = () => { ui.tick(clock.now()); if (Date.now() - last > 10000) save(); requestAnimationFrame(loop) }
  last = Date.now(); requestAnimationFrame(loop)
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { bj: { core, clock, scene, ui, game, analytics, sound } })
}
boot().catch((e) => { console.error(e); $('boot').textContent = 'Could not load the game. Please refresh.' })
