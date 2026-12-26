import { C, path, el, rect, g, at, scallop, star, leaf, sprite, shadow, spark, heart, bow, clip, rng } from './lib.mjs'
import { daisy, strawberry, peony, lavender, tulip, blueCluster as cluster } from './plants.mjs'
import { bg as shopBg } from './shop.mjs'

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const blueCluster = (x, y, s) => at(x, y, cluster(0, 0), s)
const S = '#A88A78', S2 = '#8F7465'
const ic = (id, b, o = {}) => sprite(id, 64, 64, b, { rim: 2, wob: 1.6, ...o })

// ---------------- seasons: the same drawing with the greens and the sky swapped ----------------
const SEASON = {
  spring: {},
  summer: { '#CFDDC1': '#B9D8AC', '#E4EEF0': '#CFE8F2', '#D3E1CF': '#BFDDBB', '#C9DAC2': '#B0D2AC', '#BFD2B4': '#9CC79A', '#DCE7CC': '#C3E0B4', '#C7D8BE': '#A8CFA2', '#E2EBD4': '#CDE6BE', '#DBE6CD': '#C9E3B8', '#C3D4B6': '#A9CDA0', '#93AE8D': '#74A374', '#8FA98D': '#6F9C74' },
  autumn: { '#CFDDC1': '#E6D3A8', '#E4EEF0': '#F6E9DC', '#D3E1CF': '#E9D3AC', '#C9DAC2': '#E0C598', '#BFD2B4': '#E3A978', '#DCE7CC': '#F3C795', '#C7D8BE': '#DDB56F', '#E2EBD4': '#F1D595', '#DBE6CD': '#F0E0BC', '#C3D4B6': '#D9BF8E', '#93AE8D': '#B79A62', '#8FA98D': '#B07F56' },
  winter: { '#CFDDC1': '#E6EDF1', '#E4EEF0': '#D5E1EE', '#D3E1CF': '#EEF3F6', '#C9DAC2': '#DDE7EE', '#BFD2B4': '#C9DADF', '#DCE7CC': '#FBFDFE', '#C7D8BE': '#D3E1E6', '#E2EBD4': '#FFFFFF', '#DBE6CD': '#FAFCFD', '#C3D4B6': '#D3DFE8', '#93AE8D': '#B4C5CF', '#8FA98D': '#9DB3BF' },
}
export const seasons = Object.keys(SEASON)
const dress = (s, name, season) => ({ ...s, name, svg: (hc) => s.svg(hc).replace(/#[0-9A-F]{6}/g, (c) => SEASON[season][c] ?? c) })
export const shopSeasons = seasons.slice(1).map((s) => dress(shopBg[0], 'bg_shop_' + s, s))

// ---------------- town map ----------------
const R = rng(31)
const tree = (x, y, s, k = 0) => at(x, y, shadow(4, 30, 30, 7, .2) + path('M-7 30L-5 -6L5 -6L7 30Z', '#C9A98C', 2, '', S) + path(scallop(0, -34, 40, 36, 10, .2), k ? '#C7D8BE' : '#BFD2B4', 2, '', '#8FA98D') + path(scallop(-10, -44, 22, 17, 7, .2), k ? '#E2EBD4' : '#DCE7CC', 0, 'opacity=".6"') + many(5, () => el(-24 + R() * 48, -52 + R() * 36, 3, 3, C.blush, 0, 'opacity=".9"')), s)
const road = (d, w) => path(d, 'none', w + 7, '', '#D9C6A6') + path(d, 'none', w, '', '#F1E3CB')
const ways = 'M-20 402Q300 372 640 404Q980 430 1300 396|M150 390Q170 520 180 700|M640 402Q610 520 640 720|M-20 676Q400 654 700 678Q1000 700 1300 668|M1040 404Q1085 540 1080 690'.split('|')
const townBg = sprite('bg_town_spring', 1280, 720,
  rect(0, 0, 1280, 720, 0, '#CFDDC1', 0) + '<rect width="1280" height="120" fill="#E4EEF0"/>' + el(180, 136, 340, 74, '#D3E1CF', 0) + el(660, 132, 380, 84, '#C9DAC2', 0) + el(1130, 138, 360, 78, '#D3E1CF', 0) + '<rect y="128" width="1280" height="600" fill="#CFDDC1"/>' +
  [[330, 40], [870, 54], [1120, 34]].map(([x, y]) => el(x, y, 62, 14, '#FBFBF7', 0, 'opacity=".9"') + el(x + 34, y - 8, 40, 15, '#FBFBF7', 0, 'opacity=".9"')).join('') +
  many(13, (i) => tree(20 + i * 104 + R() * 22, 118 + R() * 12, .62 + R() * .3, i % 2)) +
  many(46, () => el(R() * 1280, 160 + R() * 560, 44 + R() * 80, 12 + R() * 18, R() > .5 ? '#DBE6CD' : '#C3D4B6', 0, 'opacity=".55"')) +
  ways.map((d) => road(d, 40)).join('') + ways.map((d) => path(d, 'none', 36, '', '#F1E3CB')).join('') +
  ways.map((d) => path(d, 'none', 3, 'stroke-dasharray="3 26" opacity=".7"', '#D9C6A6')).join('') +
  many(120, () => { const x = R() * 1280, y = 165 + R() * 540; return path(`M${x} ${y}q-3 -8 -6 -9M${x} ${y}q0 -9 1 -12M${x} ${y}q3 -7 7 -8`, 'none', 2, 'opacity=".5"', '#93AE8D') }) +
  [[300, 330, .8], [548, 330, .7, 1], [790, 326, .75], [330, 590, .8, 1], [500, 610, .6], [790, 590, .75], [905, 612, .6, 1], [1254, 590, .8], [26, 590, .9, 1]].map((a) => tree(...a)).join('') +
  many(26, () => at(R() * 1280, 170 + R() * 530, many(5, (i) => g(el(0, -3.4, 2.4, 3, R() > .5 ? '#FFFDF8' : '#F9D5D8', 0), `rotate(${i * 72})`)) + el(0, 0, 1.8, 1.8, C.butterD, 0), 1.2 + R() * .6)),
  { rim: 0, wob: 3, seed: 8, tex: .24, bf: '.009 .014' })
export const townSeasons = seasons.map((s) => dress(townBg, 'bg_town_' + s, s))

// ---------------- buildings, 220x210, ground line at 196 ----------------
const roof = (d, c, cd) => path(d, c) + `<path d="${d}" fill="${cd}" opacity=".18" transform="translate(0 0)"/>`
const win = (x, y, w = 26, h = 28) => rect(x - w / 2, y - h / 2, w, h, 8, '#FDF0C4', 2.4) + path(`M${x} ${y - h / 2}L${x} ${y + h / 2}M${x - w / 2} ${y}L${x + w / 2} ${y}`, 'none', 1.8)
const door = (x, y, c) => path(`M${x - 15} ${y}L${x - 15} ${y - 34}Q${x} ${y - 52} ${x + 15} ${y - 34}L${x + 15} ${y}Z`, c) + el(x + 8, y - 20, 2.2, 2.2, C.butter, 1)
const tiles = (y0, y1, x0, x1, c) => many(3, (k) => path(many(7, (i) => { const y = y0 + ((y1 - y0) * (k + 1)) / 4, sp = (x1 - x0) / 7; return `M${x0 + i * sp + 4} ${y}q${sp / 2} 9 ${sp - 6} 0` }), 'none', 1.8, 'opacity=".4"', c))
const BODY = {
  bakery: () => rect(142, 40, 20, 44, 5, C.woodD) + rect(40, 96, 140, 100, 12, '#FFF1DC') + roof('M26 104Q34 58 62 52L158 52Q186 58 194 104Q110 92 26 104Z', '#E9B27C', C.woodD) + tiles(56, 96, 44, 176, C.cocoa) + door(148, 196, C.woodD) + rect(52, 128, 66, 42, 8, '#FDF0C4', 2.4) +
    [[68, 158], [86, 160], [103, 158]].map(([x, y]) => el(x, y, 9, 6.5, '#DDA25F', 1.8) + path(`M${x - 4} ${y - 3}l3 4M${x + 1} ${y - 4}l3 4`, 'none', 1.4)).join('') + at(110, 76, path('M-22 6Q-24 -14 0 -15Q24 -14 22 6Q0 12 -22 6Z', '#DDA25F', 2.4) + path('M-10 -8l4 9M0 -10l4 10M10 -8l3 8', 'none', 2)),
  post: () => rect(48, 92, 124, 104, 12, '#EAF0F8') + roof('M34 98L110 40L186 98Q110 88 34 98Z', '#9FB6D6', '#5F7CA8') + door(110, 196, '#7F9AC4') + win(70, 138) + win(150, 138) + at(110, 78, rect(-17, -11, 34, 23, 4, C.cream, 2.4) + path('M-17 -9L0 4L17 -9', 'none', 2.2) + heart(0, 3, 4.5, C.berry, 0)) + rect(186, 150, 22, 32, 8, C.berry, 2.4) + rect(191, 159, 12, 4, 2, C.ink, 0) + rect(194, 182, 6, 14, 1, C.woodD, 2),
  cafe: () => rect(38, 88, 144, 108, 14, '#FBE3E0') + roof('M28 94Q30 50 58 46L162 46Q190 50 192 94Q110 84 28 94Z', C.blushD, C.berry) + path('M50 52L56 24L76 46Z', C.blushD) + path('M170 52L164 24L144 46Z', C.blushD) + path('M57 44L60 34L68 45Z', '#FBD9DC', 0) + path('M163 44L160 34L152 45Z', '#FBD9DC', 0) + win(66, 128, 34, 32) + door(110, 196, '#C97886') + win(154, 128, 34, 32) +
    at(110, 72, path('M-13 -6L13 -6Q13 12 0 12Q-13 12 -13 -6Z', C.cream, 2.3) + path('M13 -3Q22 -3 19 4Q16 8 11 6', 'none', 2.4) + path('M-4 -12q3 -5 0 -9M4 -12q3 -5 0 -9', 'none', 2)) + el(52, 180, 17, 5, C.wood, 2.2) + path('M52 184L52 196', 'none', 5),
  fountain: () => el(110, 176, 92, 24, '#F1E2CE') + el(110, 168, 78, 17, '#BFD9E6', 2.2) + path('M98 166L103 108L117 108L122 166Z', '#F6E6D2') + el(110, 108, 46, 13, '#F6E6D2') + el(110, 104, 37, 8, '#CFE6EE', 2) + path('M104 100L106 66L114 66L116 100Z', '#F6E6D2', 2.3) + el(110, 66, 22, 7, '#F6E6D2') + at(110, 48, heart(0, 0, 14, C.blush)),
  mill: () => path('M76 196L88 84L132 84L144 196Z', '#FFF6EA') + path('M80 88Q84 52 110 46Q136 52 140 88Q110 80 80 88Z', '#B9A4D8') + win(110, 128, 22, 24) + door(110, 196, '#A996CF') + path('M79 168L141 168', 'none', 2, 'opacity=".4"') +
    g(many(4, (i) => g(path('M-3 0L-3 -72L3 -72L3 0Z', C.wood, 2) + path('M3 -20L24 -24L24 -70L3 -68Z', C.cream, 2.2) + path('M3 -36L24 -40M3 -52L24 -55M13 -22L13 -69', 'none', 1.5, 'opacity=".6"'), `rotate(${i * 90 + 24})`)) + el(0, 0, 8, 8, C.butterD, 2.3), 'translate(110 82)'),
}
const PAL = { bakery: [tulip, C.butter], post: [daisy, '#BFD0E8'], cafe: [peony, C.blush], fountain: [peony, C.lav], mill: [lavender, C.sage] }
const boards = at(110, 158, path('M-46 -14L44 10L47 -1L-43 -25Z', C.woodD, 2.3) + path('M-44 12L46 -14L43 -25L-47 1Z', C.wood, 2.3) + [[-38, -14], [38, 2], [-38, 6], [38, -16]].map(([x, y]) => el(x, y, 2, 2, C.cocoa, 0)).join(''))
const weeds = [[30, 194], [58, 198], [166, 197], [194, 194]].map(([x, y]) => leaf(x, y, 24, 5, -70, '#A9B894') + leaf(x, y, 22, 5, -112, '#93A582') + leaf(x, y, 18, 5, -40, '#A9B894')).join('')
const bedAt = (x, y, F) => el(x, y + 2, 22, 7, '#94705F', 2) + F(x - 12, y - 8, .5, -8) + F(x + 12, y - 8, .5, 8) + F(x, y - 13, .62)
const bunting = (y, cs) => path(`M20 ${y}Q110 ${y + 30} 200 ${y}`, 'none', 2.2) + many(9, (i) => { const k = (i + .5) / 9, x = 20 + 180 * k, yy = y + 60 * k * (1 - k); return path(`M${x - 8} ${yy}L${x + 8} ${yy}L${x} ${yy + 16}Z`, cs[i % cs.length], 1.8) })
const building = (id, l) => {
  const [F, c] = PAL[id], b = BODY[id]()
  if (!l) return g(b, '', 'filter="url(#old)"') + (id === 'fountain' ? '' : boards) + weeds
  const water = id === 'fountain' ? path('M110 44Q92 20 74 60M110 44Q128 20 146 60M72 104Q56 120 50 160M148 104Q164 120 170 160', 'none', 5, 'opacity=".9"', '#A9D0E2') : ''
  return b + water + bedAt(28, 192, F) + (l > 1 ? bedAt(192, 192, F) + bunting(id === 'fountain' ? 122 : 100, [c, C.cream, C.sage]) : '') +
    (l > 2 ? bedAt(68, 200, F) + bedAt(152, 200, F) + many(7, (i) => at(26 + i * 28, 92 - Math.sin((i / 6) * Math.PI) * (id === 'fountain' ? 10 : 0), path(star(0, 0, 7, .5), C.butterD, 1.6))) + at(110, 22, path(star(0, 0, 17, .5), C.butterD, 2.4) + el(-4, -4, 3, 2.4, C.cream, 0)) : '')
}
const OLD = '<filter id="old" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values=".18"/><feComponentTransfer><feFuncR type="linear" slope=".86" intercept=".04"/><feFuncG type="linear" slope=".86" intercept=".04"/><feFuncB type="linear" slope=".86" intercept=".06"/></feComponentTransfer></filter>'
export const buildings = Object.keys(BODY).flatMap((id) => [0, 1, 2, 3].map((l) => sprite(`town_${id}_${l}`, 220, 212, OLD + building(id, l), { under: shadow(116, 196, 98, 14, .26), over: l > 2 ? spark(22, 52, 10, '#FFF6D8') + spark(200, 66, 12, '#FFF6D8') + spark(176, 26, 7, '#FFF6D8') : '', seed: 12, tex: .4 })))

const stripes = (x, y, w, n, a, b) => many(n, (i) => { const s = w / n; return path(`M${x + i * s} ${y}L${x + (i + 1) * s} ${y}L${x + (i + 1) * s} ${y + 24}Q${x + (i + .5) * s} ${y + 38} ${x + i * s} ${y + 24}Z`, i % 2 ? b : a, 2) })
export const places = [
  sprite('place_shop', 220, 212, rect(40, 90, 140, 106, 10, '#F3DCC6') + rect(32, 138, 156, 58, 10, C.wood) + stripes(26, 62, 168, 8, C.blush, C.cream) + rect(24, 54, 172, 12, 6, C.woodL, 2.3) + at(110, 44, rect(-40, -17, 80, 32, 14, C.woodL, 2.4) + daisy(-20, -1, .6) + heart(2, -1, 7, C.berry, 1.6) + strawberry(23, 0, .5)) + tulip(62, 124, .7) + peony(92, 122, .55) + daisy(120, 124, .7) + blueCluster(152, 126, .5) + path('M34 146L186 146', 'none', 2, 'opacity=".5"') + bedAt(30, 192, daisy) + bedAt(190, 192, tulip), { under: shadow(116, 196, 98, 14, .26), seed: 12, tex: .4 }),
  sprite('place_kitchen', 220, 212, rect(150, 34, 20, 40, 5, C.woodD) + rect(36, 92, 148, 104, 14, '#FFEDE6') + roof('M24 100Q32 54 60 50L160 50Q188 54 196 100Q110 88 24 100Z', '#EE8797', C.berry) + tiles(54, 92, 42, 178, C.cocoa) + door(150, 196, C.woodD) + at(82, 150, path('M-30 -16Q-32 28 -16 30L16 30Q32 28 30 -16Z', '#E2A27F') + el(0, -16, 30, 8, '#E67F92', 2.3) + strawberry(-10, -24, .5, -12) + blueCluster(12, -24, .42)) + at(110, 76, rect(-16, -10, 32, 28, 7, '#EE8797', 2.4) + path('M-18 -9Q0 -26 18 -9Z', C.cream, 2.4) + heart(0, 4, 6, C.cream, 0)) + bedAt(28, 194, strawberry), { under: shadow(116, 196, 98, 14, .26), over: `<g opacity=".7"><circle cx="164" cy="22" r="14" fill="url(#soft)"/><circle cx="178" cy="8" r="10" fill="url(#soft)"/></g>`, seed: 12, tex: .4 }),
  sprite('place_greenhouse', 220, 212, path('M30 196L30 108Q34 40 110 34Q186 40 190 108L190 196Z', '#DCEFE6') + peony(66, 150, .7) + tulip(94, 140, .8) + lavender(150, 156, .9) + blueCluster(160, 120, .5) + daisy(58, 112, .7) + path('M30 108Q110 96 190 108M70 48L70 196M150 48L150 196M110 34L110 104M30 152L92 152M128 152L190 152', 'none', 3, '', '#8FB09A') + path('M44 100Q50 62 78 52', 'none', 6, 'opacity=".8"', '#FFFFFF') + door(110, 196, C.leafD) + path('M30 196L30 108Q34 40 110 34Q186 40 190 108L190 196Z') + bow(110, 36, .9) + bedAt(26, 194, lavender) + bedAt(194, 194, peony), { under: shadow(116, 196, 98, 14, .26), seed: 12, tex: .4 }),
  sprite('place_board', 150, 150, path('M34 40L34 138M116 40L116 138', 'none', 11) + path('M34 40L34 136M116 40L116 136', 'none', 6, '', C.wood) + rect(16, 34, 118, 74, 10, C.woodD) + path('M10 38Q75 4 140 38L134 46Q75 18 16 46Z', C.blushD) + g(rect(26, 50, 30, 38, 4, C.cream, 2) + path('M32 60L50 60M32 68L50 68M32 76L44 76', 'none', 2), 'rotate(-4 41 69)') + g(rect(62, 48, 30, 38, 4, '#FFF3CF', 2) + heart(77, 66, 8, C.berry, 0), 'rotate(3 77 67)') + g(rect(98, 52, 28, 36, 4, '#EFE9F8', 2) + daisy(112, 70, .4), 'rotate(-3 112 70)'), { under: shadow(78, 138, 54, 9), seed: 12 }),
]

// ---------------- jam pot: ten round fruits, each about a quarter wider than the last ----------------
export const RADII = [18, 24, 31, 39, 48, 58, 69, 81, 94, 108]
const face = (r, y = .12) => { const k = r / 40, e = (s) => el(s * r * .3, r * y, Math.max(2, 4.4 * k), Math.max(2.4, 5.6 * k), C.ink, 0) + el(s * r * .3 - 1.4 * k, r * y - 2 * k, 1.5 * k, 1.7 * k, '#fff', 0) + el(s * r * .5, r * (y + .2), 6 * k, 3.8 * k, '#EE8E9E', 0, 'opacity=".75"'); return e(-1) + e(1) + path(`M${-r * .11} ${r * (y + .14)}Q0 ${r * (y + .3)} ${r * .11} ${r * (y + .14)}`, 'none', Math.max(1.6, 2.6 * k), '', C.ink) }
const shine = (r) => el(-r * .42, -r * .5, r * .2, r * .12, '#FFFFFF', 0, `opacity=".75" transform="rotate(-38 ${-r * .42} ${-r * .5})"`)
const ball = (r, c, cd) => el(0, 0, r - 1.5, r - 1.5, c) + `<path d="M${-r * .72} ${r * .5}A${r * .9} ${r * .9} 0 0 0 ${r * .88} ${-r * .1}A${r * 1.1} ${r * 1.1} 0 0 1 ${-r * .72} ${r * .5}Z" fill="${cd}" opacity=".45"/>`
const twig = (r, s = 1) => path(`M0 ${-r * .78}Q${r * .06} ${-r * .95} ${r * .2} ${-r * .98}`, 'none', 5 * s) + leaf(r * .06, -r * .82, r * .5, r * .17, -14, C.leaf, 2)
const F = [
  (r) => ball(r, C.blue, C.blueD) + path(star(0, -r * .58, r * .3, .5), '#5E6A9C', 1.3),
  (r) => ball(r, '#DB6B80', C.berry) + twig(r, .7),
  (r) => ball(r, '#F4929F', C.berry) + many(9, (i) => el(Math.cos(i * 2.4) * r * .66, Math.sin(i * 2.4) * r * .66 + 2, 1.5, 2.2, C.butter, 0)) + many(5, (i) => leaf(0, -r * .74, r * .5, r * .16, -170 + i * 40, C.leaf, 1.8)),
  (r) => ball(r, '#B59AD6', '#7F63A8') + path(`M${r * .1} ${-r * .8}Q${r * .5} ${-r * .3} ${r * .34} ${r * .1}`, 'none', 2, 'opacity=".4"') + twig(r),
  (r) => ball(r, '#F8DF7E', '#D9AE3E') + el(0, -r * .86, r * .16, r * .1, '#EFC868', 2) + many(10, (i) => el(Math.cos(i * 1.9) * r * .7, Math.sin(i * 1.9) * r * .68, 1.5, 1.2, '#D9AE3E', 0, 'opacity=".6"')) + leaf(2, -r * .86, r * .46, r * .16, -10),
  (r) => ball(r, '#F6B26B', '#D98540') + path(star(0, -r * .72, r * .17, .5), C.leafD, 1.6) + many(16, (i) => el(Math.cos(i * 2.1) * r * (.55 + (i % 3) * .13), Math.sin(i * 2.1) * r * (.55 + (i % 3) * .13), 1.6, 1.6, '#D98540', 0, 'opacity=".5"')) + leaf(4, -r * .8, r * .42, r * .14, -20),
  (r) => ball(r, '#EC8078', '#B9474F') + path(`M${-r * .28} ${-r * .8}Q0 ${-r * .58} ${r * .28} ${-r * .8}`, 'none', 2.6) + twig(r, 1.4),
  (r) => ball(r, '#FBC4B0', '#EE8E8E') + path(`M0 ${-r * .95}Q${r * .24} ${-r * .5} ${r * .08} ${-r * .12}`, 'none', 2.6, 'opacity=".55"', '#D9736F') + leaf(-2, -r * .88, r * .42, r * .15, 196, C.leafD) + leaf(2, -r * .88, r * .42, r * .15, -14),
  (r) => ball(r, '#C5DBA4', '#8FB07C') + many(5, (i) => path(`M0 ${-r * .94}Q${(i - 2) * r * .62} 0 0 ${r * .94}`, 'none', 3.4, 'opacity=".55"', '#F3F6DC')) + many(4, (i) => path(`M${-r * .85} ${-r * .5 + i * r * .34}Q0 ${-r * .34 + i * r * .34} ${r * .85} ${-r * .5 + i * r * .34}`, 'none', 2.4, 'opacity=".45"', '#F3F6DC')) + twig(r, 1.7),
  (r) => ball(r, '#F2A65E', '#CF7434') + [.25, .6].map((k) => path(`M0 ${-r * .9}C${-r * k * 1.4} ${-r * .6} ${-r * k * 1.4} ${r * .6} 0 ${r * .92}M0 ${-r * .9}C${r * k * 1.4} ${-r * .6} ${r * k * 1.4} ${r * .6} 0 ${r * .92}`, 'none', 3.6, 'opacity=".5"', '#CF7434')).join('') + path(`M-8 ${-r * .82}L-5 ${-r * .99}L10 ${-r * .99}L9 ${-r * .82}Z`, C.leafD, 2.4) + at(-r * .3, -r * .72, daisy(0, 0, .7)),
]
export const fruits = RADII.map((r, i) => { const s = r * 2 + 10; return sprite('fruit_' + i, s, s, at(s / 2, s / 2, F[i](r) + shine(r) + face(r)), { rim: 1.6, wob: 1.2, seed: 7, tex: .35 }) })

// ---------------- flower tiles, 64x64 ----------------
const tile = (id, c, cd, f) => sprite('tile_' + id, 64, 64, rect(3, 3, 58, 58, 13, c, 2.6) + `<path d="M8 50Q32 60 56 50L56 54Q54 58 48 58L16 58Q10 58 8 54Z" fill="${cd}" opacity=".5"/>` + path('M12 15Q13 10 20 10L34 10', 'none', 3, 'opacity=".75"', '#FFFFFF') + f, { rim: 0, wob: 1.2, seed: 5, tex: .35 })
export const tilesArt = [
  tile('daisy', '#F9E08E', '#D9AE3E', daisy(32, 32, .82)), tile('strawberry', '#F9C3C8', '#DB6B80', strawberry(32, 33, .82)), tile('peony', '#E88FA0', C.berry, peony(32, 32, .7)),
  tile('tulip', '#F7BE98', '#D98540', tulip(32, 35, .92, 0, '#FFF1E2', '#FBD9BE')), tile('lavender', '#CFC3E6', '#8A74B8', at(32, 47, lavender(0, 0, .78))), tile('blueberry', '#B4D3C4', '#6E9C86', blueCluster(32, 33, .74)),
  sprite('tile_star', 40, 40, path(star(20, 21, 17, .52), C.butterD, 2.4) + el(15, 15, 3, 2.4, C.cream, 0), { rim: 2 }),
]

// ---------------- rooms ----------------
const shelfRow = (x, y, w) => rect(x, y, w, 12, 5, C.wood, 2.4, '', S2) + path(`M${x + 20} ${y + 12}L${x + 20} ${y + 28}M${x + w - 20} ${y + 12}L${x + w - 20} ${y + 28}`, 'none', 5, '', S2)
const jar = (x, y, c, s = 1) => at(x, y, rect(-17, -34, 34, 34, 8, c, 2.3, '', S2) + path('M-19 -33Q0 -50 19 -33Z', C.cream, 2.3, '', S2) + heart(0, -16, 6, C.cream, 0), s)
export const POT = { x: 410, w: 460, top: 150, floor: 664 }
const kitchen = sprite('bg_kitchen', 1280, 720,
  rect(0, 0, 1280, 720, 0, '#FBE9DC', 0) + many(12, (i) => `<rect x="${i * 110}" width="55" height="600" fill="#F8E0D2" opacity=".7"/>`) + many(40, (i) => heart(27 + (i % 12) * 110, 90 + Math.floor(i / 12) * 130, 5, '#F1C9BE', 0)) +
  rect(26, 74, 330, 176, 22, '#F4DCC6', 3, '', S2) + rect(40, 88, 302, 148, 14, '#DDEDEE', 2.4, '', S2) + clip('win', rect(40, 88, 302, 148, 14, '#000', 0), el(110, 236, 100, 40, '#CFDDC1', 0) + el(270, 240, 110, 46, '#BFD2B4', 0)) + rect(40, 88, 302, 148, 14, 'none', 2.4, '', S2) + path('M191 88L191 236M40 160L342 160', 'none', 6, '', '#F4DCC6') + path('M30 78Q60 150 34 226L30 226ZM352 78Q322 150 348 226L352 226Z', C.blush, 2.2, '', S2) +
  shelfRow(920, 150, 330) + [['#EE8797', 960], ['#8F9BCB', 1010], ['#F6B26B', 1060], ['#B59AD6', 1110]].map(([c, x]) => jar(x, 149, c)).join('') + tulip(1180, 116, .9) + rect(1162, 128, 36, 22, 6, '#BFDDCB', 2.2, '', S2) +
  '<rect y="600" width="1280" height="120" fill="#D9B595"/>' + path('M0 600L1280 600', 'none', 4, '', S2) + many(5, (i) => path(`M0 ${620 + i * 24}Q640 ${614 + i * 24 + (i % 2) * 8} 1280 ${622 + i * 24}`, 'none', 2, 'opacity=".4"', '#A98468')) +
  shadow(640, 690, 270, 20, .34) +
  path(`M${POT.x - 16} ${POT.top - 6}L${POT.x - 16} ${POT.floor - 14}Q${POT.x - 14} ${POT.floor + 24} ${POT.x + 30} ${POT.floor + 24}L${POT.x + POT.w - 30} ${POT.floor + 24}Q${POT.x + POT.w + 14} ${POT.floor + 24} ${POT.x + POT.w + 16} ${POT.floor - 14}L${POT.x + POT.w + 16} ${POT.top - 6}Z`, '#F3FAF8', 4, '', '#7E9A95') +
  rect(POT.x, POT.top, POT.w, POT.floor - POT.top, 16, '#FFF9F0', 0) + rect(POT.x - 28, POT.top - 24, POT.w + 56, 22, 11, '#CFE3DE', 3, '', '#7E9A95'),
  { rim: 0, wob: 2.4, seed: 8, tex: .22, bf: '.009 .014' })
export const potFront = [sprite('pot_front', 500, 540, `<g opacity=".55">${path('M22 40L22 440', 'none', 12, '', '#FFFFFF')}${path('M46 60L46 220', 'none', 6, '', '#FFFFFF')}${path('M478 90L478 470', 'none', 7, '', '#FFFFFF')}</g>`, { raw: true })]
export const GRID = { x: 384, y: 112, cell: 64 }
const greenhouse = sprite('bg_greenhouse', 1280, 720,
  rect(0, 0, 1280, 720, 0, '#E3F0E6', 0) + el(240, 420, 330, 170, '#D2E4CF', 0) + el(1080, 430, 340, 180, '#CBE0CB', 0) + many(18, (i) => at(40 + i * 72, 430 + (i % 3) * 20, path(scallop(0, 0, 46, 40, 9, .22), i % 2 ? '#BCD6B8' : '#C9DFC3', 0))) +
  many(9, (i) => path(`M${i * 160} 0L${i * 160} 560`, 'none', 9, '', '#F8FBF5') + path(`M${i * 160 - 5} 0L${i * 160 - 5} 560M${i * 160 + 5} 0L${i * 160 + 5} 560`, 'none', 1.8, '', '#A9C2AE')) + many(3, (i) => path(`M0 ${90 + i * 190}L1280 ${90 + i * 190}`, 'none', 9, '', '#F8FBF5') + path(`M0 ${85 + i * 190}L1280 ${85 + i * 190}M0 ${95 + i * 190}L1280 ${95 + i * 190}`, 'none', 1.6, '', '#A9C2AE')) +
  '<rect y="556" width="1280" height="170" fill="#D9C3A6"/>' + path('M0 556L1280 556', 'none', 4, '', S2) + many(44, (i) => el((i * 173) % 1280, 580 + ((i * 67) % 130), 34, 10, i % 2 ? '#E3D0B5' : '#CDB594', 0, 'opacity=".8"')) +
  [[60, peony, '#E9A98C'], [170, tulip, '#BFDDCB'], [290, lavender, '#EBCDAE'], [990, tulip, '#CFC3E6'], [1110, daisy, '#E9A98C'], [1220, peony, '#BFDDCB']].map(([x, f, c]) => at(x, 640, shadow(4, 46, 40, 9, .3) + leaf(0, -4, 44, 14, -40) + leaf(0, -4, 44, 14, 220) + f(-18, -26, .9, -14) + f(18, -26, .9, 14) + f(0, -46, 1.1) + path('M-32 -6L32 -6L25 46Q0 52 -25 46Z', c, 2.4, '', S2) + rect(-36, -12, 72, 14, 6, c, 2.4, '', S2))).join('') +
  shadow(642, 672, 300, 20, .3) + rect(GRID.x - 22, GRID.y - 22, 556, 556, 28, '#C99F7D', 3.4, '', S2) + rect(GRID.x - 9, GRID.y - 9, 530, 530, 18, '#94705F', 2.4, '', S2) +
  many(64, (i) => rect(GRID.x + (i % 8) * 64 + 2, GRID.y + Math.floor(i / 8) * 64 + 2, 60, 60, 13, (i + Math.floor(i / 8)) % 2 ? '#B08C78' : '#A8836F', 0)),
  { rim: 0, wob: 1.6, seed: 8, tex: .22, bf: '.009 .014' })
export const rooms = [kitchen, greenhouse]

// ---------------- small things ----------------
export const townIcons = [
  ic('ui_petal', many(5, (i) => g(path('M0 -3Q-13 -16 0 -28Q13 -16 0 -3Z', i % 2 ? '#F2A9B6' : C.blush, 2.3), `translate(32 33) rotate(${i * 72})`)) + el(32, 33, 6.5, 6.5, C.butterD, 2)),
  ic('ui_map', path('M6 16L23 9L41 16L58 9L58 49L41 56L23 49L6 56Z', C.cream) + path('M23 9L23 49M41 16L41 56', 'none', 2) + path('M12 44Q22 28 32 36Q42 42 50 24', 'none', 3, 'stroke-dasharray="4 5"', C.berry) + heart(50, 20, 7, '#D9667F', 1.6)),
  ic('ui_shake', path('M18 18Q14 46 22 50L42 50Q50 46 46 18Z', '#E2A27F') + el(32, 18, 14.5, 5, '#E67F92', 2) + path('M8 20Q4 32 8 44M56 20Q60 32 56 44', 'none', 4)),
  ic('ui_swap', path('M14 26Q18 10 34 12L46 14', 'none', 9) + path('M14 26Q18 10 34 12L46 14', 'none', 4.4, '', C.leaf) + path('M42 4L56 15L41 24Z', C.leaf, 2.2) + path('M50 38Q46 54 30 52L18 50', 'none', 9) + path('M50 38Q46 54 30 52L18 50', 'none', 4.4, '', C.blushD) + path('M22 60L8 49L23 40Z', C.blushD, 2.2)),
]
const ring = (c, inner) => path(scallop(52, 52, 42, 42, 16, .13), C.cream, 2.6) + el(52, 52, 35, 35, c, 2.2) + inner
export const stamps = [
  sprite('stamp_0', 104, 104, ring('#FBD9DC', peony(52, 53, 1)), { rim: 2 }), sprite('stamp_1', 104, 104, ring('#CFE6D8', at(52, 52, many(9, (i) => g(path('M0 -14Q-7 -24 0 -32Q7 -24 0 -14Z', C.butterD, 2), `rotate(${i * 40})`)) + el(0, 0, 13, 13, '#A77B5C', 2.2))), { rim: 2 }),
  sprite('stamp_2', 104, 104, ring('#F8DDB4', at(52, 54, path('M0 -28L8 -14L24 -18L18 -2L28 8L10 10L0 24L-10 10L-28 8L-18 -2L-24 -18L-8 -14Z', '#E58F5B', 2.4) + path('M0 -16L0 30M0 4L12 -6M0 4L-12 -6', 'none', 2))), { rim: 2 }), sprite('stamp_3', 104, 104, ring('#D5E1EE', at(52, 52, many(6, (i) => g(path('M0 0L0 -28M0 -18L-7 -25M0 -18L7 -25', 'none', 6, '', '#7F9AC4') + path('M0 0L0 -28M0 -18L-7 -25M0 -18L7 -25', 'none', 2.6, '', '#FFFFFF'), `rotate(${i * 60})`)))), { rim: 2 }),
  sprite('fx_leaf', 32, 32, path('M16 3Q28 12 18 27Q6 24 6 14Q8 6 16 3Z', '#E3A25F', 1.8) + path('M16 6L16 26', 'none', 1.4), { rim: 0 }), sprite('fx_snow', 32, 32, el(16, 16, 9, 9, '#FFFFFF', 0), { rim: 0, raw: true }),
]
