import { C, path, el, rect, g, at, scallop, star, leaf, stem, sprite, shadow, spark, clip } from './lib.mjs'

// ---- flower heads and fruit, reused by crops, ingredient icons and products ----
export const daisy = (x, y, s = 1, rot = 0) => {
  let p = ''
  for (let i = 0; i < 9; i++) p += g(el(0, -17, 7.4, 12, i % 2 ? '#FFFDF8' : '#FBEFE4', 2.1), `rotate(${i * 40})`)
  return at(x, y, p + el(0, 0, 11, 10.5, C.butterD, 2.3) + el(-2.5, -3, 5.5, 4, C.butter, 0), s, rot)
}
export const strawberry = (x, y, s = 1, rot = 0) => {
  const body = 'M0 28C-15 22 -24 4 -20 -8C-16 -18 -6 -17 0 -14C6 -17 16 -18 20 -8C24 4 15 22 0 28Z'
  const seeds = [[-10, -2], [0, 1], [10, -2], [-5, 10], [6, 11], [0, 19]].map(([a, b]) => el(a, b, 1.5, 2.3, C.butter, 0)).join('')
  return at(x, y, path(body, '#F08C9C') + `<path d="M0 26C-9 22 14 14 18 -6C22 5 14 21 0 26Z" fill="${C.berry}" opacity=".5"/>` + el(-9, -7, 5, 3.4, '#FFE1E4', 0, 'opacity=".85" transform="rotate(-25 -9 -7)"') + seeds +
    path('M0 -13Q-9 -8 -17 -12Q-11 -17 -9 -20Q-4 -20 0 -24Q4 -20 9 -20Q11 -17 17 -12Q9 -8 0 -13Z', C.leaf, 2.2) + path('M0 -22Q1 -28 5 -30', 'none', 3), s, rot)
}
// Open peony: loose wavy outer petals around a wide golden heart, so it never reads as a rose spiral.
const petalP = (r, w, h, f, n, off, sw) => Array.from({ length: n }, (_, i) => g(path(`M0 0Q${-w} ${-h * .35} ${-w * .86} ${-h * .8}Q${-w * .62} ${-h * 1.06} ${-w * .3} ${-h * .93}Q0 ${-h * 1.14} ${w * .3} ${-h * .93}Q${w * .62} ${-h * 1.06} ${w * .86} ${-h * .8}Q${w} ${-h * .35} 0 0Z`, i % 2 ? f[0] : f[1], sw), `rotate(${off + (i * 360) / n}) translate(0 ${-r})`)).join('')
export const peony = (x, y, s = 1, rot = 0) => at(x, y,
  petalP(2, 15, 31, ['#FBD3D8', '#F9C6CE'], 7, 0, 2.1) + petalP(1, 12, 22, [C.blush, '#F2A9B6'], 6, 26, 1.9) + petalP(0, 9, 14, ['#EE97A8', '#E88699'], 5, 8, 1.7) +
  el(0, 0, 8.5, 8, C.butterD, 1.9) + Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return el(Math.cos(a) * 8.5, Math.sin(a) * 8, 2.3, 2.3, C.butter, 1.1) }).join('') + el(-1, -1, 3.2, 2.8, '#C9D8A8', 0), s, rot)
export const tulip = (x, y, s = 1, rot = 0, c = C.peach, cd = '#F2A98B') => at(x, y,
  path('M-19 -20Q-23 12 0 20Q23 12 19 -20Q10 -12 8 -8Q4 -20 0 -27Q-4 -20 -8 -8Q-10 -12 -19 -20Z', c) +
  path('M0 -27Q-13 -8 -8 8Q-4 17 0 19Q4 17 8 8Q13 -8 0 -27Z', cd, 2.1) + path('M-14 -10Q-15 4 -8 11', 'none', 3, 'opacity=".8"', C.cream), s, rot)
export const lavender = (x, y, s = 1, rot = 0) => {
  let p = ''
  const rows = [[-2, 9], [-13, 10], [-24, 9], [-35, 7.5]]
  rows.forEach(([yy, r], i) => { p += el(-r * .72, yy, r * .78, r * .72, i % 2 ? '#B7A5DB' : '#C3B3E3', 2) + el(r * .72, yy, r * .78, r * .72, i % 2 ? C.lavD : '#B7A5DB', 2) + el(0, yy - 3, r * .7, r * .72, C.lav, 1.8) })
  return at(x, y, p + el(0, -45, 6, 7.5, C.lav, 2) + el(-3, -26, 2.6, 1.7, C.cream, 0), s, rot)
}
export const blue = (x, y, s = 1, rot = 0) => at(x, y,
  el(0, 0, 14.5, 14, C.blue) + `<path d="M-6 12A14 13 0 0 0 13 3A16 16 0 0 1 -6 12Z" fill="${C.blueD}" opacity=".75"/>` + el(-6, -6, 4.6, 3.2, '#E3E8FA', 0, 'transform="rotate(-30 -6 -6)"') + path(star(2, 1, 6.4, .5), '#5E6A9C', 1.5), s, rot)
export const blueCluster = (x, y, s = 1) => at(x, y, leaf(4, -16, 26, 10, -30) + leaf(-4, -16, 26, 10, 205, C.leafD) + blue(-15, -6, 1) + blue(14, -7, 1) + blue(-22, 14, .95) + blue(20, 13, .95) + blue(0, 11, 1.12))

const B = 124 // ground line in a 128x140 crop frame
const mound = el(64, B - 3, 29, 9.5, '#94705F', 2.2) + el(58, B - 6, 15, 4, '#B08C78', 0, 'opacity=".7"')
export const sh = shadow(70, B - 1, 36, 9, .34)
export const base = mound
// each crop: sprout, bud, ripe
const S = {
  daisy: [
    // daisy: two round leaves on a short stem
    stem(64, 118, 64, 100, 0, C.leafD, 4) + el(48, 98, 15, 11, C.leaf, 2.2, 'transform="rotate(18 48 98)"') + el(80, 98, 15, 11, C.leaf, 2.2, 'transform="rotate(-18 80 98)"') + path('M38 95Q48 99 60 103M90 95Q80 99 68 103', 'none', 1.3, 'opacity=".45"') + el(64, 93, 5.5, 6, '#FFFDF8', 2),
    stem(64, 118, 64, 80) + stem(60, 118, 42, 92, -4) + leaf(64, 114, 24, 9, -18) + leaf(62, 114, 24, 9, 200, C.leafD) + [[64, 74, 1], [41, 88, .8]].map(([x, y, s]) => at(x, y, el(0, 0, 11, 12, '#FBEFE4') + path('M-10 4Q0 14 10 4Q8 14 0 14Q-8 14 -10 4Z', C.leaf, 2) + path('M-4 -10L-3 2M4 -10L3 2', 'none', 1.5), s)).join(''),
    stem(62, 118, 64, 62) + stem(58, 118, 34, 84, -6) + stem(68, 118, 95, 82, 6) + leaf(66, 112, 34, 12, -14) + leaf(60, 112, 34, 12, 194, C.leafD) + daisy(33, 80, .92, -10) + daisy(96, 78, .92, 12) + daisy(64, 50, 1.12),
  ],
  strawberry: [
    // strawberry: one stalk with three broad toothed leaflets
    stem(64, 118, 64, 92, 0, '#D9899A', 4) + [[-90, 1], [-12, .92], [192, .92]].map(([a, s]) => at(64, 95, path('M0 0Q3 -13 11 -13L14 -10L19 -14L23 -8L29 -8L29 -2L34 0L29 2L29 8L23 8L19 14L14 10L11 13Q3 13 0 0Z', '#86B07F', 2.2) + path('M3 0L28 0M12 0L17 -8M12 0L17 8', 'none', 1.3, 'opacity=".5"'), s, a)).join(''),
    leaf(64, 112, 34, 15, -8, C.leafD) + leaf(64, 112, 34, 15, 188, C.leafD) + leaf(64, 112, 32, 14, -55) + leaf(64, 112, 32, 14, 235) + leaf(64, 110, 30, 14, -92) + [[46, 84], [82, 86]].map(([x, y]) => path(scallop(x, y, 9, 9, 5, .5), '#FFFDF8', 2) + el(x, y, 4, 4, C.butterD, 1.6)).join(''),
    leaf(64, 108, 48, 19, -20, C.leafD) + leaf(64, 108, 48, 19, 200, C.leafD) + leaf(64, 104, 44, 18, -58) + leaf(64, 104, 44, 18, 238) + leaf(64, 100, 42, 17, -92) + strawberry(36, 88, .95, 12) + strawberry(93, 88, .95, -12) + strawberry(64, 88, 1.22),
  ],
  peony: [
    // peony: red shoot with two feathered leaves
    [[-38, C.leaf], [218, C.leafD]].map(([a, c]) => at(64, 114, path('M0 0L40 0', 'none', 3) + [[10, 9], [20, 11], [30, 9]].map(([x, l]) => leaf(x, 0, l + 5, 5, -58, c, 1.8) + leaf(x, 0, l + 5, 5, 58, c, 1.8)).join('') + leaf(37, 0, 14, 6, 0, c, 1.8), 1, a)).join('') + path('M64 118Q54 100 64 82Q74 100 64 118Z', C.blushD, 2.2) + path('M64 114Q60 100 64 90', 'none', 1.6, 'opacity=".6"', C.cream),
    stem(64, 118, 64, 84) + leaf(64, 112, 36, 13, -24) + leaf(64, 112, 36, 13, 204, C.leafD) + el(64, 74, 18, 19, C.blush) + path('M64 56Q54 72 64 92Q74 72 64 56Z', '#F9C9CF', 1.9) + path('M47 82Q64 98 81 82Q78 96 64 96Q50 96 47 82Z', C.leaf, 2.2),
    stem(64, 118, 64, 84) + leaf(64, 110, 46, 17, -12) + leaf(64, 110, 46, 17, 192, C.leafD) + leaf(64, 106, 44, 15, -42) + leaf(64, 106, 44, 15, 222, C.leafD) + peony(64, 58, 1.28),
  ],
  tulip: [
    path('M64 116Q55 100 63 90Q71 102 64 116Z', C.leaf, 2.2) + path('M66 116Q72 104 80 102Q79 113 66 116Z', C.leafD, 2.2),
    stem(64, 118, 64, 76) + path('M62 117Q38 104 42 80Q58 92 64 117Z', C.leaf) + path('M66 117Q90 106 88 82Q70 94 66 117Z', C.leafD) + path('M64 48Q50 64 55 78Q64 84 73 78Q78 64 64 48Z', '#DCE3BE') + path('M64 48Q60 64 64 80', 'none', 1.8),
    stem(56, 118, 40, 66, -4) + stem(70, 118, 90, 64, 4) + stem(64, 118, 65, 46) + path('M60 118Q26 106 24 76Q50 88 62 118Z', C.leaf) + path('M68 118Q102 108 104 78Q78 90 66 118Z', C.leafD) + tulip(37, 56, .84, -10, '#FFE3D2', C.peach) + tulip(93, 54, .84, 10, '#FFE3D2', C.peach) + tulip(65, 34, 1.12),
  ],
  lavender: [
    [-90, -60, -120].map((a) => leaf(64, 116, 24, 4.5, a, '#A9BFA6')).join(''),
    [[46, 88, -8], [82, 90, 8], [64, 78, 0]].map(([x, y, r]) => stem(64, 118, x, y, 0, C.leafD, 4) + at(x, y, el(0, -4, 6, 9, C.sage, 2.2) + el(0, -15, 5, 7, '#C9CFDD', 2), 1, r)).join('') + leaf(64, 116, 30, 5, -25, '#A9BFA6') + leaf(64, 116, 30, 5, 205, '#A9BFA6'),
    leaf(64, 116, 38, 6, -30, C.leafD) + leaf(64, 116, 38, 6, 210, C.leafD) + leaf(64, 116, 42, 6, -52, '#A9BFA6') + leaf(64, 116, 42, 6, 232, '#A9BFA6') + [[33, 80, -14, 1], [95, 80, 14, 1], [64, 66, 0, 1.2]].map(([x, y, r, s]) => stem(64, 118, x, y, 0, C.leafD, 4) + lavender(x, y, s, r)).join(''),
  ],
  blueberry: [
    leaf(64, 115, 16, 9, -48, '#A7BFAE') + leaf(64, 115, 16, 9, 228, '#8FB09A') + el(64, 104, 4, 4, '#C9D3B5', 2),
    stem(64, 118, 64, 80, 0, '#A58673') + leaf(64, 104, 32, 13, -14, C.leafD) + leaf(64, 104, 32, 13, 194, C.leafD) + leaf(64, 92, 28, 12, -46) + leaf(64, 92, 28, 12, 226) + [[52, 78], [76, 80], [64, 68]].map(([x, y]) => el(x, y, 8.5, 9, '#D8E0C4', 2.2) + path(star(x + 1, y + 2, 4, .5), C.leafD, 1.1)).join(''),
    stem(64, 118, 64, 80, 0, '#A58673') + leaf(64, 106, 46, 17, -8, C.leafD) + leaf(64, 106, 46, 17, 188, C.leafD) + leaf(64, 80, 46, 17, -38) + leaf(64, 80, 46, 17, 218) + leaf(64, 70, 38, 15, -90, C.leaf) + blueCluster(64, 74, 1.32),
  ],
}
export const crops = Object.entries(S).flatMap(([id, a]) => ['sprout', 'bud', 'ripe'].map((k, i) => sprite(`crop_${id}_${k}`, 128, 140, base + a[i], { under: sh, hc: i > 0, seed: 5 + i })))

const icon = (id, body) => sprite(`item_${id}`, 88, 88, body, { hc: true })
export const items = [
  icon('daisy', daisy(44, 44, 1.28)), icon('strawberry', strawberry(44, 45, 1.32)), icon('peony', peony(44, 44, 1.08)),
  icon('tulip', stem(44, 80, 44, 54) + leaf(44, 78, 24, 9, -40) + tulip(44, 38, 1.18)),
  icon('lavender', stem(44, 82, 44, 56) + leaf(44, 80, 24, 6, -40) + leaf(44, 80, 24, 6, 220) + lavender(44, 60, 1.12)),
  icon('blueberry', blueCluster(44, 44, 1.02)),
]

// ---- products ----
export const sp = (list) => list.map(([x, y, r]) => spark(x, y, r, '#FFF6D8')).join('')
export const tiny = (x, y) => path(scallop(x, y, 5, 5, 5, .6), '#FFFDF8', 1.5) + el(x, y, 2.3, 2.3, C.butterD, 1)
const seal = (x, y) => path(scallop(x, y, 8.5, 8.5, 9, .18), C.berry, 2) + path(star(x, y, 4.6, .5), '#D9899A', 0)
const wrap = (c, cd) => path('M24 56L58 112Q60 114 62 112L96 56Q78 70 60 66Q42 70 24 56Z', c) + path('M60 66L60 112L94 58Q78 70 60 66Z', cd, 0, 'opacity=".55"') + path('M24 56Q42 70 60 66Q78 70 96 56', 'none') + path('M38 68L57 104M82 68L63 104', 'none', 1.4, 'opacity=".4"')
export const bouquet = (flowers, c, cd, bc, bd, fine) => flowers + wrap(c, cd) + (fine ? path(scallop(60, 62, 34, 7, 11, .3), C.cream, 1.8) : '') + (fine ? at(60, 88, '', 1) + bowBig(60, 86, bc, bd) + seal(60, 85) : bowBig(60, 88, bc, bd, .72))
const bowBig = (x, y, f, d, s = 1.12) => at(x, y, path('M-2 3L-11 21L-4 19L1 24L3 5Z', d, 2) + path('M2 3L11 21L4 19L-1 24L-3 5Z', f, 2) + path('M0 0C-10 -14 -24 -12 -23 0C-24 11 -10 12 0 0Z', f) + path('M0 0C10 -14 24 -12 23 0C24 11 10 12 0 0Z', f) + el(0, 0, 5, 5.5, d, 2), s)
export const jar = (jam, jamD, cloth, clothD, label, fine) => {
  const b = 'M28 46Q22 50 22 60L22 94Q22 108 36 108L84 108Q98 108 98 94L98 60Q98 50 92 46Z'
  return path(b, '#FBF3EE') + clip('j' + label.length + (fine ? 1 : 0), `<path d="${b}"/>`, rect(20, 54, 80, 60, 0, jam, 0) + `<path d="M98 60Q92 100 40 108L98 110Z" fill="${jamD}" opacity=".6"/>` + path('M20 56Q34 50 48 56T76 56T104 56', 'none', 3, 'opacity=".6"', C.cream)) + path(b, 'none') +
    path('M30 62L30 90', 'none', 5, 'opacity=".85"', '#fff') + el(60, 83, 21, 17, C.cream, 2.1) + label +
    path('M26 42Q20 50 17 54Q26 50 32 57Q39 51 46 58Q53 52 60 58Q67 52 74 58Q81 51 88 57Q94 50 103 54Q100 50 94 42Q92 24 60 24Q28 24 26 42Z', cloth) +
    path('M44 26Q38 38 40 54M60 24L60 56M76 26Q82 38 80 54M28 38Q60 46 92 38', 'none', 3.4, 'opacity=".75"', clothD) + path('M27 43Q60 53 93 43', 'none', fine ? 6.5 : 4.4) + path('M27 43Q60 53 93 43', 'none', fine ? 4 : 2.2, '', fine ? C.blushD : C.butterD) +
    (fine ? bowBig(60, 47, C.blush, C.blushD, .8) + seal(89, 98) + tiny(44, 24) + tiny(75, 24) : '')
}
export const cup = (tea, teaD, deco, body, bodyD, fine) =>
  el(60, 101, 44, 10, fine ? C.cream : body) + el(60, 99, 27, 5.5, bodyD, 1.6) + path('M90 58Q112 56 108 74Q104 88 84 86', 'none', 9.5) + path('M90 58Q112 56 108 74Q104 88 84 86', 'none', 4.6, '', body) +
  path('M20 50Q20 98 46 100L74 100Q100 98 100 50Z', body) + `<path d="M98 54Q96 96 60 99L74 99Q99 97 98 54Z" fill="${bodyD}"/>` + (fine ? path('M22 66Q60 82 98 66', 'none', 4, '', C.butterD) : '') +
  el(60, 50, 40, 13.5, C.cream) + el(60, 52, 33, 9.5, tea, 1.9) + `<path d="M30 53Q60 66 90 53Q80 61 60 61Q40 61 30 53Z" fill="${teaD}" opacity=".6"/>` + deco +
  path('M46 32Q40 24 47 17Q53 11 48 5M68 32Q62 24 69 17Q75 11 70 5', 'none', 4, 'opacity=".9"', '#FFF6EE') +
  (fine ? bowBig(30, 84, C.blush, C.blushD, .62) + seal(74, 84) + tiny(98, 98) + tiny(24, 100) : '')

const P = {
  spring_posy: (f) => bouquet(leaf(40, 52, 30, 11, 215) + leaf(80, 52, 30, 11, -35, C.leafD) + daisy(34, 48, .84, -14) + daisy(86, 48, .84, 14) + daisy(60, 35, 1) + (f ? tiny(18, 38) + tiny(102, 38) : ''), '#D7E4D0', C.sage, C.butter, C.butterD, f),
  strawberry_jam: (f) => jar('#EE8797', C.berry, '#FBD9DC', '#EE9AA8', strawberry(60, 82, .5), f),
  peony_berry_tea: (f) => cup('#EFA0AE', C.berry, peony(68, 47, .36) + strawberry(46, 48, .4, 20), '#FBDDDF', C.blush, f),
  sweetheart_bouquet: (f) => bouquet(leaf(36, 54, 34, 11, 220) + leaf(84, 54, 34, 11, -40, C.leafD) + tulip(36, 38, .92, -18) + tulip(84, 38, .92, 18) + tulip(60, 31, .92, 0, '#FFE3D2', C.peach) + daisy(60, 53, .72), C.blush, C.blushD, C.cream, C.peach, f) + (f ? '' : ''),
  lavender_goodnight_tea: (f) => cup('#EAD9A2', C.butterD, lavender(74, 54, .38, 62) + daisy(47, 50, .42), '#DDD3EF', '#B9A9DB', f) ,
  peony_ceremony_bouquet: (f) => bouquet(lavender(26, 60, .7, -62) + lavender(94, 60, .7, 62) + lavender(48, 40, .62, -14) + lavender(73, 40, .62, 14) + peony(38, 52, .72) + peony(82, 52, .72) + peony(60, 44, .76), C.cream, C.peach, C.lav, C.lavD, f),
  blueberry_jam: (f) => jar('#8F9BCB', '#5E6A9C', '#DCE3F5', '#A5B2DC', blue(53, 80, .55) + blue(67, 80, .55) + blue(60, 90, .55) + '<g/>', f),
  moonlight_preserve: (f) => jar('#A894CF', '#6A5A96', '#E6DDF4', '#BBA9DE', path('M64 71A12 12 0 1 0 72 88A10 10 0 0 1 64 71Z', C.butterD, 1.8) + path(star(73, 76, 4, .45), C.butterD, 1) + '<g/><g/>', f),
}
export const products = Object.entries(P).flatMap(([id, f], i) => [
  sprite(`prod_${id}_1`, 120, 120, f(false), { under: shadow(66, 109, 36, 7, .24), hc: true, seed: 11 + i }),
  sprite(`prod_${id}_2`, 120, 120, f(true), { under: el(60, 64, 60, 58, 'url(#glow)', 0) + shadow(66, 109, 36, 7, .24), over: sp([[14, 20, 9], [108, 30, 7], [104, 112, 6]]), hc: true, seed: 11 + i }),
])
