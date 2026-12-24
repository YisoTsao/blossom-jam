// Small SVG drawing kit shared by every sprite, so outline, light and palette stay consistent.
export const C = {
  cream: '#FFF9F0', blush: '#F6B8C1', peach: '#FAD2BC', sage: '#B5C9B2', butter: '#FCE8A6',
  lav: '#CFC3E6', soil: '#7F5D50', cocoa: '#6D544C', ink: '#5A433C', berry: '#A8485F',
  leaf: '#9DBB97', leafD: '#7C9F7C', blushD: '#E88FA0', peachD: '#F0AE8E', lavD: '#A996CF',
  butterD: '#EFC868', wood: '#EBCDAE', woodD: '#D3A985', woodL: '#F8E6D0', blue: '#8E9CCB', blueD: '#6E7BB0',
}
export const W = 2.6
const r1 = (n) => Math.round(n * 10) / 10
export const st = (w = W, c = C.cocoa) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`
export const path = (d, fill = 'none', w = W, extra = '', c = C.cocoa) => `<path d="${d}" fill="${fill}" ${w ? st(w, c) : ''} ${extra}/>`
export const el = (x, y, rx, ry, fill, w = W, extra = '', c = C.cocoa) =>
  `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${fill}" ${w ? st(w, c) : ''} ${extra}/>`
export const rect = (x, y, w, h, r, fill, sw = W, extra = '', c = C.cocoa) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${sw ? st(sw, c) : ''} ${extra}/>`
export const g = (inner, t = '', extra = '') => `<g ${t ? `transform="${t}"` : ''} ${extra}>${inner}</g>`
export const at = (x, y, inner, s = 1, rot = 0) => g(inner, `translate(${r1(x)} ${r1(y)}) rotate(${rot}) scale(${s})`)
export function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** Closed blob with n outward bumps: petals, ruffles, bushes. */
export function scallop(cx, cy, rx, ry, n, bump, rot = 0) {
  const p = (i, k) => { const a = rot + (i / n) * Math.PI * 2; return [r1(cx + Math.cos(a) * rx * k), r1(cy + Math.sin(a) * ry * k)] }
  let d = `M${p(0, 1)}`
  for (let i = 0; i < n; i++) { const [x, y] = p(i + 1, 1); const [qx, qy] = p(i + 0.5, 1 + bump); d += `Q${qx} ${qy} ${x} ${y}` }
  return d + 'Z'
}
export function star(cx, cy, r, k = 0.45, n = 5, rot = -Math.PI / 2) {
  let d = ''
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n; const q = i % 2 ? r * k : r; d += `${i ? 'L' : 'M'}${r1(cx + Math.cos(a) * q)} ${r1(cy + Math.sin(a) * q)}` }
  return d + 'Z'
}
export const spark = (x, y, r, fill = C.cream) => path(`M${x} ${y - r}Q${x + r * .15} ${y - r * .15} ${x + r} ${y}Q${x + r * .15} ${y + r * .15} ${x} ${y + r}Q${x - r * .15} ${y + r * .15} ${x - r} ${y}Q${x - r * .15} ${y - r * .15} ${x} ${y - r}Z`, fill, 0)
export const heart = (x, y, s, fill = C.berry, w = W) =>
  path(`M${x} ${y + s * .9}C${x - s * 1.5} ${y - s * .1} ${x - s * .9} ${y - s * 1.1} ${x} ${y - s * .35}C${x + s * .9} ${y - s * 1.1} ${x + s * 1.5} ${y - s * .1} ${x} ${y + s * .9}Z`, fill, w)
/** Leaf from (x,y) pointing along ang (deg, 0 = right). */
export function leaf(x, y, len, wid, ang, fill = C.leaf, w = 2.2) {
  return g(path(`M0 0Q${len * .35} ${-wid} ${len} 0Q${len * .45} ${wid} 0 0Z`, fill, w) + path(`M${len * .12} 0L${len * .72} ${-wid * .05}`, 'none', 1.3, 'opacity=".45"'), `translate(${r1(x)} ${r1(y)}) rotate(${ang})`)
}
export const stem = (x1, y1, x2, y2, bend = 0, c = C.leafD, w = 5) => {
  const d = `M${x1} ${y1}Q${(x1 + x2) / 2 + bend} ${(y1 + y2) / 2} ${x2} ${y2}`
  return path(d, 'none', w + 3.2) + path(d, 'none', w - 1, '', c)
}
export const clip = (id, shape, inner) => `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${inner}</g>`
export const bow = (x, y, s, fill = C.blush, fillD = C.blushD) => at(x, y,
  path('M-2 3L-11 21L-4 19L1 24L3 5Z', fillD, 2.2) + path('M2 3L11 21L4 19L-1 24L-3 5Z', fill, 2.2) +
  path('M0 0C-10 -14 -24 -12 -23 0C-24 11 -10 12 0 0Z', fill) + path('M0 0C10 -14 24 -12 23 0C24 11 10 12 0 0Z', fill) +
  path('M-6 0Q-13 -4 -18 -1M6 0Q13 -4 18 -1', 'none', 1.5) + el(0, 0, 5.5, 6, fillD), s)

// Filters: wobbly hand-drawn edge + gouache blotches + paper grain; `sticker` adds the cream rim.
export const defs = (seed = 3, rim = 2.2, wob = 2.2, hc = false, tex = 0.7, bf = '.022 .03') => `<defs>
<filter id="p" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
 <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="${seed}" result="n"/>
 <feDisplacementMap in="SourceGraphic" in2="n" scale="${wob}" xChannelSelector="R" yChannelSelector="G" result="d"/>
 <feTurbulence type="fractalNoise" baseFrequency="${bf}" numOctaves="4" seed="${seed + 7}" result="w"/>
 <feColorMatrix in="w" values="0 0 0 0 1 0 0 0 0 .99 0 0 0 0 .95 ${2 * tex} 0 0 0 ${-.92 * tex}" result="lt"/>
 <feColorMatrix in="w" values="0 0 0 0 .62 0 0 0 0 .38 0 0 0 0 .42 0 ${1.15 * tex} 0 0 ${-.56 * tex}" result="dk"/>
 <feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="${seed + 2}" result="gr"/>
 <feColorMatrix in="gr" values="0 0 0 0 .5 0 0 0 0 .36 0 0 0 0 .34 .5 0 0 0 -.21" result="grain"/>
 <feMerge result="tex"><feMergeNode in="lt"/><feMergeNode in="dk"/><feMergeNode in="grain"/></feMerge>
 <feComposite in="tex" in2="d" operator="in" result="tx"/>
 <feMorphology in="d" operator="dilate" radius="${hc ? 2.2 : rim}" result="m"/>
 <feFlood flood-color="${hc ? '#3B2A26' : C.cream}"/><feComposite in2="m" operator="in" result="rim"/>
 <feMorphology in="m" operator="dilate" radius="${hc ? 1.6 : 0.01}" result="m2"/>
 <feFlood flood-color="#fff"/><feComposite in2="m2" operator="in" result="rim2"/>
 <feMerge>${hc ? '<feMergeNode in="rim2"/>' : ''}${rim || hc ? '<feMergeNode in="rim"/>' : ''}<feMergeNode in="d"/><feMergeNode in="tx"/></feMerge>
</filter>
<filter id="blur"><feGaussianBlur stdDeviation="6"/></filter><filter id="blur2"><feGaussianBlur stdDeviation="14"/></filter>
<radialGradient id="glow"><stop offset="0" stop-color="#FCE8A6" stop-opacity=".95"/><stop offset=".6" stop-color="#FCE8A6" stop-opacity=".45"/><stop offset="1" stop-color="#FCE8A6" stop-opacity="0"/></radialGradient>
<radialGradient id="soft"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".35" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>`
export const shadow = (x, y, rx, ry, o = .26) => el(x, y, rx, ry, '#8A5A5E', 0, `opacity="${o}"`)
/** o: rim, wob, under (unfiltered, drawn below), over (unfiltered, above), seed */
export const sprite = (name, w, h, body, o = {}) => ({ name, w, h, svg: (hc) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs(o.seed ?? (name.length * 7) % 50, o.rim ?? 2.2, o.wob ?? 2.2, hc, o.tex, o.bf)}${o.under ?? ''}${o.raw ? body : `<g filter="url(#p)">${body}</g>`}${o.over ?? ''}</svg>`, hc: !!o.hc })
