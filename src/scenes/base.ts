import Phaser from 'phaser'
import { ART, back, frameOf } from '../assets'
import type { Sound } from '../audio'
import type { Game } from '../core/game'
import { SEASONS, type TownEvent } from '../core/town'
import { Particles } from './particles'
import { H, W } from './layout'

export type Screen = 'shop' | 'town' | 'drop' | 'blocks'
export const shopBack = (season: number) => (season % 4 ? 'bg_shop_' + SEASONS[season % 4] : 'bg_main')
export const townBack = (season: number) => 'bg_town_' + SEASONS[season % 4]
export type Img = Phaser.GameObjects.Image
export interface PlaceDeps { core: Game; sound: Sound; ui: { screen: Screen; blocked(): boolean; tapped(): void; placeHud(): void } }
/** Shared by every screen outside the stall: sprites from the atlas, one background, particles and one pointer. */
export abstract class PlaceScene extends Phaser.Scene {
  protected d!: PlaceDeps
  private k = 1; private backdrop!: Img; private airAt = 0
  fx!: Particles
  constructor(readonly id: Screen, private bgName: (season: number) => string) { super(id) }
  init(d: PlaceDeps & { k: number }) { this.d = d; this.k = d.k }
  get core() { return this.d.core }
  get calm() { return this.core.s.settings.reducedMotion }
  get background() { return this.bgName(this.core.s.town.season) }
  img(x: number, y: number, name: string, s = 1) { const f = frameOf(name)!; return this.add.image(x, y, 'a' + f.page, name).setScale(s / ART) }
  protected frame(i: Img, name: string) { i.setTexture('a' + frameOf(name)!.page, name) }
  setQuality(k: number) { this.k = k; if (this.cameras?.main) this.cameras.main.setZoom(k) }
  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(this.k)
    this.backdrop = this.add.image(0, 0, this.backTexture()).setOrigin(0).setDisplaySize(W, H).setDepth(0)
    this.fx = new Particles(this, 500)
    this.build(); this.bindInput(); this.show()
    this.core.town.on((e) => { if (this.d.ui.screen === this.id) this.onTown(e) })
  }
  private backTexture() { const n = this.background; if (!this.textures.exists(n)) this.textures.addImage(n, back(n)); return n }
  /** Runs each time the player arrives here. */
  show() { this.backdrop.setTexture(this.backTexture()).setDisplaySize(W, H); this.refresh() }
  protected abstract build(): void
  protected abstract refresh(): void
  protected onTown(_: TownEvent) {}
  protected down(_x: number, _y: number, _touch: boolean) {}
  protected move(_x: number, _y: number, _touch: boolean) {}
  protected up(_x: number, _y: number, _cancelled: boolean) {}
  private bindInput() {
    const cv = this.game.canvas; let id = -1
    const here = () => this.d.ui.screen === this.id && !this.d.ui.blocked()
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const }
    cv.addEventListener('pointerdown', (e) => { if (!here() || id !== -1 || e.button > 0) return; id = e.pointerId; try { cv.setPointerCapture(id) } catch { /* synthetic pointer */ } this.d.ui.tapped(); this.down(...pos(e), e.pointerType === 'touch') })
    cv.addEventListener('pointermove', (e) => { if (here() && (e.pointerId === id || id === -1)) this.move(...pos(e), e.pointerType === 'touch') })
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.up(...pos(e), e.type === 'pointercancel' || !here()) }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end)
  }
  protected float(x: number, y: number, text: string, size: number, ic = '') {
    const s = this.add.text(0, 0, text, { fontFamily: 'Fredoka, Huninn', fontSize: size + 'px', fontStyle: '700', color: '#A8485F', stroke: '#FFF9F0', strokeThickness: 8 }).setOrigin(0.5).setResolution(Math.max(this.k, 1.5))
    const c = this.add.container(x, y, ic ? [s, this.img(s.width / 2 + 18, 0, ic, 0.5)] : [s]).setDepth(510)
    this.tweens.add({ targets: c, y: y - 60, alpha: { from: 1, to: 0 }, duration: 1200, ease: 'Sine.In', onComplete: () => c.destroy() })
  }
  protected fly(name: string, x: number, y: number, tx: number, ty: number, s = 0.6) { const f = this.img(x, y, name, s).setDepth(505); this.tweens.chain({ targets: f, tweens: [{ y: y - 40, duration: 200, ease: 'Sine.Out' }, { x: tx, y: ty, scale: (s * 0.6) / ART, duration: 480, ease: 'Cubic.In' }], onComplete: () => f.destroy() }) }
  update(time: number, delta: number) {
    if (this.id === 'town' && !this.calm && time > this.airAt) { this.airAt = time + 260; seasonAir(this.fx, this.core.town.seasonIndex) }
    this.fx.update(Math.min(0.05, delta / 1000))
  }
}
/** Petals in spring, light in summer, leaves in autumn, snow in winter. */
export function seasonAir(fx: Particles, season: number) {
  const x = Math.random() * W * 1.1
  if (season === 1) fx.emit('fx_glow', Math.random() * W, 200 + Math.random() * 500, { speed: 12, up: 14, life: 3, s: 0.13, alpha: 0.7 })
  else fx.emit(['fx_petal', '', 'fx_leaf', 'fx_snow'][season], x, -10, { speed: 14, vx: season === 3 ? -10 : -26, g: season === 3 ? 12 : 20, up: -40, life: 6, s: season === 3 ? 0.5 : 0.8, spin: season === 3 ? 0 : 3 })
}
