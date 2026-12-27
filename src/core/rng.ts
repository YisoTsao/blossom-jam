/** Small seeded generator (mulberry32). The same seed always gives the same day. */
export function rng(seed: number) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const mix = (...n: number[]) => n.reduce((h, x) => Math.imul(h ^ (x | 0), 0x9e3779b1) ^ (h >>> 13), 0x1f3d5b79) | 0
/** Draws from a generator whose state lives in the save, so reloading never rerolls. */
export function draw(o: { rng: number }) { const v = rng(o.rng)(); o.rng = (o.rng + 0x6d2b79f5) | 0; return v }
