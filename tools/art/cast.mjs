import { C, W, path, el, rect, g, at, scallop, star, leaf, sprite, shadow, spark, heart, clip, bow } from './lib.mjs'
import { daisy } from './plants.mjs'

const cheeks = (y = 104, dx = 31, c = '#F4A3AE') => el(85 - dx, y, 8.5, 5.5, c, 0, 'opacity=".75"') + el(85 + dx, y, 8.5, 5.5, c, 0, 'opacity=".75"')
const face = (pose, o) => {
  const ey = o.ey ?? 92, dx = o.dx ?? 20, my = o.my ?? 104
  const nose = o.beak ? '' : path(`M81 ${my - 4}Q85 ${my - 7} 89 ${my - 4}Q88 ${my} 85 ${my + 1}Q82 ${my} 81 ${my - 4}Z`, o.nose ?? '#B96A78', 1.6)
  const eyes = pose === 'happy' ? path(`M${85 - dx - 7} ${ey + 3}Q${85 - dx} ${ey - 8} ${85 - dx + 7} ${ey + 3}M${85 + dx - 7} ${ey + 3}Q${85 + dx} ${ey - 8} ${85 + dx + 7} ${ey + 3}`, 'none', 3.4, '', C.ink)
    : pose === 'thanks' ? path(`M${85 - dx - 7} ${ey - 1}Q${85 - dx} ${ey + 7} ${85 - dx + 7} ${ey - 1}M${85 + dx - 7} ${ey - 1}Q${85 + dx} ${ey + 7} ${85 + dx + 7} ${ey - 1}`, 'none', 3.2, '', C.ink)
      : [-dx, dx].map((d) => el(85 + d, ey, 5.4, o.lazy ? 5.2 : 6.8, C.ink, 0) + el(85 + d - 1.8, ey - 2.6, 2, 2.2, '#fff', 0) + (o.lazy ? path(`M${85 + d - 8} ${ey - 4}Q${85 + d} ${ey - 8} ${85 + d + 8} ${ey - 4}`, 'none', 3, '', C.ink) : '')).join('')
  const mouth = o.beak ? path(`M70 ${my - 4}Q85 ${my - 14} 100 ${my - 4}Q96 ${my + (pose === 'happy' ? 12 : 5)} 85 ${my + (pose === 'happy' ? 13 : 6)}Q74 ${my + (pose === 'happy' ? 12 : 5)} 70 ${my - 4}Z`, '#F3BC72') + path(`M71 ${my - 3}Q85 ${my + 3} 99 ${my - 3}`, 'none', 2)
    : pose === 'happy' ? path(`M75 ${my + 3}Q85 ${my + 7} 95 ${my + 3}Q94 ${my + 16} 85 ${my + 16}Q76 ${my + 16} 75 ${my + 3}Z`, '#C9606F', 2.2) + el(85, my + 13, 4.5, 2.6, '#F5A9B0', 0)
      : path(`M77 ${my + 3}Q81 ${my + 8} 85 ${my + 2}Q89 ${my + 8} 93 ${my + 3}`, 'none', 2.4)
  return eyes + cheeks(o.cy ?? 105, o.cx ?? 33) + (o.muzzle ? el(85, my + 3, 17, 12.5, o.muzzle, 0) : '') + nose + mouth
}
const paws = (pose, c, tip) => pose === 'happy'
  ? path('M38 164Q12 150 14 122Q22 112 32 120Q32 140 54 150Z', c) + path('M132 164Q158 150 156 122Q148 112 138 120Q138 140 116 150Z', c) + el(23, 121, 9, 9, tip) + el(147, 121, 9, 9, tip)
  : pose === 'thanks' ? path('M40 152Q38 180 78 172L80 160Q60 164 56 148Z', c) + path('M130 152Q132 180 92 172L90 160Q110 164 114 148Z', c) + el(80, 165, 9.5, 8.5, tip) + el(91, 165, 9.5, 8.5, tip)
    : path('M40 150Q24 168 36 188L52 188Q46 172 58 156Z', c) + path('M130 150Q146 168 134 188L118 188Q124 172 112 156Z', c) + el(44, 187, 11, 8.5, tip) + el(126, 187, 11, 8.5, tip)

function animal(id, o) {
  const head = o.head ?? path('M34 92Q32 50 85 48Q138 50 136 92Q136 130 85 131Q34 130 34 92Z', o.c)
  return ['idle', 'happy', 'thanks'].map((pose) => {
    const body = path('M46 204Q36 150 62 128L108 128Q134 150 124 204Z', o.c) + (o.outfit ?? el(85, 176, 26, 34, o.belly ?? C.cream, 0))
    const headG = (o.earsBack ?? '') + head + clip('hd', path('M34 92Q32 50 85 48Q138 50 136 92Q136 130 85 131Q34 130 34 92Z', '#000'), o.mark ?? '') + (o.mark ? (o.head ? '' : path('M34 92Q32 50 85 48Q138 50 136 92Q136 130 85 131Q34 130 34 92Z')) : '') +
      path('M50 66Q60 56 74 54', 'none', 4, 'opacity=".55"', '#fff') + face(pose, o) + (o.ears ?? '') + (o.hat ?? '')
    const tilt = pose === 'thanks' ? 'rotate(4 85 140) translate(0 5)' : pose === 'happy' ? 'translate(0 -4)' : ''
    return sprite(`cust_${id}_${pose}`, 170, 204, body + paws(pose, o.c, o.tip ?? o.c) + g(headG, tilt) + (o.front ?? ''), { seed: 21, tex: .28, over: pose === 'happy' ? spark(20, 60, 9, '#FFF1C4') + spark(152, 48, 11, '#FFF1C4') + spark(158, 84, 6, '#FFF1C4') : '' })
  })
}
const catEar = (c, i) => path('M40 76Q34 40 44 26Q62 32 74 50Z', c) + path('M46 62Q42 44 48 36Q58 42 64 50Z', i, 0) + path('M130 76Q136 40 126 26Q108 32 96 50Z', c) + path('M124 62Q128 44 122 36Q112 42 106 50Z', i, 0)
const roundEar = (c, i, r = 17) => el(47, 54, r, r, c) + el(47, 55, r * .55, r * .55, i, 0) + el(123, 54, r, r, c) + el(123, 55, r * .55, r * .55, i, 0)
const apron = (c, cd) => path('M58 140Q85 152 112 140L118 204L52 204Z', c, 2.3) + path('M58 140Q60 130 64 126M112 140Q110 130 106 126', 'none', 5) + path('M68 180Q85 186 102 180L101 196Q85 202 69 196Z', cd, 2)

export const customers = [
  ...animal('mochi', { c: '#EBCBA8', tip: '#FFF6EA', nose: '#C97886', lazy: true, muzzle: '#FFF6EA', earsBack: catEar('#EBCBA8', '#F6B8C1'),
    mark: path('M70 44Q85 76 100 44Z', '#C99C74', 0) + path('M30 82L50 86M30 96L48 96M140 82L120 86M140 96L122 96', 'none', 5, 'opacity=".8"', '#C99C74'), ears: path('M44 110L22 107M44 116L24 120M126 110L148 107M126 116L146 120', 'none', 1.8),
    outfit: el(85, 180, 25, 32, '#FFF6EA', 0) + path('M52 134Q85 154 118 134Q120 146 112 150Q85 162 58 150Q50 146 52 134Z', C.berry) + path('M98 152L108 182L92 184L88 156Z', C.berry) + path('M94 178L107 176', 'none', 2, '', C.blush) }),
  ...animal('bruno', { c: '#D9A56E', tip: '#E9BF8E', nose: '#7A4F42', muzzle: '#F9E6C8', earsBack: roundEar('#D9A56E', '#F3CFA4'), outfit: apron(C.cream, C.butter),
    hat: path('M58 54Q42 42 54 28Q62 14 78 22Q86 8 100 20Q118 14 120 32Q126 46 110 54Q110 60 108 62Q85 54 62 62Q60 58 58 54Z', '#FFFDF8') + path('M61 58Q85 48 109 58', 'none', 2) + path('M74 30L76 44M96 30L94 44', 'none', 1.8, 'opacity=".5"') }),
  ...animal('poppy', { c: '#FFF4EC', tip: '#FFF9F0', nose: '#E58C9B', earsBack: path('M52 62Q34 30 42 6Q58 -2 68 20Q74 40 72 56Z', '#FFF4EC') + path('M54 50Q44 28 48 14Q58 14 62 28Q66 42 64 52Z', '#F9CBD0', 0) + path('M118 62Q136 30 128 6Q112 -2 102 20Q96 40 98 56Z', '#FFF4EC') + path('M116 50Q126 28 122 14Q112 14 108 28Q104 42 106 52Z', '#F9CBD0', 0),
    outfit: path('M50 150Q62 134 66 130L104 130Q108 134 120 150L124 204L46 204Z', '#9FB6D6') + path('M66 130L85 152L104 130', C.cream, 2.2) + path('M56 140L116 200', 'none', 9.5) + path('M56 140L116 200', 'none', 5, '', C.woodD) + rect(94, 172, 34, 26, 5, C.woodD) + path('M94 176L111 188L128 176', 'none', 2.2),
    hat: path('M54 60Q58 32 86 32Q114 32 116 60Q85 50 54 60Z', '#7F9AC4') + path('M52 62Q85 46 118 62Q122 68 116 70Q85 58 54 70Q48 68 52 62Z', '#5F7CA8') + el(85, 46, 7, 6.5, C.butterD, 2) }),
  ...animal('fox', { c: '#F0AC7C', tip: '#7A574B', nose: C.ink, earsBack: catEar('#F0AC7C', '#FFF1E2'), mark: path('M30 100Q60 96 85 116Q110 96 140 100L140 140L30 140Z', '#FFF6EA', 0),
    outfit: el(85, 182, 25, 32, '#FFF6EA', 0) + path('M54 134Q85 152 116 134L112 148Q85 162 58 148Z', C.sage) + at(85, 153, '') + bow(85, 151, .8, C.sage, '#8FAE8D') }),
  ...animal('hamster', { c: '#F4DDB8', tip: '#F9CBD0', nose: '#D98794', earsBack: roundEar('#F4DDB8', '#F6B8C1', 13), mark: el(48, 112, 26, 24, '#FFFAF0', 0) + el(122, 112, 26, 24, '#FFFAF0', 0) + path('M66 40Q85 74 104 40Z', '#D8AC79', 0),
    outfit: el(85, 180, 28, 34, '#FFFAF0', 0), hat: at(116, 56, daisy(0, 0, .72)) }),
  ...animal('duck', { c: '#FBE7A2', tip: '#FBE7A2', beak: true, my: 106, dx: 24, cx: 38, outfit: el(85, 182, 28, 32, '#FFF6D8', 0) + path('M54 134Q85 150 116 134L112 146Q85 160 58 146Z', C.lav), earsBack: path('M80 52Q72 32 84 26Q82 36 90 30Q96 34 90 52Z', '#FBE7A2') }),
  ...animal('lamb', { c: '#FBEDE6', tip: '#8D6E63', nose: '#8D5F5B', cy: 107, head: path(scallop(85, 86, 54, 44, 12, .2), '#FFF9F2') + path('M48 92Q46 62 85 62Q124 62 122 92Q120 128 85 129Q50 128 48 92Z', '#F6DCCB'), cx: 27, dx: 18,
    ears: path('M44 84Q22 80 18 94Q28 106 46 98Z', '#F6DCCB') + path('M126 84Q148 80 152 94Q142 106 124 98Z', '#F6DCCB') + path(scallop(85, 58, 28, 13, 7, .35), '#FFF9F2'), outfit: path(scallop(85, 176, 34, 38, 12, .16), '#FFF9F2') + bow(85, 142, .78, C.blush, C.blushD) }),
]

// ---- shopkeeper, 130x190 ----
const HAIR = '#B98468', HAIRD = '#9C6B53', SKIN = '#FFE6D6'
function girl(pose) {
  const eye = pose === 'give' ? [54, 84].map((x) => heart(x, 71, 6.5, '#D9667F', 1.8)).join('') : pose === 'cheer' ? path('M45 70Q50 62 55 70M75 70Q80 62 85 70', 'none', 3, '', C.ink) : pose === 'bend' ? path('M45 72Q50 77 55 72M75 72Q80 77 85 72', 'none', 3, '', C.ink) : [50, 80].map((x) => el(x, 71, 4.6, 6, C.ink, 0) + el(x - 1.5, 68.6, 1.7, 2, '#fff', 0)).join('')
  const mouth = pose === 'give' ? path('M62 81Q69 84 76 81Q75 91 69 91Q63 91 62 81Z', '#C9606F', 2) : pose === 'cheer' ? path('M58 80Q65 83 72 80Q71 91 65 91Q59 91 58 80Z', '#C9606F', 2) : path('M60 82Q65 87 70 82', 'none', 2.3)
  const head = path('M22 66Q18 22 65 20Q112 22 108 66Q112 92 100 100Q88 104 90 84L40 84Q42 104 30 100Q18 92 22 66Z', HAIR) + path('M32 66Q32 36 65 36Q98 36 98 66Q98 98 65 99Q32 98 32 66Z', SKIN, 2.3) +
    eye + el(41, 81, 6.5, 4.2, '#F4A3AE', 0, 'opacity=".8"') + el(89, 81, 6.5, 4.2, '#F4A3AE', 0, 'opacity=".8"') + mouth +
    path('M30 66Q30 34 64 32Q100 34 100 66Q92 60 88 48Q80 58 64 57Q48 56 44 48Q40 60 30 66Z', HAIR, 2.3) + path('M52 42Q64 38 78 42', 'none', 3, 'opacity=".5"', '#F0CBB0') +
    path('M24 50Q34 14 65 14Q96 14 106 50Q86 30 65 30Q44 30 24 50Z', C.blush) + [[42, 29], [56, 22], [74, 22], [89, 30]].map(([x, y]) => el(x, y, 2.4, 2.4, C.cream, 0)).join('') + bow(100, 34, .62, C.berry, '#8E3A50')
  const legs = path('M52 160L51 178M78 160L79 178', 'none', 11) + path('M52 160L51 176M78 160L79 176', 'none', 6.5, '', SKIN) + path('M42 184Q42 173 52 173Q59 174 59 184Z', C.woodD) + path('M71 184Q71 174 79 173Q88 173 88 184Z', C.woodD)
  const dress = path('M48 100Q65 106 82 100Q92 126 104 160Q65 174 26 160Q38 126 48 100Z', C.blush) + path('M52 108Q65 112 78 108Q82 132 88 160Q65 168 42 160Q48 132 52 108Z', C.cream, 2.2) + path('M54 136Q65 140 76 136L78 150Q65 155 52 150Z', C.sage, 1.9) + path('M50 104L57 112M80 104L73 112', 'none', 3.4)
  const arm = (d) => path(d, 'none', 13.5) + path(d, 'none', 8.6, '', SKIN)
  const sleeve = (x, r) => el(x, 109, 10.5, 9, '#FBD9DC', 2.3, `transform="rotate(${r} ${x} 109)"`)
  if (pose === 'cheer') return arm('M42 108Q18 100 13 78') + arm('M88 108Q112 100 117 78') + legs + dress + sleeve(44, -30) + sleeve(86, 30) + g(head, 'translate(0 -3)')
  // Turned to the stall on her right, holding a hand out to the guest.
  if (pose === 'give') return arm('M42 110Q26 122 34 138') + legs + g(dress, 'skewX(-3) translate(5 0)') + arm('M88 110Q106 116 119 101') + sleeve(44, 10) + sleeve(87, -28) + g(head, 'translate(5 -2) rotate(5 65 90)')
  if (pose === 'bend') return legs + g(dress, 'rotate(-6 65 160)') + g(arm('M36 118Q18 132 20 154') + arm('M78 118Q54 140 32 156') + sleeve(38, -20) + sleeve(80, 20) + g(head, 'translate(-12 14) rotate(-10 65 60)'), '')
  if (pose === 'stir') return legs + dress + arm('M42 110Q28 126 44 136') + path('M96 142L108 96', 'none', 8) + path('M96 142L108 96', 'none', 3.6, '', C.wood) + arm('M88 110Q108 116 102 124') + sleeve(44, 10) + sleeve(86, -10) + g(head, 'rotate(3 65 90)')
  return legs + dress + arm('M42 110Q28 128 36 142') + arm('M88 110Q102 128 94 142') + sleeve(44, 10) + sleeve(86, -10) + head
}
export const girls = ['idle', 'bend', 'cheer', 'stir', 'give'].map((p) => sprite(`girl_${p}`, 130, 192, girl(p), { under: shadow(70, 184, 38, 8, .28), seed: 9, tex: .3 }))

// ---- little visitors for themed sets, 80x66 ----
const critter = (id, b) => sprite(`critter_${id}`, 84, 70, b, { under: shadow(46, 62, 30, 6), rim: 2, seed: 4 })
const e2 = (x, y) => el(x, y, 2.7, 3.2, C.ink, 0) + el(x - .8, y - 1.2, .9, 1, '#fff', 0)
export const critters = [
  critter('hedgehog', path(scallop(48, 38, 28, 22, 13, .18), '#B08C78') + path('M12 46Q14 32 30 30Q42 34 40 52Q34 60 22 58Q12 56 12 46Z', '#F9E6D2') + e2(25, 43) + el(12, 47, 3.4, 3, C.ink, 0) + el(31, 50, 4, 2.6, '#F4A3AE', 0) + path('M26 60L34 60M50 60L58 60', 'none', 5) + path('M44 24L48 32M56 26L58 34M50 38L54 46', 'none', 2, 'opacity=".5"')),
  critter('duckling', path('M34 40Q34 60 54 60Q74 58 74 38Q64 46 50 38Z', '#FBE7A2') + el(33, 28, 17, 16, '#FBE7A2') + e2(27, 26) + path('M18 30Q8 32 12 37Q18 40 24 36Z', '#F3BC72', 2.2) + path('M48 46Q56 54 66 47', 'none', 2.2) + el(35, 34, 4, 2.6, '#F4A3AE', 0)),
  critter('squirrel', path('M52 58Q82 58 76 28Q70 8 56 16Q66 24 58 36Q50 44 52 58Z', '#D9A07A') + path('M28 60Q24 40 40 38Q58 40 56 60Z', '#E6B38D') + path('M22 16Q18 6 24 6Q30 10 30 16Z', '#E6B38D', 2.2) + el(31, 29, 17, 15, '#E6B38D') + e2(26, 28) + el(16, 32, 2.6, 2.3, C.ink, 0) + el(33, 35, 4, 2.6, '#F4A3AE', 0) + el(28, 49, 6, 6.5, '#A77B5C', 2)),
  critter('sparrow', path('M54 40L78 30L74 46Z', '#B98E78') + path('M16 38Q16 18 38 18Q62 20 62 42Q60 60 38 60Q16 58 16 38Z', '#E9CDB4') + path('M18 30Q22 16 40 17Q56 20 60 34Q40 22 18 30Z', '#B98E78', 2) + path('M38 38Q52 32 60 42Q52 54 40 48Z', '#B98E78', 2) + e2(27, 35) + path('M16 38L7 41L17 44Z', '#F3BC72', 2) + el(30, 43, 4, 2.6, '#F4A3AE', 0) + path('M34 60L34 65M44 60L44 65', 'none', 2.4)),
]
export const kitten = [sprite('prop_kitten', 100, 66, path('M14 46Q12 22 46 20Q86 18 88 44Q88 60 50 60Q16 60 14 46Z', '#F6E3CE') + path('M56 21Q58 30 54 36M70 23Q72 32 68 38', 'none', 5, 'opacity=".8"', '#D8AC86') + path('M88 46Q92 62 60 58Q44 56 38 52', 'none', 11) + path('M88 46Q91 60 60 57Q44 55 39 52', 'none', 6.5, '', '#EBCBA8') + path('M14 28L16 12L28 20Z', '#F6E3CE', 2.3) + path('M38 20L48 10L50 27Z', '#F6E3CE', 2.3) + el(32, 36, 20, 17, '#F6E3CE') + path('M21 37Q25 41 29 37M36 37Q40 41 44 37', 'none', 2.4, '', C.ink) + path('M31 43L34 43L32.500 45Z', '#D98794', 1.4) + el(20, 43, 4, 2.600, '#F4A3AE', 0) + el(45, 43, 4, 2.6, '#F4A3AE', 0), { under: shadow(54, 58, 40, 7), rim: 2 })]
