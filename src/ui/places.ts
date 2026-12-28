import { TOWN_POS, icon } from '../assets'
import { BAL, recipe } from '../core/data'
import { RADII } from '../core/drop'
import type { Game } from '../core/game'
import { LOTS, SEASONS, TOWN, bedOf, type Letter } from '../core/town'
import { productName, t } from '../i18n'
import type { Screen } from '../scenes/base'
import { PLACES } from '../scenes/layout'
import { button, needs, num, stat } from './html'

export const topButton = (a: string, v: string, ic: string, name: string, dot = false) => `<button class="top" data-a="${a}" data-v="${v}" aria-label="${name}">${icon(ic, 40)}<span>${name}</span>${dot ? '<i class="dot"></i>' : ''}</button>`
/** The HUD over every screen except the shop. */
export class Places {
  /** The gift lying on the letter table, and the reply once it has been sent. */
  gift = ''; reply: { letter: Letter; gift: string; coins: number; hearts: number; petals: number } | null = null
  constructor(private core: Game) {}
  private get T() { return this.core.s.town }
  hud(s: Screen, party: boolean) { return s === 'town' ? this.town(party) : s === 'desk' ? this.desk() : s === 'drop' ? this.drop() : s === 'blocks' ? this.blocks() : '' }
  private pills(back = '') {
    const s = this.core.s, pill = (id: string, n: number, k: string) => `<button class="pill" data-a="money" data-v="${id}" aria-label="${k} ${n}">${icon('ui_' + id, 38)}<span>${num(n)}</span></button>`
    return `<div class="hud left">${back ? `<button class="pill goback" data-a="go" data-v="${back}">‹ ${t(back === 'shop' ? 'town.shop' : 'town')}</button>` : ''}${pill('coin', s.coins, t('coins'))}${pill('petal', this.T.petals, t('petals'))}${pill('dew', s.dew, t('dew.title'))}</div>`
  }
  private town(party: boolean) {
    if (party) return `<button class="partyskip" data-a="skip">${t('skip')} ›</button>`
    const c = this.core.town, T = this.T, next = c.next
    const signs = PLACES.map((id) => {
      const [x, y, w, h] = TOWN_POS[id], lot = LOTS.find((l) => l === id), n = lot ? T.lots[lot] : 1
      const [a, v] = id === 'shop' ? ['go', 'shop'] : id === 'board' ? ['open', 'board'] : n && id === 'kitchen' ? ['go', 'drop'] : n && id === 'greenhouse' ? ['go', 'blocks'] : ['lot', id]
      const star = id === 'post' ? !!c.letter && n > 0 : id === 'fountain' ? c.canCelebrate : id === 'bakery' ? !!n && !!T.extra && !T.extra.done : false
      return `<button class="place ${n ? '' : 'old'} ${id === next ? 'next' : ''} ${id === 'shop' ? 'go' : ''}" data-a="${a}" data-v="${v}" style="left:${x + w * 0.12}px;top:${y + h * 0.12}px;width:${w * 0.76}px;height:${h * 0.88 + 26}px">${id === next && c.canBuild(next) || star ? `<i class="star">${icon(!star || id === 'bakery' ? 'ui_star' : id === 'post' ? 'mood_miss' : 'ui_petal', 40)}</i>` : ''}<span class="sign">${id === 'shop' ? t('town.shop') : id === 'board' ? t('board.title') : t('lot.' + id)}${lot && !n && c.lockedBy(lot) ? icon('ui_lock', 20) : ''}</span></button>`
    }).join('')
    return this.pills() + `<div class="hud mid"><div class="pill day"><span>${t('town.fixed', { n: c.repaired, m: LOTS.length })}</span><button class="when" data-a="season-day" data-v="">${t('town.season', { s: t('season.' + SEASONS[c.seasonIndex]), n: c.seasonDay, m: BAL.seasonDays })}</button>${T.lots.fountain ? `<div class="bar" aria-label="${t('fest.ready', { s: '' })}"><i style="width:${Math.min(100, (T.points / c.goal) * 100)}%"></i></div><span>${Math.min(T.points, c.goal)}/${c.goal}</span>` : ''}</div></div>
    <div class="hud right">${topButton('open', 'board', 'ui_check', t('tasks'))}${topButton('open', 'codex', 'ui_book', t('codex'))}${topButton('open', 'settings', 'ui_gear', t('settings'))}</div>${signs}<button class="btn shopback" data-a="go" data-v="shop">${icon('ui_decor', 36)}${t(this.core.s.phase === 'CLOSING' ? 'town.toclose' : 'town.toshop')}</button>`
  }
  /** Letter on the left, the bouquet in the middle, what it takes below, and one button to send it. */
  private desk() {
    const l = this.core.town.letter, r = this.reply, head = this.pills('town') + `<div class="hud right">${topButton('open', 'codex', 'ui_book', t('codex'))}${topButton('open', 'settings', 'ui_gear', t('settings'))}</div>`
    const paper = (from: string, title: string, text: string, note = '') => `<div class="paper"><h2>${title}</h2><p>${text}</p><b>${from}</b>${note}</div>`
    if (r) return head + paper(t('cust.' + r.letter.who), t('desk.reply'), t(`reply.${r.letter.id.replace(/\d+/, SEASONS[this.core.town.seasonIndex])}.${r.gift}`)) + `<div class="deskbar"><div class="got">${icon('ui_heart', 38)}+${r.hearts}${icon('ui_petal', 38)}+${r.petals}${icon('ui_coin', 38)}+${r.coins}</div><p>${t('scene.' + (r.letter.id.startsWith('season') ? 'season' : r.letter.who))}${r.letter.id.startsWith('season') ? '' : ' ' + t('scene.bed', { x: t('crop.' + bedOf(r.gift)) })}</p>${button('replied', '', t('desk.keep'))}</div>`
    if (!l) return head + paper('', t('desk.empty'), t('post.wait')) + `<div class="deskbar">${button('go', 'town', t('game.leave'))}</div>`
    if (!l.accept.includes(this.gift)) this.gift = l.accept.find((x) => this.core.town.canMakeNow(x)) ?? l.accept[0]
    const ok = this.core.town.canMakeNow(this.gift)
    return head + paper(t('cust.' + l.who), t('desk.title'), t('letter.' + l.id.replace(/\d+/, SEASONS[this.core.town.seasonIndex])), `<div class="choice">${icon('ui_heart', 28)}<span>${t(l.id === l.who ? 'desk.choice' : 'desk.choice.season', { who: t('cust.' + l.who) })}</span></div>`) + `<div class="deskbar">${l.accept.map((id) => { const have = this.core.s.shelf.some((p) => p?.recipe === id); return `<button class="offer ${id === this.gift ? 'on' : ''}" data-a="gift" data-v="${id}">${icon(`prod_${id}_1`, 84)}<span><b>${productName(id)}</b><em>${t('lang.gift.' + id)}</em><span class="needs">${have ? `<span class="tag small">${icon('ui_check', 24)}${t('desk.shelf')}</span>` : needs(this.core, id, 28)}</span></span></button>` }).join('')}${ok ? button('send', this.gift, icon('ui_heart', 34) + t('desk.send'), 'sendit') : button('prepare', this.gift, t(recipe(this.gift).unlockDay > this.core.s.day ? 'desk.later' : 'desk.grow'), 'sendit g')}</div>`
  }
  private side(game: 'drop' | 'blocks', extra: string) {
    const r = this.T.runs[game]!, used = game === 'drop' && this.T.runs.drop!.shaken, short = used || this.core.s.dew < TOWN.powerDew
    return `<div class="side"><h2>${t(game + '.title')}</h2><div class="score"><span>${t('game.score')}</span><b>${num(r.score)}</b></div>${stat(t('game.best'), num(Math.max(this.T.best[game], r.score)))}${stat(t('game.earned'), `${icon('ui_petal', 28)}${r.petals}/${TOWN.petalsPerRound}`)}${extra}
    <div class="row tight wrap">${button('power', game, `${icon(game === 'drop' ? 'ui_shake' : 'ui_swap', 30)}${t(used ? 'drop.used' : game + '.power')}${used ? '' : `<span class="tag">${icon('ui_dew', 22)}${TOWN.powerDew}</span>`}`, 'b sm ' + (short ? 'short' : ''))}${button('open', 'sureRun', icon('ui_again', 30), 'g sm', `aria-label="${t('game.restart')}"`)}${button('open', 'rules', '?', 'g sm', `aria-label="${t('game.rules')}"`)}</div></div>`
  }
  private gear() { return `<div class="hud right">${topButton('open', 'settings', 'ui_gear', t('settings'))}</div>` }
  private drop() {
    const r = this.T.runs.drop; if (!r) return this.pills('town')
    return this.pills('town') + this.gear() + this.side('drop', '') + `<div class="side right"><div class="row sp"><b>${t('game.next')}</b>${icon('fruit_' + r.after, 30 + RADII[r.after])}</div><hr><b>${t('game.order')}</b><div class="chain">${RADII.map((_, i) => `<span class="${i > 3 && i > r.bestTier ? 'faint' : ''}" title="${t('fruit.' + i)}">${icon('fruit_' + i, 32 + i * 3)}</span>`).join('')}</div></div>`
  }
  private blocks() { const r = this.T.runs.blocks; return this.pills('town') + this.gear() + (r ? this.side('blocks', stat(t('blocks.lines'), String(r.lines))) : '') }
}
