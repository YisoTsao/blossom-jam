import { ART } from '../assets'
import type { TownEvent } from '../core/town'
import { PlaceScene, backsFor, type Img } from './base'
/** The letter table. Everything the player reads or presses is in the HUD; this is the room around it. */
export class DeskScene extends PlaceScene {
  private guest!: Img; private gift!: Img; private size = 1
  constructor() { super('desk') }
  protected build() {
    this.layer(backsFor('desk', 0)[0], 0, 0)
    this.img(900, 496, 'girl_desk', 1).setOrigin(0.5, 1).setDepth(20); this.guest = this.img(560, 492, 'cust_poppy_idle').setOrigin(0.5, 1).setDepth(18)
    this.img(720, 530, 'checkcloth', 0.92).setDepth(30); this.gift = this.img(720, 540, 'prod_spring_posy_1', 1.35).setOrigin(0.5, 0.86).setDepth(40)
  }
  protected refresh() { this.who(false) }
  private who(happy: boolean) {
    const id = this.d.ui.letterWho; this.guest.setVisible(!!id); this.gift.setVisible(!!id); if (!id) return
    const bust = id === 'poppy' || id === 'fox' || (id === 'duck' && !happy); this.frame(this.guest, bust && !happy ? 'bust_' + id : `cust_${id}_${happy ? 'happy' : 'idle'}`); this.guest.setOrigin(0.5, 1); this.size = Math.min(1.5, 200 / (this.guest.frame.height / ART))
    this.guest.setScale(this.size / ART)
  }
  setGift(id: string) { if (!this.gift || !id) return; if (!this.guest.visible) this.refresh(); this.frame(this.gift, `prod_${id}_1`) }
  protected onTown(e: TownEvent) {
    if (e.type !== 'answered') return
    this.who(true); this.fx.emit('fx_heart', 560, 380, { n: 14, speed: 110, up: 80, life: 1.3 }); this.fx.emit('fx_petal', 720, 460, { n: 16, speed: 160, up: 80, g: 180, life: 1.6 })
    if (!this.calm) this.tweens.add({ targets: this.gift, x: 580, y: 480, scale: 0.8 / ART, duration: 420, ease: 'Sine.InOut', onComplete: () => this.gift.setPosition(720, 540).setScale(1.35 / ART).setVisible(false) }); else this.gift.setVisible(false)
  }
  update(time: number, delta: number) { super.update(time, delta); if (!this.calm) this.guest.setScale(this.size / ART, (this.size * (1 + 0.012 * Math.sin(time / 420))) / ART) }
}
