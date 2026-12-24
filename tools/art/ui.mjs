import { C, path, el, rect, g, at, scallop, star, leaf, sprite, spark, heart, bow } from './lib.mjs'
import { daisy, strawberry, peony, lavender, tulip } from './plants.mjs'
const ic = (id, b, o = {}) => sprite(id, 64, 64, b, { rim: 2, wob: 1.6, ...o })
const moon = path('M42 10A24 24 0 1 0 54 44A20 20 0 0 1 42 10Z', C.butterD)
export const icons = [
  ic('ui_coin', el(32, 32, 24, 24, C.butterD) + el(32, 32, 17.5, 17.500, C.butter, 2) + path(scallop(32, 32, 8, 8, 5, .5), C.butterD, 2) + path('M17 24Q20 16 28 13', 'none', 3.4, '', '#FFFDF0')),
  ic('ui_heart', heart(32, 31, 22, '#D9667F') + el(22, 23, 5.500, 4, '#FBD0D6', 0, 'transform="rotate(-30 22 23)"')),
  ic('ui_dew', path('M32 6Q52 30 52 40Q51 58 32 58Q13 58 12 40Q12 30 32 6Z', C.lav) + path('M20 40Q21 50 30 52', 'none', 4, '', C.cream) + el(40, 34, 4, 6, '#E9E2F6', 0)),
  ic('ui_book', path('M32 16Q20 8 6 13L6 50Q20 46 32 54Q44 46 58 50L58 13Q44 8 32 16Z', C.cream) + path('M32 16L32 54', 'none', 2.4) + daisy(19, 31, .42) + path('M39 26L51 23M39 34L51 31M39 42L48 40', 'none', 2.4)),
  ic('ui_decor', path('M10 20L54 20L58 34Q58 42 50 42Q42 42 42 36Q42 42 32 42Q22 42 22 36Q22 42 14 42Q6 42 6 34Z', C.blush) + path('M22 20L22 36M42 20L42 36', 'none', 2.2) + path('M8 12L56 12L56 20L8 20Z', C.woodL) + path('M14 42L14 58L50 58L50 42', C.cream) + heart(32, 51, 5, C.berry, 0)),
  ic('ui_gear', path(scallop(32, 32, 21, 21, 8, .34), C.lav) + el(32, 32, 9, 9, C.cream)),
  ic('ui_again', path('M50 34A19 19 0 1 1 43 17', 'none', 10) + path('M50 34A19 19 0 1 1 43 17', 'none', 5, '', C.leaf) + path('M38 6L54 17L38 28Z', C.leaf) + leaf(27, 44, 20, 8, -45)),
  ic('ui_sprinkler', path('M22 24L52 24L50 54Q37 58 24 54Z', C.butterD) + path('M22 40L8 24L4 28', 'none', 8.500) + path('M22 40L8 25', 'none', 4, '', C.butterD) + path('M50 28Q62 28 60 40Q58 48 51 47', 'none', 5) + path('M26 24Q36 8 48 24', 'none', 5) + path(star(37, 40, 8, .5), C.cream, 1.6)),
  ic('ui_video', rect(6, 12, 52, 38, 9, C.peach) + path('M26 22L42 31L26 40Z', C.cream) + path('M22 56L42 56', 'none', 4)),
  ic('ui_basket', path('M14 32Q14 8 32 8Q50 8 50 32', 'none', 7.5) + path('M14 32Q14 8 32 8Q50 8 50 32', 'none', 3.200, '', C.wood) + peony(24, 28, .34) + daisy(41, 28, .46) + path('M6 32L58 32L52 56Q32 60 12 56Z', C.wood) + path('M10 43L54 43M24 33L26 57M40 33L38 57', 'none', 1.8, 'opacity=".6"')),
  ic('ui_lock', path('M20 30L20 20Q20 8 32 8Q44 8 44 20L44 30', 'none', 8.5) + path('M20 30L20 20Q20 8 32 8Q44 8 44 20L44 30', 'none', 3.6, '', C.wood) + rect(12, 28, 40, 28, 8, C.wood) + el(32, 40, 4, 4, C.cocoa, 0) + path('M32 41L32 48', 'none', 4)),
  ic('ui_check', el(32, 32, 24, 24, C.leaf) + path('M20 33L29 42L45 23', 'none', 7.5, '', C.cream)),
  ic('ui_moon', moon + path(star(48, 18, 7, .45), C.butter, 1.900)),
  ic('ui_sun', many(8, (i) => g(path('M0 -20L-5 -28L5 -28Z', C.butterD, 2), `translate(32 32) rotate(${i * 45})`)) + el(32, 32, 16, 16, C.butter)),
  ic('ui_star', path(star(32, 34, 27, .52), C.butterD) + path('M22 26L28 25', 'none', 3.500, '', '#FFFDF0')),
  ic('ui_merge', rect(6, 22, 24, 26, 7, '#EE8797') + rect(34, 22, 24, 26, 7, '#EE8797') + path('M23 14Q32 4 41 14', 'none', 4) + path(star(32, 35, 12, .5), C.butterD, 2)),
  ic('ui_sell', path('M14 24L50 24L56 52Q32 62 8 52Z', C.sage) + path('M22 24Q22 8 32 8Q42 8 42 24', 'none', 4.5) + el(32, 40, 10, 10, C.butterD)),
  ic('ui_music', path('M24 46L24 14L50 9L50 41', 'none', 5) + el(17, 47, 9, 7.5, C.blushD) + el(43, 42, 9, 7.5, C.blushD)),
  ic('ui_sound', path('M8 24L20 24L34 11L34 53L20 40L8 40Z', C.peach) + path('M42 22Q50 32 42 42M50 14Q63 32 50 50', 'none', 4.4)),
  ic('ui_rotate', rect(20, 6, 24, 40, 6, C.lav) + path('M10 40Q10 58 30 58M30 58L22 51M30 58L22 63', 'none', 4)),
  sprite('ui_hand', 84, 96, path('M30 50L30 16Q30 7 38 7Q46 7 46 16L46 40Q52 36 57 42Q64 39 68 46Q76 45 76 54L74 72Q72 90 54 90L44 90Q34 90 26 78L12 60Q8 52 16 50Q22 49 30 58Z', C.cream, 3.2) + path('M46 40L46 52M57 42L57 54M68 47L67 56', 'none', 2.4) + path('M36 84L62 84', 'none', 7, '', C.blush), { rim: 2.5 }),
]
function many(n, f) { return Array.from({ length: n }, (_, i) => f(i)).join('') }
// Six feelings, six different silhouettes.
export const moods = [
  ic('mood_cheer', path('M16 58L16 8', 'none', 7) + path('M16 58L16 8', 'none', 2.600, '', C.wood) + path('M17 10Q32 2 42 12Q50 18 58 12L56 36Q46 44 37 36Q28 28 17 36Z', '#F6A27F') + path(star(37, 24, 8, .5), C.cream, 0)),
  ic('mood_thanks', rect(9, 26, 46, 32, 6, C.butter) + rect(6, 20, 52, 12, 5, C.butterD) + path('M32 20L32 58', 'none', 6, '', C.berry) + bow(32, 18, .82, '#D9667F', C.berry)),
  ic('mood_blessing', [[32, 18], [18, 32], [46, 32], [32, 45]].map(([x, y]) => el(x, y, 12.5, 12.5, C.leaf)).join('') + path('M33 38Q36 52 44 60', 'none', 5) + el(32, 32, 8, 8, C.leaf, 0) + path('M32 22L32 42M22 32L42 32', 'none', 2, 'opacity=".6"')),
  ic('mood_love', heart(26, 32, 18, '#E8758B') + heart(46, 20, 11, C.blush) + path('M8 54L20 44M52 34L60 28', 'none', 3)),
  ic('mood_calm', path('M10 46Q0 34 14 28Q16 12 32 14Q46 10 50 26Q64 30 56 44Q52 52 42 49Q32 58 22 50Q14 52 10 46Z', C.lav) + path('M20 34Q24 38 28 34M37 34Q41 38 45 34M30 41Q33 44 36 41', 'none', 2.6)),
  ic('mood_miss', rect(6, 16, 52, 36, 6, C.cream) + path('M6 20L32 38L58 20', C.peach) + path('M8 49L24 34M56 49L40 34', 'none', 2) + heart(32, 36, 7, C.berry, 1.9)),
]
export const fx = [
  sprite('fx_star', 32, 32, spark(16, 16, 15, '#FFF9E4'), { raw: true }),
  sprite('fx_heart', 32, 32, heart(16, 15, 10, '#E8758B', 2), { rim: 1.5 }),
  sprite('fx_petal', 32, 32, path('M16 4Q28 12 20 28Q14 30 9 24Q4 12 16 4Z', C.blush, 1.800), { rim: 0 }),
  sprite('fx_steam', 48, 48, `<circle cx="24" cy="24" r="22" fill="url(#soft)" opacity=".8"/>`, { raw: true }),
  sprite('fx_soft', 96, 96, `<circle cx="48" cy="48" r="48" fill="url(#soft)"/>`, { raw: true }),
  sprite('fx_glow', 128, 128, `<circle cx="64" cy="64" r="64" fill="url(#glow)"/>`, { raw: true }),
  sprite('fx_cloud', 256, 110, `<g filter="url(#blur)" opacity=".5"><ellipse cx="90" cy="60" rx="66" ry="28" fill="#6A6A8A"/><ellipse cx="150" cy="50" rx="74" ry="30" fill="#6A6A8A"/></g>`, { raw: true }),
  sprite('fx_sticker', 88, 88, path(scallop(44, 44, 34, 34, 14, .14), C.cream, 2.400) + el(44, 44, 27, 27, '#FBE7E2', 1.8, 'stroke-dasharray="3 5"'), { rim: 2 }),
]
