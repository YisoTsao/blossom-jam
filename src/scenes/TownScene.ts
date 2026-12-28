import Phaser from 'phaser'
import { ART, TOWN_POS } from '../assets'
import { FRIENDS } from '../core/data'
import { LOTS, bedOf, type LotId, type TownEvent } from '../core/town'
import { PlaceScene, backsFor, type Img } from './base'
import { H, MILL, W, door } from './layout'

interface Walker { img: Img; who: string; x: number; y: number; tx: number; ty: number; wait: number; base: number; stay?: boolean }
/** Where people stroll: the upper road, the square, and the lower road. */
const WAYS = [[70, 318], [250, 312], [520, 312], [745, 322], [860, 306], [1010, 318], [1220, 326], [352, 452], [340, 556], [656, 560], [700, 548], [950, 556], [1170, 556]]
/** One flower bed for each neighbour who wrote, on grass that nothing else needs. */
const BEDS: [string, number, number][] = [['poppy', 60, 352], ['duck', 306, 520], ['fox', 790, 340], ['mochi', 1000, 352], ['lamb', 905, 570]]
const LAMPS = [[262, 296], [560, 288], [776, 300], [1092, 296], [966, 424], [36, 430]]
/** Middle and tip of each roof: an upgraded house wears its star here. */
const TIPS: Partial<Record<LotId, [number, number]>> = { mill: [156, 76], post: [396, 112], bakery: [676, 124], cafe: [955, 116], kitchen: [840, 356], greenhouse: [1117, 322] }
/** Lit windows, for the evening. */
const PANES: [string, number, number, number][] = [['mill', 164, 214, 0.5], ['post', 361, 228, 0.55], ['post', 440, 228, 0.55], ['bakery', 652, 236, 0.9], ['cafe', 917, 222, 0.55], ['cafe', 1008, 222, 0.55], ['kitchen', 886, 448, 0.6], ['kitchen', 812, 452, 0.9], ['greenhouse', 1117, 440, 1.6], ['shop', 190, 440, 1.3], ['fountain', 530, 420, 1.7]]
/** The garland from roof to roof, and how far along each stretch a best friend's lantern hangs. */
const ROPE = [[234, 140, 384, 132], [408, 132, 604, 142], [742, 132, 902, 126], [1034, 128, 1124, 168]], HANG = [[0, 0.5], [1, 0.32], [1, 0.72], [2, 0.5], [3, 0.5]]
/** Everyone's place at the feast, around the front of the fountain. */
const FEAST: Record<string, [number, number]> = { poppy: [376, 517], duck: [446, 562], girl: [530, 586], fox: [628, 560], mochi: [700, 520], lamb: [318, 456] }
const TALL: Record<string, number> = { girl: 139 }
export class TownScene extends PlaceScene {
  private sky!: Img; private ground!: Img; private clouds: Img[] = []
  private houses: Record<string, Img> = {}; private snow: Record<string, Img> = {}; private blades!: Img
  private bridge!: Img; private lamps: Img[] = []; private caps: Img[] = []; private flags: Img[] = []; private extras: Img[] = []
  private walkers: Walker[] = []; private night!: Phaser.GameObjects.Rectangle; private glows: Img[] = []; private cam = { z: 1, x: W / 2, y: H / 2 }
  private rope!: Phaser.GameObjects.Graphics; private spray = 0; private partying = false
  constructor() { super('town') }
  protected build() {
    this.clouds = [this.img(260, 92, 'cloud_0'), this.img(860, 76, 'cloud_1')].map((c) => c.setDepth(1).setAlpha(0.9))
    for (const id of Object.keys(TOWN_POS)) { if (id === 'bridge' || id === 'lamp') continue; const [x, y, , h] = TOWN_POS[id]; this.houses[id] = this.img(x, y, 'b_' + id).setOrigin(0).setDepth(y + h); this.snow[id] = this.img(x, y, `b_${id}_snow`).setOrigin(0).setDepth(y + h + 0.2) }
    this.blades = this.img(MILL[0], MILL[1], 'blades').setDepth(this.houses.mill.depth + 0.4)
    this.bridge = this.img(TOWN_POS.bridge[0], TOWN_POS.bridge[1], 'bridge').setOrigin(0).setDepth(690)
    this.lamps = LAMPS.map(([x, y]) => this.img(x, y, 'lamp', 0.9).setOrigin(0.5, 1).setDepth(y))
    // Snow is a picture of its own that lies on top, never instead of the thing it covers.
    this.caps = [this.img(0, H, 'fore_l_snow').setOrigin(0, 1).setDepth(800), this.img(W, H, 'fore_r_snow').setOrigin(1, 1).setDepth(800), this.img(this.bridge.x, this.bridge.y, 'bridge_snow').setOrigin(0).setDepth(690.1), ...LAMPS.map(([x, y]) => this.img(x, y, 'lamp_snow', 0.9).setOrigin(0.5, 1).setDepth(y + 0.1))]
    this.flags = [1, 2].map((k) => { const [x, y, x2, y2] = ROPE[k]; return this.img((x + x2) / 2, (y + y2) / 2 + 16, 'bunting').setScale((x2 - x) / 624, 0.42).setDepth(280) })
    this.rope = this.add.graphics().setDepth(279)
    this.night = this.add.rectangle(0, 0, W, H, 0x7a78bd, 1).setOrigin(0).setDepth(900).setBlendMode(Phaser.BlendModes.MULTIPLY).setAlpha(0)
    this.glows = [...LAMPS.map(([x, y]) => ['lamp', x - 6, y - 82, 1.1] as const), ...PANES].map(([n, x, y, s]) => this.img(x, y, 'fx_glow', s).setName(n).setTint(0xffcf80).setDepth(905).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0))
  }
  /** What the map shows: during the feast still the season that is ending. */
  private season = 0
  protected refresh() {
    if (!this.partying) this.season = this.core.s.town.season
    const [sky, ground] = backsFor('town', this.season), T = this.core.s.town, winter = this.season % 4 === 3, stage = this.core.town.stage
    this.sky = this.layer(sky, 0, 0, this.sky); this.ground = this.layer(ground, 0, 3, this.ground)
    for (const [id, i] of Object.entries(this.houses)) { const lot = LOTS.find((l) => l === id); this.frame(i, `b_${id}${lot && !T.lots[lot] ? '_ruin' : ''}`); this.snow[id].setVisible(winter) }
    this.lamps.forEach((l, i) => l.setVisible(i < [0, 1, 3, 6][stage - 1])); this.caps.forEach((c, i) => c.setVisible(winter && (i < 3 || this.lamps[i - 3].visible))); for (const f of this.flags) f.setVisible(stage === 4 || this.partying)
    this.blades.setAlpha(T.lots.mill ? 1 : 0.7)
    // What each answered letter left behind.
    for (const e of this.extras) e.destroy(); this.extras = []
    const add = (who: string, x: number, y: number, n: string, s: number, depth: number) => { if (T.letters[who]) this.extras.push(this.img(x, y, n, s).setDepth(depth)) }
    add('poppy', 486, 262, 'postcard', 0.8, 299); add('fox', 652, 263, 'flag_baby', 0.72, 306); add('mochi', 1052, 262, 'jamsign', 0.8, 296)
    // A better house wears a star: small once, large at its best.
    for (const [id, [x, y]] of Object.entries(TIPS)) { const n = T.lots[id as LotId]; if (n > 1) this.extras.push(this.img(x, y, 'lot_star', n > 2 ? 0.95 : 0.66).setDepth(this.houses[id].depth + 0.5)) }
    // Once the café is open, its cat reads on the bench beside the square.
    const reading = T.lots.cafe > 0 && !this.partying; if (reading) this.extras.push(this.img(304, 376, 'mochi_read').setOrigin(0.5, 1).setDepth(376))
    // What was sent now grows beside the road, so two towns that answered differently never look the same.
    for (const [who, x, y] of BEDS) { const l = T.letters[who]; if (l) for (let i = 0; i < 3; i++) { const p = this.img(x + i * 25, y + (i % 2) * 7, `crop_${bedOf(l.gift)}_ripe`, 1).setOrigin(0.5, 1); p.setScale(46 / p.frame.height).setDepth(y + (i % 2) * 7); this.extras.push(p) } }
    // Each best friend hangs a lantern along the upper street.
    const hung = FRIENDS.map((f) => this.core.friendshipStep(f.id) >= 3), at = (k: number, t: number) => { const [x, y, x2, y2] = ROPE[k]; return [x + (x2 - x) * t, y + (y2 - y) * t + 64 * t * (1 - t)] as const }
    this.rope.clear().lineStyle(2.6, 0x715b52); for (const k of new Set(HANG.filter((_, i) => hung[i]).map(([k]) => k))) { this.rope.beginPath().moveTo(...at(k, 0)); for (let t = 0.05; t < 1.01; t += 0.05) this.rope.lineTo(...at(k, t)); this.rope.strokePath() }
    HANG.forEach(([k, t], i) => { if (hung[i]) { const [x, y] = at(k, t); this.extras.push(this.img(x, y - 3, 'lantern', 0.62).setOrigin(0.5, 0).setDepth(282)); if (this.partying || this.core.s.phase === 'CLOSING') this.extras.push(this.img(x, y + 20, 'fx_glow', 0.8).setTint(0xffc06a).setDepth(905).setBlendMode(Phaser.BlendModes.ADD).setAlpha(this.partying ? 0.6 : 0.3)) } })
    const evening = this.core.s.phase === 'CLOSING'
    this.dusk(this.partying ? 0.85 : evening ? 0.34 : 0, this.partying ? 0x7a78bd : 0xffb98f)
    for (const w of this.walkers) w.img.destroy(); this.walkers = []
    const who = FRIENDS.map((f) => f.id).slice(0, this.partying ? 5 : [1, 2, 4, 5][stage - 1])
    if (T.letters.duck && !who.includes('duck')) who.push('duck'); if (evening && T.letters.lamb && !who.includes('lamb')) who.push('lamb')
    if (reading && who.includes('mochi')) who.splice(who.indexOf('mochi'), 1)
    who.unshift('girl')
    who.forEach((id, i) => {
      const ring = this.partying ? FEAST[id] : null, [x, y] = ring ?? (id === 'girl' ? [430, 566] : id === 'duck' && T.letters.duck ? [352, 478] : id === 'lamb' && evening && T.letters.lamb ? [884, 326] : WAYS[(i * 3) % WAYS.length])
      this.walkers.push({ who: id, img: this.img(x, y, `cust_${id === 'girl' ? 'duck' : id}_idle`).setOrigin(0.5, 1), x, y, tx: x, ty: y, wait: 0.5 + i * 0.7, base: i * 1.3, stay: !!ring || (id === 'duck' && !!T.letters.duck) || (id === 'lamb' && evening && !!T.letters.lamb) })
    })
    for (const w of this.walkers) this.pose(w, 'idle')
    this.move2()
  }
  private dusk(a: number, col: number) { this.night.setFillStyle(col, 1).setAlpha(a); for (const g of this.glows) g.setAlpha(this.lit(g) ? (a > 0.5 ? 0.62 : a ? 0.3 : 0) : 0) }
  /** Only what is standing gives light. */
  private lit(g: Img) { const n = g.name; return n === 'lamp' ? this.lamps[this.glows.indexOf(g)].visible : n === 'shop' || this.core.s.town.lots[n as LotId] > 0 }
  protected get air() { return this.season % 4 }
  /** The evening of the feast. It belongs to the season that just ended, so it is drawn before the map changes. */
  party(on: boolean) { this.partying = on; this.season = this.core.s.town.season - (on ? 1 : 0); this.refresh(); if (on) { this.frameOn(540, 400, 1.22, 900); for (const w of this.walkers) this.cheer(w, 9000) } else this.frameOn(W / 2, H / 2, 1, 1) }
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
  /** People further up the hill are a little smaller, the way the master painting draws them. */
  private pose(w: Walker, p: string) { this.frame(w.img, w.who === 'girl' ? (p === 'happy' ? 'girl_cheer' : 'girl_walk') : `cust_${w.who}_${p}`); const far = 0.6 + 0.2 * Phaser.Math.Clamp((w.y - 320) / 240, 0, 1); w.img.setOrigin(0.5, 1).setScale(w.who === 'girl' ? (TALL.girl * far) / 0.8 / w.img.frame.height * (p === 'happy' ? 1.06 : 1) : far / ART) }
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
    if (T.lots.fountain && time > this.spray) { this.spray = time + 220; this.fx.emit('fx_snow', Math.random() < 0.5 ? 481 : 581, 436, { speed: 26, up: 34, g: 150, life: 0.6, s: 0.3, spread: 12, spin: 0, alpha: 0.9 }) }
    if (this.partying) { this.glows.forEach((g, i) => this.lit(g) && g.setAlpha(0.55 + 0.2 * Math.sin(time / 300 + i))); if (Math.random() < dt * 4) this.fx.emit(Math.random() < 0.5 ? 'fx_star' : 'fx_petal', Math.random() * W, 90 + Math.random() * 300, { n: 5, speed: 80, life: 1.2, s: 0.9 }) }
  }
}
