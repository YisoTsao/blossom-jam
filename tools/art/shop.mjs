import { C, path, el, rect, g, at, scallop, star, leaf, stem, sprite, shadow, spark, heart, clip, bow, rng } from './lib.mjs'
import { daisy, strawberry, peony, tulip, lavender, blueCluster } from './plants.mjs'
export const L = { sx: 644, sw: 630 }
const R = rng(12)
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const S = '#A88A78' // softer line for the low-contrast background
const S2 = '#8F7465'

// ---------------- background ----------------
const tree = (x, y, s, c, cd) => at(x, y, path('M-7 30L-5 -6L5 -6L7 30Z', '#C9A98C', 2, '', S) + path(scallop(0, -34, 40, 36, 10, .2), c, 2, '', '#8FA98D') + path(scallop(-10, -44, 22, 17, 7, .2), cd, 0, 'opacity=".55"') + many(5, () => el(-24 + R() * 48, -52 + R() * 36, 3, 3, C.blush, 0, 'opacity=".9"')), s)
const fence = many(17, (i) => { const x = 6 + i * 38; return path(`M${x} 150L${x} 112Q${x + 11} 98 ${x + 22} 112L${x + 22} 150Z`, i % 3 ? '#F9E9D6' : '#F4DFC8', 1.8, '', S) }) + rect(-6, 120, 660, 8, 4, '#EFD6BC', 1.6, '', S) + rect(-6, 137, 660, 8, 4, '#EFD6BC', 1.6, '', S)
const tufts = many(70, () => { const x = R() * 1280, y = 165 + R() * 540; return path(`M${x} ${y}q-3 -8 -6 -9M${x} ${y}q0 -9 1 -12M${x} ${y}q3 -7 7 -8`, 'none', 2, 'opacity=".55"', '#93AE8D') })
const petals = many(34, () => { const x = R() * 640, y = 160 + R() * 550; return at(x, y, many(5, (i) => g(el(0, -3.4, 2.4, 3, R() > .5 ? '#FFFDF8' : '#F9D5D8', 0), `rotate(${i * 72})`)) + el(0, 0, 1.8, 1.8, C.butterD, 0), .9 + R() * .5) })
const bed = shadow(302, 568, 292, 20, .22) + rect(22, 152, 540, 414, 26, '#C99F7D', 3, '', S2) + rect(34, 163, 516, 392, 18, '#CDB094', 2, '', S2) +
  many(9, (i) => path(`M${50 + i * 60} 154L${50 + i * 60 + 24} 154`, 'none', 2, 'opacity=".45"', '#FFF1E0')) + many(8, (i) => path(`M${70 + i * 62} 561L${70 + i * 62 + 28} 561`, 'none', 2, 'opacity=".35"', C.cocoa))
const x0 = L.sx, w = L.sw
const plank = (y, h, c) => rect(x0, y, w, h, 0, c, 0)
const stall =
  shadow(x0 + w / 2 + 8, 716, w / 2 + 8, 14, .3) +
  rect(x0 + 6, 92, w - 12, 318, 10, '#F3DCC6', 2.6, '', S2) + // interior
  many(9, (i) => path(`M${x0 + 72 + i * 62} 96L${x0 + 72 + i * 62} 400`, 'none', 2, 'opacity=".4"', '#D9B797')) +
  many(26, (i) => { const x = x0 + 34 + (i % 9) * 68, y = 160 + Math.floor(i / 9) * 82; return at(x, y, heart(0, 0, 4.5, '#F1C9BE', 0)) }) +
  rect(x0 + 2, 90, 20, 520, 8, C.wood, 2.6, '', S2) + rect(x0 + w - 22, 90, 20, 520, 8, C.wood, 2.6, '', S2) +
  // counter body holding the shelf (left) and workbenches (right)
  rect(x0, 392, w, 322, 18, C.wood, 3, '', S2) + many(5, (i) => path(`M${x0 + 12} ${440 + i * 58}Q${x0 + w / 2} ${436 + i * 58 + (i % 2) * 7} ${x0 + w - 12} ${441 + i * 58}`, 'none', 2, 'opacity=".45"', C.woodD)) +
  rect(x0 + 12, 426, 366, 168, 16, '#C9A080', 2.8, '', S2) + rect(x0 + 20, 434, 350, 72, 11, '#F5E1CB', 2.200, '', S2) + rect(x0 + 20, 514, 350, 72, 11, '#F5E1CB', 2.2, '', S2) +
  many(3, (i) => [434, 514].map((y) => path(`M${x0 + 108 + i * 87} ${y + 4}L${x0 + 108 + i * 87} ${y + 68}`, 'none', 2.4, 'opacity=".55"', C.woodD)).join('')) +
  rect(x0 + 388, 426, 230, 168, 16, '#F8E6D2', 2.6, '', S2) + path(`M${x0 + 503} 438L${x0 + 503} 582`, 'none', 2, 'stroke-dasharray="2 9"', C.woodD) +
  rect(x0 + 10, 602, w - 20, 108, 16, '#D9B595', 2.4, '', S2)
const cart = at(604, 132, shadow(4, 24, 40, 7) + path('M-34 -10L34 -10L28 16L-26 16Z', C.woodL, 2.2, '', S2) + path('M34 -8L50 -18', 'none', 5, '', S2) + el(-10, 18, 11, 11, C.wood, 2.4, '', S2) + el(-10, 18, 3, 3, S2, 0) + daisy(-20, -18, .6) + peony(2, -20, .5) + tulip(22, -20, .5, 10), .82)
export const bg = [sprite('bg_main', 1280, 720,
  rect(0, 0, 1280, 720, 0, '#CFDDC1', 0) + `<rect width="1280" height="110" fill="#E4EEF0"/>` + el(140, 116, 300, 70, '#D3E1CF', 0) + el(560, 120, 320, 80, '#C9DAC2', 0) + el(1100, 118, 360, 74, '#D3E1CF', 0) +
  el(210, 40, 60, 14, '#FBFBF7', 0, 'opacity=".9"') + el(250, 32, 40, 15, '#FBFBF7', 0, 'opacity=".9"') + el(480, 58, 50, 11, '#FBFBF7', 0, 'opacity=".8"') + `<rect y="112" width="1280" height="610" fill="#CFDDC1"/>` +
  tree(38, 112, 1.05, '#BFD2B4', '#DCE7CC') + tree(120, 104, .8, '#C7D8BE', '#E2EBD4') + tree(330, 104, .9, '#BFD2B4', '#DCE7CC') + tree(430, 108, .72, '#C7D8BE', '#E2EBD4') + tree(540, 102, .95, '#BFD2B4', '#DCE7CC') + fence +
  many(24, () => el(R() * 1280, 170 + R() * 540, 40 + R() * 70, 12 + R() * 16, R() > .5 ? '#DBE6CD' : '#C3D4B6', 0, 'opacity=".6"')) +
  path('M560 720Q566 560 600 470Q622 400 646 380L660 720Z', '#EFE0C6', 0, 'opacity=".85"') + many(9, () => el(584 + R() * 52, 440 + R() * 260, 11, 6, '#DFCBAE', 1.4, 'opacity=".8"', '#C5AC8E')) +
  tufts + petals + cart + bed + stall, { rim: 0, wob: 3, seed: 8, tex: .24, bf: '.009 .014' })]

// ---------------- plots 124x118 ----------------
const mound = path('M8 62Q4 20 30 14Q62 6 94 14Q120 20 116 62Q118 100 96 106Q62 114 28 106Q6 100 8 62Z', C.soil, 2.6) + path('M18 46Q62 28 106 46M16 66Q62 50 108 66M20 86Q62 72 104 86', 'none', 4.5, 'opacity=".55"', '#6A4B40') + path('M20 40Q62 20 104 40M18 60Q62 43 106 60', 'none', 3, 'opacity=".4"', '#B08C78')
const lockIcon = (x, y, s) => at(x, y, path('M-10 -2L-10 -12Q-10 -23 0 -23Q10 -23 10 -12L10 -2', 'none', 7.5) + path('M-10 -2L-10 -12Q-10 -23 0 -23Q10 -23 10 -12L10 -2', 'none', 3, '', C.wood) + rect(-16, -4, 32, 25, 7, C.butterD) + el(0, 6, 3.6, 3.6, C.cocoa, 0) + path('M0 7L0 13', 'none', 3.4), s)
export const plots = [
  sprite('plot_empty', 124, 118, mound, { rim: 0, seed: 14, tex: .3 }),
  sprite('plot_locked', 124, 118, path('M8 62Q4 20 30 14Q62 6 94 14Q120 20 116 62Q118 100 96 106Q62 114 28 106Q6 100 8 62Z', '#BDCFAC', 2.2, '', '#8FA98D') + path('M14 84Q10 36 40 26Q62 18 84 26Q114 36 110 84', 'none', 6.5, '', '#8FA98D') + path('M14 84Q10 36 40 26Q62 18 84 26Q114 36 110 84', 'none', 3, '', C.leaf) + [[17, 58, 190], [24, 40, 100], [48, 24, -150], [76, 24, -30], [100, 40, 80], [107, 58, -10]].map(([x, y, a], i) => leaf(x, y, 17, 7, a, i % 2 ? C.leaf : C.leafD, 1.8)).join('') + [[14, 82, C.blush], [30, 32, C.lav], [62, 21, C.blush], [94, 32, C.butter], [110, 82, C.blush]].map(([x, y, c]) => at(x, y, path('M0 -9Q9 -5 7 4Q4 10 0 10Q-4 10 -7 4Q-9 -5 0 -9Z', c, 2) + path('M0 -9Q-3 0 0 9M-7 5Q0 13 7 5', 'none', 1.4, 'opacity=".6"'))).join('') + many(3, (i) => daisy(38 + i * 25, 98 - (i % 2) * 4, .34)) + lockIcon(62, 62, .8), { rim: 0 }),
  sprite('plot_sel', 124, 118, path('M8 62Q4 20 30 14Q62 6 94 14Q120 20 116 62Q118 100 96 106Q62 114 28 106Q6 100 8 62Z', 'none', 5, '', C.cream), { rim: 0, raw: true }),
]
// Stands in for the second shelf row until it is bought.
export const shelfDeco = [sprite('shelf_deco', 350, 72,
  at(40, 0, path('M-12 34Q-17 60 -9 66L9 66Q17 60 12 34Z', '#BFDDCB') + tulip(-9, 20, .5, -14) + tulip(9, 19, .5, 12) + daisy(0, 14, .52) + path('M-12 36L12 36', 'none', 2.4)) +
  at(100, 47, rect(-16, -10, 32, 30, 8, '#EE8797', 2.3) + path('M-18 -9Q0 -26 18 -9Z', C.cream, 2.3) + heart(0, 5, 6, C.cream, 0)) + at(137, 51, rect(-13, -8, 26, 24, 7, '#8F9BCB', 2.3) + path('M-15 -7Q0 -21 15 -7Z', C.butter, 2.3)) +
  at(196, 0, rect(-26, 54, 52, 12, 3, C.lav, 2.2) + rect(-22, 42, 44, 12, 3, C.blush, 2.2) + rect(-24, 30, 46, 12, 3, C.sage, 2.2)) + at(196, 20, el(0, 2, 10, 8, C.cream, 2.2) + path('M9 0Q17 0 14 6Q12 9 8 7', 'none', 2.2)) +
  at(258, 0, path('M-20 40L20 40L15 66Q0 70 -15 66Z', C.wood) + strawberry(-9, 34, .5, -10) + strawberry(9, 34, .5, 10) + path('M-18 50L18 50', 'none', 1.8, 'opacity=".6"')) +
  lockIcon(318, 40, .8), { rim: 1.6, seed: 17 })]
// ---------------- stall dressing ----------------
function awning(id, a, b, deco = '') {
  const n = 14, W0 = 650, sw = W0 / n
  let s = ''
  for (let i = 0; i < n; i++) { const x = 5 + i * sw, t = 22 + i * (sw - 2.4); const f = i % 2 ? b : a
    s += path(`M${t} 6L${t + sw - 2.4} 6L${x + sw} 56Q${x + sw} 80 ${x + sw / 2} 80Q${x} 80 ${x} 56Z`, f, 2.3) + `<path d="M${x} 56Q${x} 80 ${x + sw / 2} 80Q${x + sw} 80 ${x + sw} 56Z" fill="#8A5A5E" opacity=".13"/>` }
  return sprite(`awning_${id}`, 660, 92, s + rect(16, 2, 628, 10, 5, C.woodL, 2.3) + deco, { under: `<rect x="14" y="70" width="632" height="18" fill="#8A5A5E" opacity=".22" filter="url(#blur)"/>`, rim: 1.6, seed: 6, tex: .4 })
}
export const awnings = [awning('pink', C.blush, C.cream), awning('mint', '#BFDDCB', C.cream), awning('lavender', C.lav, '#FBF4FB', many(6, (i) => at(62 + i * 107, 30, path(star(0, 0, 8, .45), C.butter, 1.6))))]
function cloth(id, c, trim, inner) {
  let d = 'M4 4L632 4L632 26'
  for (let i = 0; i < 16; i++) { const x = 632 - i * 39.25; d += `Q${x - 19.6} 46 ${x - 39.25} 26` }
  d += 'Z'
  return sprite(`cloth_${id}`, 636, 44, path(d, c) + clip('c' + id, `<path d="${d}"/>`, inner) + path(d) + path('M6 10L630 10', 'none', 3, 'opacity=".7"', trim), { rim: 1.6, tex: .4, under: '<rect x="8" y="24" width="620" height="16" fill="#8A5A5E" opacity=".25" filter="url(#blur)"/>' })
}
export const cloths = [cloth('plain', C.cream, C.peach, many(16, (i) => el(20 + i * 39.3, 24, 3, 3, C.peach, 0))),
  cloth('gingham', '#FFF6F2', C.blushD, many(32, (i) => `<rect x="${i * 20}" y="0" width="10" height="50" fill="${C.blushD}" opacity=".5"/>`) + many(3, (i) => `<rect x="0" y="${i * 18}" width="640" height="9" fill="${C.blushD}" opacity=".45"/>`)),
  cloth('lavender', '#DDD3EF', C.lavD, many(11, (i) => at(30 + i * 58, 34, lavender(0, 0, .42, 12))))]
export const wire = (n, f) => { let d = 'M4 8', o = ''; const s = 632 / n; for (let i = 0; i < n; i++) d += `Q${4 + s * (i + .5)} 34 ${4 + s * (i + 1)} 8`; for (let i = 0; i < n; i++) for (const k of [.22, .5, .78]) { const y = 8 + 2 * k * (1 - k) * 26; o += f(4 + s * (i + k), y, i * 3 + [.22, .5, .78].indexOf(k)) } return path(d, 'none', 2.4) + o }
export const bulbs = (id, n, f) => sprite(`lights_${id}`, 640, 60, wire(n, f), { rim: 1.4 })
export const lights = [
  bulbs('plain', 5, (x, y) => el(x, y + 7, 5, 6, C.butter, 2)),
  bulbs('berry', 6, (x, y, i) => i % 2 ? path(`M${x - 11} ${y}L${x + 11} ${y}L${x} ${y + 21}Z`, i % 4 === 1 ? C.blush : C.sage, 2) : strawberry(x, y + 16, .5)),
  bulbs('lavender', 5, (x, y, i) => i % 3 === 1 ? path(`M${x + 5} ${y + 5}A11 11 0 1 0 ${x + 9} ${y + 22}A9 9 0 0 1 ${x + 5} ${y + 5}Z`, C.butter, 2) : at(x, y + 13, path(scallop(0, 0, 9, 9, 6, .3), C.lav, 2))),
  bulbs('golden', 5, (x, y) => path(star(x, y + 13, 12, .5), C.butterD, 2) + el(x - 2, y + 10, 2.4, 2.4, C.cream, 0)),
]
const jarMini = (x, y, s) => at(x, y, rect(-13, -10, 26, 24, 6, '#EE8797', 2.2) + path('M-15 -10Q0 -24 15 -10Z', C.cream, 2.2) + heart(0, 3, 5, C.cream, 0), s)
export const signs = [
  sprite('sign_plain', 170, 66, rect(6, 6, 158, 54, 20, C.woodL) + daisy(52, 33, .92) + jarMini(88, 34, 1) + strawberry(122, 35, .68), {}),
  sprite('sign_mint', 170, 66, path(scallop(85, 33, 74, 24, 18, .16), C.leaf) + rect(20, 13, 130, 40, 18, C.cream, 2.3) + tulip(54, 34, .66, -8) + jarMini(86, 34, .95) + tulip(118, 34, .66, 8), {}),
  sprite('sign_golden', 170, 66, path('M20 14Q85 -4 150 14Q168 33 150 52Q85 70 20 52Q2 33 20 14Z', C.butterD) + path('M28 19Q85 4 142 19Q156 33 142 47Q85 62 28 47Q14 33 28 19Z', '#FFF6DC', 2.2) + peony(52, 33, .56) + path(star(85, 33, 15, .5), C.butterD) + peony(118, 33, .56), {}),
  sprite('sign_honey', 170, 66, rect(6, 8, 158, 50, 14, C.woodD) + path('M12 16Q40 34 58 20Q74 8 92 26Q108 36 120 20Q140 10 158 18L158 12Q155 9 150 9L20 9Q12 10 12 16Z', '#F2BE5C', 2.2) + el(85, 40, 18, 14, '#F9DC8C') + path('M75 32L75 48M85 27L85 53M95 32L95 48', 'none', 4) + el(74, 26, 8, 5, C.cream, 1.900) + el(95, 26, 8, 5, C.cream, 1.9), {}),
]
export const ground = (id, b) => sprite(`ground_${id}`, 120, 120, b, { under: shadow(66, 108, 46, 9, .28) })
export const grounds = [
  ground('basket', path('M26 56Q28 14 60 14Q92 14 94 56', 'none', 10) + path('M26 56Q28 14 60 14Q92 14 94 56', 'none', 5, '', C.wood) + strawberry(42, 50, .74, -12) + strawberry(80, 50, .74, 12) + strawberry(60, 44, .8) + path('M14 58L106 58L96 106Q60 114 24 106Z', C.wood) + path('M20 74L100 74M24 90L97 90M40 60L44 107M60 60L60 110M80 60L76 107', 'none', 2, 'opacity=".6"') + path('M10 56Q60 46 110 56L104 74Q94 66 84 76Q72 66 60 77Q48 66 36 76Q26 66 16 74Z', '#FBD9DC')),
  ground('planter', path('M86 72Q112 60 110 88Q108 98 90 96', 'none', 9.5) + path('M86 72Q112 60 110 88Q108 98 90 96', 'none', 4.500, '', '#BFDDCB') + path('M32 84L8 58L2 62', 'none', 11) + path('M32 84L8 58', 'none', 6, '', '#BFDDCB') + stem(48, 66, 40, 34, -3) + stem(74, 66, 82, 34, 3) + stem(60, 66, 60, 26) + leaf(56, 64, 28, 10, 210) + leaf(66, 64, 28, 10, -30) + tulip(38, 28, .72, -10) + tulip(83, 28, .72, 10) + daisy(60, 28, .85) + path('M28 62L92 62L88 108Q60 116 32 108Z', '#BFDDCB') + el(60, 62, 32, 7, '#8D6E63') + heart(60, 86, 9, C.cream, 0)),
  ground('fountain', el(60, 96, 54, 16, '#F6E6D2') + el(60, 91, 45, 11, '#BFD9E6', 2) + path('M52 88L55 60L65 60L68 88Z', '#F6E6D2') + el(60, 58, 28, 9, '#F6E6D2') + el(60, 55, 22, 5.5, '#CFE6EE', 1.9) + path('M60 50Q58 20 42 26Q34 32 36 50M60 50Q62 20 78 26Q86 32 84 50M60 50L60 16', 'none', 4, 'opacity=".9"', '#A9D0E2') + path(star(60, 14, 10, .5), C.butterD, 2.2) + peony(18, 100, .42) + peony(102, 100, .42)),
  ground('catbed', path('M24 88Q18 44 30 22Q46 30 60 30Q74 30 90 22Q102 44 96 88Z', C.blush) + path('M36 80Q32 50 38 36Q50 42 60 42Q70 42 82 36Q88 50 84 80Z', '#FBE7E2', 2) + heart(60, 58, 9, C.blushD, 0) + el(60, 92, 52, 18, C.blushD) + el(60, 86, 40, 11, '#FFF6F2', 2) + path('M34 86Q60 96 86 86', 'none', 2, 'opacity=".5"')),
  ground('mailbox', path('M54 74L54 110L66 110L66 74Z', C.wood) + path('M20 78L20 44Q20 20 46 20L82 20Q104 22 104 46L104 78Z', C.berry) + path('M20 78L20 44Q20 22 42 22Q64 22 64 44L64 78Z', '#C76478') + rect(30, 46, 24, 7, 3, C.ink, 0) + path('M84 40L84 10L104 16L86 24', C.butterD, 2.4) + daisy(20, 104, .52) + daisy(98, 104, .52) + rect(72, 50, 24, 17, 3, C.cream, 2) + path('M72 52L84 60L96 52', 'none', 1.800)),
]
// ---------------- workbenches 116x120 ----------------
export const benchTop = path('M8 74L108 74L108 88L8 88Z', C.wood) + path('M16 88L20 112M100 88L96 112', 'none', 9.5) + path('M16 88L20 112M100 88L96 112', 'none', 4.6, '', C.woodD)
export const stations = [
  sprite('station_bench', 116, 120, benchTop + el(26, 62, 11, 11, C.blush) + el(26, 62, 4, 4, C.cream, 1.8) + path('M34 70Q46 78 56 72', 'none', 3.4, '', C.blushD) + path('M78 72L74 46L98 46L94 72Z', '#BFDDCB') + daisy(80, 38, .5) + tulip(94, 34, .5, 8) + path('M52 64L66 54M52 56L66 66', 'none', 3) + el(50, 68, 4, 4, C.butterD, 2), {}),
  sprite('station_bench_on', 116, 120, benchTop + path('M36 34L58 76L80 34Q58 46 36 34Z', C.sage) + daisy(42, 28, .62) + daisy(74, 28, .62) + daisy(58, 20, .72) + el(20, 64, 10, 10, C.blush) + path('M28 66Q44 74 54 62', 'none', 3.4, '', C.blushD) + bow(58, 60, .66) + path('M88 66L100 54M88 56L100 68', 'none', 3), {}),
  ...['', '_on'].map((k) => sprite('station_pot' + k, 116, 120, path('M22 112L94 112L88 90L28 90Z', '#F6D9C0') + path('M40 108Q36 98 44 92Q46 98 50 90Q56 98 58 88Q64 96 66 90Q72 96 76 92Q80 100 76 108Z', k ? '#F6B45F' : '#C9A080', 2) + path('M12 54Q4 52 6 62Q10 68 18 66M104 54Q112 52 110 62Q106 68 98 66', 'none', 5.5) +
    path('M14 48Q14 94 38 94L78 94Q102 94 102 48Z', '#E2A27F') + `<path d="M100 52Q98 92 60 92L80 94Q102 92 100 52Z" fill="#B97558" opacity=".55"/>` + path('M24 60Q26 76 34 84', 'none', 4.500, 'opacity=".8"', '#FFE6D2') + el(58, 48, 46, 13, '#EFBC9C') + el(58, 49, 38, 9, k ? '#E67F92' : '#8D6E63', 2) + (k ? el(44, 48, 5, 3, '#FBD0D6', 0) + el(64, 51, 6, 3.4, '#FBD0D6', 0) + el(74, 46, 3.500, 2.200, '#FBD0D6', 0) : '') + path('M70 48L92 12', 'none', 8) + path('M70 48L92 12', 'none', 4, '', C.wood), {})),
]
export const leaves = [sprite('front_leaves', 250, 130, leaf(-6, 130, 130, 44, -34, '#A9C4A0') + leaf(-10, 120, 120, 40, -66, '#93B28D') + leaf(20, 138, 130, 40, -14, '#93B28D') + leaf(60, 140, 100, 32, -30, '#A9C4A0') + peony(36, 104, .82) + daisy(86, 112, .82) + daisy(16, 66, .62), { seed: 6 })]
