import { draw } from './rng'
/** Flower bed puzzle: fit three pieces at a time, full rows and columns bloom and clear. */
export const N = 8
export const COLORS = ['daisy', 'strawberry', 'peony', 'tulip', 'lavender', 'blueberry']
/** Colour of the tile plus one; 0 is empty soil. Ten or more means the tile carries a star. */
export type Cell = number
export interface Piece { cells: [number, number][]; color: number; star: number }
export interface BlocksRun { grid: Cell[]; hand: (Piece | null)[]; score: number; petals: number; streak: number; lines: number; over: boolean; rng: number; stars?: number }
const SHAPES = ['#', '##', '#/#', '###', '#/#/#', '####', '#/#/#/#', '##/##', '##/##', '###/###', '##/##/##', '###/###/###', '#./##', '.#/##', '##/#.', '##/.#', '#../###', '..#/###', '###/#..', '###/..#', '.#./###', '###/.#.', '##./.##', '.##/##.', '#./#./##', '.#/.#/##', '#../#../###', '..#/..#/###', '#####', '#/#/#/#/#']
export const shapes = SHAPES.map((s) => s.split('/').flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [[x, y] as [number, number]] : []))))
export const sizeOf = (p: Piece) => ({ w: Math.max(...p.cells.map((c) => c[0])) + 1, h: Math.max(...p.cells.map((c) => c[1])) + 1 })
const pick = (n: number, random: () => number) => Math.min(n - 1, Math.floor(random() * n))
const makePiece = (cells: [number, number][], random: () => number): Piece => ({ cells, color: pick(COLORS.length, random), star: random() < 0.16 ? pick(cells.length, random) : -1 })
export const fits = (g: Cell[], p: Piece, x: number, y: number) => p.cells.every(([a, b]) => x + a >= 0 && y + b >= 0 && x + a < N && y + b < N && !g[(y + b) * N + x + a])
export function spots(g: Cell[], p: Piece) { const out: [number, number][] = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fits(g, p, x, y)) out.push([x, y]); return out }
/** Three new pieces. At least one of them always fits, so a fresh hand is never lost on arrival while any space is left. */
export function deal(g: Cell[], random: () => number): Piece[] {
  const hand = [0, 1, 2].map(() => makePiece(shapes[pick(shapes.length, random)], random))
  if (!hand.some((p) => spots(g, p).length)) { const ok = shapes.filter((c) => spots(g, { cells: c, color: 0, star: -1 }).length); if (ok.length) hand[0] = makePiece(ok[pick(ok.length, random)], random) }
  return hand
}
export function newBlocks(seed: number): BlocksRun { const r: BlocksRun = { grid: Array(N * N).fill(0) as Cell[], hand: [], score: 0, petals: 0, streak: 0, lines: 0, over: false, rng: seed, stars: 0 }; r.hand = deal(r.grid, () => draw(r)); return r }
/** Rows and columns that would be full with this piece in place. */
export function fullLines(g: Cell[]) {
  const rows: number[] = [], cols: number[] = [], l = [...Array(N).keys()]
  for (const i of l) { if (l.every((k) => g[i * N + k])) rows.push(i); if (l.every((k) => g[k * N + i])) cols.push(i) }
  return { rows, cols }
}
const stuck = (r: BlocksRun) => !r.hand.some((p) => p && spots(r.grid, p).length)
export interface Placed { cleared: { i: number; cell: Cell }[]; lines: number; points: number; stars: number; streak: number; over: boolean; dealt: boolean; clean: boolean }
export function place(r: BlocksRun, k: number, x: number, y: number): Placed | null {
  const p = r.hand[k]; if (!p || r.over || !fits(r.grid, p, x, y)) return null
  p.cells.forEach(([a, b], i) => { r.grid[(y + b) * N + x + a] = p.color + 1 + (i === p.star ? 10 : 0) })
  r.hand[k] = null
  const { rows, cols } = fullLines(r.grid), n = rows.length + cols.length, idx = [...new Set([...rows.flatMap((i) => [...Array(N).keys()].map((c) => i * N + c)), ...cols.flatMap((i) => [...Array(N).keys()].map((c) => c * N + i))])]
  const cleared = idx.map((i) => ({ i, cell: r.grid[i] })); for (const i of idx) r.grid[i] = 0
  r.streak = n ? r.streak + 1 : 0; r.lines += n
  const clean = n > 0 && r.grid.every((c) => !c)
  const points = p.cells.length + (n ? Math.round(10 * ((n * (n + 1)) / 2) * Math.min(3, 1 + 0.25 * (r.streak - 1))) : 0) + (clean ? 100 : 0)
  r.score += points
  const dealt = r.hand.every((q) => !q); if (dealt) r.hand = deal(r.grid, () => draw(r))
  r.over = stuck(r)
  return { cleared, lines: n, points, stars: cleared.filter((c) => c.cell > 10).length, streak: r.streak, over: r.over, dealt, clean }
}
/** Trades the pieces still in hand for three new ones. */
export function swapHand(r: BlocksRun) { r.hand = deal(r.grid, () => draw(r)); r.over = stuck(r) }
