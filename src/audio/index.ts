/** All sound is synthesised at runtime, so there is no audio to download or license. */
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const midi = (n: string) => N[n[0]] + (Number(n[1]) + 1) * 12
const A1 = 'E5 2 G5 2 A5 1 G5 1 E5 2|C5 2 E5 2 D5 1 C5 1 A4 2|A4 2 C5 2 F5 2 E5 2|D5 4 - 2 G4 2|E5 2 G5 2 C6 2 B5 1 A5 1|G5 3 E5 1 B4 2 E5 2|F5 2 E5 1 D5 1 C5 2 A4 2|'
const PART = {
  I: { m: '- 8|- 8|- 8|G4 2 A4 2 B4 2 D5 2', c: 'C Am F G' },
  A: { m: A1 + 'D5 3 E5 1 D5 2 - 2', c: 'C Am F G C Em F G' },
  E: { m: A1 + 'C5 5 - 3', c: 'C Am F G C Em F C' },
  B: { m: 'A5 2 F5 2 C5 2 F5 2|B5 2 G5 2 D5 2 G5 2|G5 2 B5 1 A5 1 G5 2 E5 2|A5 3 G5 1 E5 2 C5 2|A4 1 C5 1 F5 2 E5 2 D5 2|D5 2 E5 1 D5 1 B4 2 G4 2|C5 2 E5 2 G5 2 E5 2|D5 4 - 4', c: 'F G Em Am F G C G' },
}
const CH: Record<string, number[]> = { C: [60, 64, 67, 72], Am: [57, 64, 69, 72], F: [57, 60, 65, 69], G: [59, 62, 67, 71], Em: [59, 64, 67, 71] }
interface Ev { at: number; note: number; len: number; kind: 'uke' | 'box' | 'bass'; v: number }
function compose(order: (keyof typeof PART)[]) {
  const ev: Ev[] = []; let bar = 0
  for (const p of order) {
    const chords = PART[p].c.split(' ')
    PART[p].m.split('|').forEach((b, i) => {
      const x = b.split(' '); let at = 0
      for (let k = 0; k < x.length; k += 2) { const len = Number(x[k + 1]); if (x[k] !== '-') ev.push({ at: bar * 8 + at, note: midi(x[k]), len, kind: 'box', v: 1 }); at += len }
      const c = CH[chords[i]]
      ev.push({ at: bar * 8, note: c[0] - 12, len: 6, kind: 'bass', v: 0.8 })
      for (const [s, up, v] of [[0, 0, 1], [3, 1, 0.55], [4, 0, 0.7], [6, 0, 0.8], [7, 1, 0.5]] as const) (up ? [...c].reverse() : c).forEach((n, j) => ev.push({ at: bar * 8 + s + j * 0.07, note: n, len: 2, kind: 'uke', v }))
      bar++
    })
  }
  return { ev: ev.sort((a, b) => a.at - b.at), len: bar * 8 }
}
const DAY = compose(['I', 'A', 'A', 'B', 'E']) // 36 bars at 88 BPM = 98 seconds
const NIGHT = compose(['E', 'B'])

export class Sound {
  private ctx: AudioContext | null = null
  private music!: GainNode; private sfx!: GainNode; private master!: GainNode; private duck!: GainNode
  private strings = new Map<number, AudioBuffer>()
  private noise!: AudioBuffer
  private song: 'day' | 'night' = 'day'; private step = 0; private startAt = 0; private loop = 0; private timer = 0
  private vol = { music: 0.6, sfx: 0.9 }; private hush = { platform: false, ad: false, away: false }
  /** Browsers only allow audio after a touch, so call this from pointerdown. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return }
    try { this.ctx = new AudioContext() } catch { return }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.connect(c.destination)
    this.master = c.createGain(); this.master.connect(comp); this.duck = c.createGain(); this.duck.connect(this.master)
    this.music = c.createGain(); this.music.connect(this.duck); this.sfx = c.createGain(); this.sfx.connect(this.master)
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.apply(); this.play(this.song)
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume() })
  }
  setVolumes(music: number, sfx: number) { this.vol = { music, sfx }; this.apply() }
  setPlatformMute(m: boolean) { this.hush.platform = m; this.apply() }
  /** The window is open but something else has the focus. */
  setAway(m: boolean) { this.hush.away = m; this.apply() }
  setAdMute(m: boolean) { this.hush.ad = m; this.apply() }
  private apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.hush.platform || this.hush.ad || this.hush.away ? 0 : 1, t, 0.05); this.music.gain.setTargetAtTime(this.vol.music * 0.42, t, 0.05); this.sfx.gain.setTargetAtTime(this.vol.sfx * 0.6, t, 0.02) }
  play(song: 'day' | 'night') {
    if (song === this.song && this.timer) return
    this.song = song; if (!this.ctx) return
    clearInterval(this.timer); this.step = 0; this.loop = 0
    const t = this.ctx.currentTime; this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(0.0001, t); this.duck.gain.linearRampToValueAtTime(1, t + 1); this.startAt = t + 0.15
    this.timer = window.setInterval(() => this.schedule(), 90)
  }
  private schedule() {
    const c = this.ctx!; if (c.state !== 'running') return
    const s = this.song === 'day' ? DAY : NIGHT, e = this.song === 'day' ? 60 / 88 / 2 : 60 / 58 / 2
    // After a long background sleep skip ahead instead of firing every missed note.
    for (;;) {
      const v = s.ev[this.step], at = this.startAt + (this.loop * s.len + v.at) * e
      if (at > c.currentTime + 0.35) break
      if (at > c.currentTime - 0.05) this.note(v, Math.max(at, c.currentTime), e)
      if (++this.step >= s.ev.length) { this.step = 0; this.loop++ }
    }
  }
  private note(v: Ev, at: number, e: number) {
    if (this.song === 'night') { if (v.kind === 'uke') { if (v.at % 8 < 0.5 || (v.at % 8 >= 4 && v.at % 8 < 4.3)) this.piano(v.note, at, 0.1) } else this.piano(v.kind === 'bass' ? v.note : v.note - 12, at, v.kind === 'bass' ? 0.16 : 0.24); return }
    if (v.kind === 'uke') this.pluck(v.note, at, 0.17 * v.v)
    else if (v.kind === 'bass') this.pluck(v.note, at, 0.32)
    else this.chime(v.note + 12, at, 0.13, Math.max(0.7, v.len * e * 1.6), this.music)
  }
  private env(g: GainNode, at: number, peak: number, dur: number, a = 0.005) { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + dur) }
  private pluck(n: number, at: number, v: number) { // Karplus-Strong nylon string
    const c = this.ctx!; let b = this.strings.get(n)
    if (!b) {
      const sr = c.sampleRate, p = Math.round(sr / hz(n)), L = Math.floor(sr * 1.1); b = c.createBuffer(1, L, sr); const d = b.getChannelData(0); let last = 0
      for (let i = 0; i < p; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = last }
      for (let i = p; i < L; i++) d[i] = 0.4965 * (d[i - p] + d[i - p + 1 < i ? i - p + 1 : i - p])
      let m = 0; for (let i = 0; i < L; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < L; i++) d[i] = (d[i] / m) * (i > L - 2000 ? (L - i) / 2000 : 1)
      this.strings.set(n, b)
    }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(this.music); s.start(at)
  }
  private osc(type: OscillatorType, f: number, at: number, dur: number, peak: number, out: AudioNode, to?: number, a = 0.005) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur * 0.8); this.env(g, at, peak, dur, a); o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.02) }
  private chime(n: number, at: number, v: number, dur: number, out: AudioNode) { const f = hz(n); this.osc('sine', f, at, dur, v, out); this.osc('sine', f * 3.01, at, dur * 0.4, v * 0.22, out); this.osc('sine', f * 5.4, at, dur * 0.15, v * 0.1, out) }
  private piano(n: number, at: number, v: number) { const f = hz(n); this.osc('triangle', f, at, 2.4, v, this.music, undefined, 0.012); this.osc('sine', f * 2, at, 1.4, v * 0.3, this.music, undefined, 0.012) }
  private hiss(at: number, dur: number, f: number, v: number, to?: number) { const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.setValueAtTime(f, at); if (to) b.frequency.exponentialRampToValueAtTime(to, at + dur); b.Q.value = 1.2; this.env(g, at, v, dur, dur * 0.25); s.connect(b).connect(g).connect(this.sfx); s.start(at, Math.random() * 0.4, dur + 0.05) }
  private get on() { return !!this.ctx && this.ctx.state === 'running' }
  private get t() { return this.ctx!.currentTime + 0.005 }
  harvest(combo: number) { if (!this.on) return; const f = hz([72, 74, 76, 79, 81, 84, 86, 88][Math.min(combo, 8) - 1]); this.osc('sine', f * 0.55, this.t, 0.13, 0.5, this.sfx, f * 1.15); this.osc('sine', f * 2, this.t + 0.03, 0.09, 0.12, this.sfx) }
  plant() { if (!this.on) return; this.osc('sine', 260, this.t, 0.09, 0.3, this.sfx, 150); this.hiss(this.t, 0.07, 900, 0.12) }
  tap() { if (this.on) this.osc('triangle', 620, this.t, 0.06, 0.2, this.sfx, 820) }
  craft(st: 'bench' | 'pot') { if (!this.on) return; if (st === 'bench') { this.hiss(this.t, 0.09, 3200, 0.3); this.hiss(this.t + 0.13, 0.09, 3800, 0.3) } else for (let i = 0; i < 4; i++) this.osc('sine', 240 + i * 60, this.t + i * 0.07, 0.09, 0.22, this.sfx, 420 + i * 70) }
  ready(st: 'bench' | 'pot') { if (this.on) this.chime(st === 'bench' ? 91 : 86, this.t, 0.4, 0.9, this.sfx) }
  collect() { if (this.on) { this.chime(84, this.t, 0.25, 0.4, this.sfx); this.chime(88, this.t + 0.06, 0.25, 0.5, this.sfx) } }
  merge() { if (!this.on) return; this.hiss(this.t, 0.22, 700, 0.35, 3600); [79, 84, 88, 91].forEach((n, i) => this.chime(n, this.t + 0.14 + i * 0.07, 0.25, 0.7, this.sfx)) }
  dew() { if (this.on) { this.chime(93, this.t, 0.3, 0.8, this.sfx); this.chime(100, this.t + 0.09, 0.2, 0.9, this.sfx) } }
  no() { if (this.on) { this.osc('triangle', 330, this.t, 0.1, 0.22, this.sfx, 280); this.osc('triangle', 260, this.t + 0.1, 0.14, 0.2, this.sfx, 220) } }
  deliver(right: boolean) { if (!this.on) return; const t = this.t; this.osc('square', 180, t, 0.05, 0.12, this.sfx, 90); this.hiss(t, 0.05, 1500, 0.4); [96, 100, 103].forEach((n, i) => this.chime(n, t + 0.09 + i * 0.055, 0.2, 0.35, this.sfx)); if (right) [72, 76, 79, 84].forEach((n) => { this.osc('triangle', hz(n), t + 0.2, 1.1, 0.13, this.sfx, undefined, 0.12); this.osc('sine', hz(n) * 1.004, t + 0.2, 1.1, 0.1, this.sfx, undefined, 0.12) }) }
  voice(id: string) {
    if (!this.on) return; const t = this.t
    const say = (type: OscillatorType, f: number[], d: number, v: number, at = t) => { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1900; o.type = type; o.frequency.setValueAtTime(f[0], at); f.slice(1).forEach((x, i) => o.frequency.linearRampToValueAtTime(x, at + (d * (i + 1)) / (f.length - 1))); this.env(g, at, v, d, d * 0.2); o.connect(l).connect(g).connect(this.sfx); o.start(at); o.stop(at + d + 0.05) }
    if (id === 'mochi') say('sawtooth', [520, 760, 560], 0.34, 0.16)
    else if (id === 'bruno') { say('triangle', [170, 215, 180], 0.2, 0.4); say('triangle', [200, 230, 190], 0.18, 0.3, t + 0.2) }
    else if (id === 'poppy') { say('triangle', [900, 1250], 0.08, 0.26); say('triangle', [1050, 1400], 0.08, 0.26, t + 0.11) }
    else if (id === 'duck') { say('sawtooth', [420, 300], 0.1, 0.17); say('sawtooth', [440, 310], 0.1, 0.17, t + 0.13) }
    else if (id === 'lamb') say('sawtooth', [430, 470, 420, 465, 410, 440, 390], 0.4, 0.13)
    else say('triangle', id === 'fox' ? [600, 820, 700] : [1100, 1300, 1150], 0.16, 0.24)
  }
  fanfare() { if (this.on) [72, 76, 79, 84, 88].forEach((n, i) => this.chime(n + 12, this.t + i * 0.1, 0.26, 0.9, this.sfx)) }
}
