import { icon } from '../assets'
import { CUSTOMERS } from '../core/data'
import { RADII } from '../core/drop'
import type { Game } from '../core/game'
import { LOTS, SEASONS, TOWN, type LotId, type Quest } from '../core/town'
import { t } from '../i18n'
import { SPOT } from '../scenes/layout'
import type { Screen } from '../scenes/base'

const num = (n: number) => n.toLocaleString('en-US')
const pct = (n: number) => Math.round(n * 100)
/** HTML for the town map, the two games and their panels. Buttons use the same data-a actions as the stall. */
export class Places {
  lot: LotId = 'bakery'; newBest = false
  constructor(private core: Game) {}
  private get t() { return this.core.s.town }
  seasonName(i = this.core.town.seasonIndex) { return t('season.' + SEASONS[i % 4]) }
  hud(screen: Screen) { return screen === 'town' ? this.town() : screen === 'drop' ? this.drop() : screen === 'blocks' ? this.blocks() : '' }
  private pills(town: boolean) {
    const s = this.core.s, pill = (ic: string, n: number, k: string) => `<div class="pill" title="${k}" aria-label="${k}">${icon(ic, 40)}<span>${num(n)}</span></div>`
    return `<div class="hud" style="left:14px">${town ? '' : `<button class="pill goback" data-a="go" data-v="town">‹ ${t('town.back')}</button>`}${town ? pill('ui_coin', s.coins, t('coins')) : ''}${pill('ui_petal', this.t.petals, t('petals'))}<button class="pill" data-a="dewhelp" title="${t('dew.how')}" aria-label="${t('dew.how')}">${icon('ui_dew', 40)}<span>${num(s.dew)}</span></button></div>
    <div class="hud" style="right:8px;top:0"><button class="top" data-a="open" data-v="settings" aria-label="${t('settings')}">${icon('ui_gear', 42)}<span>${t('settings')}</span></button></div>`
  }
  private town() {
    const c = this.core.town, s = this.t
    const place = (id: keyof typeof SPOT, act: string, v: string, name: string, sub: string, cls = '') => { const [x, y] = SPOT[id]; return `<button class="place ${cls}" data-a="${act}" data-v="${v}" style="left:${x}px;top:${y - (id === 'board' ? 128 : 190)}px;height:${id === 'board' ? 172 : 238}px"><span class="sign"><b>${name}</b>${sub}</span></button>` }
    const ready = s.quests.filter((q) => q.have >= q.goal).length
    return this.pills(true) + `<div class="hud" style="left:50%;transform:translateX(-50%)"><div class="pill day">${icon('stamp_' + c.seasonIndex, 40)}<span>${t('town.year', { y: c.year, s: this.seasonName() })}</span><div class="bar" style="width:150px"><i style="width:${(c.built / 15) * 100}%"></i></div><span>${c.built}/15</span></div></div>` +
      LOTS.map((l) => place(l, 'lot', l, t('lot.' + l), `<i class="lv">${[0, 1, 2].map((k) => `<u class="${k < s.lots[l] ? 'on' : ''}"></u>`).join('')}</i>`, c.canBuild(l) ? 'can' : '')).join('') +
      place('shop', 'go', 'shop', t('town.shop'), `<em>${t('day', { n: this.core.s.day })}</em>`, 'go') +
      place('kitchen', 'go', 'drop', t('town.kitchen'), `<em>${s.best.drop ? t('town.best', { n: num(s.best.drop) }) : t('town.kitchenSub')}</em>`, 'go') + place('greenhouse', 'go', 'blocks', t('town.greenhouse'), `<em>${s.best.blocks ? t('town.best', { n: num(s.best.blocks) }) : t('town.greenhouseSub')}</em>`, 'go') +
      place('board', 'open', 'board', t('town.board'), ready ? `<em>${t('town.ready', { n: ready })}</em>` : '', ready ? 'can' : '') +
      (c.finished ? `<button class="btn feast" data-a="open" data-v="festival">${icon('stamp_' + c.seasonIndex, 54)}${t('town.festival', { s: this.seasonName() })}</button>` : '')
  }
  private side(game: 'drop' | 'blocks', extra: string) {
    const r = this.t.runs[game]!, short = this.core.s.dew < TOWN.powerDew
    return `<div class="side"><h2>${t(game + '.title')}</h2><div class="score"><span>${t('game.score')}</span><b>${num(r.score)}</b></div><div class="stat"><span>${t('game.best')}</span><b>${num(Math.max(this.t.best[game], r.score))}</b></div><div class="stat"><span>${t('game.earned')}</span><b>${icon('ui_petal', 30)}+${r.petals}</b></div>${extra}<p>${t(game + '.how')}</p>
    <div class="row" style="gap:10px"><button class="btn b sm ${short ? 'short' : ''}" data-a="power" data-v="${game}">${icon(game === 'drop' ? 'ui_shake' : 'ui_swap', 32)}${t(game + '.power')}<span class="tag">${icon('ui_dew', 24)}${TOWN.powerDew}</span></button><button class="btn g sm" data-a="open" data-v="sureRun" aria-label="${t('game.restart')}" title="${t('game.restart')}">${icon('ui_again', 32)}</button></div></div>`
  }
  private drop() {
    const r = this.t.runs.drop; if (!r) return this.pills(false)
    return this.pills(false) + this.side('drop', '') + `<div class="side right"><div class="row sp"><b>${t('game.next')}</b>${icon('fruit_' + r.after, 30 + RADII[r.after])}</div><hr><b>${t('game.order')}</b><div class="chain">${RADII.map((_, i) => `<span class="${i > 3 && i > r.bestTier ? 'faint' : ''}" title="${t('fruit.' + i)}">${icon('fruit_' + i, 34 + i * 3)}</span>`).join('')}</div></div>`
  }
  private blocks() { const r = this.t.runs.blocks; return this.pills(false) + (r ? this.side('blocks', `<div class="stat"><span>${t('blocks.lines')}</span><b>${r.lines}</b></div>`) : '') }

  // ---- panels ----
  private effect(l: LotId, level: number) { const p = TOWN.lots.find((x) => x.id === l)!.perk * level; return t('perk.' + l, { n: l === 'post' ? p : pct(p) }) }
  lotPanel() {
    const l = this.lot, n = this.t.lots[l], c = this.core.town.cost(l), s = this.core.s
    const price = (ic: string, have: number, need: number) => `<span class="tag ${have < need ? 'lack' : ''}">${icon(ic, 34)}${num(have)} / ${num(need)}</span>`
    return `<div class="lot">${icon(`town_${l}_${n}`, 270)}<div><h2>${t('lot.' + l)}</h2><p>${t('lot.level', { n })}</p>
    <div class="box s" style="margin-top:12px">${n ? `<p><b>${t('lot.now')}</b> ${this.effect(l, n)}</p>` : `<p>${t('lot.none')}</p>`}${c ? `<p style="margin-top:6px"><b>${t('lot.next')}</b> ${this.effect(l, n + 1)}</p>` : `<p style="margin-top:6px"><b>${t('lot.done')}</b></p>`}</div>
    ${c ? `<div class="row" style="margin:14px 0;gap:22px;font-size:25px">${price('ui_coin', s.coins, c.coins)}${price('ui_petal', this.t.petals, c.petals)}</div><button class="btn ${this.core.town.canBuild(l) ? '' : 'short'}" data-a="build" data-v="${l}">${t(n ? 'lot.up' : 'lot.fix')}</button>` : ''}</div></div>${c && this.t.petals < c.petals ? `<p class="small" style="margin-top:14px">${t('lot.petals')}</p>` : ''}`
  }
  private questText(q: Quest) { return t('quest.' + q.kind, { n: num(q.goal), f: t('fruit.' + (q.goal - 1)) }) }
  board() {
    const ic: Record<Quest['kind'], string> = { deliver: 'cust_poppy_happy', harvest: 'crop_daisy_ripe', craft: 'prod_strawberry_jam_1', dropTier: 'fruit_5', dropScore: 'fruit_3', lines: 'tile_peony', blocksScore: 'tile_lavender' }
    return `<h2>${t('board.title')}</h2><p>${t('board.sub')}</p><div style="margin-top:14px">${this.t.quests.map((q, i) => { const done = q.have >= q.goal, tier = q.kind === 'dropTier'
      return `<div class="box ${done ? 'y' : ''} quest">${icon(tier ? 'fruit_' + (q.goal - 1) : ic[q.kind], 64)}<div><b>${this.questText(q)}</b><div class="row" style="gap:12px"><div class="bar"><i style="width:${(q.have / q.goal) * 100}%"></i></div>${tier ? '' : `<span class="small">${num(q.have)}/${num(q.goal)}</span>`}</div></div>${done ? `<button class="btn sm" data-a="claim" data-v="${i}">${icon('ui_petal', 30)}+${q.petals} ${t('board.claim')}</button>` : `<span class="tag">${icon('ui_petal', 32)}+${q.petals}</span>`}</div>` }).join('')}</div>`
  }
  /** Shown when all five places are fully restored. The town then moves on to the next season. */
  festival() {
    const s = this.core.s, c = this.core.town, i = c.seasonIndex, stat = (k: string, v: string) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`
    return `<div class="fest"><div class="crowd">${CUSTOMERS.map((x) => icon(`cust_${x.id}_happy`, 104)).join('')}</div><div class="row" style="gap:22px">${icon('stamp_' + i, 128, 'stampin')}<div><h2 style="font-size:46px">${t('fest.title', { s: this.seasonName() })}</h2><p>${t('fest.sub')}</p></div></div>
    <div class="cols"><div class="box">${stat(t('fest.days'), num(s.day))}${stat(t('fest.orders'), num(Math.max(this.t.total.delivered, 0)))}${stat(t('closing.hearts'), icon('ui_heart', 26) + num(s.hearts))}</div><div class="box l">${stat(t('drop.title'), num(this.t.best.drop))}${stat(t('blocks.title'), num(this.t.best.blocks))}${stat(t('fest.dew'), icon('ui_dew', 28) + '+' + TOWN.festivalDew)}</div></div>
    <div class="box y row">${icon('ui_star', 44)}<b>${t('fest.stamp', { n: pct(TOWN.seasonBonus) })}</b></div><p class="small" style="margin:12px 4px">${t('fest.keep')}</p>
    <div class="row" style="justify-content:center"><button class="btn g" data-a="close">${t('fest.stay')}</button><button class="btn" data-a="season">${t('fest.next', { s: this.seasonName(i + 1) })}</button></div></div>`
  }
  over(game: 'drop' | 'blocks') {
    const r = this.t.runs[game]!, d = this.t.runs.drop
    return `<div class="over">${this.newBest ? `<span class="ribbon">${t('game.newBest')}</span>` : ''}<h2>${t(game + '.over')}</h2><div class="big">${num(r.score)}</div>
    <div class="cols"><div class="box"><div class="stat"><span>${t('game.best')}</span><b>${num(this.t.best[game])}</b></div>${game === 'drop' ? `<div class="stat"><span>${t('drop.top')}</span><b>${icon('fruit_' + d!.bestTier, 44)}</b></div>` : `<div class="stat"><span>${t('blocks.lines')}</span><b>${this.t.runs.blocks!.lines}</b></div>`}</div><div class="box l"><div class="stat"><span>${t('game.earned')}</span><b>${icon('ui_petal', 34)}+${r.petals}</b></div><div class="stat"><span>${t('petals')}</span><b>${num(this.t.petals)}</b></div></div></div>
    <div class="row" style="justify-content:center"><button class="btn g" data-a="go" data-v="town">${t('game.leave')}</button><button class="btn" data-a="round" data-v="${game}">${t('game.again')}</button></div></div>`
  }
  stampRow() { const n = this.t.season; return `<h2 style="font-size:27px;margin:18px 0 10px">${t('codex.stamps')}</h2><div class="row" style="gap:20px">${SEASONS.map((_, i) => { const k = Math.floor((n + 3 - i) / 4); return `<div class="tile" style="min-height:0;width:150px">${icon('stamp_' + i, 92, k ? '' : 'dark')}<b>${k ? '×' + k : '–'}</b></div>` }).join('')}</div>` }
}
