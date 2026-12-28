import Phaser from 'phaser'
import { TOWN_POS } from '../assets'
import { FRIENDS } from '../core/data'
import { LOTS, bedOf, type LotId, type TownEvent } from '../core/town'
import { PlaceScene, backsFor, type Img } from './base'
import { H, W, door } from './layout'

interface Walker { img: Img; who: string; x: number; y: number; tx: number; ty: number; wait: number; base: number; stay?: boolean }
/** Where the neighbours stroll: the upper road, the square, and the lower road. */
const WAYS = [[70, 322], [270, 318], [520, 316], [760, 318], [1010, 322], [1220, 316], [400, 470], [420, 560], [690, 556], [930, 562], [1200, 560]]
/** One flower bed for each neighbour who wrote. */
const BEDS: [string, number, number][] = [['poppy', 452, 372], ['duck', 470, 470], ['fox', 700, 372], ['mochi', 1010, 376], ['lamb', 860, 372]]
const LAMPS = [[262, 300], [560, 292], [800, 296], [1096, 300], [380, 556], [956, 552]]
export class TownScene extends PlaceScene {
  private sky!: Img; private far!: Img; private ground!: Img; private clouds: Img[] = []
  private houses: Record<string, Img> = {}; private snow: Record<string, Img> = {}; private blades!: Img
  private bridge!: Img; private left!: Img; private right!: Img; private lamps: Img[] = []; private flags: Img[] = []; private extras: Img[] = []
  private walkers: Walker[] = []; private night!: Phaser.GameObjects.Rectangle; private glows: Img[] = []; private cam = { z: 1, x: W / 2, y: H / 2 }
  private spray = 0; private partying = false
  constructor() { super('town') }
  protected build() {
    this.clouds = [this.img(260, 92, 'cloud_0'), this.img(860, 76, 'cloud_1')].map((c) => c.setDepth(1).setAlpha(0.9))
    for (const id of Object.keys(TOWN_POS)) { if (id === 'bridge' || id === 'lamp') continue; const [x, y, , h] = TOWN_POS[id]; this.houses[id] = this.img(x, y, 'b_' + id).setOrigin(0).setDepth(y + h); this.snow[id] = this.img(x, y, `b_${id}_snow`).setOrigin(0).setDepth(y + h + 0.2) }
    const [mx, my] = TOWN_POS.mill; this.blades = this.img(mx + 111, my + 68, 'blades', 0.8).setDepth(this.houses.mill.depth + 0.4)
    this.bridge = this.img(TOWN_POS.bridge[0], TOWN_POS.bridge[1], 'bridge').setOrigin(0).setDepth(690)
    this.left = this.img(0, H, 'fore_l').setOrigin(0, 1).setDepth(800); this.right = this.img(W, H, 'fore_r').setOrigin(1, 1).setDepth(800)
    this.lamps = LAMPS.map(([x, y]) => this.img(x, y, 'lamp', 0.8).setOrigin(0.5, 1).setDepth(y))
    this.flags = [[520, 128, -2], [812, 120, 3]].map(([x, y, a]) => this.img(x, y, 'bunting', 0.62).setAngle(a).setDepth(280))
    this.night = this.add.rectangle(0, 0, W, H, 0x7a78bd, 1).setOrigin(0).setDepth(900).setBlendMode(Phaser.BlendModes.MULTIPLY).setAlpha(0)
    this.glows = [...LAMPS.map(([x, y]) => [x, y - 78, 1.2]), [394, 236, 1], [686, 246, 1], [935, 250, 1], [640, 330, 1.6], [838, 470, 1], [1114, 470, 1.2], [208, 450, 1.2]].map(([x, y, s]) => this.img(x, y, 'fx_glow', s).setTint(0xffcf80).setDepth(905).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0))
  }
  /** What the map shows: during the feast still the season that is ending. */
  private season = 0
  protected refresh() {
    if (!this.partying) this.season = this.core.s.town.season
    const [sky, far, ground] = backsFor('town', this.season), T = this.core.s.town, winter = this.season % 4 === 3, stage = this.core.town.stage
    this.sky = this.layer(sky, 0, 0, this.sky); this.far = this.layer(far, 0, 2, this.far); this.ground = this.layer(ground, 250 * (W / 1672), 3, this.ground)
    for (const [id, i] of Object.entries(this.houses)) { const lot = LOTS.find((l) => l === id); this.frame(i, `b_${id}${lot && !T.lots[lot] ? '_ruin' : ''}`); this.snow[id].setVisible(winter) }
    for (const [i, n] of [[this.bridge, 'bridge'], [this.left, 'fore_l'], [this.right, 'fore_r']] as const) this.frame(i, n + (winter ? '_snow' : ''))
    this.lamps.forEach((l, i) => { this.frame(l, winter ? 'lamp_snow' : 'lamp'); l.setVisible(i < [0, 1, 3, 6][stage - 1]) }); for (const f of this.flags) f.setVisible(stage === 4 || this.partying)
    this.blades.setAlpha(T.lots.mill ? 1 : 0.7)
    // What each answered letter left behind.
    for (const e of this.extras) e.destroy(); this.extras = []
    const add = (who: string, x: number, y: number, n: string, s: number, depth: number) => { if (T.letters[who]) this.extras.push(this.img(x, y, n, s).setDepth(depth)) }
    add('poppy', 486, 262, 'postcard', 0.8, 299); add('fox', 640, 206, 'flag_baby', 0.66, 306); add('mochi', 1052, 262, 'jamsign', 0.8, 296)
    // What was sent now grows beside the road, so two towns that answered differently never look the same.
    for (const [who, x, y] of BEDS) { const l = T.letters[who]; if (l) for (let i = 0; i < 3; i++) { const p = this.img(x + i * 25, y + (i % 2) * 7, `crop_${bedOf(l.gift)}_ripe`, 1).setOrigin(0.5, 1); p.setScale(46 / p.frame.height).setDepth(y + (i % 2) * 7); this.extras.push(p) } }
    // Each best friend hangs a lantern along the upper street.
    FRIENDS.forEach((f, i) => { if (this.core.friendshipStep(f.id) < 3) return; const x = 300 + i * 172, y = [118, 112, 116, 110, 118][i], p = this.img(x, y, 'lantern', 0.6).setOrigin(0.5, 0).setDepth(282); this.extras.push(p) })
    const evening = this.core.s.phase === 'CLOSING'
    this.dusk(this.partying ? 0.85 : evening ? 0.34 : 0, this.partying ? 0x7a78bd : 0xffb98f)
    for (const w of this.walkers) w.img.destroy(); this.walkers = []
    const who = FRIENDS.map((f) => f.id).slice(0, this.partying ? 5 : [1, 2, 4, 5][stage - 1])
    if (T.letters.duck && !who.includes('duck')) who.push('duck'); if (evening && T.letters.lamb && !who.includes('lamb')) who.push('lamb')
    who.forEach((id, i) => {
      const ring = this.partying ? [[430, 486], [500, 512], [596, 526], [690, 512], [760, 486]][i] : null, [x, y] = ring ?? (id === 'duck' && T.letters.duck ? [428, 452] : id === 'lamb' && evening && T.letters.lamb ? [890, 330] : WAYS[(i * 3 + 1) % WAYS.length])
      this.walkers.push({ who: id, img: this.img(x, y, `cust_${id}_idle`, 0.52).setOrigin(0.5, 1), x, y, tx: x, ty: y, wait: 0.5 + i * 0.7, base: i * 1.3, stay: !!ring || (id === 'duck' && !!T.letters.duck) || (id === 'lamb' && evening && !!T.letters.lamb) })
    })
    this.move2()
  }
  private dusk(a: number, col: number) { this.night.setFillStyle(col, 1).setAlpha(a); for (const g of this.glows) g.setAlpha(a > 0.5 ? 0.62 : a ? 0.3 : 0) }
  /** The evening of the feast. It belongs to the season that just ended, so it is drawn before the map changes. */
  party(on: boolean) { this.partying = on; this.season = this.core.s.town.season - (on ? 1 : 0); this.refresh(); if (on) { this.frameOn(596, 400, 1.25, 900); for (const w of this.walkers) this.cheer(w, 9000) } else this.frameOn(W / 2, H / 2, 1, 1) }
  /** 900 ms: look at the house, swap its picture, look back. Rules and saving happened before this began. */
  repaired(l: LotId) {
    const i = this.houses[l], [x, y, w, h] = TOWN_POS[l], old = this.img(x, y, `b_${l}_ruin`).setOrigin(0).setDepth(i.depth + 0.3), grew = this.core.s.town.lots[l] === 1; if (!grew) old.destroy()
    this.refresh(); const quick = this.calm, stage = document.getElementById('stage')!
    if (grew && !quick) { stage.classList.add('zooming'); this.frameOn(x + w / 2, y + h / 2, 1.35, 300); this.time.delayedCall(1500, () => { this.frameOn(W / 2, H / 2, 1, 450); stage.classList.remove('zooming') }) }
    if (grew) this.tweens.add({ targets: old, alpha: 0, delay: quick ? 0 : 250, duration: quick ? 1 : 650, onComplete: () => old.destroy() })
    if (quick) return
    this.time.delayedCall(250, () => { this.fx.emit('fx_star', x + w / 2, y + h / 2, { n: 18, speed: 190, spread: 150, life: 1, s: 1 }); this.fx.emit('fx_petal', x + w / 2, y + h / 3, { n: 20, speed: 180, up: 80, g: 220, life: 1.6 }) })
    for (const k of this.walkers) this.cheer(k, 1500)
  }
  private frameOn(x: number, y: number, z: number, ms: number) { if (this.calm) { z = 1; ms = 1 } this.tweens.add({ targets: this.cam, x, y, z, duration: ms, ease: 'Sine.InOut', onUpdate: () => this.aim(), onComplete: () => this.aim() }) }
  private aim() { const { z, x, y } = this.cam, w = W / z, h = H / z; this.cameras.main.setZoom(this.k * z).setScroll(Phaser.Math.Clamp(x - w / 2, 0, W - w), Phaser.Math.Clamp(y - h / 2, 0, H - h)) }
  setQuality(k: number) { super.setQuality(k); if (this.cameras?.main) this.aim() }
  show() { this.partying = false; this.season = this.core.s.town.season; this.cam = { z: 1, x: W / 2, y: H / 2 }; document.getElementById('stage')!.classList.remove('zooming'); this.aim(); super.show() }
  protected onTown(e: TownEvent) {
    if (e.type === 'petals') { const [x, y] = door('board'); for (let i = 0; i < Math.min(6, e.amount); i++) this.time.delayedCall(i * 80, () => this.fly('ui_petal', x, y - 60, 170, 34)) }
  }
  private cheer(w: Walker, ms: number) { w.wait = Math.max(w.wait, ms / 1000); this.pose(w, 'happy'); this.time.delayedCall(ms, () => { if (w.img.active) this.pose(w, 'idle') }) }
  private pose(w: Walker, p: string) { this.frame(w.img, `cust_${w.who}_${p}`); w.img.setOrigin(0.5, 1) }
  private move2(dt = 0, time = 0) {
    for (const w of this.walkers) {
      const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy), go = w.wait <= 0 && d > 3 && !this.calm
      if (w.wait > 0) w.wait -= dt
      else if (go) { w.x += (dx / d) * 40 * dt; w.y += (dy / d) * 40 * dt; this.pose(w, 'walk'); w.img.setFlipX(dx < 0) }
      else if (!w.stay) { this.pose(w, 'idle'); w.img.setFlipX(false); w.wait = 1.5 + Math.random() * 3; const near = WAYS.filter(([x, y]) => Math.abs(y - w.y) < 110 || Math.abs(x - w.x) < 40), n = near[Math.floor(Math.random() * near.length)] ?? WAYS[0]; w.tx = n[0] + (Math.random() - 0.5) * 40; w.ty = n[1] + (Math.random() - 0.5) * 10 }
      const hop = this.calm ? 0 : Math.abs(Math.sin(time / 170 + w.base)) * (go ? 5 : this.partying ? 8 : 0)
      w.img.setPosition(w.x, w.y - hop).setDepth(w.y)
      if (w.who === 'duck' && w.stay && !this.calm && !this.partying && Math.random() < dt * 0.6) { this.pose(w, 'happy'); this.fx.emit('note', w.x + 24, w.y - 66, { speed: 8, up: 26, life: 1.6, s: 0.5, spin: 0.4 }) }
    }
  }
  update(time: number, delta: number) {
    super.update(time, delta); const dt = Math.min(0.05, delta / 1000), T = this.core.s.town; this.move2(dt, time)
    if (this.calm) return
    if (T.lots.mill) this.blades.rotation += dt * 0.55
    this.clouds.forEach((c, i) => { c.x += dt * (5 + i * 3); if (c.x > W + 150) c.x = -150 })
    if (T.lots.fountain && time > this.spray) { this.spray = time + 220; this.fx.emit('ui_dew', 596 + (Math.random() - 0.5) * 60, 330, { speed: 22, up: 40, g: 190, life: 0.8, s: 0.16, spin: 0, alpha: 0.7 }) }
    if (this.partying) { this.glows.forEach((g, i) => g.setAlpha(0.55 + 0.2 * Math.sin(time / 300 + i))); if (Math.random() < dt * 4) this.fx.emit(Math.random() < 0.5 ? 'fx_star' : 'fx_petal', Math.random() * W, 90 + Math.random() * 300, { n: 5, speed: 80, life: 1.2, s: 0.9 }) }
  }
}
