import Phaser from 'phaser'
import { ART, frameOf } from '../assets'
interface P { img: Phaser.GameObjects.Image; vx: number; vy: number; g: number; spin: number; life: number; max: number; s: number; on: boolean; fade: number }
/** One pool of at most 80 sprites for every effect in the scene. */
export class Particles {
  private pool: P[] = []
  constructor(private scene: Phaser.Scene, private depth: number) {}
  emit(frame: string, x: number, y: number, o: { n?: number; speed?: number; up?: number; g?: number; life?: number; s?: number; spread?: number; vx?: number; spin?: number; alpha?: number } = {}) {
    for (let k = 0; k < (o.n ?? 1); k++) {
      let p = this.pool.find((q) => !q.on)
      if (!p) { if (this.pool.length >= 80) return; p = { img: this.scene.add.image(0, 0, 'a0').setDepth(this.depth), vx: 0, vy: 0, g: 0, spin: 0, life: 0, max: 1, s: 1, on: false, fade: 1 }; this.pool.push(p) }
      const a = Math.random() * Math.PI * 2, v = (o.speed ?? 80) * (0.4 + Math.random() * 0.6)
      p.on = true; p.vx = Math.cos(a) * v + (o.vx ?? 0); p.vy = Math.sin(a) * v - (o.up ?? 0); p.g = o.g ?? 0; p.spin = (Math.random() - 0.5) * (o.spin ?? 3); p.life = 0; p.max = (o.life ?? 0.8) * (0.7 + Math.random() * 0.5); p.s = ((o.s ?? 1) * (0.7 + Math.random() * 0.5)) / ART; p.fade = o.alpha ?? 1
      const sp = o.spread ?? 0
      p.img.setTexture('a' + frameOf(frame)!.page, frame).setPosition(x + (Math.random() - 0.5) * sp, y + (Math.random() - 0.5) * sp).setVisible(true).setRotation(0).setAlpha(0).setScale(p.s * 0.7)
    }
  }
  update(dt: number) {
    for (const p of this.pool) if (p.on) {
      p.life += dt; const k = p.life / p.max
      if (k >= 1) { p.on = false; p.img.setVisible(false); continue }
      p.vy += p.g * dt; p.img.x += p.vx * dt; p.img.y += p.vy * dt; p.img.rotation += p.spin * dt
      p.img.setAlpha(p.fade * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85)).setScale(p.s * (0.7 + 0.3 * Math.min(1, k * 5)))
    }
  }
}
