import type { Game } from '../src/core/game'
import { fullLines, spots } from '../src/core/blocks.ts'
/** Drops each fruit near its twin when there is one on top, otherwise on the lowest side. */
export function playDrop(g: Game, random: () => number, max = 2000) {
  const r = g.s.town.runs.drop && !g.s.town.runs.drop.over ? g.s.town.runs.drop : g.town.startDrop(); let n = 0
  while (!r.over && n < max) {
    const twin = r.fruits.filter((f) => f.tier === r.next).sort((a, b) => a.y - b.y)[0], x = twin ? twin.x : r.next > 1 ? 440 + random() * 80 : 700 + random() * 150
    g.town.dropAt(x); n++; for (let i = 0; i < 42 && !r.over; i++) g.town.stepDrop(1 / 60)
  }
  return n
}
/** The placement that clears most and leaves the fewest gaps. */
export function bestMove(r: NonNullable<Game['s']['town']['runs']['blocks']>) {
  let best: { k: number; x: number; y: number } | null = null, top = -Infinity
  r.hand.forEach((p, k) => { if (p) for (const [x, y] of spots(r.grid, p)) {
    const g = [...r.grid]; for (const [a, b] of p.cells) g[(y + b) * 8 + x + a] = 1
    const { rows, cols } = fullLines(g); for (const i of rows) for (let c = 0; c < 8; c++) g[i * 8 + c] = 0; for (const i of cols) for (let c = 0; c < 8; c++) g[c * 8 + i] = 0
    let edges = 0; for (let i = 0; i < 64; i++) { if (i % 8 < 7 && !g[i] !== !g[i + 1]) edges++; if (i < 56 && !g[i] !== !g[i + 8]) edges++ }
    const v = (rows.length + cols.length) * 9 + p.cells.length * 0.6 - edges; if (v > top) { top = v; best = { k, x, y } }
  } })
  return best as { k: number; x: number; y: number } | null
}
export function playBlocks(g: Game, max = 1500) { const r = g.s.town.runs.blocks && !g.s.town.runs.blocks.over ? g.s.town.runs.blocks : g.town.startBlocks(); let n = 0; while (!r.over && n < max) { const m = bestMove(r); if (!m) break; g.town.place(m.k, m.x, m.y); n++ } return n }
