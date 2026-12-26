import meta from './assets/atlas.json'
import fredoka from './assets/fredoka.woff2'
import huninn from './assets/huninn.woff2'
export const ART = meta.scale
const files = import.meta.glob('./assets/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const url = (n: string) => files[`./assets/${n}.webp`]
const urls = meta.pages.map((_, i) => url('atlas' + i))
export const pages: HTMLImageElement[] = []
const img = (u: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image failed to load')); i.src = u })
/** Backgrounds load when a place is first visited, so the shop still opens quickly. */
const backs = new Map<string, HTMLImageElement>()
export const loadBack = async (n: string) => { if (!backs.has(n)) backs.set(n, await img(url(n))) }
export const back = (n: string) => backs.get(n)!
const where = new Map<string, { page: number; f: number[] }>()
meta.pages.forEach((p, i) => { for (const [n, f] of Object.entries(p.frames)) where.set(n, { page: i, f: f as number[] }) })
export const frameOf = (n: string) => where.get(n)
export const framesOnPage = (i: number) => Object.entries(meta.pages[i].frames) as [string, number[]][]

export async function loadAssets(first: string, onProgress: (k: number) => void) {
  const font = async (name: string, u: string, weight: string) => { const f = new FontFace(name, `url(${u})`, { weight }); await f.load(); document.fonts.add(f) }
  const jobs: Promise<unknown>[] = [loadBack(first), ...urls.map((u, k) => img(u).then((i) => (pages[k] = i))), font('Fredoka', fredoka, '400 700'), font('Huninn', huninn, '400').catch(() => {})]
  let n = 0
  await Promise.all(jobs.map((j) => j.then(() => onProgress(++n / jobs.length))))
  const css = document.createElement('style')
  css.textContent = urls.map((u, i) => `.at${i}{background-image:url("${u}")}`).join('')
  document.head.append(css)
}
/** An atlas sprite as inline HTML, sized by its longest side in design pixels. */
export function icon(name: string, size: number, cls = '') {
  const w = where.get(name); if (!w) return ''
  const [x, y, fw, fh] = w.f, k = size / Math.max(fw, fh), p = meta.pages[w.page]
  return `<span class="ic at${w.page} ${cls}" aria-hidden="true" style="width:${(fw * k).toFixed(1)}px;height:${(fh * k).toFixed(1)}px;background-size:${(p.w * k).toFixed(1)}px ${(p.h * k).toFixed(1)}px;background-position:${(-x * k).toFixed(1)}px ${(-y * k).toFixed(1)}px"></span>`
}
