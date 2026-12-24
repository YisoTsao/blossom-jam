import meta from './assets/atlas.json'
import bg from './assets/bg_main.webp'
import a0 from './assets/atlas0.webp'
import a1 from './assets/atlas1.webp'
import a2 from './assets/atlas2.webp'
import fredoka from './assets/fredoka.woff2'
import huninn from './assets/huninn.woff2'
export const ART = meta.scale
const urls = [a0, a1, a2]
export const pages: HTMLImageElement[] = []
export let bgImage: HTMLImageElement
const where = new Map<string, { page: number; f: number[] }>()
meta.pages.forEach((p, i) => { for (const [n, f] of Object.entries(p.frames)) where.set(n, { page: i, f: f as number[] }) })
export const frameOf = (n: string) => where.get(n)
export const framesOnPage = (i: number) => Object.entries(meta.pages[i].frames) as [string, number[]][]

export async function loadAssets(onProgress: (k: number) => void) {
  const img = (u: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image failed to load')); i.src = u })
  const font = async (name: string, u: string, weight: string) => { const f = new FontFace(name, `url(${u})`, { weight }); await f.load(); document.fonts.add(f) }
  const jobs: Promise<unknown>[] = [img(bg).then((i) => (bgImage = i)), ...urls.map((u, k) => img(u).then((i) => (pages[k] = i))), font('Fredoka', fredoka, '400 700'), font('Huninn', huninn, '400').catch(() => {})]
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
