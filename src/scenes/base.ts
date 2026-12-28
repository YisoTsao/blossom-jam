import Phaser from 'phaser'
import { ART, back, frameOf, framesOnPage, pages } from '../assets'
import type { Sound } from '../audio'
import type { Game } from '../core/game'
import { SEASONS, type TownEvent } from '../core/town'
import type { UI } from '../ui/ui'
import { Particles } from './particles'
import { H, W } from './layout'

export type Screen = 'shop' | 'town' | 'desk' | 'drop' | 'blocks'
/** Every background a screen needs, by season. */
export function backsFor(s: Screen, season: number): string[] {
  const n = SEASONS[season % 4]
  return s === 'shop' ? ['sky_' + n, 'far_' + n, 'shop_' + n] : s === 'town' ? ['sky_' + n, 'town_' + n] : ['room_' + { desk: 'desk', drop: 'kitchen', blocks: 'greenhouse' }[s]]
}
export type Img = Phaser.GameObjects.Image
export interface PlaceDeps { core: Game; sound: Sound; ui: UI }
/** Shared by every screen: atlas sprites, layered backgrounds, particles and one pointer. */
export abstract class PlaceScene extends Phaser.Scene {
  protected d!: PlaceDeps
  protected k = 1; private airAt = 0
  fx!: Particles
  constructor(readonly id: Screen) { super(id) }
  init(d: PlaceDeps & { k: number }) { this.d = d; this.k = d.k }
  get core() { return this.d.core }
  get calm() { return this.core.settings.reducedMotion }
  protected key(name: string) { return this.core.settings.highContrast && frameOf(name + '_hc') ? name + '_hc' : name }
  img(x: number, y: number, name: string, s = 1) { const n = this.key(name), f = frameOf(n)!; return this.add.image(x, y, 'a' + f.page, n).setScale(s / ART) }
  frame(i: Img, name: string) { const n = this.key(name); if (i.frame.name !== n) i.setTexture('a' + frameOf(n)!.page, n) }
  setQuality(k: number) { this.k = k; if (this.cameras?.main) this.cameras.main.setZoom(k) }
  /** Atlases that arrive later join here. */
  private addPages() { pages.forEach((im, i) => { if (this.textures.exists('a' + i)) return; const tx = this.textures.addImage('a' + i, im)!; for (const [n, [x, y, w, h]] of framesOnPage(i)) tx.add(n, 0, x, y, w, h) }) }
  /** True once the picture can be drawn. */
  protected ready(name: string) { const p = frameOf(name)!.page; if (!pages[p]) return false; if (!this.textures.exists('a' + p)) this.addPages(); return true }
  create() {
    this.addPages()
    this.cameras.main.setOrigin(0, 0).setZoom(this.k)
    this.fx = new Particles(this, 500)
    this.build(); this.bindInput(); this.show()
    this.core.town.on((e) => { if (this.d.ui.screen === this.id) this.onTown(e) })
  }
  protected texture(n: string) { if (!this.textures.exists(n)) this.textures.addImage(n, back(n)); return n }
  /** A background layer: master art is 1672 px wide and fills the 1280 px stage. */
  protected layer(n: string, y: number, depth: number, old?: Img) {
    const i = old ?? this.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(depth); i.setTexture(this.texture(n)).setPosition(0, y).setScale(W / i.width); return i
  }
  /** Runs each time the player arrives here. */
  show() { this.refresh() }
  protected abstract build(): void
  protected abstract refresh(): void
  protected onTown(_: TownEvent) {}
  protected down(_x: number, _y: number, _touch: boolean) {}
  protected move(_x: number, _y: number, _held: boolean) {}
  protected up(_x: number, _y: number, _cancelled: boolean) {}
  protected hot(_x: number, _y: number) { return false }
  private pid = -1
  /** Losing focus or leaving the page must end a gesture, or the next touch would continue it. */
  cancelInput() { if (this.pid === -1) return; this.pid = -1; this.up(-999, -999, true) }
  private bindInput() {
    const cv = this.game.canvas, here = () => this.d.ui.screen === this.id && !this.d.ui.blocked()
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const }
    cv.addEventListener('pointerdown', (e) => { if (!here() || this.pid !== -1 || e.button > 0) return; this.pid = e.pointerId; try { cv.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ } this.d.ui.tapped(); this.down(...pos(e), e.pointerType === 'touch') })
    cv.addEventListener('pointermove', (e) => {
      if (!here()) return; const p = pos(e)
      if (e.pointerId === this.pid) { if (p[0] < -4 || p[1] < -4 || p[0] > W + 4 || p[1] > H + 4) this.cancelInput(); else this.move(...p, true) }
      else if (this.pid === -1) { this.move(...p, false); if (e.pointerType === 'mouse') cv.style.cursor = this.hot(...p) ? 'pointer' : 'default' }
    })
    const end = (e: PointerEvent) => { if (e.pointerId !== this.pid) return; this.pid = -1; this.up(...pos(e), e.type === 'pointercancel' || !here()) }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('lostpointercapture', (e) => { if (e.pointerId === this.pid) this.cancelInput() })
  }
  protected float(x: number, y: number, text: string, size: number, ic = '') {
    const s = this.add.text(0, 0, text, { fontFamily: 'Fredoka, Huninn', fontSize: size + 'px', fontStyle: '700', color: '#A8485F', stroke: '#FFF9F0', strokeThickness: 7 }).setOrigin(0.5).setResolution(Math.max(this.k, 1.5))
    const c = this.add.container(x, y, ic ? [s, this.img(s.width / 2 + 14, 0, ic, 0.42)] : [s]).setDepth(510)
    this.tweens.add({ targets: c, y: this.calm ? y : y - 56, alpha: { from: 1, to: 0 }, duration: 1200, ease: 'Sine.In', onComplete: () => c.destroy() })
  }
  protected fly(name: string, x: number, y: number, tx: number, ty: number, s = 0.6) {
    if (this.calm) return
    const f = this.img(x, y, name, s).setDepth(505); this.tweens.chain({ targets: f, tweens: [{ y: y - 40, duration: 180, ease: 'Sine.Out' }, { x: tx, y: ty, scale: (s * 0.6) / ART, duration: 420, ease: 'Cubic.In' }], onComplete: () => f.destroy() })
  }
  protected wiggle(i: Img) { if (this.calm || this.tweens.isTweening(i)) return; const x = i.x; this.tweens.add({ targets: i, x: x + 6, duration: 50, yoyo: true, repeat: 3, onComplete: () => i.setX(x) }) }
  /** What drifts through the air: the season that is on screen. */
  protected get air() { return this.core.town.seasonIndex }
  update(time: number, delta: number) {
    if ((this.id === 'town' || this.id === 'shop') && !this.calm && time > this.airAt) { this.airAt = time + (this.id === 'town' ? 300 : 560); seasonAir(this.fx, this.air) }
    this.fx.update(Math.min(0.05, delta / 1000))
  }
}
/** Blossom in spring, fireflies in summer, leaves in autumn, snow in winter. */
export function seasonAir(fx: Particles, season: number) {
  const x = Math.random() * W
  if (season === 0) fx.emit('fx_petal', x, 40, { speed: 14, vx: 24, g: 16, life: 5, s: 0.65, alpha: 0.8 })
  else if (season === 1) fx.emit('fx_glow', x, 200 + Math.random() * 420, { speed: 16, life: 3, s: 0.14, alpha: 0.7 })
  else if (season === 2) fx.emit('fx_leaf', x, 40, { speed: 18, vx: 34, g: 20, life: 5, s: 0.75, alpha: 0.85 })
  else fx.emit('fx_snow', x, 20, { speed: 10, vx: 10, g: 12, life: 7, s: 0.6, alpha: 0.9 })
}
