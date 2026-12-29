import Phaser from 'phaser'
import { ART, TOWN_POS } from '../assets'
import { BAL, FRIENDS, decorItem, recipe } from '../core/data'
import type { GameEvent, Order, StationId } from '../core/types'
import { locale, t } from '../i18n'
import { PlaceScene, backsFor, type Img } from './base'
import { BUBBLE_Y, COIN, DRAWER, FEET, H, MILL, STATION_Y, W, custX, customerAt, jobPos, plotAt, plotX, plotY, slotAt, slotX, slotY, stationAt, stationX } from './layout'

/** Back to front: sky, clouds, far trees, ground, the town in the distance, then everything by its own shelf of numbers. */
const D = { sky: 0, cloud: 1, far: 2, ground: 3, mini: 5, fence: 9, field: 10, plot: 12, crop: 20, girl: 40, cloth: 45, station: 50, stall: 60, shelf: 64, awning: 70, lights: 72, sign: 74, cust: 80, rope: 88, bubble: 100, tint: 120, glow: 125, drag: 140 }
const INK = '#49312B', KINDS = ['bench', 'pot', 'tea'] as const
/** Middle of the little label under each gift on the shelf. */
const AGE_Y = 17
const HOME = { x: 336, y: 588 }, GIRL = 206, PROD = 0.475, GUEST = 0.96
type Tone = 'morning' | 'service' | 'closing' | 'night'
/** Ripe crops are cut from the master painting; the younger stages are drawn on a taller canvas. */
const cropFit = (i: Img) => { const tall = i.frame.height / ART > 100; i.setOrigin(0.5, tall ? 124 / 140 : 1); return tall ? 0.74 : 0.96 }

class CustomerView {
  c: Phaser.GameObjects.Container; body: Img; bubble: Phaser.GameObjects.Container; base = Math.random() * 6; leaving = false; kids: Img[] = []
  private hearts: Img[] = []; private percent: Phaser.GameObjects.Text | null = null
  constructor(private sc: ShopScene, public slot: number, public order: Order) {
    const x = custX(slot)
    this.body = sc.img(0, 0, `cust_${order.customer}_walk`, GUEST).setOrigin(0.5, 1).setFlipX(true)
    const crown = (sc.core.s.friendship[order.customer] ?? 0) >= 30 ? [sc.img(0, -this.body.displayHeight + 6, 'crown', 0.5)] : []
    this.c = sc.add.container(sc.calm ? x : W + 80, FEET, [this.body, ...crown]).setDepth(D.cust + slot)
    this.bubble = this.makeBubble(x).setScale(0).setDepth(D.bubble + slot)
    sc.tweens.add({ targets: this.c, x, duration: sc.calm ? 1 : 900 - slot * 120, ease: 'Sine.Out', onComplete: () => { if (this.body.active && !this.leaving) this.pose('idle') } })
    sc.tweens.add({ targets: this.bubble, scale: 1, delay: sc.calm ? 0 : 700, duration: sc.calm ? 1 : 260, ease: 'Back.Out' })
  }
  private pose(p: string) { this.body.setFlipX(false); this.sc.frame(this.body, `cust_${this.order.customer}_${p}`); this.body.setOrigin(0.5, 1) }
  /** What, how many, and how patient. Each kind has its own paper, and every gift carries its short name, so two bouquets never look the same. */
  private makeBubble(x: number) {
    const sc = this.sc, o = this.order, w = 118, h = 74, g = sc.add.graphics(), list: Phaser.GameObjects.GameObject[] = [g]
    const box = (grow: number, col: number) => { g.fillStyle(col).fillRoundedRect(-w / 2 - grow, -h / 2 - grow, w + grow * 2, h + grow * 2, 24 + grow).fillTriangle(-10 - grow, h / 2 - 1, 10 + grow, h / 2 - 1, 0, h / 2 + 11 + grow * 1.5) }
    g.fillStyle(0x8a5a5e, 0.16).fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 24); box(2.4, 0x715b52); box(0, o.wish ? 0xfff3cf : o.pal ? 0xffe3e6 : { item: 0xfff9f0, mood: 0xffe9ee, big: 0xeef5e8, gift: 0xf0eafa }[o.kind])
    const text = (tx: number, ty: number, s: string, width: number, size: number, lines: number) => list.push(sc.label(tx, ty, s, width, size, lines))
    if (o.kind === 'item') { list.push(sc.img(-34, -10, `prod_${o.recipe}_1`, 0.4)); text(25, -11, t('short.' + o.recipe), 66, 21, 2) }
    else if (o.kind === 'gift') { const n = o.got!.filter(Boolean).length; list.push(sc.img(-32, -11, `prod_${o.recipe}_${n ? 1 : 2}`, 0.44)); text(26, -13, t('short.' + o.recipe), 64, 21, 2); text(-10, 8, n ? '×1' : '×2', 40, 21, 1) }
    else if (o.kind === 'big') o.items!.forEach((r, i) => { const y = i ? 3 : -22, got = o.got![i]; list.push(sc.img(-42, y, got ? 'ui_check' : `prod_${r}_1`, got ? 0.42 : 0.25)); const n = sc.label(14, y, t('short.' + r), 84, 19, 1); if (got) n.setAlpha(0.45); list.push(n) })
    else { list.push(sc.img(-28, -8, 'mood_' + o.mood, 0.66)); text(24, -9, t('mood.' + o.mood), 66, 23, 1) }
    if (o.pal) list.push(sc.img(w / 2 - 8, -h / 2 + 4, 'ui_heart', 0.46)); else if (o.recipe && recipe(o.recipe).season !== undefined) list.push(sc.img(w / 2 - 8, -h / 2 + 4, 'ui_petal', 0.46))
    if (o.wish) list.push(sc.img(w / 2 - 8, -h / 2 + 4, 'ui_star', 0.52))
    this.hearts = [0, 1].map((i) => { const px = (o.first ? -11 : -33) + i * 21, back = sc.img(px, h / 2 - 9, 'ui_heart', 0.3).setAlpha(0.2), front = sc.img(px, h / 2 - 9, 'ui_heart', 0.3); if (o.first) { back.setVisible(false); front.setVisible(false) } list.push(back, front); return front })
    this.percent = null; if (!o.first) { this.percent = sc.label(26, h / 2 - 9, '100%', 70, 21, 1); list.push(this.percent) }
    return sc.add.container(x, BUBBLE_Y, list)
  }
  refresh() { const s = this.bubble.scale; this.bubble.destroy(); this.bubble = this.makeBubble(custX(this.slot)).setScale(s || 1).setDepth(D.bubble + this.slot) }
  showPatience(hearts: number) { if (this.order.first) return; this.hearts.forEach((h, i) => { const k = Math.min(1, Math.max(0, hearts - i)); h.setVisible(k > 0).setCrop(0, 0, h.frame.width * k, h.frame.height) }); const s = Math.ceil(hearts * 50) + '%', p = this.percent; if (p && p.text !== s) p.setText(s).setColor(hearts > 1 ? INK : '#A8485F') }
  react() {
    this.leaving = true; const sc = this.sc; this.pose('happy')
    sc.tweens.add({ targets: this.bubble, scale: 0, duration: 160, ease: 'Back.In' })
    if (!sc.calm) sc.tweens.add({ targets: this.c, y: FEET - 18, duration: 160, yoyo: true, repeat: 1, ease: 'Sine.Out' })
    sc.tweens.add({ targets: this.c, x: sc.calm ? custX(this.slot) : W + 90, alpha: sc.calm ? 0 : 1, delay: 850, duration: sc.calm ? 200 : 700, ease: 'Sine.In', onStart: () => { if (this.body.active) this.pose('walk') }, onComplete: () => this.destroy() })
  }
  shake() { if (this.sc.calm) return; const x = custX(this.slot); this.sc.tweens.add({ targets: this.bubble, x: x + 7, duration: 50, yoyo: true, repeat: 3, onComplete: () => this.bubble.active && this.bubble.setX(x) }) }
  destroy() { this.c.destroy(); this.bubble.destroy() }
}
interface PlotView { soil: Img; crop: Img; star: Img; ring: Img; stage: string; id: string | null }
interface Station { img: Img; ring: Phaser.GameObjects.Graphics; icon: Img; glow: Img; time: Phaser.GameObjects.Text; more: Phaser.GameObjects.Text; done: boolean }

export class ShopScene extends PlaceScene {
  private sky!: Img; private far!: Img; private ground!: Img; private clouds: Img[] = []
  private mini: Record<string, Img> = {}; private miniSnow: Record<string, Img> = {}; private blades!: Img
  private plots: PlotView[] = []; private cust: (CustomerView | null)[] = [null, null, null]
  private shelf: (Img | null)[] = Array(BAL.shelfSlots).fill(null); private shelfKey: string[] = Array(BAL.shelfSlots).fill(''); private locks: Img[] = []
  private st = {} as Record<StationId, Station>
  private decor: Record<string, Img | null> = {}; private critter: Img | null = null
  private cat!: Img; private girl!: Img; private girlUntil = 0; private girlH = GIRL; private hop = -1e4; private wall: Phaser.GameObjects.GameObject[] = []; private wallKey = ''; private ham: Img | null = null; private hamTo = { x: HOME.x, y: HOME.y, until: 0 }
  private tint!: Phaser.GameObjects.Rectangle; private bulbs: Img[] = []; private flies: Img[] = []; private tone: Tone = 'service'
  private sel = -1; private marks!: Phaser.GameObjects.Graphics; private rings!: Phaser.GameObjects.Graphics; private ringAt = 0; private ages: Phaser.GameObjects.Text[] = []; private urgent: number[] = []
  private drag: { shelf: number; img: Img; moved: boolean; x: number; y: number } | null = null
  private swipe: { mode: 'harvest' | 'plant' | null; combo: number; x: number; y: number; x0: number; y0: number; seen: Set<number>; broke?: boolean } | null = null
  private press: { kind: 'cust' | 'station'; i: number; st?: StationId; x: number; y: number } | null = null
  private nextSpawn = 0; private steamAt = 0; private pluckAt = 0
  constructor() { super('shop') }

  label(x: number, y: number, text: string, width: number, size: number, maxLines: number) {
    let lines: string[] = [], px = size
    for (; px >= 18; px -= 1) { lines = this.wrap(text, width, px); if (lines.length <= maxLines && lines.every((l) => this.measure.measureText(l).width <= width)) break }
    return this.add.text(x, y, lines.join('\n'), { fontFamily: 'Fredoka, Huninn, sans-serif', fontSize: px + 'px', fontStyle: '600', color: INK, align: 'center' }).setOrigin(0.5).setResolution(Math.max(this.k, 1.5))
  }
  private measure = document.createElement('canvas').getContext('2d')!
  private wrap(text: string, width: number, px: number) {
    this.measure.font = `600 ${px}px Fredoka, Huninn, sans-serif`
    const parts = locale() === 'zh' ? text.match(/[A-Za-z0-9' ]+|./gu) ?? [] : text.split(/(?<= )/), out: string[] = []; let cur = ''
    for (const p of parts) { if (cur && this.measure.measureText((cur + p).trimEnd()).width > width) { out.push(cur.trimEnd()); cur = p } else cur += p }
    return cur ? [...out, cur.trimEnd()] : out
  }

  protected build() {
    this.clouds = [this.img(300, 96, 'cloud_0', 0.9), this.img(900, 84, 'cloud_1', 0.9)].map((c) => c.setDepth(D.cloud).setAlpha(0.9))
    for (const [n, x, y] of [['mill', 108, 226], ['post', 262, 222], ['bakery', 424, 224], ['cafe', 602, 226]] as const) { this.mini[n] = this.img(x, y, 'm_' + n, 0.92).setOrigin(0.5, 1).setDepth(D.mini); this.miniSnow[n] = this.img(x, y, `m_${n}_snow`, 0.92).setOrigin(0.5, 1).setDepth(D.mini + 0.2) }
    const [bx, by, bw, bh] = TOWN_POS.mill, small = 0.92 * 0.62; this.blades = this.img(108 + (MILL[0] - bx - bw / 2) * small, 226 + (MILL[1] - by - bh) * small, 'm_blades', 0.92).setDepth(D.mini + 0.1)
    this.img(269, 390, 'field', 1).setDepth(D.field); this.img(269, 246, 'fence_back', 0.94).setDepth(D.fence)
    for (let i = 0; i < 12; i++) {
      const x = plotX(i), y = plotY(i), row = Math.floor(i / 4)
      this.plots.push({ soil: this.img(x, y, 'plot_empty').setDepth(D.plot), ring: this.img(x, y, 'plot_sel').setDepth(D.plot + 1).setAlpha(0), crop: this.img(x, y + 30, 'crop_daisy_ripe').setDepth(D.crop + row).setVisible(false), star: this.img(x + 32, y - 30, 'fx_star', 0.7).setDepth(D.crop + 8).setVisible(false), stage: '', id: null })
    }
    this.img(30, 556, 'prop_can', 0.86).setDepth(D.girl); this.img(494, 566, 'prop_basket', 0.86).setDepth(D.girl)
    this.img(880, 330, 'prop_pots', 0.62).setOrigin(0.5, 1).setDepth(D.stall - 1)
    this.cat = this.img(530, 412, 'mochi_sleep', 1).setOrigin(0.5, 0.94).setDepth(D.girl - 1)
    this.girl = this.img(668, 474, 'girl_idle').setOrigin(0.5, 1).setDepth(D.girl)
    this.img(690, 526, 'table', 0.96).setDepth(D.girl + 2)
    for (const st of KINDS) {
      const { x, y } = jobPos(st)
      this.st[st] = { img: this.img(x, STATION_Y, 'station_' + st, 0.78).setOrigin(0.5, 1).setDepth(D.station), glow: this.img(x, y, 'fx_glow', 0.62).setDepth(D.station + 1).setVisible(false), ring: this.add.graphics().setDepth(D.station + 2), icon: this.img(x, y, 'prod_spring_posy_1', 0.36).setDepth(D.station + 3).setVisible(false), time: this.label(x, y + 25, '', 80, 20, 1).setStroke('#FFF9F0', 6).setDepth(D.station + 4), more: this.label(x + 27, y - 18, '', 40, 19, 1).setStroke('#FFF9F0', 6).setDepth(D.station + 4), done: false }
    }
    this.img(1068, 338, 'stall', 0.98).setDepth(D.stall)
    this.add.graphics().setDepth(D.shelf - 1).fillStyle(0xba8a5c).lineStyle(2, 0x715b52).fillRect(905, 251, 326, 7).strokeRect(905, 251, 326, 7)
    for (let i = 0; i < BAL.shelfSlots; i++) this.locks.push(this.img(slotX(i), slotY(i) - 2, 'slot_locked', 0.76).setDepth(D.shelf))
    this.img(1062, 534, 'rope', 1).setDepth(D.rope)
    this.marks = this.add.graphics().setDepth(D.shelf + 2)
    this.rings = this.add.graphics().setDepth(D.shelf + 1.5); this.ages = Array.from({ length: BAL.shelfSlots }, (_, i) => this.label(slotX(i), slotY(i) + AGE_Y, '', 84, 18, 1).setDepth(D.shelf + 1.6))
    this.tint = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setDepth(D.tint).setBlendMode(Phaser.BlendModes.MULTIPLY)
    for (let i = 0; i < 7; i++) this.bulbs.push(this.img(890 + i * 60, 202, 'fx_glow', 0.8).setTint(0xffd68a).setDepth(D.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0))
    for (let i = 0; i < 12; i++) this.flies.push(this.img(Math.random() * W, 180 + Math.random() * 380, 'fx_glow', 0.14 + Math.random() * 0.1).setDepth(D.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0))
    this.core.on((e) => this.onEvent(e))
  }
  protected refresh() {
    const [sky, far, ground] = backsFor('shop', this.core.s.town.season)
    this.sky = this.layer(sky, 0, D.sky, this.sky); this.far = this.layer(far, 0, D.far, this.far); this.ground = this.layer(ground, 206, D.ground, this.ground)
    this.syncAll()
  }

  // ---- state to view ----
  syncAll() {
    for (const p of this.plots) p.stage = ''
    this.shelfKey.fill('')
    this.syncPlots(); this.syncShelf(); this.syncDecor(); this.syncCustomers(true); this.syncTown()
  }
  private syncTown() {
    const lots = this.core.s.town.lots, winter = this.core.town.seasonIndex === 3
    for (const n of ['mill', 'post', 'bakery', 'cafe'] as const) { this.frame(this.mini[n], `m_${n}${lots[n] ? '' : '_ruin'}`); this.miniSnow[n].setVisible(winter) }
    this.blades.setAlpha(lots.mill ? 1 : 0.75)
  }
  private syncCustomers(rebuild = false) {
    this.core.s.orders.forEach((o, i) => {
      const v = this.cust[i]
      if (v && !v.leaving && (rebuild || !o)) { v.destroy(); this.cust[i] = null }
      if (o && (!this.cust[i] || this.cust[i]!.order.uid !== o.uid)) this.cust[i] = new CustomerView(this, i, o)
    })
  }
  /** Rare plants stand a little taller. */
  private fit(i: number) { return (cropFit(this.plots[i].crop) / ART) * (this.core.s.plots[i].rare ? 1.16 : 1) }
  private syncPlots() {
    this.plots.forEach((p, i) => {
      const open = i < this.core.s.plotCount, st = open ? this.core.stage(i) : 'locked', c = this.core.s.plots[i].crop
      if (p.stage === st && p.id === c) return
      const grew = p.stage && p.stage !== 'empty' && p.stage !== 'locked' && p.id === c
      p.stage = st; p.id = c
      this.frame(p.soil, st === 'locked' ? 'plot_locked' : 'plot_empty')
      const live = st !== 'locked' && st !== 'empty'; p.crop.setVisible(live); p.star.setVisible(st === 'ripe' || (live && !!this.core.s.plots[i].rare)); if (!live) return
      this.tweens.killTweensOf(p.crop); this.frame(p.crop, `crop_${c}_${st}`); const k = this.fit(i); if (this.core.s.plots[i].rare) p.crop.setTint(0xfff0c2); else p.crop.clearTint(); p.crop.setScale(k)
      if (grew && !this.calm) { p.crop.setScale(k, k * 0.75); this.tweens.add({ targets: p.crop, scaleY: k, duration: 380, ease: 'Back.Out' }); if (st === 'ripe') this.fx.emit('fx_star', plotX(i), plotY(i) - 10, { n: 4, speed: 60, spread: 50, life: 0.6, s: 0.6 }) }
    })
  }
  private syncShelf() {
    this.locks.forEach((l, i) => l.setVisible(i >= this.core.s.shelfOpen))
    this.core.s.shelf.forEach((p, i) => {
      const key = p ? `prod_${p.recipe}_${p.tier}` : ''; if (this.shelfKey[i] === key) return
      this.shelfKey[i] = key; this.shelf[i]?.destroy(); this.shelf[i] = p ? this.img(slotX(i), slotY(i), key, PROD).setDepth(D.shelf + 1) : null
    })
    if (this.sel >= 0 && !this.core.s.shelf[this.sel]) this.select(-1)
    this.drawMarks()
  }
  /** A label under each gift: the seconds left while it earns the full tip, then grey while the tip fades, then the plain price. Nothing is ever thrown away. */
  private drawRings() {
    const g = this.rings, tips = this.core.settings.tips, want = new Set<string>(); g.clear(); this.urgent = []
    if (tips) for (const o of this.core.s.orders) if (o) for (const p of this.core.s.shelf) if (p && this.core.accepts(o, p)) want.add(p.recipe + p.tier)
    this.core.s.shelf.forEach((p, i) => {
      const im = this.shelf[i], age = this.ages[i], show = !!p && !!im && !this.tweens.isTweening(im) && !(this.drag?.shelf === i && this.drag.moved); age.setVisible(show); if (!show) return
      const f = this.core.freshness(p!), old = f.left <= 0, soon = !old && f.left <= BAL.freshWarn, text = old ? t(f.tip > 0 ? 'shelf.late' : 'shelf.plain') : t('sec', { n: Math.ceil(f.left) })
      if (age.text !== text) age.setText(text)
      const x = slotX(i), y = slotY(i) + AGE_Y, w = Math.max(40, age.width + 14)
      g.fillStyle(old ? 0xe4ddd6 : soon ? 0xffe2a8 : 0xeaf4e4, 1).fillRoundedRect(x - w / 2, y - 10.5, w, 21, 10.5).lineStyle(1.8, old ? 0x8d827a : soon ? 0xc98a2e : 0x7c9f7c, 1).strokeRoundedRect(x - w / 2, y - 10.5, w, 21, 10.5)
      if (old) im!.setTint(0xbdb5ae).setAlpha(0.8); else im!.clearTint().setAlpha(1)
      // About to lose its full tip while somebody is waiting for exactly this.
      if (soon && want.has(p!.recipe + p!.tier)) { this.urgent.push(i); g.lineStyle(3.5, 0xe0902e, 1).strokeRoundedRect(x - 37, slotY(i) - 26, 74, 54, 12) }
    })
  }
  syncDecor() {
    const eq = this.core.s.decor.equipped
    const put = (slot: string, x: number, y: number, depth: number, s: number, oy: number) => { const id = eq[slot as keyof typeof eq]; this.decor[slot]?.destroy(); this.decor[slot] = id ? this.img(x, y, decorItem(id).id, s).setOrigin(0.5, oy).setDepth(depth) : null }
    put('awning', 1068, 116, D.awning, 0.96, 0); put('lights', 1068, 182, D.lights, 0.62, 0); put('sign', 1068, 108, D.sign, 0.92, 0.5); put('cloth', 690, 482, D.cloth, 0.96, 0); put('mat', 536, 410, D.girl - 2, 0.86, 0.6); put('ground', 836, 420, D.girl - 1, 0.74, 0.92)
    const theme = this.core.completeTheme(), kind = theme && { picnic: 'squirrel', mint: 'duckling', dream: 'hedgehog', golden: 'sparrow' }[theme]
    this.syncWall()
    if (this.critter?.name !== (kind ?? '')) { this.critter?.destroy(); this.critter = null; if (kind) { this.critter = this.img(this.calm ? 530 : -60, 560, 'critter_' + kind, 0.8).setOrigin(0.5, 0.92).setDepth(D.girl + 1).setFlipX(true); this.critter.name = kind; if (!this.calm) this.tweens.add({ targets: this.critter, x: 420, duration: 3200, ease: 'Sine.Out', onComplete: () => this.critter?.setFlipX(false) }) } }
  }
  /** The hamster waits below the beds and trots to whatever it just did. Its picture is in a later atlas, so it may join a moment after the shop opens. */
  private moveHam(time: number, dt: number) {
    const s = this.core.s, name = 'cust_hamster_idle'; if (!s.helper.level) return
    if (!this.ham) { if (!this.ready(name)) return; this.ham = this.img(HOME.x, HOME.y, name, 0.62).setOrigin(0.5, 1).setDepth(D.crop + 9) }
    const h = this.ham, to = s.helper.mode && time < this.hamTo.until ? this.hamTo : HOME, dx = to.x - h.x, dy = to.y - h.y, d = Math.hypot(dx, dy), busy = to !== HOME
    if (this.calm) h.setPosition(HOME.x, HOME.y); else if (d > 3) { const v = Math.min(1, (260 * dt) / d); h.x += dx * v; h.y += dy * v; h.setFlipX(dx < 0) }
    this.frame(h, busy && d < 12 ? 'cust_hamster_happy' : name); h.setOrigin(0.5, 1 + (d > 3 && !this.calm ? 0.05 * Math.abs(Math.sin(time / 90)) : 0)).setAlpha(1)
  }
  /** Best friends hang their picture on a line beside the stall. */
  private syncWall() {
    const who = FRIENDS.filter((f) => this.core.friendshipStep(f.id) >= 3).map((f) => f.id), key = who.join(); if (key === this.wallKey) return
    this.wallKey = key; for (const o of this.wall) o.destroy(); this.wall = []; if (!who.length) return
    const x0 = 706, x1 = 898, sag = (x: number) => 196 + 14 * (1 - ((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2), g = this.add.graphics().setDepth(D.stall - 2); this.wall.push(g)
    g.lineStyle(3, 0x8a6a58).beginPath().moveTo(x0, sag(x0)); for (let x = x0; x <= x1; x += 8) g.lineTo(x, sag(x)); g.strokePath()
    who.forEach((id, i) => {
      const x = (x0 + x1) / 2 + (i - (who.length - 1) / 2) * 38, y = sag(x), a = [-4, 3, -2, 4, -3][i], c = this.add.container(x, y).setAngle(a).setDepth(D.stall - 1), p = this.add.graphics()
      p.fillStyle(0x715b52).fillRoundedRect(-18, -1, 36, 46, 4).fillStyle(0xfffaf1).fillRoundedRect(-16.4, 0.6, 32.8, 42.8, 3).fillStyle([0xf7dcd8, 0xfbeec4, 0xdfead6, 0xe6dff2, 0xd8e7ef][i]).fillRect(-13.4, 4, 26.8, 29); const im = this.img(0, 19, `cust_${id}_happy`, 1); im.setScale(27 / Math.max(im.frame.width, im.frame.height))
      p.fillStyle(0xd98a9a).fillRoundedRect(-3, -6, 6, 11, 2); c.add([p, im, this.img(0, 38, 'ui_heart', 0.14)]); this.wall.push(c)
    })
  }
  setTone(tone: Tone) {
    this.tone = tone; if (!this.tint) return
    const [col, a] = { morning: [0xffe2c8, 0.5], service: [0xffffff, 0], closing: [0xffc2a4, 0.55], night: [0x8d86c9, 0.8] }[tone]
    if (a) this.tint.setFillStyle(col, 1)
    this.tweens.add({ targets: this.tint, alpha: a, duration: this.calm ? 1 : 900 })
    for (const b of this.bulbs) this.tweens.add({ targets: b, alpha: tone === 'night' ? 0.55 : tone === 'closing' ? 0.35 : 0, duration: this.calm ? 1 : 900 })
  }
  private cheer(ms: number) { this.frame(this.girl, 'girl_cheer'); this.girlH = GIRL + 8; this.hop = this.time.now; this.girlUntil = this.time.now + ms }

  private onEvent(e: GameEvent) {
    const { sound, ui } = this.d, here = ui.screen === 'shop'
    if ((e.type === 'planted' || e.type === 'harvested') && e.helper) this.hamTo = { x: plotX(e.plot) + 34, y: plotY(e.plot) + 40, until: this.time.now + 1500 }
    switch (e.type) {
      case 'planted': { const p = this.plots[e.plot]; this.float(plotX(e.plot), plotY(e.plot) - 14, '−' + e.cost, 25, 'ui_coin'); this.syncPlots(); if (here) sound.plant(); if (!this.calm) { const k = p.crop.scale; p.crop.setScale(k * 0.5); this.tweens.add({ targets: p.crop, scale: k, duration: 240, ease: 'Back.Out' }) } break }
      case 'harvested': {
        const x = plotX(e.plot), y = plotY(e.plot), now = performance.now(); if (now - this.pluckAt > 80 && here) { this.pluckAt = now; sound.harvest(Math.max(1, e.combo)) }
        // The rules are already settled; this is only the picture of it: 160 ms up, then into the basket.
        if (!this.calm) {
          const f = this.img(x, y, 'item_' + e.crop, 0.8).setDepth(505); this.tweens.chain({ targets: f, tweens: [{ y: y - 40, scale: 0.92 / ART, duration: 160, ease: 'Sine.Out' }, { x: DRAWER.x, y: DRAWER.y, scale: 0.42 / ART, duration: 260, ease: 'Sine.In' }], onComplete: () => f.destroy() })
          this.fx.emit('fx_petal', x, y - 10, { n: 4, speed: 110, up: 60, g: 260, s: 0.7, life: 0.7 })
        }
        if (!e.helper && this.time.now - this.hop > 300) this.hop = this.time.now; if (e.combo > 1) ui.combo(e.combo, x, y - 52); if (e.amount > 1) this.float(x, y - 30, '×' + e.amount, 26, 'item_' + e.crop)
        this.syncPlots(); break
      }
      case 'ripened': sound.dew(); this.fx.emit('ui_dew', plotX(e.plot), plotY(e.plot) - 40, { n: 6, speed: 60, g: 320, s: 0.3, life: 0.7 }); this.syncPlots(); break
      case 'dew': sound.dew(); this.fly('ui_dew', e.slot === undefined ? 268 : custX(e.slot), 380, 250, 34, 0.8); break
      case 'gifted': for (let i = 0; i < e.amount; i++) this.fly('item_' + e.crop, 640, 300, DRAWER.x, DRAWER.y, 0.8); break
      case 'rain': for (let i = 0; i < 60; i++) this.time.delayedCall(i * 25, () => this.fx.emit('ui_dew', Math.random() * 520, 200 + Math.random() * 60, { speed: 10, g: 520, life: 0.8, s: 0.2, spin: 0 })); break
      case 'partial': { const v = this.cust[e.slot]; this.hand(e.shelf, `prod_${e.product.recipe}_1`, e.slot, () => { if (v && !v.leaving && v.c.active) v.refresh(); sound.collect() }); break }
      case 'craftStarted': sound.craft(e.station === 'bench' ? 'bench' : 'pot'); break
      case 'craftCollected': { this.syncShelf(); const i = this.shelf[e.shelf], p = jobPos(e.station); if (here) sound.collect(); if (!i) break; if (this.calm || !here) break; i.setPosition(p.x, p.y).setDepth(505); this.tweens.add({ targets: i, x: slotX(e.shelf), y: slotY(e.shelf), duration: 420, ease: 'Cubic.InOut', onComplete: () => { i.setDepth(D.shelf + 1) } }); break }
      case 'merged': { sound.merge(); this.syncShelf(); this.fx.emit('fx_star', slotX(e.to), slotY(e.to), { n: 8, speed: 120, s: 0.7, life: 0.7 }); this.pop(this.shelf[e.to]); break }
      case 'split': sound.collect(); this.syncShelf(); break
      case 'sold': sound.deliver(false); this.syncShelf(); if (e.coins) this.coins(slotX(e.shelf), slotY(e.shelf), 3); break
      case 'orderArrived': this.cust[e.slot]?.destroy(); this.cust[e.slot] = new CustomerView(this, e.slot, e.order); this.time.delayedCall(420, () => sound.voice(e.order.customer)); break
      case 'orderSwapped': this.syncCustomers(); sound.collect(); break
      case 'refused': this.cust[e.slot]?.shake(); sound.no(); break
      case 'delivered': {
        const v = this.cust[e.slot], x = custX(e.slot)
        this.hand(e.shelf, `prod_${e.product.recipe}_${e.product.tier}`, e.slot, () => {
          if (v?.c.active) v.react(); sound.deliver(true); sound.voice(e.order.customer)
          this.coins(x, 400, Math.min(7, 3 + Math.floor(e.coins / 20))); this.fx.emit('fx_heart', x, 400, { n: 8, speed: 80, up: 60, life: 1, s: 0.8 }); this.fx.emit('fx_petal', x, 390, { n: 8, speed: 130, up: 50, g: 160, life: 1.2 })
          this.float(x, 372, '+' + e.coins, 34, 'ui_coin'); if (e.tip) this.float(x, 404, t('combo.tip', { n: e.tip }), 22)
        })
        this.cheer(1100); this.nextSpawn = this.time.now + 1500; break
      }
      case 'phase': this.syncAll(); this.select(-1); this.cancelInput(); this.setTone(e.phase === 'SERVICE' ? 'service' : e.phase === 'CLOSING' ? 'closing' : 'morning'); this.nextSpawn = this.time.now + 700; break
      case 'upgraded': if (e.what === 'plots') this.plots.forEach((p, i) => { if (i < this.core.s.plotCount && p.stage === 'locked') this.fx.emit('fx_star', plotX(i), plotY(i), { n: 5, speed: 90 }) }); this.syncPlots(); this.syncShelf(); break
      case 'story': this.syncWall(); break
      case 'decor': this.syncDecor(); { const im = this.decor[decorItem(e.id).slot]; if (im) this.fx.emit('fx_star', im.x, im.y + 20, { n: 12, speed: 160, spread: 120 }) } break
      case 'state': this.syncShelf(); break
    }
  }
  /** A gift travels from the shelf to a guest in 300 ms. */
  private hand(shelf: number, name: string, slot: number, done: () => void) {
    const f = this.img(slotX(shelf), slotY(shelf), name, PROD).setDepth(505); if (this.drag?.moved) f.setPosition(this.drag.img.x, this.drag.img.y)
    this.syncShelf(); this.tweens.add({ targets: f, x: custX(slot), y: 446, duration: this.calm ? 1 : 300, ease: 'Sine.Out', onComplete: () => { f.destroy(); done() } })
  }
  private pop(i: Img | null) { if (!i || this.calm) return; const s = PROD / ART; i.setScale(s * 0.6); this.tweens.add({ targets: i, scale: s, duration: 340, ease: 'Back.Out' }) }
  private coins(x: number, y: number, n: number) { for (let i = 0; i < n; i++) this.time.delayedCall(i * 50, () => this.fly('ui_coin', x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 30, COIN.x, COIN.y, 0.6)) }

  // ---- input: every drag has a tap that does the same ----
  protected hot(x: number, y: number) {
    const p = plotAt(x, y); if (p >= 0) return p >= this.core.s.plotCount || this.plots[p].stage !== 'bud' && this.plots[p].stage !== 'sprout' || this.d.ui.watering
    const s = slotAt(x, y); if (s >= 0) return !!this.core.s.shelf[s] || s >= this.core.s.shelfOpen
    const c = customerAt(x, y); return c >= 0 ? !!this.core.s.orders[c] : !!stationAt(x, y)
  }
  private active() { return this.core.s.phase === 'SERVICE' && !this.d.ui.paused() && !this.d.ui.waiting }
  protected down(x: number, y: number) {
    if (!this.active()) return
    const slot = slotAt(x, y)
    if (slot >= this.core.s.shelfOpen) { this.select(-1); this.wiggle(this.locks[slot]); this.d.ui.showLock('shelf'); return }
    if (slot >= 0) {
      if (this.sel >= 0 && this.sel !== slot && this.core.canMerge(this.sel, slot)) { const from = this.sel; this.select(-1); this.d.ui.askMerge(from, slot); return }
      const im = this.shelf[slot]
      if (im) { this.tweens.killTweensOf(im); im.setPosition(slotX(slot), slotY(slot)).setScale(PROD / ART); this.drag = { shelf: slot, img: im, moved: false, x, y } } else if (this.sel >= 0) { const from = this.sel; this.select(-1); this.core.moveShelf(from, slot) }
      return
    }
    const c = customerAt(x, y); if (c >= 0) { this.press = { kind: 'cust', i: c, x, y }; return }
    const st = stationAt(x, y); if (st) { this.press = { kind: 'station', i: 0, st, x, y }; return }
    this.select(-1); const p = plotAt(x, y)
    if (p >= this.core.s.plotCount) { this.wiggle(this.plots[p].soil); this.d.ui.showLock({ plot: p }); return }
    if (p >= 0 && this.d.ui.watering) { this.d.ui.water(p); return }
    this.swipe = { mode: null, combo: 0, x, y, x0: x, y0: y, seen: new Set() }; this.sweep(x, y)
  }
  protected move(x: number, y: number, held: boolean) {
    if (!held) return
    const d = this.drag
    if (d) {
      if (!d.moved && Math.hypot(x - d.x, y - d.y) > 10) { d.moved = true; d.img.setDepth(D.drag).setScale(0.66 / ART); this.select(-1); this.marks.clear() }
      if (d.moved) { d.img.setPosition(x, y - 14); this.drawMarks(d.shelf, slotAt(x, y), customerAt(x, y)) }
    } else if (this.swipe) { // fill the gap between two pointer events so fast swipes never skip a plot
      const s = this.swipe, n = Math.max(1, Math.ceil(Math.hypot(x - s.x, y - s.y) / 24)), sx = s.x, sy = s.y
      for (let i = 1; i <= n && this.swipe; i++) this.sweep(sx + ((x - sx) * i) / n, sy + ((y - sy) * i) / n)
      s.x = x; s.y = y
    }
  }
  protected up(x: number, y: number, cancelled: boolean) {
    const d = this.drag, pr = this.press, sw = this.swipe; this.press = null
    if (d) {
      const c = customerAt(x, y), slot = slotAt(x, y); let used = false
      if (d.moved && !cancelled && this.active()) { if (c >= 0 && this.core.s.orders[c]) used = this.core.deliver(c, d.shelf); else if (slot >= 0 && this.core.canMerge(d.shelf, slot)) this.d.ui.askMerge(d.shelf, slot); else if (slot >= 0) used = this.core.moveShelf(d.shelf, slot) }
      this.drag = null
      if (!used && d.img.active) this.tweens.add({ targets: d.img, x: slotX(d.shelf), y: slotY(d.shelf), scale: PROD / ART, duration: this.calm ? 1 : 170, ease: 'Back.Out', onComplete: () => { if (d.img.active) d.img.setDepth(D.shelf + 1) } })
      if (!d.moved && !cancelled) { this.select(this.sel === d.shelf ? -1 : d.shelf); this.d.sound.tap() } else this.drawMarks()
    }
    if (pr && !cancelled && this.active() && Math.hypot(x - pr.x, y - pr.y) < 30) { if (pr.kind === 'cust') this.tapCustomer(pr.i); else { this.d.sound.tap(); this.d.ui.station(pr.st!) } }
    if (sw) {
      this.swipe = null
      const p = plotAt(sw.x0, sw.y0); if (!cancelled && !sw.mode && p >= 0 && Math.hypot(x - sw.x0, y - sw.y0) < 8 && ['sprout', 'bud'].includes(this.core.stage(p))) this.float(plotX(p), plotY(p) - 20, t('sec', { n: Math.ceil(this.core.growLeft(p)) }), 26)
      this.d.ui.swipeEnded()
    }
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
    this.d.ui.guest(c)
  }
  shakeGuest(c: number) { this.cust[c]?.shake() }
  get swiping() { return !!this.swipe }
  /** A finger is in the middle of something. */
  get busy() { return !!(this.swipe || this.drag || this.press) }
  select(i: number) { if (i === this.sel && i < 0) return; this.sel = i; this.d.ui.shelfMenu(i >= 0 ? i : null); this.drawMarks() }
  /** Outlines the chosen slot, plus every place it can go. */
  private drawMarks(from = this.sel, over = -1, cust = -1) {
    const g = this.marks; g.clear(); if (from < 0) return
    const p = this.core.s.shelf[from]; if (!p) return
    const box = (i: number, col: number, w: number) => g.lineStyle(w, col, 1).strokeRoundedRect(slotX(i) - 38, slotY(i) - 26, 76, 50, 12)
    box(from, 0xa8485f, 4)
    for (let i = 0; i < BAL.shelfSlots; i++) if (this.core.canMerge(from, i)) box(i, i === over ? 0xa8485f : 0xe88fa0, i === over ? 5 : 4)
    this.cust.forEach((v, i) => { const o = this.core.s.orders[i]; if (v && !v.leaving && o && v.bubble.scale > 0.95) v.bubble.setScale(i === cust && this.core.accepts(o, p) ? 1.1 : 1) })
  }

  update(time: number, ms: number) {
    super.update(time, ms)
    const dt = Math.min(0.05, ms / 1000), now = time / 1000, calm = this.calm, core = this.core
    this.syncPlots(); if (time > this.ringAt) { this.ringAt = time + 150; this.drawRings() }
    if (!calm) for (const i of this.urgent) this.shelf[i]?.setAlpha(0.72 + 0.28 * Math.cos(now * 6))
    this.plots.forEach((p, i) => {
      if (!p.crop.visible) return
      p.crop.setRotation(calm ? 0 : Math.sin(now * 2.2 + i * 1.7) * 0.025)
      if (p.stage === 'ripe') { if (!this.tweens.isTweening(p.crop)) { const k = this.fit(i); p.crop.setScale(k, k * (calm ? 1 : 1 + 0.045 * Math.abs(Math.sin(now * 2.2 + i * 0.6)))) } p.star.setScale((calm ? 0.7 : 0.5 + 0.35 * Math.abs(Math.sin(now * 2.6 + i))) / ART) }
    })
    for (const st of KINDS) {
      const v = this.st[st], open = core.stations.includes(st), jobs = core.s.jobs[st], j = jobs[0], { x, y } = jobPos(st); v.img.setVisible(open)
      const pr = j ? core.jobProgress(st, 0) : 0, done = !!j && pr >= 1, busy = !!j && !done; v.ring.clear(); v.icon.setVisible(!!j); v.glow.setVisible(done)
      const left = busy ? core.jobLeft(st, 0) : 0, all = busy ? j.ms / 1000 : 0, s = busy ? t('sec', { n: Math.ceil(left) > all ? +all.toFixed(1) : Math.ceil(left) }) : ''; if (v.time.text !== s) v.time.setText(s)
      const m = jobs.length > 1 ? '+' + (jobs.length - 1) : ''; if (v.more.text !== m) v.more.setText(m)
      if (j) {
        v.ring.fillStyle(0xfff9f0, 1).fillCircle(x, y, 25).lineStyle(5, 0xe3c5aa, 1).strokeCircle(x, y, 25).lineStyle(6, done ? 0x7c9f7c : 0xe88fa0, 1).beginPath().arc(x, y, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pr).strokePath()
        this.frame(v.icon, `prod_${j.recipe}_1`); v.icon.setAlpha(done ? 1 : 0.7)
      }
      if (done && !v.done) this.d.sound.ready(st === 'bench' ? 'bench' : 'pot'); v.done = done
      this.frame(v.img, `station_${st}${busy ? '_on' : ''}`)
      if (busy && st !== 'bench' && !calm && time > this.steamAt) { this.steamAt = time + 280; this.fx.emit('fx_steam', stationX[st], 424, { speed: 10, up: 38, life: 1.1, s: 0.5, spread: 22, alpha: 0.6 }) }
    }
    for (const v of this.cust) if (v?.c.active && !v.leaving) { if (!calm) v.body.setScale(GUEST / ART, (GUEST + 0.014 * Math.sin(now * 2.3 + v.base)) / ART); v.showPatience(core.patience(v.order).hearts) }
    this.moveHam(time, dt)
    if (this.girlUntil && time > this.girlUntil) { this.girlUntil = 0; this.girlH = GIRL; this.frame(this.girl, 'girl_idle') }
    const up = calm ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, (time - this.hop) / 340))), gk = this.girlH / this.girl.frame.height; this.girl.setY(478 - 13 * up).setAngle(-2.5 * up).setOrigin(0.5, 1).setScale(gk, gk * (calm ? 1 : 1 + 0.008 * Math.sin(now * 2)))
    if (!calm) {
      this.cat.setScale(1 / ART, (1 + 0.03 * Math.sin(now * 1.1)) / ART); if (core.s.town.lots.mill) this.blades.rotation += dt * 0.5
      this.clouds.forEach((c, i) => { c.x += dt * (4 + i * 3); if (c.x > W + 140) c.x = -140 })
    }
    this.flies.forEach((f, i) => { const a = this.tone === 'night' ? 0.5 + 0.5 * Math.sin(now * 1.7 + i * 2) : 0; f.alpha += (a - f.alpha) * dt * 2; if (!calm && this.tone === 'night') { f.x += Math.sin(now * 0.6 + i) * dt * 16; f.y += Math.cos(now * 0.5 + i * 2) * dt * 13 } })
    this.cust.forEach((v, i) => { if (v?.leaving && !v.c.active) this.cust[i] = null })
    if (this.active() && time > this.nextSpawn) { const free = core.s.orders.findIndex((o, i) => !o && !this.cust[i]); if (free >= 0 && core.spawnOrder()) this.nextSpawn = time + 1100 }
  }
}
