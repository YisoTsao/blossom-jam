import type Phaser from 'phaser'
import { ART } from '../assets'
import { COLORS, N, fits, fullLines, sizeOf, type Piece } from '../core/blocks'
import { t } from '../i18n'
import { PlaceScene, backsFor, type Img } from './base'
import { GRID, HAND } from './layout'

const at = (i: number) => [GRID.x + (i % N) * GRID.cell + 32, GRID.y + Math.floor(i / N) * GRID.cell + 32] as const
export class BlocksScene extends PlaceScene {
  private cells: { img: Img | null; star: Img | null; key: number }[] = Array.from({ length: N * N }, () => ({ img: null, star: null, key: 0 }))
  private hand: (Phaser.GameObjects.Container | null)[] = [null, null, null]; private shown: (Piece | null)[] = [null, null, null]
  private ghost!: Phaser.GameObjects.Graphics; private slots!: Phaser.GameObjects.Graphics
  private drag: { k: number; moved: boolean; x: number; y: number; lift: number } | null = null; private sel = -1
  constructor() { super('blocks') }
  private get run() { return this.core.s.town.runs.blocks }
  protected build() { this.layer(backsFor('blocks', 0)[0], 0, 0); this.slots = this.add.graphics().setDepth(5); this.ghost = this.add.graphics().setDepth(25) }
  protected refresh() { this.drag = null; this.sel = -1; this.ghost.clear(); this.shown = [null, null, null]; for (const h of this.hand) h?.destroy(); this.hand = [null, null, null]; this.sync() }
  restart() { this.refresh() }
  /** Draws whatever changed on the bed and in the hand. */
  sync() {
    const r = this.run; if (!r) return
    r.grid.forEach((c, i) => {
      const s = this.cells[i]; if (s.key === c) return
      s.img?.destroy(); s.star?.destroy(); s.img = s.star = null; s.key = c; if (!c) return
      const [x, y] = at(i); s.img = this.img(x, y, 'tile_' + COLORS[(c % 10) - 1], 0.98).setDepth(20); if (c > 10) s.star = this.img(x + 15, y - 15, 'tile_star', 0.8).setDepth(21)
    })
    r.hand.forEach((p, k) => { if (this.shown[k] === p) return; this.shown[k] = p; this.hand[k]?.destroy(); this.hand[k] = null; if (!p) return; const c = this.piece(p); this.hand[k] = c; this.rest(k); if (!this.calm) { c.setScale(0); this.tweens.add({ targets: c, scale: HAND.k, delay: k * 70, duration: 300, ease: 'Back.Out' }) } })
    this.drawSlots()
  }
  private piece(p: Piece) {
    const { w, h } = sizeOf(p), list = p.cells.flatMap(([x, y], i) => { const px = (x - w / 2 + 0.5) * GRID.cell, py = (y - h / 2 + 0.5) * GRID.cell, b = this.img(px, py, 'tile_' + COLORS[p.color], 0.98); return i === p.star ? [b, this.img(px + 15, py - 15, 'tile_star', 0.8)] : [b] })
    return this.add.container(0, 0, list).setDepth(30)
  }
  private rest(k: number) { this.hand[k]?.setPosition(HAND.x, HAND.y[k]).setScale(HAND.k).setDepth(30) }
  private drawSlots() {
    const g = this.slots.clear(), r = this.run; if (!r) return
    HAND.y.forEach((y, k) => { const p = r.hand[k], can = !!p && r.grid.some((_, i) => fits(r.grid, p, i % N, Math.floor(i / N))), on = this.sel === k
      g.fillStyle(0x6d544c, 1).fillRoundedRect(HAND.x - HAND.w / 2 - 3, y - HAND.h / 2 - 3, HAND.w + 6, HAND.h + 6, 27).fillStyle(on ? 0xfff3cf : 0xfff9f0, 1).fillRoundedRect(HAND.x - HAND.w / 2, y - HAND.h / 2, HAND.w, HAND.h, 24)
      if (on) g.lineStyle(5, 0xa8485f, 1).strokeRoundedRect(HAND.x - HAND.w / 2 - 3, y - HAND.h / 2 - 3, HAND.w + 6, HAND.h + 6, 27)
      this.hand[k]?.setAlpha(can ? 1 : 0.35) })
  }
  private slotOf(x: number, y: number) { return Math.abs(x - HAND.x) < HAND.w / 2 + 10 ? HAND.y.findIndex((v) => Math.abs(y - v) < HAND.h / 2 + 4) : -1 }
  /** Top left cell for a piece whose middle is at x, y. */
  private target(p: Piece, x: number, y: number) { const { w, h } = sizeOf(p); return [Math.round((x - GRID.x) / GRID.cell - w / 2), Math.round((y - GRID.y) / GRID.cell - h / 2)] as const }
  private preview(k: number, x: number, y: number) {
    const r = this.run!, p = r.hand[k], g = this.ghost.clear(); if (!p) return
    const [cx, cy] = this.target(p, x, y); if (!fits(r.grid, p, cx, cy)) return
    const after = [...r.grid]; for (const [a, b] of p.cells) after[(cy + b) * N + cx + a] = 1
    const { rows, cols } = fullLines(after), box = (i: number, j: number, w: number, h: number) => g.fillRoundedRect(GRID.x + i * GRID.cell + 2, GRID.y + j * GRID.cell + 2, w * GRID.cell - 4, h * GRID.cell - 4, 13)
    g.fillStyle(0xfce8a6, 0.6); for (const i of rows) box(0, i, N, 1); for (const i of cols) box(i, 0, 1, N)
    g.fillStyle(0xfff9f0, 0.72); for (const [a, b] of p.cells) box(cx + a, cy + b, 1, 1)
  }
  protected down(x: number, y: number, touch: boolean) {
    const r = this.run; if (!r || r.over) return
    const k = this.slotOf(x, y); if (k >= 0 && r.hand[k]) { const c = this.hand[k]!; this.tweens.killTweensOf(c); this.drag = { k, moved: false, x, y, lift: touch ? 96 : 0 }; this.d.sound.tap(); return }
    if (this.sel >= 0 && r.hand[this.sel]) { const s = this.sel; this.sel = -1; this.put(s, x, y) }
  }
  protected move(x: number, y: number) {
    const d = this.drag; if (!d) { if (this.sel >= 0) this.preview(this.sel, x, y); return }
    if (!d.moved && Math.hypot(x - d.x, y - d.y) < 8) return
    if (!d.moved) { d.moved = true; this.sel = -1; this.drawSlots() }
    this.hand[d.k]?.setPosition(x, y - d.lift).setScale(1).setDepth(60).setAlpha(0.94); this.preview(d.k, x, y - d.lift)
  }
  protected up(x: number, y: number, cancelled: boolean) {
    const d = this.drag; if (!d) return; this.drag = null
    if (!d.moved) { this.sel = this.sel === d.k ? -1 : d.k; this.rest(d.k); this.ghost.clear(); this.drawSlots(); return }
    if (cancelled) { this.rest(d.k); this.ghost.clear(); this.drawSlots() } else this.put(d.k, x, y - d.lift)
  }
  private put(k: number, x: number, y: number) {
    const r = this.run!, p = r.hand[k]!, [cx, cy] = this.target(p, x, y), before = [...r.grid], res = this.core.town.place(k, cx, cy)
    this.ghost.clear()
    if (!res) { if (Math.abs(x - 640) < 290) this.d.sound.no(); this.rest(k); this.drawSlots(); return }
    this.d.sound.plant()
    // Cleared tiles are already gone from the bed, so copies of them play the blooming.
    res.cleared.forEach(({ i, cell }, n) => {
      const [px, py] = at(i), f = this.img(px, py, 'tile_' + COLORS[((before[i] || cell) % 10) - 1], 0.98).setDepth(40)
      this.tweens.add({ targets: f, scale: 1.18 / ART, duration: 90, delay: this.calm ? 0 : n * 14, onComplete: () => this.tweens.add({ targets: f, scale: 0, angle: this.calm ? 0 : 60, duration: 190, onComplete: () => f.destroy() }) })
      if (!this.calm) this.time.delayedCall(n * 14, () => this.fx.emit(n % 2 ? 'fx_petal' : 'fx_star', px, py, { n: 2, speed: 110, up: 40, g: 180, life: 0.9 }))
      if (cell > 10) this.fly('ui_petal', px, py, 170, 34, 0.8)
    })
    if (res.lines) {
      this.d.sound.harvest(Math.min(8, res.streak + res.lines)); if (res.lines > 1 || res.streak > 2) this.d.sound.merge()
      const mx = res.cleared.reduce((a, c) => a + at(c.i)[0], 0) / res.cleared.length, my = res.cleared.reduce((a, c) => a + at(c.i)[1], 0) / res.cleared.length
      this.float(mx, my, '+' + res.points, 44 + res.lines * 6); if (res.streak > 1) this.float(mx, my + 46, t('blocks.combo', { n: res.streak }), 30)
      if (res.clean) { this.float(640, 220, t('blocks.clean'), 40); this.d.sound.fanfare() }
    }
    this.sync(); this.d.ui.placeHud()
  }
}
