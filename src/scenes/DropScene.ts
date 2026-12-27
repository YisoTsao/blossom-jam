import type Phaser from 'phaser'
import { ART } from '../assets'
import { POT, RADII, clampX } from '../core/drop'
import { PlaceScene, backsFor, type Img } from './base'

export class DropScene extends PlaceScene {
  private sprites = new Map<number, Img>(); private popped = new Map<number, number>()
  private held!: Img; private heldTier = -1; private guide!: Phaser.GameObjects.Graphics
  private aim = 640; private readyAt = 0; private chain = 0; private chainAt = 0
  private keys = { left: false, right: false }
  constructor() { super('drop') }
  private get run() { return this.core.s.town.runs.drop }
  protected build() {
    this.guide = this.add.graphics().setDepth(10); this.held = this.img(640, POT.dropY, 'fruit_0').setDepth(30)
    this.layer(backsFor('drop', 0)[0], 0, 0)
    this.img(640, 424, 'jar_back').setDepth(4); this.img(640, 424, 'jar_front').setDepth(60)
    this.img(316, 700, 'bust_fox', 0.9).setOrigin(0.5, 1).setDepth(70); this.img(972, 712, 'cust_duck_happy', 1.25).setOrigin(0.5, 1).setDepth(70)
    const key = (e: KeyboardEvent, on: boolean) => {
      if (this.d.ui.screen !== 'drop' || this.d.ui.blocked()) return
      const k = e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : null
      if (k) { this.keys[k] = on; e.preventDefault() }
      if (on && !e.repeat && (e.key === ' ' || e.key === 'ArrowDown') && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); this.drop() }
    }
    addEventListener('keydown', (e) => key(e, true)); addEventListener('keyup', (e) => key(e, false)); addEventListener('blur', () => { this.keys.left = this.keys.right = false })
  }
  protected refresh() { this.keys.left = this.keys.right = false; for (const s of this.sprites.values()) s.destroy(); this.sprites.clear(); this.popped.clear(); this.heldTier = -1; this.readyAt = 0 }
  restart() { this.refresh() }
  protected down(x: number) { this.aim = x }
  protected move(x: number) { if (x > 0) this.aim = x }
  protected up(x: number, _y: number, cancelled: boolean) { if (cancelled) return; this.aim = x; this.drop() }
  private drop() {
    const r = this.run; if (!r || r.over || this.time.now < this.readyAt) return
    this.core.town.dropAt(this.aim); this.readyAt = this.time.now + 480; this.d.sound.plant(); this.d.ui.placeHud()
  }
  shaken() { if (!this.calm) this.cameras.main.shake(320, 0.006); this.d.sound.craft('pot') }
  update(time: number, delta: number) {
    super.update(time, delta); const r = this.run, dt = Math.min(0.05, delta / 1000); if (!r) return
    if (!this.d.ui.blocked()) {
      if (this.keys.left) this.aim -= 420 * dt; if (this.keys.right) this.aim += 420 * dt
      for (const e of this.core.town.stepDrop(dt)) {
        if (e.type === 'over') { this.d.sound.no(); break }
        this.chain = time - this.chainAt < 900 ? this.chain + 1 : 1; this.chainAt = time
        this.d.sound.harvest(Math.min(8, e.tier)); if (e.tier >= 6) this.d.sound.merge()
        this.float(e.x, e.y - RADII[e.tier] * 0.4, '+' + e.points + (this.chain > 1 ? `  ×${this.chain}` : ''), 26 + e.tier * 2)
        this.fx.emit('fx_star', e.x, e.y, { n: 5 + e.tier, speed: 90 + e.tier * 18, life: 0.7, s: 0.8 }); if (e.tier >= 5) this.fx.emit('fx_petal', e.x, e.y, { n: 12, speed: 200, up: 60, g: 260, life: 1.2 })
        const made = r.fruits.at(-1); if (made && made.tier === e.tier) this.popped.set(made.id, time)
        this.d.ui.placeHud()
      }
    }
    const live = new Set<number>()
    for (const f of r.fruits) {
      live.add(f.id); let s = this.sprites.get(f.id); if (!s) { s = this.img(f.x, f.y, 'fruit_' + f.tier).setDepth(20); this.sprites.set(f.id, s) }
      const k = Math.min(1, (time - (this.popped.get(f.id) ?? -1e9)) / 260), grow = this.calm || k >= 1 ? 1 : 0.62 + 0.38 * k + 0.16 * Math.sin(k * Math.PI)
      s.setPosition(f.x, f.y).setRotation(f.a).setScale(grow / ART)
    }
    for (const [id, s] of this.sprites) if (!live.has(id)) { s.destroy(); this.sprites.delete(id); this.popped.delete(id) }
    const ready = !r.over && time >= this.readyAt, x = clampX(this.aim, r.next)
    if (this.heldTier !== r.next) { this.heldTier = r.next; this.frame(this.held, 'fruit_' + r.next) }
    this.held.setVisible(!r.over).setPosition(x, POT.dropY).setAlpha(ready ? 1 : 0.35)
    const g = this.guide.clear(), hot = r.danger > 0, blink = hot && !this.calm ? 0.5 + 0.5 * Math.abs(Math.sin(time / 110)) : 0.8
    g.lineStyle(hot ? 5 : 3, hot ? 0xd9536f : 0xe88fa0, hot ? blink : 0.55); for (let i = POT.x + 8; i < POT.x + POT.w - 12; i += 24) g.lineBetween(i, POT.line, i + 13, POT.line)
    if (ready) { g.fillStyle(0x6d544c, 0.22); for (let y = POT.dropY + RADII[r.next] + 10; y < POT.floor; y += 20) g.fillCircle(x, y, 2.6) }
  }
}
