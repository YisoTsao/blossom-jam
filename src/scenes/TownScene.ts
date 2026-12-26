import { ART } from '../assets'
import { CUSTOMERS } from '../core/data'
import { LOTS, type LotId, type TownEvent } from '../core/town'
import { PlaceScene, townBack, type Img } from './base'
import { SPOT } from './layout'

interface Walker { img: Img; who: string; x: number; y: number; tx: number; ty: number; wait: number; base: number }
/** Street corners the animals stroll between. */
const WAYS = [[60, 414], [300, 402], [560, 412], [820, 424], [1060, 418], [1240, 412], [150, 690], [330, 688], [620, 692], [920, 694], [1230, 688]]
export class TownScene extends PlaceScene {
  private lots!: Record<LotId, Img>; private levels: Partial<Record<LotId, number>> = {}
  private walkers: Walker[] = []
  constructor() { super('town', townBack) }
  protected build() {
    const put = (n: string, [x, y]: readonly [number, number], s: number) => this.img(x, y, n, s).setOrigin(0.5, 196 / 212).setDepth(y)
    this.lots = Object.fromEntries(LOTS.map((l) => [l, put(`town_${l}_0`, SPOT[l], 0.98)])) as Record<LotId, Img>
    put('place_shop', SPOT.shop, 0.98); put('place_kitchen', SPOT.kitchen, 0.98); put('place_greenhouse', SPOT.greenhouse, 1)
    this.img(...SPOT.board, 'place_board', 1).setOrigin(0.5, 138 / 150).setDepth(SPOT.board[1])
  }
  protected refresh() {
    for (const l of LOTS) this.level(l)
    const want = Math.min(CUSTOMERS.length, 2 + Math.floor(this.core.town.built / 3))
    while (this.walkers.length > want) this.walkers.pop()!.img.destroy()
    while (this.walkers.length < want) this.addWalker()
  }
  private addWalker() { const who = CUSTOMERS[this.walkers.length].id, [x, y] = WAYS[(this.walkers.length * 4 + 1) % WAYS.length]; this.walkers.push({ who, img: this.img(x, y, `cust_${who}_idle`, 0.4).setOrigin(0.5, 1), x, y, tx: x, ty: y, wait: Math.random() * 2, base: Math.random() * 6 }) }
  private level(l: LotId) { const n = this.core.s.town.lots[l]; if (this.levels[l] === n) return; this.levels[l] = n; this.frame(this.lots[l], `town_${l}_${n}`); this.lots[l].setOrigin(0.5, 196 / 212) }
  protected onTown(e: TownEvent) {
    if (e.type === 'built') {
      const i = this.lots[e.lot], [x, y] = SPOT[e.lot]; this.refresh()
      i.setScale(1.02 / ART, 0.7 / ART); this.tweens.add({ targets: i, scaleX: 0.98 / ART, scaleY: 0.98 / ART, duration: 620, ease: 'Back.Out' })
      this.fx.emit('fx_star', x, y - 90, { n: 16, speed: 190, spread: 150, life: 1, s: 1 }); this.fx.emit('fx_petal', x, y - 120, { n: 18, speed: 180, up: 80, g: 220, life: 1.6 })
      for (const w of this.walkers) this.cheer(w)
    }
    if (e.type === 'petals') for (let i = 0; i < Math.min(6, e.amount); i++) this.time.delayedCall(i * 80, () => this.fly('ui_petal', SPOT.board[0], SPOT.board[1] - 80, 170, 34))
  }
  private cheer(w: Walker) { w.wait = 1.6; this.frame(w.img, `cust_${w.who}_happy`); w.img.setOrigin(0.5, 1); this.time.delayedCall(1500, () => { if (!w.img.active) return; this.frame(w.img, `cust_${w.who}_idle`); w.img.setOrigin(0.5, 1) }) }
  update(time: number, delta: number) {
    super.update(time, delta); const dt = Math.min(0.05, delta / 1000), party = this.core.town.finished
    for (const w of this.walkers) {
      const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy), go = w.wait <= 0 && d > 3
      if (w.wait > 0) w.wait -= dt
      else if (go) { w.x += (dx / d) * 42 * dt; w.y += (dy / d) * 42 * dt; w.img.setFlipX(dx < 0) }
      else { w.wait = 1 + Math.random() * 3; if (party) this.cheer(w); const near = WAYS.filter(([, y]) => (y > 550) === (w.y > 550)), n = near[Math.floor(Math.random() * near.length)]; w.tx = n[0] + (Math.random() - 0.5) * 50; w.ty = n[1] + (Math.random() - 0.5) * 12 }
      const hop = this.calm ? 0 : Math.abs(Math.sin(time / 170 + w.base)) * (go ? 7 : party ? 5 : 0)
      w.img.setPosition(w.x, w.y - hop).setDepth(w.y)
    }
    if (party && !this.calm && Math.random() < dt * 3) this.fx.emit('fx_star', Math.random() * 1280, 130 + Math.random() * 380, { n: 5, speed: 80, life: 1, s: 0.9 })
  }
}
