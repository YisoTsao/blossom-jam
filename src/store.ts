import { SAVE_VERSION, newGame, parseSave } from './core/save'
import type { SaveV5 } from './core/types'
import type { Storage } from './platform'

export const KEY = 'blossom-jam-save-v4'
/** Versions 1 to 3 lived here. This version reads it once and never writes to it, so it doubles as a backup. */
export const OLD_KEY = 'blossom-jam-save'
export const DAMAGED = KEY + '-damaged', DAILY = KEY + '-backup', OTHER = KEY + '-other'
export type LoadState = 'new' | 'ok' | 'updated' | 'damaged' | 'future' | 'unavailable'
export interface Loaded { state: LoadState; save: SaveV5 | null; from?: number; backup?: SaveV5 }
export type SaveState = 'saved' | 'dirty' | 'failed' | 'conflict' | 'practice'
/** What the player needs to tell two saves apart. */
export const brief = (s: SaveV5) => ({ day: s.run.day, coins: s.run.coins, petals: s.run.town.petals, at: s.savedAt })

/**
 * Reads and writes one save. Rules: nothing is written before something was read; a save that could not be
 * read is never overwritten; and a newer save written by another tab or device is never silently replaced.
 */
export class Store {
  state: SaveState = 'saved'
  /** The newer save found in storage while this one was running. */
  other: SaveV5 | null = null
  private revision = 0
  private ready = false
  private listeners: ((s: SaveState) => void)[] = []
  constructor(private disk: Storage, private now: () => number = Date.now) {}
  on(f: (s: SaveState) => void) { this.listeners.push(f) }
  private set(s: SaveState) { if (s === this.state) return; this.state = s; for (const f of this.listeners) f(s) }

  load(): Loaded {
    const a = this.disk.read(KEY)
    if (!a.ok) return { state: 'unavailable', save: null }
    if (a.value !== null) {
      const p = parseSave(a.value, this.now())
      if (p.state === 'ok') { this.revision = p.save.revision; this.ready = true; if (p.from < SAVE_VERSION) this.disk.write(KEY + '-from' + p.from, a.value); return { state: 'ok', save: p.save, from: p.from } }
      if (p.state === 'future') return { state: 'future', save: null }
      const b = this.disk.read(DAILY), q = b.ok && b.value ? parseSave(b.value, this.now()) : null
      return { state: 'damaged', save: null, ...(q?.state === 'ok' ? { backup: q.save } : {}) }
    }
    const b = this.disk.read(OLD_KEY)
    if (!b.ok) return { state: 'unavailable', save: null }
    if (b.value === null) { this.ready = true; return { state: 'new', save: null } }
    const p = parseSave(b.value, this.now())
    if (p.state !== 'ok') return { state: p.state, save: null }
    this.ready = true; return { state: 'updated', save: p.save, from: p.from }
  }
  /** The player chose how to go on after a save could not be read. The unreadable text is put aside first. */
  recover(to: SaveV5 | null) {
    for (const k of [KEY, OLD_KEY]) { const r = this.disk.read(k); if (r.ok && r.value && parseSave(r.value, this.now()).state === 'damaged' && !this.disk.write(DAMAGED, r.value)) return null }
    const s = to ?? newGame(this.now()); this.revision = Math.max(s.revision, this.storedRevision()); this.ready = true; return s
  }
  /** Play without saving, because storage can not be trusted right now. */
  practice() { this.ready = false; this.set('practice'); return newGame(this.now()) }
  private storedRevision() { const r = this.disk.read(KEY); if (!r.ok || !r.value) return 0; const m = /^\{"revision":(\d+)/.exec(r.value); return m ? +m[1] : 0 }

  dirty() { if (this.state === 'saved') this.set('dirty') }
  save(s: SaveV5): boolean {
    if (!this.ready || this.state === 'conflict' || this.state === 'practice') return false
    const r = this.disk.read(KEY); if (!r.ok) { this.set('failed'); return false }
    if (r.value !== null && this.storedRevision() > this.revision) {
      const p = parseSave(r.value, this.now()); if (p.state === 'ok') { this.other = p.save; this.set('conflict'); return false }
      if (p.state === 'future') { this.set('failed'); return false }
    }
    const { revision: _, ...rest } = s, next = this.revision + 1
    // Read back what was written: some storages accept a value and drop it.
    const text = JSON.stringify({ revision: next, ...rest, savedAt: this.now() })
    if (!this.disk.write(KEY, text)) { this.set('failed'); return false }
    const back = this.disk.read(KEY); if (!back.ok || back.value !== text) { this.set('failed'); return false }
    s.revision = this.revision = next; s.savedAt = this.now(); this.set('saved'); return true
  }
  /** One copy per day, made when the shop opens. */
  backup(s: SaveV5) { if (this.ready && this.state !== 'conflict') this.disk.write(DAILY, JSON.stringify(s)) }
  /** Both saves survive: the one not chosen is kept aside. */
  resolve(mine: SaveV5, keep: 'mine' | 'other'): SaveV5 | null {
    if (this.state !== 'conflict' || !this.other) return null
    const lost = keep === 'mine' ? this.other : mine, won = keep === 'mine' ? mine : this.other
    if (!this.disk.write(OTHER, JSON.stringify(lost))) return null
    this.revision = Math.max(this.storedRevision(), this.other.revision); this.other = null; this.state = 'dirty'
    return this.save(won) ? won : null
  }
  /** Start over. The old progress is kept aside until the next conflict. */
  reset(old: SaveV5) { if (this.ready) this.disk.write(OTHER, JSON.stringify(old)); const s = newGame(this.now()); s.settings = { ...old.settings }; return this.save(s) }
  stop() { this.ready = false }
}
/** Only one tab may play. Returns once this tab holds the shop; onLost fires when another tab takes over. */
export function claimTab(onLost: () => void, steal = false): Promise<boolean> {
  const locks = (navigator as { locks?: LockManager }).locks; if (!locks) return Promise.resolve(true)
  return new Promise((done) => { locks.request('blossom-jam', steal ? { steal: true } : { ifAvailable: true }, (lock) => { if (!lock) { done(false); return } done(true); return new Promise<void>(() => {}) }).catch(() => { onLost(); done(false) }) })
}
