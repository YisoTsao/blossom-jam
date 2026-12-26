import Phaser from 'phaser'
import { ART, back, frameOf, framesOnPage, pages } from '../assets'
import type { Sound } from '../audio'
import { BAL, decorItem } from '../core/data'
import type { Game } from '../core/game'
import type { GameEvent, Order, StationId } from '../core/types'
import { locale, t } from '../i18n'
import { seasonAir, shopBack } from './base'
import { Particles } from './particles'
import { BUBBLE_Y, COUNTER_Y, H, W, custX, customerAt, jobPos, plotAt, plotX, plotY, seedX, SEED_Y, slotAt, slotX, slotY, stationX } from './layout'

type Img = Phaser.GameObjects.Image
export interface SceneDeps { core: Game; sound: Sound; now: () => number; ui: SceneUI }
/** What the scene needs from the DOM layer. */
export interface SceneUI {
  seed(): string
  paused(): boolean
  screen: string
  pickFor(slot: number): void
  sellButton(shelf: number | null): void
  hintFor(o: Order): void
  showLock(l: { plot: number } | 'shelf' | null): void
  toast(msg: string): void
  combo(n: number, x: number, y: number): void
  tapped(): void
  swipeEnded(): void
}
const D = { bg: 0, plot: 10, crop: 20, prop: 60, back: 70, lights: 72, cust: 80, cloth: 90, shelf: 95, bubble: 100, awning: 110, sign: 112, tint: 120, glow: 125, drag: 140, fx: 150 }
const INK = '#5A433C', GIRL = 1.27
type Mood3 = 'morning' | 'service' | 'closing' | 'night'

class CustomerView {
  c: Phaser.GameObjects.Container; body: Img; bubble: Phaser.GameObjects.Container; base: number; leaving = false
  private hearts: Img[] = []; private percent!: Phaser.GameObjects.Text
  constructor(private sc: ShopScene, public slot: number, public order: Order) {
    const x = custX(slot); this.base = Math.random() * 6
    this.body = sc.img(0, 0, `cust_${order.customer}_idle`, 0.84).setOrigin(0.5, 1)
    this.c = sc.add.container(x, COUNTER_Y + 150, [this.body]).setDepth(D.cust)
    this.bubble = this.makeBubble(x).setScale(0).setDepth(D.bubble); this.clip()
    sc.tweens.add({ targets: this.c, y: COUNTER_Y, duration: sc.calm ? 200 : 700, ease: 'Back.Out' })
    sc.tweens.add({ targets: this.bubble, scale: 1, delay: sc.calm ? 150 : 560, duration: 320, ease: 'Back.Out' })
  }
  private makeBubble(x: number) {
    const sc = this.sc, o = this.order, w = 196, h = 104, g = sc.add.graphics()
    const box = (grow: number, col: number) => { g.fillStyle(col); g.fillRoundedRect(-w / 2 - grow, -h / 2 - grow, w + grow * 2, h + grow * 2, 22 + grow); g.fillTriangle(-14 - grow, h / 2 - 2, 14 + grow, h / 2 - 2, 0, h / 2 + 15 + grow * 1.6) }
    g.fillStyle(0x8a5a5e, 0.2); g.fillRoundedRect(-w / 2 + 4, -h / 2 + 7, w, h, 22)
    box(4.6, 0xfff9f0); box(2.6, 0x6d544c); box(0, o.wish ? 0xfff3cf : 0xfff9f0)
    const list: Phaser.GameObjects.GameObject[] = [g]
    if (o.kind === 'item') {
      list.push(sc.img(-56, 0, `prod_${o.recipe}_${o.tier}`, 0.66))
      list.push(sc.label(36, 0, t('prod.' + o.recipe), 116, 22, 3))
      if (o.tier === 2) list.push(sc.img(-88, -40, 'ui_star', 0.62))
    } else if (o.kind === 'big') {
      list.push(sc.label(0, -36, t('order.big'), 180, 20, 1))
      o.items!.forEach((r, i) => {
        const px = i ? 46 : -46; list.push(sc.img(px, 12, `prod_${r}_1`, 0.6).setAlpha(o.got![i] ? 0.35 : 1))
        if (o.got![i]) list.push(sc.img(px + 20, 26, 'ui_check', 0.5))
      })
      list.push(sc.label(0, 12, '+', 30, 26, 1))
    } else {
      list.push(sc.label(0, 0, t(`line.${o.mood}.${o.line ?? 0}`), 180, 22, 4))
      list.push(sc.img(84, -46, o.wish ? 'ui_star' : 'ui_heart', o.wish ? 0.7 : 0.58))
    }
    // Patience: two hearts that slowly empty, and the tip they are worth right now.
    const pill = sc.add.graphics(); pill.fillStyle(0x6d544c).fillRoundedRect(-62, 45, 124, 32, 16).fillStyle(0xfff9f0).fillRoundedRect(-59.5, 47.5, 119, 27, 13.5); list.push(pill)
    this.hearts = [0, 1].map((i) => { const px = -42 + i * 25, back = sc.img(px, 61, 'ui_heart', 0.38).setAlpha(0.22), front = sc.img(px, 61, 'ui_heart', 0.38); list.push(back, front); return front })
    this.percent = sc.label(27, 61, '', 70, 19, 1); list.push(this.percent)
    return sc.add.container(x, BUBBLE_Y, list)
  }
  /** Redraws the bubble after one half of a big order is filled. */
  refresh() { const s = this.bubble.scale; this.bubble.destroy(); this.bubble = this.makeBubble(custX(this.slot)).setScale(s || 1).setDepth(D.bubble) }
  showPatience(hearts: number, bonus: number) {
    this.hearts.forEach((h, i) => { const k = Math.min(1, Math.max(0, hearts - i)); h.setVisible(k > 0).setCrop(0, 0, h.frame.width * k, h.frame.height) })
    const s = `+${Math.round(bonus * 100)}%`; if (this.percent.text !== s) this.percent.setText(s)
  }
  /** Guests stand behind the counter, so anything below its edge is cut off while they come and go. */
  clip() {
    const b = this.body, top = this.c ? this.c.y - b.displayHeight : COUNTER_Y, full = b.frame.height, seen = (COUNTER_Y + 8 - top) / b.scaleY
    if (seen >= full) b.setCrop(); else b.setCrop(0, 0, b.frame.width, Math.max(0, seen))
  }
  react(pose: 'happy' | 'thanks') {
    this.leaving = true; const sc = this.sc
    this.body.setTexture('a' + frameOf(`cust_${this.order.customer}_${pose}`)!.page, `cust_${this.order.customer}_${pose}`).setOrigin(0.5, 1)
    sc.tweens.add({ targets: this.bubble, scale: 0, duration: 180, ease: 'Back.In' })
    if (!sc.calm) sc.tweens.add({ targets: this.c, y: COUNTER_Y - (pose === 'happy' ? 20 : 7), duration: 170, yoyo: true, repeat: pose === 'happy' ? 1 : 0, ease: 'Sine.Out' })
    sc.tweens.add({ targets: this.c, y: COUNTER_Y + 190, delay: 1050, duration: 420, ease: 'Back.In', onComplete: () => this.destroy() })
  }
  shake() { this.sc.tweens.add({ targets: this.bubble, x: this.bubble.x + 9, duration: 55, yoyo: true, repeat: 3, onComplete: () => this.bubble.active && this.bubble.setX(custX(this.slot)) }) }
  destroy() { this.c.destroy(); this.bubble.destroy() }
}

export class ShopScene extends Phaser.Scene {
  private d!: SceneDeps
  private k = 1
  fx!: Particles
  private plots: { soil: Img; crop: Img; star: Img; ring: Img; tag: Phaser.GameObjects.Container; tagIcon: Img; stage: string; crop_: string | null }[] = []
  private cust: (CustomerView | null)[] = [null, null, null]
  private shelf: (Img | null)[] = Array(8).fill(null)
  private shelfKey: string[] = Array(8).fill('')
  private jobs: Record<StationId, { ring: Phaser.GameObjects.Graphics; icon: Img; glow: Img; time: Phaser.GameObjects.Text; done: boolean }[]> = { bench: [], pot: [] }
  private stationImg!: Record<StationId, Img>
  private decor: Record<string, Img | null> = {}
  private critter: Img | null = null; private kitten!: Img; private girl!: Img; private girlUntil = 0
  private slotGlow!: Phaser.GameObjects.Graphics; private slotGlowUntil = 0; private shelfDeco!: Img
  private tint!: Phaser.GameObjects.Rectangle; private bulbs: Img[] = []; private flies: Img[] = []; private clouds: Img[] = []
  private tone: Mood3 = 'service'
  private sel = -1; private selRing!: Phaser.GameObjects.Graphics
  private drag: { shelf: number; img: Img; moved: boolean; x: number; y: number } | null = null
  private swipe: { mode: 'harvest' | 'plant' | null; combo: number; x: number; y: number; seen: Set<number>; broke?: boolean } | null = null
  private nextSpawn = 0; private steamAt = 0; private petalAt = 0
  ready!: () => void
  constructor() { super('shop') }
  init(d: SceneDeps & { ready: () => void }) { this.d = d; this.ready = d.ready }
  get core() { return this.d.core }
  get calm() { return this.core.s.settings.reducedMotion }

  private backdrop!: Img; private airAt = 0
  /** The stall wears the season the town is in. */
  showSeason() { const n = shopBack(this.core.s.town.season); if (!this.textures.exists(n)) this.textures.addImage(n, back(n)); this.backdrop.setTexture(n).setDisplaySize(W, H) }

  // ---- helpers ----
  private key(name: string) { const hc = this.core.s.settings.highContrast && frameOf(name + '_hc') ? name + '_hc' : name; return hc }
  img(x: number, y: number, name: string, s = 1) { const n = this.key(name), f = frameOf(n)!; return this.add.image(x, y, 'a' + f.page, n).setScale(s / ART) }
  private setFrame(i: Img, name: string) { const n = this.key(name); i.setTexture('a' + frameOf(n)!.page, n) }
  label(x: number, y: number, text: string, width: number, size: number, maxLines: number) {
    let lines: string[] = [], px = size
    for (; px >= 18; px -= 1) { lines = this.wrap(text, width, px); if (lines.length <= maxLines && lines.length * px * 1.14 <= 100) break }
    return this.add.text(x, y, lines.join('\n'), { fontFamily: 'Fredoka, Huninn, sans-serif', fontSize: px + 'px', fontStyle: '500', color: INK, align: 'center', lineSpacing: locale() === 'zh' ? 2 : -3 }).setOrigin(0.5).setResolution(Math.max(this.k, 1.5))
  }
  private measure = document.createElement('canvas').getContext('2d')!
  private wrap(text: string, width: number, px: number) {
    this.measure.font = `500 ${px}px Fredoka, Huninn, sans-serif`
    const parts = locale() === 'zh' ? text.match(/[A-Za-z0-9' ]+|.[，。！？、…：；」）]*/gu) ?? [] : text.split(/(?<= )/)
    const out: string[] = []; let cur = ''
    for (const p of parts) { if (cur && this.measure.measureText((cur + p).trimEnd()).width > width) { out.push(cur.trimEnd()); cur = p } else cur += p }
    if (cur) out.push(cur.trimEnd())
    return out
  }

  create() {
    pages.forEach((im, i) => { const tx = this.textures.addImage('a' + i, im)!; for (const [n, [x, y, w, h]] of framesOnPage(i)) tx.add(n, 0, x, y, w, h) })
    this.cameras.main.setOrigin(0, 0)
    this.backdrop = this.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(D.bg); this.showSeason()
    for (let i = 0; i < 2; i++) this.clouds.push(this.img(200 + i * 700, 300 + i * 160, 'fx_cloud', 2.2).setAlpha(0.13).setDepth(D.prop + 5))
    for (let i = 0; i < 12; i++) {
      const x = plotX(i), y = plotY(i)
      const tagIcon = this.img(0, 0, 'item_daisy', 0.32), disc = this.add.graphics(); disc.fillStyle(0x6d544c).fillCircle(0, 0, 18.5).fillStyle(0xfff9f0).fillCircle(0, 0, 16.5)
      const tag = this.add.container(x - 40, y + 32, [disc, tagIcon]).setDepth(D.crop + 7).setVisible(false)
      this.plots.push({ tag, tagIcon, soil: this.img(x, y, 'plot_empty', 1).setDepth(D.plot), ring: this.img(x, y, 'plot_sel', 1).setDepth(D.plot + 1).setAlpha(0), crop: this.img(x, y + 32, 'crop_daisy_ripe').setOrigin(0.5, 124 / 140).setDepth(D.crop + Math.floor(i / 4)).setVisible(false), star: this.img(x + 34, y - 58, 'fx_star', 0.8).setDepth(D.crop + 8).setVisible(false), stage: '', crop_: null })
    }
    this.kitten = this.img(602, 236, 'prop_kitten', 0.82).setOrigin(0.5, 0.92).setDepth(D.prop)
    this.girl = this.img(602, 584, 'girl_idle', GIRL).setOrigin(0.5, 0.965).setDepth(D.prop + 2)
    this.stationImg = { bench: this.img(stationX.bench, 588, 'station_bench', 0.86).setOrigin(0.5, 1).setDepth(D.shelf), pot: this.img(stationX.pot, 588, 'station_pot', 0.86).setOrigin(0.5, 1).setDepth(D.shelf) }
    this.shelfDeco = this.img(839, 550, 'shelf_deco', 1).setDepth(D.shelf)
    for (const st of ['bench', 'pot'] as const) for (let k = 0; k < 2; k++) this.jobs[st].push({ time: this.label(0, 0, '', 80, 21, 1).setStroke('#FFF9F0', 6).setDepth(D.shelf + 4).setVisible(false), glow: this.img(0, 0, 'fx_glow', 0.7).setDepth(D.shelf + 1).setVisible(false), ring: this.add.graphics().setDepth(D.shelf + 2), icon: this.img(0, 0, 'prod_spring_posy_1', 0.4).setDepth(D.shelf + 3).setVisible(false), done: false })
    this.selRing = this.add.graphics().setDepth(D.shelf + 1); this.slotGlow = this.add.graphics().setDepth(D.shelf + 1)
    this.tint = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setDepth(D.tint).setBlendMode(Phaser.BlendModes.MULTIPLY)
    for (let i = 0; i < 9; i++) this.bulbs.push(this.img(680 + i * 70, 158, 'fx_glow', 0.9).setDepth(D.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0))
    for (let i = 0; i < 14; i++) this.flies.push(this.img(Math.random() * 640, 180 + Math.random() * 500, 'fx_glow', 0.16 + Math.random() * 0.12).setDepth(D.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0))
    this.fx = new Particles(this, D.fx)
    this.syncAll()
    this.core.on((e) => this.onEvent(e))
    this.bindInput()
    this.ready()
  }
  setQuality(k: number) { this.k = k; if (this.cameras?.main) this.cameras.main.setZoom(k) }

  // ---- state to view ----
  syncAll() {
    for (const p of this.plots) p.stage = ''
    this.shelfKey.fill('')
    this.syncPlots(); this.syncShelf(); this.syncDecor(); this.syncCustomers(true)
    for (const st of ['bench', 'pot'] as const) for (const j of this.jobs[st]) j.icon.name = ''
  }
  private syncCustomers(rebuild = false) {
    this.core.s.orders.forEach((o, i) => {
      const v = this.cust[i]
      if (rebuild && v && !v.leaving) { v.destroy(); this.cust[i] = null }
      if (o && (!this.cust[i] || this.cust[i]!.order.uid !== o.uid)) this.cust[i] = new CustomerView(this, i, o)
      if (!o && v && !v.leaving) { v.destroy(); this.cust[i] = null }
    })
  }
  private syncPlots() {
    this.plots.forEach((p, i) => {
      const open = i < this.core.s.plotCount, st = open ? this.core.stage(i) : 'locked', c = this.core.s.plots[i].crop
      if (p.stage === st && p.crop_ === c) return
      const grew = p.stage && p.stage !== 'empty' && p.stage !== 'locked' && p.crop_ === c
      p.stage = st; p.crop_ = c
      this.setFrame(p.soil, st === 'locked' ? 'plot_locked' : 'plot_empty')
      const live = st !== 'locked' && st !== 'empty'
      p.crop.setVisible(live); p.tag.setVisible(live && st !== 'ripe'); if (c) this.setFrame(p.tagIcon, 'item_' + c); p.star.setVisible(st === 'ripe')
      if (live) { this.setFrame(p.crop, `crop_${c}_${st}`); p.crop.setOrigin(0.5, 124 / 140); if (grew && !this.calm) { p.crop.setScale(1 / ART, 0.75 / ART); this.tweens.add({ targets: p.crop, scaleY: 1 / ART, duration: 420, ease: 'Back.Out' }); if (st === 'ripe') this.fx.emit('fx_star', plotX(i), plotY(i) - 40, { n: 4, speed: 60, spread: 50, life: 0.6, s: 0.7 }) } }
    })
  }
  private syncShelf() {
    this.shelfDeco.setVisible(this.core.s.shelfOpen < BAL.shelfSlots)
    this.core.s.shelf.forEach((p, i) => {
      const key = p ? `prod_${p.recipe}_${p.tier}` : ''
      if (this.shelfKey[i] === key) return
      this.shelfKey[i] = key; this.shelf[i]?.destroy(); this.shelf[i] = null
      if (p) this.shelf[i] = this.img(slotX(i), slotY(i), key, 0.63).setDepth(D.shelf)
    })
    if (this.sel >= 0 && !this.core.s.shelf[this.sel]) this.select(-1)
    this.drawSelection()
  }
  syncDecor() {
    const eq = this.core.s.decor.equipped
    const put = (slot: string, x: number, y: number, depth: number, s: number, oy: number) => { const id = eq[slot as keyof typeof eq]; this.decor[slot]?.destroy(); this.decor[slot] = id ? this.img(x, y, decorItem(id).id, s).setOrigin(0.5, oy).setDepth(depth) : null }
    put('awning', 959, 50, D.awning, 1, 0); put('cloth', 959, 391, D.cloth, 1, 0); put('lights', 959, 122, D.lights, 0.97, 0); put('sign', 959, 88, D.sign, 0.9, 0.5); put('ground', 602, 352, D.prop + 1, 0.86, 0.92)
    const theme = this.core.completeTheme(), kind = theme && { picnic: 'squirrel', mint: 'duckling', dream: 'hedgehog', golden: 'sparrow' }[theme]
    if (this.critter?.name !== (kind ?? '')) { this.critter?.destroy(); this.critter = null; if (kind) { this.critter = this.img(-60, 152, 'critter_' + kind, 0.9).setOrigin(0.5, 0.92).setDepth(D.prop).setFlipX(true); this.critter.name = kind; this.tweens.add({ targets: this.critter, x: 292, duration: this.calm ? 1 : 3200, ease: 'Sine.Out', onComplete: () => this.critter?.setFlipX(false) }) } }
  }
  setTone(tone: Mood3) {
    this.tone = tone
    const [col, a] = { morning: [0xffdcc0, 0.55], service: [0xffffff, 0], closing: [0xffb9a0, 0.62], night: [0x8d86c9, 0.82] }[tone]
    if (a) this.tint.setFillStyle(col, 1)
    this.tweens.add({ targets: this.tint, alpha: a, duration: 900 })
    for (const b of this.bulbs) this.tweens.add({ targets: b, alpha: tone === 'night' ? 0.55 : tone === 'closing' ? 0.35 : 0, duration: 900 })
  }
  private pose(p: 'bend' | 'cheer' | 'stir' | 'give', ms: number) { this.setFrame(this.girl, 'girl_' + p); this.girlUntil = this.time.now + ms }

  private onEvent(e: GameEvent) {
    const { sound } = this.d
    switch (e.type) {
      case 'planted': { const p = this.plots[e.plot]; this.floatText(plotX(e.plot), plotY(e.plot) - 30, '−' + e.cost, 26, 'ui_coin'); this.syncPlots(); sound.plant(); if (!this.calm) { p.crop.setScale(0.5 / ART); this.tweens.add({ targets: p.crop, scale: 1 / ART, duration: 260, ease: 'Back.Out' }) } break }
      case 'harvested': {
        const x = plotX(e.plot), y = plotY(e.plot)
        sound.harvest(e.combo); this.pose('bend', 420)
        const f = this.img(x, y - 24, 'item_' + e.crop, 0.95).setDepth(D.fx), idx = this.core.crops.findIndex((c) => c.id === e.crop)
        this.tweens.chain({ targets: f, tweens: [{ scaleX: 1.15 / ART, scaleY: 0.7 / ART, duration: 70 }, { scaleX: 0.95 / ART, scaleY: 1.1 / ART, y: y - 74, duration: 110, ease: 'Sine.Out' }, { x: seedX(idx), y: SEED_Y - 30, scale: 0.5 / ART, duration: 260, ease: 'Sine.In' }], onComplete: () => f.destroy() })
        if (!this.calm) { this.fx.emit('fx_petal', x, y - 20, { n: 4, speed: 110, up: 60, g: 260, s: 0.7, life: 0.7 }); this.fx.emit('fx_star', x, y - 30, { n: 3, speed: 90, s: 0.6, life: 0.5 }) }
        if (e.combo > 1) this.d.ui.combo(e.combo, x, y - 80)
        this.syncPlots(); break
      }
      case 'dew': sound.dew(); for (let i = 0; i < e.amount; i++) this.time.delayedCall(i * 110, () => this.fly('ui_dew', e.slot === undefined ? plotX(2) : custX(e.slot), e.slot === undefined ? plotY(2) : 280, 260, 34, 0.9)); break
      case 'partial': { const v = this.cust[e.slot], f = this.img(slotX(e.shelf), slotY(e.shelf), `prod_${e.product.recipe}_1`, 0.63).setDepth(D.fx); if (this.drag) f.setPosition(this.drag.img.x, this.drag.img.y); this.syncShelf(); this.tweens.add({ targets: f, x: custX(e.slot), y: 200, scale: 0.5 / ART, duration: 260, ease: 'Sine.Out', onComplete: () => { f.destroy(); if (v && !v.leaving && v.c.active) v.refresh(); sound.collect() } }); this.pose('give', 700); break }
      case 'craftStarted': sound.craft(e.station); this.pose('stir', 900); break
      case 'craftCollected': { sound.collect(); const c = jobPos(e.station, e.slot, this.core.s.stations[e.station]); this.arrive(e.shelf, c.x, c.y); break }
      case 'merged': { sound.merge(); this.syncShelf(); const x = slotX(e.to), y = slotY(e.to); this.fx.emit('fx_star', x, y, { n: 9, speed: 130, s: 0.8, life: 0.7 }); this.pop(this.shelf[e.to]); break }
      case 'sold': { sound.deliver(false); this.syncShelf(); this.coins(slotX(e.shelf), slotY(e.shelf), 3); break }
      case 'orderArrived': this.cust[e.slot] = new CustomerView(this, e.slot, e.order); this.time.delayedCall(420, () => sound.voice(e.order.customer)); break
      case 'refused': this.cust[e.slot]?.shake(); sound.no(); break
      case 'delivered': {
        const v = this.cust[e.slot], x = custX(e.slot), right = e.result !== 'other'
        const f = this.img(slotX(e.shelf), slotY(e.shelf), `prod_${e.product.recipe}_${e.product.tier}`, 0.63).setDepth(D.fx)
        if (this.drag) f.setPosition(this.drag.img.x, this.drag.img.y)
        this.syncShelf()
        this.tweens.add({ targets: f, x, y: 330, duration: 240, ease: 'Sine.Out', onComplete: () => {
          f.destroy(); if (v?.c.active) v.react(right ? 'happy' : 'thanks'); sound.deliver(e.result === 'right'); this.d.sound.voice(e.order.customer)
          this.coins(x, 320, Math.min(8, 3 + Math.floor(e.coins / 20)))
          for (let i = 0; i < Math.min(4, e.hearts); i++) this.time.delayedCall(i * 90, () => this.fly('ui_heart', x - 20 + i * 14, 290, 190, 34, 0.7))
          this.fx.emit('fx_heart', x, 280, { n: e.result === 'right' ? 10 : 4, speed: 90, up: 60, life: 1, s: 0.8 })
          if (e.result === 'right') this.fx.emit('fx_petal', x, 250, { n: 10, speed: 140, up: 50, g: 160, life: 1.3 })
          this.floatText(x, 262, '+' + e.coins, 34)
          if (e.tip) this.floatText(x, 294, t('combo.tip', { n: e.tip }), 24)
        } })
        this.pose('give', 1200); this.fx.emit('fx_heart', 640, 372, { n: 3, speed: 26, up: 50, life: 1.1, s: 0.8 })
        this.nextSpawn = this.time.now + 1700; break
      }
      case 'phase': this.syncCustomers(); this.select(-1); this.setTone(e.phase === 'SERVICE' ? 'service' : e.phase === 'CLOSING' ? 'closing' : 'morning'); this.nextSpawn = this.time.now + 700; break
      case 'upgraded': if (e.what === 'plots') for (let i = 0; i < this.core.s.plotCount; i++) if (this.plots[i].stage === 'locked') this.fx.emit('fx_star', plotX(i), plotY(i), { n: 5, speed: 90 }); this.syncPlots(); if (e.what === 'sprinkler') for (let i = 0; i < 40; i++) this.fx.emit('ui_dew', 60 + Math.random() * 480, 150 + Math.random() * 60, { speed: 10, g: 420, life: 0.9, s: 0.24, spin: 0 }); break
      case 'decor': this.syncDecor(); { const im = this.decor[decorItem(e.id).slot]; if (im) this.fx.emit('fx_star', im.x, im.y + 20, { n: 12, speed: 160, spread: 200 }) } break
      case 'state': this.syncShelf(); break
    }
  }
  private floatText(x: number, y: number, text: string, size: number, ic = '') {
    const s = this.add.text(0, 0, text, { fontFamily: 'Fredoka, Huninn', fontSize: size + 'px', fontStyle: '700', color: '#A8485F', stroke: '#FFF9F0', strokeThickness: 7 }).setOrigin(0.5).setResolution(Math.max(this.k, 1.5))
    const c = this.add.container(x, y, ic ? [s, this.img(s.width / 2 + 10, 0, ic, 0.4)] : [s]).setDepth(D.fx)
    this.tweens.add({ targets: c, y: y - 56, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Sine.In', onComplete: () => c.destroy() })
  }
  private pop(i: Img | null) { if (!i) return; const s = 0.63 / ART; i.setScale(s * 0.6); this.tweens.add({ targets: i, scale: s, duration: 380, ease: 'Back.Out' }) }
  private arrive(slot: number, x: number, y: number) { this.syncShelf(); const i = this.shelf[slot]; if (!i) return; i.setPosition(x, y).setDepth(D.fx); this.tweens.add({ targets: i, x: slotX(slot), y: slotY(slot), duration: 300, ease: 'Back.Out', onComplete: () => { i.setDepth(D.shelf) } }) }
  private fly(name: string, x: number, y: number, tx: number, ty: number, s: number) { const f = this.img(x, y, name, s).setDepth(D.fx); this.tweens.chain({ targets: f, tweens: [{ y: y - 44, duration: 200, ease: 'Sine.Out' }, { x: tx, y: ty, scale: (s * 0.6) / ART, duration: 480, ease: 'Cubic.In' }], onComplete: () => f.destroy() }) }
  private coins(x: number, y: number, n: number) { for (let i = 0; i < n; i++) this.time.delayedCall(i * 55, () => this.fly('ui_coin', x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 30, 46, 34, 0.62)) }

  // ---- input: one pointer, with a tap alternative for every drag ----
  private bindInput() {
    const cv = this.game.canvas; let id = -1
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
    cv.addEventListener('pointerdown', (e) => { if (this.d.ui.screen !== 'shop' || id !== -1 || e.button > 0) return; id = e.pointerId; try { cv.setPointerCapture(id) } catch { /* synthetic pointer */ } this.d.ui.tapped(); const p = pos(e); this.down(p.x, p.y) })
    cv.addEventListener('pointermove', (e) => { if (this.d.ui.screen !== 'shop') return; const p = pos(e); if (e.pointerId === id) this.move(p.x, p.y); else if (e.pointerType === 'mouse') cv.style.cursor = this.hot(p.x, p.y) ? 'pointer' : 'default' })
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; const p = pos(e); this.up(p.x, p.y, e.type === 'pointercancel') }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end)
  }
  private hot(x: number, y: number) { const p = plotAt(x, y); if (p >= 0) return p >= this.core.s.plotCount || ['ripe', 'empty'].includes(this.plots[p].stage); const s = slotAt(x, y); if (s >= 0) return !!this.core.s.shelf[s] || s >= this.core.s.shelfOpen; const c = customerAt(x, y); if (c >= 0) return !!this.core.s.orders[c]; const st = this.stationAt(x, y); return !!st && this.jobs[st].some((j) => j.done) }
  private stationAt(x: number, y: number): StationId | null { return y > 424 && y < 596 && x > 1034 && x < 1266 ? (x < 1147 ? 'bench' : 'pot') : null }
  private active() { return this.core.s.phase === 'SERVICE' && !this.d.ui.paused() }
  private down(x: number, y: number) {
    if (!this.active()) return
    const slot = slotAt(x, y)
    if (slot >= this.core.s.shelfOpen) { this.select(-1); this.wiggle(this.shelfDeco); this.d.sound.no(); this.d.ui.showLock('shelf'); return }
    if (slot >= 0) {
      if (this.sel >= 0 && this.sel !== slot && this.core.canMerge(this.sel, slot)) { this.core.merge(this.sel, slot); this.select(-1); return }
      const im = this.shelf[slot]
      if (im) { this.tweens.killTweensOf(im); im.setPosition(slotX(slot), slotY(slot)).setScale(0.63 / ART); this.drag = { shelf: slot, img: im, moved: false, x, y } } else if (this.sel >= 0) { const from = this.sel; this.select(-1); this.core.moveShelf(from, slot) }
      return
    }
    const st = this.stationAt(x, y)
    if (st) { for (let k = 0; k < 2; k++) this.core.collect(st, k); return }
    const c = customerAt(x, y)
    if (c >= 0) { this.tapCustomer(c); return }
    this.select(-1)
    const locked = plotAt(x, y)
    if (locked >= this.core.s.plotCount) { this.wiggle(this.plots[locked].soil); this.d.sound.no(); this.d.ui.showLock({ plot: locked }); return }
    this.swipe = { mode: null, combo: 0, x, y, seen: new Set() }; this.sweep(x, y)
  }
  private move(x: number, y: number) {
    if (this.drag) {
      const d = this.drag
      if (!d.moved && Math.hypot(x - d.x, y - d.y) > 10) { d.moved = true; d.img.setDepth(D.drag).setScale(0.78 / ART); this.select(-1); this.selRing.clear() }
      if (d.moved) { d.img.setPosition(x, y - 14); this.drawSelection(d.shelf, slotAt(x, y), customerAt(x, y)) }
      return
    }
    if (this.swipe) { // fill the gap between two pointer events so fast swipes never skip a plot
      const s = this.swipe, n = Math.max(1, Math.ceil(Math.hypot(x - s.x, y - s.y) / 24)), sx = s.x, sy = s.y
      for (let i = 1; i <= n; i++) this.sweep(sx + ((x - sx) * i) / n, sy + ((y - sy) * i) / n)
      s.x = x; s.y = y
    }
  }
  private up(x: number, y: number, cancelled: boolean) {
    const d = this.drag
    if (d) {
      const c = customerAt(x, y), slot = slotAt(x, y)
      let used = false
      if (d.moved && !cancelled && this.active()) { if (c >= 0 && this.core.s.orders[c]) used = this.core.deliver(c, d.shelf); else if (slot >= 0 && this.core.canMerge(d.shelf, slot)) used = this.core.merge(d.shelf, slot); else if (slot >= 0) used = this.core.moveShelf(d.shelf, slot) }
      this.drag = null
      if (!used && d.img.active) this.tweens.add({ targets: d.img, x: slotX(d.shelf), y: slotY(d.shelf), scale: 0.63 / ART, duration: 180, ease: 'Back.Out', onComplete: () => d.img.active && d.img.setDepth(D.shelf) })
      if (!d.moved) { this.select(this.sel === d.shelf ? -1 : d.shelf); this.d.sound.tap() } else this.drawSelection()
    }
    if (this.swipe) { this.swipe = null; this.d.ui.swipeEnded() }
  }
  private sweep(x: number, y: number) {
    const s = this.swipe!, i = plotAt(x, y); if (i < 0 || s.seen.has(i) || i >= this.core.s.plotCount) return
    const st = this.core.stage(i)
    if ((s.mode ?? 'harvest') === 'harvest' && st === 'ripe') { s.mode = 'harvest'; s.seen.add(i); this.core.harvest(i, ++s.combo) }
    else if ((s.mode ?? 'plant') === 'plant' && st === 'empty') { if (s.broke) return; s.mode = 'plant'; s.seen.add(i); if (!this.core.plant(i, this.d.ui.seed())) { s.broke = true; this.wiggle(this.plots[i].soil); return } }
    else return
    const r = this.plots[i].ring; r.setAlpha(0.9); this.tweens.add({ targets: r, alpha: 0, duration: 420 })
  }
  private tapCustomer(c: number) {
    const o = this.core.s.orders[c]; if (!o || this.cust[c]?.leaving) return
    if (this.sel >= 0) { const s = this.sel; this.select(-1); this.core.deliver(c, s); return }
    if (o.kind === 'mood' && this.core.s.shelf.some(Boolean)) { this.d.sound.tap(); this.d.ui.pickFor(c); return }
    const m = this.core.matchFor(c)
    if (m >= 0) this.core.deliver(c, m); else { this.cust[c]?.shake(); this.d.sound.no(); this.d.ui.hintFor(o) }
  }
  get swiping() { return !!this.swipe }
  private wiggle(i: Img) { if (this.tweens.isTweening(i)) return; const x = i.x; this.tweens.add({ targets: i, x: x + 7, duration: 55, yoyo: true, repeat: 3, onComplete: () => i.setX(x) }) }
  /** Lights up the free shelf slots (or just one) for a moment. */
  glowShelf(only = -1) {
    this.slotGlowUntil = this.time.now + (only < 0 ? 2200 : 120)
    const g = this.slotGlow.clear()
    for (let i = 0; i < this.core.s.shelfOpen; i++) if (!this.core.s.shelf[i] && (only < 0 || only === i)) g.fillStyle(0xfce8a6, 0.75).fillRoundedRect(slotX(i) - 40, slotY(i) - 34, 80, 68, 13).lineStyle(5, 0xa8485f, 1).strokeRoundedRect(slotX(i) - 40, slotY(i) - 34, 80, 68, 13)
  }
  select(i: number) { this.sel = i; this.d.ui.sellButton(i >= 0 ? i : null); this.drawSelection() }
  /** Outlines the chosen slot, plus every place it can go. */
  private drawSelection(from = this.sel, over = -1, cust = -1) {
    const g = this.selRing; g.clear(); if (from < 0) return
    const p = this.core.s.shelf[from]; if (!p) return
    const box = (i: number, col: number, w: number) => { g.lineStyle(w, col, 1); g.strokeRoundedRect(slotX(i) - 41, slotY(i) - 35, 82, 70, 14) }
    box(from, 0xa8485f, 4)
    for (let i = 0; i < BAL.shelfSlots; i++) if (this.core.canMerge(from, i)) box(i, i === over ? 0xa8485f : 0xe88fa0, i === over ? 5 : 4)
    this.cust.forEach((v, i) => { const o = this.core.s.orders[i]; if (v && !v.leaving && o) v.bubble.setScale(i === cust && this.core.accepts(o, p) ? 1.08 : 1) })
  }
  recipeIconPos(slot: number) { return { x: custX(slot), y: COUNTER_Y - 80 } }

  update(time: number, ms: number) {
    const dt = Math.min(0.05, ms / 1000), now = time / 1000, calm = this.calm, core = this.core
    this.syncPlots()
    this.slotGlow.setVisible(time < this.slotGlowUntil).setAlpha(calm ? 0.8 : 0.45 + 0.45 * Math.abs(Math.sin(now * 5)))
    this.plots.forEach((p, i) => {
      if (!p.crop.visible) return
      if (!calm) p.crop.setRotation(Math.sin(now * 2.6 + i * 1.7) * 0.035)
      else p.crop.setRotation(0)
      if (p.stage === 'ripe') { const b = calm ? 1.04 : 1 + 0.08 * Math.abs(Math.sin(now * 2.4 + i * 0.6)); if (!this.tweens.isTweening(p.crop)) p.crop.setScale(1 / ART, b / ART); p.star.setScale((calm ? 0.8 : 0.55 + 0.4 * Math.abs(Math.sin(now * 3 + i))) / ART).setRotation(calm ? 0 : now * 0.7) }
    })
    for (const st of ['bench', 'pot'] as const) {
      const cap = core.s.stations[st]; let busy = false
      this.jobs[st].forEach((v, k) => {
        const j = core.s.jobs[st][k], pr = core.jobProgress(st, k), { x, y } = jobPos(st, k, cap), r = cap > 1 ? 25 : 29
        v.ring.clear(); v.icon.setVisible(!!j); v.time.setVisible(!!j && k < cap && pr < 1)
        if (k >= cap) { v.glow.setVisible(false); return }
        v.ring.fillStyle(0xfff9f0, 1).fillCircle(x, y, r); v.ring.lineStyle(5, 0xe3c5aa, 1).strokeCircle(x, y, r)
        if (!j) { v.done = false; v.glow.setVisible(false); return }
        busy ||= pr < 1
        if (v.icon.name !== j.recipe) { v.icon.name = j.recipe; this.setFrame(v.icon, `prod_${j.recipe}_1`) }
        const done = pr >= 1
        if (!done) { const s = t('sec', { n: Math.ceil(core.jobLeft(st, k)) }); if (v.time.text !== s) v.time.setText(s); v.time.setPosition(x, y + r - 3) }
        v.ring.lineStyle(6, done ? 0x7c9f7c : 0xe88fa0, 1).beginPath().arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pr).strokePath()
        if (done && !v.done) { this.d.sound.ready(st); this.fx.emit('fx_star', x, y, { n: 6, speed: 90, life: 0.6 }) }
        v.done = done
        const bounce = done && !calm ? Math.abs(Math.sin(now * 4)) : 0
        v.icon.setPosition(x, y - bounce * 5).setScale(((cap > 1 ? 0.38 : 0.44) * (1 + bounce * 0.1)) / ART).setAlpha(done ? 1 : 0.55)
        v.glow.setVisible(done).setPosition(x, y).setAlpha(0.75 + bounce * 0.25)
      })
      const n = `station_${st}${busy ? '_on' : ''}`; if (this.stationImg[st].frame.name !== n) this.setFrame(this.stationImg[st], n)
      if (busy && st === 'pot' && !calm && time > this.steamAt) { this.steamAt = time + 260; this.fx.emit('fx_steam', stationX.pot - 6, 520, { speed: 10, up: 38, life: 1.1, s: 0.6, spread: 26, alpha: 0.6 }) }
    }
    for (const v of this.cust) if (v && !v.leaving && !calm) v.body.setScale(0.84 / ART, (0.84 + 0.012 * Math.sin(now * 2.3 + v.base)) / ART)
    for (const v of this.cust) if (v?.c.active) { v.clip(); if (!v.leaving) { const p = core.patience(v.order); v.showPatience(p.hearts, p.bonus) } }
    if (this.girlUntil && time > this.girlUntil) { this.girlUntil = 0; this.setFrame(this.girl, 'girl_idle') }
    if (!calm) {
      this.girl.setScale(GIRL / ART, (GIRL + 0.015 * Math.sin(now * 2)) / ART); this.kitten.setScale(0.82 / ART, (0.82 + 0.03 * Math.sin(now * 1.1)) / ART)
      this.critter?.setScale(0.9 / ART, (0.9 + 0.03 * Math.sin(now * 2.6)) / ART)
      this.clouds.forEach((c, i) => { c.x += dt * (9 + i * 4); if (c.x > 1600) c.x = -320 })
    }
    for (const c of this.clouds) c.setVisible(!calm)
    const lit = this.tone === 'night' || this.tone === 'closing'
    this.flies.forEach((f, i) => { const a = this.tone === 'night' ? 0.5 + 0.5 * Math.sin(now * 1.7 + i * 2) : 0; f.alpha += (a - f.alpha) * dt * 2; if (!calm && lit) { f.x += Math.sin(now * 0.6 + i) * dt * 16; f.y += Math.cos(now * 0.5 + i * 2) * dt * 13 } })
    if (core.s.day === BAL.festivalDay && !calm && time > this.petalAt) { this.petalAt = time + 320; this.fx.emit('fx_petal', Math.random() * W, 40, { speed: 20, vx: 26, g: 24, life: 4, s: 0.8 }) }
    if (core.s.town.season % 4 && !calm && time > this.airAt) { this.airAt = time + 520; seasonAir(this.fx, core.town.seasonIndex) }
    this.fx.update(dt)
    if (this.active() && time > this.nextSpawn) { const free = core.s.orders.indexOf(null); if (free >= 0 && !this.cust[free]?.leaving && core.spawnOrder()) this.nextSpawn = time + 1100 }
    this.cust.forEach((v, i) => { if (v?.leaving && !v.c.active) this.cust[i] = null })
  }
  get now() { return this.d.now() }
}
