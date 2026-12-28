import { BAL, CROPS, CUSTOMERS, DECOR, FRIENDS, RECIPES } from './core/data'
import type { Game } from './core/game'
import { newGame } from './core/save'
import { LOTS, SEASONS } from './core/town'
import type { SaveV7 } from './core/types'
import type { Platform } from './platform'
import type { ShopScene } from './scenes/ShopScene'
import type { TownScene } from './scenes/TownScene'
import type { Screen } from './scenes/base'
import type { UI } from './ui/ui'

/**
 * The finished town, for looking around before anybody has played that far.
 * Only `bun run build:preview` contains this file: every use sits behind PREVIEW, which other builds replace by false.
 */
export const PREVIEW = import.meta.env.MODE === 'preview'
/** The second year, so that every season also brings its letter. */
const YEAR = 4
export const BAR = PREVIEW ? 58 : 0
/** Nothing is read from or written to the player's own save. */
export function inMemory(p: Platform): Platform {
  const m = new Map<string, string>()
  return Object.assign(p, { read: (k: string) => ({ ok: true as const, value: m.get(k) ?? null }), write: (k: string, v: string) => { m.set(k, v); return true } })
}
export function finished(now: number): SaveV7 {
  const save = newGame(now, 20261228), s = save.run, T = s.town, day = 40
  Object.assign(s, { day, coins: 24476, hearts: 260, dew: 105, plotCount: 12, shelfOpen: 8, work: 3, tutorial: 9, sprinkler: true, ordersDone: 2, ordersSpawned: 2, time: 1e7, guest: 1e6 })
  for (const f of CUSTOMERS) s.friendship[f.id] = 40
  s.decor.owned = DECOR.map((d) => d.id)
  s.codex = { crops: CROPS.map((c) => c.id), products: RECIPES.flatMap((r) => [r.id + ':1', r.id + ':2']), stories: FRIENDS.map((f) => f.id), moods: ['cheer', 'thanks', 'blessing', 'love', 'calm', 'miss'] as SaveV7['run']['codex']['moods'] }
  ;['daisy', 'tulip', 'peony', 'lavender', 'strawberry', 'blueberry', 'peony', 'daisy', 'lavender', 'strawberry', 'blueberry', 'tulip'].forEach((c, i) => { s.plots[i] = { crop: c, plantedAt: s.time - 1e6, growMs: 2e4, last: c } })
  for (const c of CROPS) s.inventory[c.id] = 9
  ;['celebrate', 'strawberry_jam', 'lavender_goodnight_tea', 'spring_posy', 'sweetheart_bouquet', 'blueberry_jam', 'peony_berry_tea'].slice(0, BAL.shelfSlots).forEach((r, i) => { s.shelf[i] = { recipe: r, tier: i === 4 ? 2 : 1, at: s.guest } })
  Object.assign(T, { open: true, visited: true, petals: 524, points: 100, letterDay: day + 1, season: YEAR })
  for (const l of LOTS) T.lots[l] = 3
  for (const f of FRIENDS) T.letters[f.id] = { gift: f.accept![0], day: 10 }
  s.paid.push(...BAL.codexRewards.map((r) => 'codex/' + r.at))
  save.seen = ['opening', 'ending', 'item', 'mood', 'big', 'wish', 'gift', 'pal', 'season', ...Array.from({ length: 9 }, (_, i) => 'season/' + i)]
  return save
}

type Light = 'day' | 'dusk' | 'feast'
const PLACE: [Screen, string][] = [['town', '小鎮'], ['shop', '我的小舖'], ['desk', '花語桌'], ['drop', '果醬廚房'], ['blocks', '花磚溫室']]
const LIGHT: [Light, string][] = [['day', '白天'], ['dusk', '傍晚'], ['feast', '花祭之夜']]
export function previewBar(core: Game, ui: UI, town: TownScene, shop: ShopScene) {
  const bar = document.createElement('nav'), s = core.s; let season = 0, light: Light = 'day', busy = false, before = false
  const css = document.createElement('style')
  css.textContent = `#look{position:fixed;inset:0 0 auto;height:${BAR}px;z-index:9;display:flex;gap:14px;align-items:center;padding:0 12px;overflow-x:auto;background:#FFFAF1;border-bottom:2px solid #715B52;font:600 16px/1 Fredoka,Huninn,"PingFang TC","Microsoft JhengHei",sans-serif;scrollbar-width:none}#look div{display:flex;flex:none;border:2px solid #715B52;border-radius:20px;overflow:hidden}#look button{min-height:40px;padding:0 13px;white-space:nowrap;color:#49312B}#look button+button{border-left:1.5px solid #D9C4B4}#look button[aria-pressed=true]{background:#F4BCC5}#look button:disabled{opacity:.4;cursor:default}`
  bar.id = 'look'; bar.setAttribute('aria-label', '預覽切換'); document.head.append(css); document.getElementById('root')!.append(bar)
  const group = (k: string, list: [string, string][], on: string, off = false) => `<div>${list.map(([id, n]) => `<button data-k="${k}" data-v="${id}" aria-pressed="${id === on}" ${off ? 'disabled' : ''}>${n}</button>`).join('')}</div>`
  const draw = () => { bar.innerHTML = group('go', PLACE, ui.screen) + group('season', SEASONS.map((_, i) => [String(i), '春夏秋冬'[i]]), String(season), ui.screen !== 'town' && ui.screen !== 'shop') + group('light', LIGHT, light, ui.screen !== 'town' && ui.screen !== 'shop') + group('lots', [['after', '全部蓋好'], ['before', '修復前']], before ? 'before' : 'after', ui.screen !== 'town') }
  /** Puts season, light and repairs on the screen that is open now. */
  const apply = async () => {
    const feast = light === 'feast' && ui.screen === 'town'
    await ui.host.loadSeason(season)
    for (const l of LOTS) s.town.lots[l] = before ? 0 : 3
    ui.party = feast; s.town.season = YEAR + season; s.town.seasonFrom = s.day - 4; s.phase = ui.screen === 'town' && light === 'dusk' ? 'CLOSING' : 'SERVICE'
    const lights = ['lights_cherry', 'lights_golden', 'lights_golden', 'lights_snow'][season], ground = ['ground_fountain', 'ground_sunflower', 'ground_basket', 'ground_catbed'][season], mat = ['mat_blossom', 'mat_music', 'mat_maple', 'mat_wool'][season]
    s.decor.equipped = { ...s.decor.equipped, lights, ground, mat }
    if (ui.screen === 'town') { if (feast) town.party(true); else town.show() } else if (ui.screen === 'shop') { shop.show(); shop.setTone(light === 'day' ? 'service' : light === 'dusk' ? 'closing' : 'night') }
    ui.renderAll(); draw()
  }
  bar.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b || busy) return; busy = true; const v = b.dataset.v!
    if (b.dataset.k === 'season') season = +v
    if (b.dataset.k === 'light') light = v as Light
    if (b.dataset.k === 'lots') before = v === 'before'
    if (b.dataset.k === 'go') { ui.party = false; s.phase = 'SERVICE'; s.town.season = YEAR + season; await ui.go(v as Screen) }
    await apply(); busy = false
  })
  let was: Screen = ui.screen
  setInterval(() => { if (ui.screen === was || busy) return; was = ui.screen; void apply() }, 200)
  draw(); void ui.go('town')
}
