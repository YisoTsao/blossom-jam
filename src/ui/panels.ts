import { back, icon } from '../assets'
import { backsFor } from '../scenes/base'
import { dewIn, dewOut, purseChange } from '../core/save'
import { BAL, CROPS, CUSTOMERS, DECOR, FRIENDS, MOODS, RECIPES, decorItem, recipe } from '../core/data'
import type { Game } from '../core/game'
import { LOTS, SEASONS, TOWN, lotData, type LotId, type Task } from '../core/town'
import { isMarket, marketNumber, type MarketId } from '../core/market'
import type { CoinSource, DecorSlot, Order } from '../core/types'
import { locale, productName, t } from '../i18n'
import { button, giving, list, num, pct, stat, tag } from './html'

/** Every kind of order has one card that explains it, shown once and kept in the book. */
export type Guide = Order['kind'] | 'wish' | 'pal'
export const GUIDES: Guide[] = ['item', 'mood', 'big', 'gift', 'wish', 'pal']
/** Pictures in the opening. It turns its own pages, so nobody has to press anything to reach the shop. */
export const TALE = 3
/** The picture that stands for a market, on its card and in the corner of the shop. */
export const marketIcon = (id: MarketId, season: number) => ({ bouquet: 'prod_celebrate_1', brew: 'prod_strawberry_jam_1', heart: 'mood_love', big: 'ui_basket', gift: 'prod_strawberry_jam_2', season: `prod_${RECIPES.find((r) => r.season === season)!.id}_1`, seeds: 'item_daisy', petal: 'ui_petal' })[id]
export const taskIcon: Record<Task['kind'], string> = { deliver: 'ui_basket', harvest: 'item_daisy', craft: 'station_bench', bouquet: 'prod_celebrate_1', jam: 'prod_strawberry_jam_1', tea: 'prod_peony_berry_tea_1', mood: 'mood_love', swipe: 'ui_hand', combo: 'ui_star' }
export const taskText = (q: Task) => t('quest.' + q.kind, { n: num(q.goal) })
/** A small framed picture of a friend, for the wall in the shop. */
export const photo = (id: string, cls = '') => `<span class="photo ${cls}">${icon(`cust_${id}_happy`, 46)}</span>`
/** HTML of every panel. It reads the game and never changes it; all buttons go through UI.act. */
export class Panels {
  tab = { codex: 'moods', decor: 'grow' as string, road: 'plan' }
  /** Decoration being looked at. Nothing is paid until the player confirms. */
  look: string | null = null
  lot: LotId = 'post'; newBest = false; offer = ''
  stories: { customer: string; step: number; gift?: string }[] = []
  basket: { id: string; dew: number; coins: number } | null = null
  feast: { season: number; decor: string | null } | null = null
  dewNeed = 0; money: 'coin' | 'petal' | 'dew' = 'coin'
  guide: Guide = 'item'; page = 0; season = 0
  constructor(private core: Game, private host: { muted: boolean; name: string }) {}
  private get s() { return this.core.s }
  private get town() { return this.core.town }
  seasonName(i = this.town.seasonIndex) { return t('season.' + SEASONS[i % 4]) }
  frame(cls: string, body: string, x = true, color = '') { return `<div class="veil"><div class="panel ${cls}" role="dialog" aria-modal="true" style="${color ? '--c1:' + color : ''}">${x ? `<button class="x" data-a="close" aria-label="${t('close')}">×</button>` : ''}${body}</div></div>` }
  private pays(spot: string, dew: number, done: boolean, text = t('pay.dew', { n: dew })) { return done ? tag('ui_check', t(spot === 'tip' ? 'tip.doubled' : 'pay.done'), 34) : button('dew', spot, icon('ui_dew', 30) + text, `b sm ${this.s.dew < dew ? 'short' : ''}`) }

  // ---- what to aim for ----
  /** "Spring, day 5 of 10, 6 days until summer". */
  seasonLine() { const T = this.town; return t('season.line', { s: this.seasonName(), n: T.seasonDay, m: BAL.seasonDays, z: T.seasonLeft, x: this.seasonName(T.seasonIndex + 1) }) }
  /** Which shelf of the shop a feeling points to, among recipes the player already has. */
  way(m: string) { const st = [...new Set(giving(m).filter((r) => this.core.recipes.includes(r)).map((r) => r.station))]; return t('way', { x: st.map((k) => t('way.' + k)).join(t('way.or')) }) }
  /** The nearest things worth reaching, for the line under the tasks. now: something can be done about it right away. */
  nearest() {
    const c = this.core, T = this.town, S = this.s, tips = c.settings.tips, out: { ic: string; text: string; now?: boolean; a?: string; v?: string }[] = [], next = T.next, cost = next && T.cost(next), left = Math.max(0, T.goal - T.t.points)
    if (tips) {
      if (T.festivalReady) out.push({ ic: 'ui_petal', text: t('tips.feastReady', { s: this.seasonName() }), now: true })
      else if (!T.feasted && T.t.points / T.goal >= BAL.feastWarn[0]) out.push({ ic: 'ui_petal', text: t(T.t.points / T.goal >= BAL.feastWarn[1] ? 'tips.feast90' : 'tips.feast75', { n: left, s: this.seasonName() }), now: true })
      if (next && T.canBuild(next)) out.push({ ic: 'ui_map', text: t('tips.repair', { x: t('lot.' + next) }), now: true, a: 'lot', v: next })
      if (T.seasonLeft <= BAL.seasonWarn) out.push({ ic: 'ui_sun', text: t('tips.season', { n: T.seasonLeft, s: this.seasonName(), x: this.seasonName(T.seasonIndex + 1) }), now: true, a: 'season-day' })
    }
    if (!T.t.open) return out.length ? out : [{ ic: 'ui_map', text: t('near.town', { n: Math.max(1, TOWN.openAfterOrders - S.ordersDone) }) }]
    if (next && cost && !T.canBuild(next)) { const a = Math.max(0, cost.coins - S.coins), b = Math.max(0, cost.petals - T.t.petals); out.push({ ic: 'ui_map', text: t('near.lot', { x: t('lot.' + next), y: list([a ? t('near.coins', { n: num(a) }) : '', b ? t('near.petals', { n: b }) : ''].filter(Boolean)) }), a: 'lot', v: next }) }
    if (T.repaired < LOTS.length) out.push({ ic: 'm_post', text: t(T.t.total.festivals ? 'near.houses.end' : 'near.houses', { n: LOTS.length - T.repaired }) })
    if (!T.festivalReady && left) out.push({ ic: 'ui_petal', text: t('near.feast', { n: left, s: this.seasonName(T.seasonIndex + (T.feasted ? 1 : 0)) }) })
    const f = c.nearFriend; if (f) out.push({ ic: 'ui_heart', text: t('near.friend', { who: t('cust.' + f.id), n: f.left, x: t('rew.' + f.step) }), a: 'friends' })
    if (T.finished || !next) for (const g of this.longGoals().filter((x) => x.a !== 'plan')) out.push(g)
    return out
  }
  /** What is left once the big plan is done: the book, the next feast, the houses at their best. */
  private longGoals() {
    const c = this.core, T = this.town, full = Math.floor(c.codexShare * 100 + 1e-6), gift = BAL.codexRewards.find((x) => x.at > full), ups = LOTS.reduce((a, l) => a + Math.max(0, 3 - T.t.lots[l]), 0), now = Math.min(T.t.points, T.goal)
    return [
      { ic: 'ui_book', text: gift ? t('long.codex', { n: full, m: gift.at }) : t('codex.done', { n: full }), part: full / 100, a: 'open', v: 'codex' },
      { ic: 'ui_petal', text: t('long.feast', { s: this.seasonName(T.seasonIndex + (T.feasted ? 1 : 0)), n: now, m: T.goal }), part: now / T.goal, a: 'plan', v: '' },
      { ic: 'ui_star', text: ups ? t('long.lots', { n: ups }) : t('long.lotsDone'), part: 1 - ups / (LOTS.length * 2), a: 'lot', v: LOTS.find((l) => T.t.lots[l] < 3) ?? 'post' },
    ]
  }

  // ---- the day ----
  morning() {
    const c = this.core, s = this.s, crops = c.crops.filter((x) => x.unlockDay === s.day && x.season === undefined), recs = RECIPES.filter((x) => x.unlockDay === s.day && x.season === undefined)
    const fresh = [...crops.map((x) => ({ i: 'item_' + x.id, n: t('crop.' + x.id) })), ...recs.map((x) => ({ i: `prod_${x.id}_1`, n: productName(x.id) }))]
    const [ni, note] = s.day === BAL.marketDay ? ['ground_basket', t('morning.market', { n: BAL.marketOrders })] : s.day === BAL.bigFromDay ? ['ui_basket', t('morning.big')] : s.day === BAL.moodFromDay ? ['mood_love', t('morning.mood')] : s.day === BAL.giftFromDay ? ['ui_merge', t('morning.merge')] : c.featured ? ['mood_' + c.featured, t('morning.featured', { m: t('mood.' + c.featured) })] : ['stamp_' + this.town.seasonIndex, t('morning.season.' + SEASONS[this.town.seasonIndex])]
    const news = fresh.length ? `<div class="box"><b>${t('morning.new')}</b><div class="row wrap fresh">${fresh.map((f) => `<div class="row">${icon(f.i, 50)}<span>${f.n}</span></div>`).join('')}</div></div>` : ''
    const today = `<div class="box l row">${ni.startsWith('stamp') ? icon('ui_' + (this.town.seasonIndex === 3 ? 'moon' : 'sun'), 50) : icon(ni, 52)}<p>${note}</p></div>`, water = c.growing.length || s.sprinkler
    const spray = `<div class="box s row sp"><div class="row tight">${icon('ui_sprinkler', 46)}<div><b>${t('sprinkler.title')}</b><p class="small">${water ? (s.sprinkler ? t('sprinkler.desc') : t('sprinkler.now', { n: c.growing.length })) : t('sprinkler.empty')}</p></div></div>${water ? this.pays('sprinkler', BAL.sprinklerDew, s.sprinkler, String(BAL.sprinklerDew)) : button('dew', 'sprinkler', icon('ui_dew', 30) + BAL.sprinklerDew, 'b sm short', 'aria-disabled="true"')}</div>`
    const cards = c.marketCards(), pick = s.market?.pick
    return this.frame('morn', `<div class="row">${icon('ui_sun', 58)}<div><h2>${t('morning.title')}</h2><p>${t('day', { n: s.day })} · ${this.seasonLine()} · ${t('morning.guests', { n: c.total })}</p></div></div>
    <div class="cols">${news ? news + today : today + spray}</div>
    ${cards.length ? `<div class="row sp mk"><h3>${t('market.title')}</h3><span class="small">${t('market.note')}</span></div><div class="grid three markets" role="radiogroup" aria-label="${t('market.title')}">${cards.map((m) => `<button class="tile ${pick === m.id ? 'on' : ''}" role="radio" aria-checked="${pick === m.id}" data-a="market" data-v="${m.id}">${icon(marketIcon(m.id, this.town.seasonIndex), 66)}<b>${t('market.' + m.id)}</b><span>${this.marketDoes(m.id)}</span>${m.id === 'seeds' ? '' : `<span class="small dim">${t(['bouquet', 'brew', 'season'].includes(m.id) ? 'market.use.goods' : 'market.use.orders', { n: m.use })}</span>`}${pick === m.id ? `<i class="tick">${icon('ui_check', 34)}</i>` : ''}</button>`).join('')}</div>` : ''}
    <div class="row ${news ? 'sp' : 'mid'} foot">${news ? spray : ''}${button('start', '', t('open'), cards.length && !pick ? 'short' : '')}</div>`, false, '#FAD2BC')
  }
  private marketDoes(id: MarketId) { const n = marketNumber(id); return t(`market.${id}.do`, { n: n < 1 ? pct(n) : n }) }
  /** The same card, whether it comes up by itself or is opened from the book. */
  private lesson(k: Guide) { return `<div><h2>${t('guide.' + k)}</h2><p>${t(`guide.${k}.text`)}</p><p class="small tipline">${icon(k === 'item' ? 'ui_heart' : k === 'wish' ? 'ui_star' : 'ui_check', 26)}${t(`guide.${k}.tip`, { n: k === 'mood' ? BAL.moodHearts : k === 'pal' ? pct(BAL.palBonus) : BAL.bigHearts })}</p></div>` }
  /** A drawing of the bubble this kind of order comes in. */
  private sample(k: Guide) {
    const line = (r: string, size: number) => `<span class="row tight">${icon(`prod_${r}_1`, size)}<b>${t('short.' + r)}</b></span>`
    return `<div class="bub b-${k}">${k === 'item' || k === 'pal' ? line(k === 'pal' ? 'celebrate' : 'spring_posy', 60) : k === 'big' ? `<div>${line('spring_posy', 40)}${line('strawberry_jam', 40)}</div>` : k === 'gift' ? `<span class="row tight"><span class="pile"><i>${icon('prod_strawberry_jam_2', 60)}</i><i class="x2">×2</i></span><b>${t('short.strawberry_jam')}</b></span>` : `<span class="row tight">${icon('mood_thanks', 58)}<b>${t('mood.thanks')}</b></span>`}${k === 'wish' || k === 'pal' ? `<i class="st">${icon(k === 'pal' ? 'ui_heart' : 'ui_star', 36)}</i>` : ''}<span class="hs">${icon('ui_heart', 22)}${icon('ui_heart', 22)}</span></div>`
  }
  guidePanel() { return this.frame('sm guide', `<div class="say">${this.sample(this.guide)}${this.lesson(this.guide)}</div><p class="small dim">${t('guide.again')}</p><div class="row mid">${button('close', '', t('guide.ok'))}</div>`, true, '#CFC3E6') }

  // ---- the long story ----
  /** Three pictures put together from the same layers the shop is painted with. */
  opening() {
    const i = this.page, [sky, far, ground] = backsFor('shop', 0), at = (n: string, size: number, x: number, y: number) => `<i style="left:${x}px;bottom:${y}px">${icon(n, size)}</i>`
    const row = (end: string) => ['mill', 'post', 'bakery', 'cafe'].map((n, k) => at(`m_${n}${end}`, 128, 70 + k * 158, 118)).join('') + at('m_blades', 88, 90, 176)
    const art = i === 0 ? at('prop_pots', 120, 150, 40) + at('girl_idle', 236, 262, 22) + at('cust_poppy_happy', 138, 520, 30) + at('prop_basket', 92, 440, 18) : i === 1 ? row('_ruin') + at('girl_idle', 150, 310, 6) : row('') + ['poppy', 'duck', 'fox', 'mochi', 'lamb'].map((c, k) => at(`cust_${c}_happy`, 104, [28, 150, 446, 560, 664][k], 12)).join('') + at('girl_cheer', 164, 288, 4)
    return `<div class="veil"><div class="panel tale" role="dialog" aria-modal="true"><div class="scene${i === 1 ? ' faded' : ''}">${[sky, far, ground].map((n, k) => `<img class="l${k}" src="${back(n).src}" alt="">`).join('')}${art}</div>
    <p>${t('tale.' + (i + 1))}</p><div class="row sp"><button class="mini" data-a="tale" data-v="end">${t('skip')} ››</button><span class="dots">${Array.from({ length: TALE }, (_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</span>${button('tale', 'next', t(i === TALE - 1 ? 'tale.start' : 'tale.next'), 'sm')}</div></div></div>`
  }
  /** What all the work is for: what is done, what is still missing, and the whole year of feasts on a second page. */
  road() {
    const c = this.town, T = this.s.town, next = c.next, k = next && c.cost(next), done = c.finished, gap = c.gap, year = this.tab.road === 'year'
    const lack = [gap.houses && t('gap.houses', { n: gap.houses }), gap.coinsShort && tag('ui_coin', num(gap.coinsShort), 26), gap.petalsShort && tag('ui_petal', num(gap.petalsShort), 26)].filter(Boolean).join(' ')
    const plan = () => `<div class="row"><div>${icon('girl_idle', 92)}</div><div><h2>${t(done ? 'road.free' : 'road.title')}</h2><p>${t(done ? 'road.free.text' : 'road.text')}</p></div></div>
    ${done ? '' : `<div class="box y gap"><b>${t('gap.title')}</b><span class="row tight wrap">${lack || t('gap.housesDone')}</span><span>${gap.feast ? t('gap.feast', { n: gap.feast }) : t(T.total.festivals ? 'gap.feastDone' : 'gap.feastReady')}</span></div>`}
    <div class="row sp"><h3>${t('road.lots', { n: c.repaired, m: LOTS.length })}</h3>${k ? `<span class="row tight small">${t('road.next', { x: t('lot.' + next) })}${tag('ui_coin', num(k.coins), 24)}${tag('ui_petal', num(k.petals), 24)}</span>` : ''}</div>
    <div class="seven">${LOTS.map((l) => `<button class="tile ${T.lots[l] ? 'on' : ''}" data-a="lot" data-v="${l}" ${T.open ? '' : 'disabled'}>${icon(`b_${l}${T.lots[l] ? '' : '_ruin'}`, 78)}<span class="small">${t('lot.' + l)}</span><span class="small dim">${T.lots[l] ? t('lv', { n: T.lots[l] }) : c.lockedBy(l) ? icon('ui_lock', 20) : ''}</span></button>`).join('')}</div>
    ${done ? `<div class="grid three goals">${this.longGoals().map((g) => `<button class="tile" data-a="${g.a === 'plan' ? 'season-day' : g.a}" data-v="${g.v}">${icon(g.ic, 40)}<b>${g.text}</b><div class="bar"><i style="width:${Math.min(100, g.part * 100)}%"></i></div></button>`).join('')}</div>`
      : `<div class="box s"><div class="row sp"><b>${t('fest.ready', { s: this.seasonName(c.seasonIndex + (c.feasted ? 1 : 0)) })}</b><span>${Math.min(T.points, c.goal)}/${c.goal}</span></div><div class="bar long"><i style="width:${Math.min(100, (T.points / c.goal) * 100)}%"></i></div><p class="small">${t(c.feasted ? 'fest.nextSeason' : !T.lots.fountain ? 'road.fountain' : c.festivalReady ? 'fest.tonight' : 'fest.how')}</p></div>`}
    <div class="row mid">${button('tale', 'again', t('road.again'), 'g sm')}${T.open ? button('go', 'town', icon('ui_map', 30) + t('town'), 'sm') : ''}</div>`
    return this.frame('road' + (year ? ' wideyear' : ''), `<div class="row sp">${this.tabs('road', [['plan', t('road.plan')], ['year', t('road.year')]])}${year && T.open ? button('seasoncard', String(T.season), t('road.season', { s: this.seasonName() }), 'g sm') : ''}</div>` + (year ? this.yearPage() : plan()), true, '#F6B8C1')
  }
  /** Four seasons side by side. Seasons that have not come yet show as shapes, with their name, their goal and when they start. */
  private yearPage() {
    const c = this.town, T = this.s.town, goalOf = (k: number) => TOWN.festival[Math.min(k, TOWN.festival.length - 1)], first = T.season - c.seasonIndex
    const cards = SEASONS.map((_, i) => {
      const n = first + i, now = i === c.seasonIndex, met = now || T.season >= i || T.feasts[i] > 0, crop = CROPS.find((x) => x.season === i)!, rec = RECIPES.find((x) => x.season === i)!, prize = DECOR.find((d) => d.season === i)!, dark = met ? '' : 'dark'
      const state = now ? (c.feasted ? t('year.held') : t('year.now', { n: Math.min(T.points, c.goal), m: goalOf(n) })) : n < T.season ? t(T.feasts[i] ? 'year.held' : 'year.again') : t('year.in', { n: c.seasonLeft + (n - T.season - 1) * BAL.seasonDays })
      return `<div class="tile ${now ? 'on' : ''}"><b class="name">${this.seasonName(i)}</b><span class="row tight">${icon('item_' + crop.id, 54, dark)}${icon(`prod_${rec.id}_1`, 54, dark)}</span><span class="small">${met ? `${t('crop.' + crop.id)}<br>${productName(rec.id)}` : t('year.unknown')}</span>
      <span class="prize">${icon(prize.id, prize.slot === 'lights' ? 150 : 74, dark)}</span><span class="small">${met ? t('dec.' + prize.id) : t('seasoncard.prize')}<br>${tag('ui_petal', String(goalOf(n)), 22)}</span><span class="small st">${state}</span></div>` }).join('')
    return `<h2>${this.seasonLine()}</h2><div class="bar long days">${Array.from({ length: BAL.seasonDays }, (_, i) => `<i class="${i < c.seasonDay ? 'on' : ''}"></i>`).join('')}</div>
    <div class="grid year">${cards}</div><p class="box y small">${t('season.rule', { s: this.seasonName() })} ${t('season.feast')}</p>`
  }
  /** What this season brings and how long it stays. */
  seasonCard() {
    const n = this.season, i = n % 4, crops = CROPS.filter((x) => x.season === i), recs = RECIPES.filter((x) => x.season === i), prize = DECOR.find((d) => d.season === i)!
    const cell = (ic: string, kind: string, name: string, size = 82) => `<div class="tile">${icon(ic, size)}<span class="small dim">${kind}</span><b>${name}</b></div>`
    return this.frame('sm season', `<div class="row"><div>${icon('girl_cheer', 112)}</div><div><h2>${t('seasoncard.title', { s: this.seasonName(i) })}</h2><p>${t('seasoncard.text.' + SEASONS[i])}</p></div></div>
    <div class="grid three">${crops.map((x) => cell('item_' + x.id, t('seasoncard.seed'), t('crop.' + x.id))).join('')}${recs.map((x) => cell(`prod_${x.id}_1`, t('seasoncard.order'), productName(x.id))).join('')}${cell(prize.id, t('seasoncard.prize'), t('dec.' + prize.id), prize.slot === 'lights' ? 190 : 96)}</div>${n && !i ? `<p class="box y">${t('fest.year', { n: n / 4 + 1 })}</p>` : ''}
    <p class="box s">${t('morning.season.' + SEASONS[i])}</p><p class="small">${t('season.rule', { s: this.seasonName(i) }) + ' ' + t('season.days', { n: BAL.seasonDays })}</p><div class="row mid">${button('close', '', t('guide.ok'))}</div>`, true, ['#F6B8C1', '#B5D9C0', '#F3C49B', '#BFD3EA'][i])
  }
  /** How full the book is, and what waits at every quarter. */
  private shelfOfGifts() {
    const now = Math.floor(this.core.codexShare * 100 + 1e-6)
    return `<div class="fill"><span class="nowrap">${t('codex.done', { n: now })}</span><div class="track"><i style="width:${now}%"></i>${BAL.codexRewards.map((r) => { const got = this.s.paid.includes('codex/' + r.at), gift = r.decor ? icon('ui_decor', 28) : r.petals ? icon('ui_petal', 24) + r.petals : icon('ui_dew', 24) + r.dew; return `<span class="mark ${got ? 'on' : ''}" style="left:${r.at}%" aria-label="${r.at}%">${got ? icon('ui_check', 26) : gift}<small>${r.at}%</small></span>` }).join('')}</div></div>`
  }
  /** The story is told, and nothing is taken away: the shop goes on for as long as you like. */
  ending() {
    const T = this.s.town, i = this.town.seasonIndex, [sky, far, ground] = backsFor('shop', i), at = (n: string, size: number, x: number, y: number) => `<i style="left:${x}px;bottom:${y}px">${icon(n, size)}</i>`
    const art = ['b_post', 'b_bakery', 'b_cafe', 'b_kitchen'].map((n, k) => at(n, 150, 24 + k * 178, 96)).join('') + '<i class="dusk"></i>' + at('b_fountain', 150, 292, 34) + at('bunting', 380, 0, 236) + at('bunting', 380, 370, 236) + [40, 190, 520, 680].map((x, k) => at('lantern', 44, x, k % 3 ? 196 : 206)).join('') + ['poppy', 'duck', 'fox', 'mochi', 'lamb'].map((c, k) => at(`cust_${c}_happy`, 100, [30, 132, 454, 556, 650][k], 10) + at('crown', 34, [62, 164, 486, 588, 682][k], 96)).join('') + at('girl_cheer', 168, 284, 2) + [90, 250, 420, 610, 720].map((x, k) => at('fx_petal', 26, x, 60 + (k * 53) % 150)).join('')
    return this.frame('tale fin', `<h2>${t('end.title')}</h2><div class="scene">${[sky, far, ground].map((n, k) => `<img class="l${k}" src="${back(n)?.src ?? ''}" alt="">`).join('')}${art}</div><p>${t('end.text')}</p>
    <div class="row mid wrap">${tag('ui_sun', t('day', { n: this.s.day }), 30)}${tag('ui_basket', t('end.gifts', { n: num(T.total.delivered) }), 30)}${tag('ui_heart', t('end.hearts', { n: num(Object.values(this.s.friendship).reduce((a, n) => a + n, 0)) }), 30)}${tag('ui_star', t('end.feasts', { n: T.total.festivals }), 30)}</div><p class="small">${t('end.free')}</p><div class="row mid">${button('close', '', t('end.ok'))}</div>`, false, '#F6B8C1')
  }
  /** What a decoration does, in the same words everywhere. Most are simply there to be pretty, and say so. */
  private fx(id: string) { const f = decorItem(id).fx; return f ? t('fx.' + f.kind, { n: f.n < 1 ? pct(f.n) : f.n }) : t('fx.none') }
  /** Everything a friendship leads to, so the next step is always worth looking forward to. */
  private rewards(id: string, st: number) {
    const c = CUSTOMERS.find((x) => x.id === id)!, dark = (k: number) => (k > st ? 'dark' : ''), fav = this.core.favourite(id) ?? c.accept![0]
    const cell = (k: number, art: string, text: string) => `<div class="tile rew ${k <= st ? 'on' : ''}">${art}<span class="small">${text}</span><span class="small dim tag">${k <= st ? icon('ui_check', 22) + t('rew.have') : icon('ui_heart', 22) + t('codex.need', { n: BAL.friendshipSteps[k - 1] }) + '<br>' + t('rew.left', { n: BAL.friendshipSteps[k - 1] - (this.s.friendship[id] ?? 0) })}</span></div>`
    return `<div class="grid three rews">${cell(1, `<span class="pile ${dark(1)}"><i>${icon('fx_sticker', 66)}</i><i>${icon(`cust_${id}_happy`, 48)}</i></span>`, t('rew.1'))}${cell(2, `<span class="row tight">${icon(c.gift!, 60, dark(2))}${icon(`prod_${fav}_1`, 46, dark(2))}</span>`, t('rew.2'))}${cell(3, `<span class="row tight">${photo(id, dark(3))}${icon('lantern', 54, dark(3))}</span>`, t('rew.3'))}</div>`
  }
  /** The nearest thing worth saving for: the next repair, or the next upgrade of the stall. */
  private goal() {
    const c = this.core, l = this.town.next, k = l && this.s.town.open ? this.town.cost(l) : null
    if (l && k) return { ic: l === 'post' ? 'ui_map' : 'ui_map', text: t('lot.' + l), coins: k.coins, petals: k.petals }
    const u = [['plots', c.plotUpgrade], ['shelf', c.shelfUpgrade], ['work', c.workUpgrade]].filter((x) => x[1]).sort((a, b) => (a[1] as { price: number }).price - (b[1] as { price: number }).price)[0] as [string, { to: number; price: number }] | undefined
    return u ? { ic: 'ui_decor', text: t('grow.' + u[0], { n: u[1].to }), coins: u[1].price, petals: 0 } : null
  }
  /** The evening's list. Every coin line comes from the same ledger as the purse, so the last line is always the real change. */
  private ledger() {
    const s = this.s, st = s.stats, coin = (n: number) => icon('ui_coin', 24) + (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n)), sum = (...k: CoinSource[]) => purseChange(st, k)
    const line = (key: string, n: number, always = false, v = {}) => (n || always ? stat(t('sum.' + key, v), coin(n)) : ''), jar = this.core.tipAmount, tip = this.core.tipParts, p = pct(this.core.tipShare)
    const spent = sum('grow', 'decor', 'repair'), all = purseChange(st)
    return line('base', sum('base'), true) + line('town', sum('town')) + this.marketLine(sum('market')) + line('pal', sum('pal')) + line('patience', sum('patience'), true) + line('combo', sum('combo'), true) + line('other', sum('sale', 'letter', 'bakery', 'rescue', 'basket')) + line('daily', sum('task', 'visit')) + line('codex', sum('codex')) + line('before', sum('before'))
      + (st.tipTaken ? '' : stat(t('sum.waiting'), num(jar), 'dim')) + stat(t('sum.tipFresh', { p, n: num(st.jarFresh) }), coin(tip.fresh), st.tipTaken ? '' : 'dim') + (st.jar > st.jarFresh ? stat(t('sum.tipLate', { p, n: num(st.jar - st.jarFresh) }), coin(tip.late), st.tipTaken ? '' : 'dim') : '') + (st.tipDoubled ? stat(t('sum.tip2'), coin(sum('tip') - jar)) : '')
      + line('seeds', sum('seeds'), true) + (Object.keys(st.sown).length && Object.values(st.sown).reduce((a, x) => a + x.coins, 0) === -sum('seeds') ? `<div class="sown">${Object.entries(st.sown).map(([k, x]) => `<span aria-label="${t('crop.' + k)} ${x.n}, ${x.coins}">${icon('item_' + k, 22)}×${x.n}</span>`).join('')}</div>` : '') + stat(t('sum.net'), coin(all - spent), 'total') + line('spent', spent) + stat(t('sum.purse', { a: num(st.from), b: num(s.coins) }), coin(all), 'total')
  }
  /** What today's choice brought, in the kind of thing it pays. Shown even when it brought nothing, so the days can be compared. */
  private marketLine(coins: number) {
    const id = this.core.market, st = this.s.stats; if (!isMarket(id)) return ''
    const got = id === 'seeds' ? t('sum.saved', { n: num(st.saved) }) : id === 'heart' ? icon('ui_dew', 24) + '+' + st.dew.market : id === 'petal' ? icon('ui_petal', 24) + '+' + (st.petal.market ?? 0) : icon('ui_coin', 24) + '+' + num(coins)
    return stat(t('sum.market', { x: t('market.' + id) }), got, 'mkt')
  }
  /** Petals and dewdrops the same way: what the day began with, every way in, every way out. */
  private gains() {
    const S = this.s, st = S.stats, p = st.petal, d = st.dew, o = st.dewOut, sg = (n: number) => (n < 0 ? '−' : '+') + num(Math.abs(n)), row = (k: string, n = 0) => (n ? stat(t('sum.' + k), sg(n)) : ''), head = (ic: string, k: string, a: number, b: number) => stat(`<span class="tag">${icon(ic, 26)}${t(k)} ${num(a)} → ${num(b)}</span>`, sg(b - a), 'total')
    return head('ui_petal', 'petals', st.petalFrom, S.town.petals) + row('orders', p.order) + row('close', p.day) + row('tasks', (p.quest ?? 0) + (p.event ?? 0)) + (p.market ? stat(t('market.petal'), '+' + p.market) : '') + row('letters', p.letter) + row('games', (p.drop ?? 0) + (p.blocks ?? 0)) + row('rare', p.rare) + row('codex', p.codex) + row('before', p.before) + row('repairs', -st.petalOut)
      + head('ui_dew', 'dew.title', st.dewFrom, S.dew) + row('close', d.orders) + row('friends', d.friend) + row('swipes', d.swipe) + row('tasks', d.task) + (d.market ? stat(t('market.heart'), '+' + d.market) : '') + row('visit', d.visit) + row('away', d.away) + row('fest', d.fest) + row('codex', d.codex) + row('before', d.before)
      + (['water', 'sprinkler', 'tip', 'basket', 'games', 'before'] as const).map((k) => row(k === 'before' ? k : 'dew.' + k, -(o[k] ?? 0))).join('')
  }
  /** Tomorrow in pictures: new seeds, recipes and kinds of orders, a friend about to reach the next step, a new season. */
  private preview() {
    const tm = this.core.tomorrow(), item = (ic: string, text: string) => `<span class="tag">${icon(ic, 34)}${text}</span>`
    const l = [...tm.crops.map((x) => item('item_' + x.id, t('tm.seed', { x: t('crop.' + x.id) }))), ...tm.recipes.map((x) => item(`prod_${x.id}_1`, productName(x.id))), ...tm.orders.map((k) => item({ mood: 'mood_love', big: 'ui_basket', wish: 'ui_star', gift: 'ui_merge' }[k], t('guide.' + k))), tm.rare && this.s.town.open ? item('item_' + CROPS.find((x) => x.season === (tm.season ?? this.town.seasonIndex))!.id, t('sum.rare')) : '', tm.fair ? item('ground_basket', t('tm.fair')) : '', tm.featured ? item('mood_' + tm.featured, t('tm.featured', { m: t('mood.' + tm.featured) })) : '', tm.season !== null ? item('item_' + CROPS.find((x) => x.season === tm.season)!.id, t('tm.season', { s: this.seasonName(tm.season) })) : '', tm.friend && tm.friend.left <= BAL.friendshipSteps[0] ? item(`cust_${tm.friend.id}_idle`, t('tm.friend', { who: t('cust.' + tm.friend.id), n: tm.friend.left })) : ''].filter(Boolean)
    return `<div class="row wrap tm">${l.length ? l.slice(0, 5).join('') : `<span>${t('closing.calm')}</span>`}</div>`
  }
  closing() {
    const c = this.core, s = this.s, st = s.stats, tips = s.town.open && c.settings.tips, T = this.town, near = T.next && T.canBuild(T.next)
    const guests = FRIENDS.map((x) => { const f = s.friendship[x.id] ?? 0, next = BAL.friendshipSteps.find((n) => n > f) ?? 30, n = st.guests[x.id] ?? 0; return `<div class="guest ${n ? '' : 'away'}">${icon(`cust_${x.id}_${n ? 'happy' : 'idle'}`, 46)}<div><span class="nm">${t('cust.' + x.id)}</span><div class="bar"><i style="width:${Math.min(100, (f / next) * 100)}%"></i></div></div><b>${n ? '+' + n : '–'}</b></div>` }).join('')
    const g = this.goal(), lack = (have: number, need: number) => (have < need ? 'lack' : '')
    return this.frame('close', `<div class="row sp"><div><h2>${t('closing.title')}</h2><p>${t('closing.sub', { n: s.day })} ${t('closing.count', { n: st.delivered })}</p></div><div class="row">${s.town.open ? button('go', 'town', icon('ui_map', 36) + t(this.town.canCelebrate ? 'closing.feast' : 'closing.town') + (near && tips ? '<i class="dot"></i>' : ''), this.town.canCelebrate ? 'glow' : 'b') : ''}${button('open', 'decor', icon('ui_decor', 36) + t('decor'), 'g')}</div></div>
    <div class="cols three books"><div class="box ledger hit">${this.ledger()}</div>
    <div class="box l"><div class="guests">${guests}</div>${stat(t('sum.hearts'), icon('ui_heart', 24) + '+' + FRIENDS.reduce((a, x) => a + (st.guests[x.id] ?? 0), 0), 'total')}</div>
    <div class="box v ledger hit">${this.gains()}</div></div>
    <div class="cols last"><div class="box s tipbox"><div class="row tight">${icon('ui_basket', 46)}<div><b>${t('tip.title')}</b><p>${t('tip.desc', { n: num(c.tipAmount * (st.tipDoubled ? 2 : 1)) })}</p>${Math.floor(st.orders * this.core.tipShare) > c.tipAmount ? `<p class="small dim">${t('tip.fresh', { n: Math.floor(st.orders * this.core.tipShare) - c.tipAmount })}</p>` : ''}</div></div><div class="row wrap tips">${st.tipTaken ? (st.tipDoubled ? '' : tag('ui_check', t('tip.got'), 30)) : button('tip', '', icon('ui_coin', 26) + t('tip.take'), 'sm')}${this.pays('tip', BAL.tipDew, st.tipDoubled, t('tip.double', { n: BAL.tipDew }))}</div></div>
    <div class="box y tomorrow"><b>${t('closing.tomorrow')}</b>${this.preview()}${near && tips ? `<p class="small now">${icon('ui_map', 26)}${t('tips.repairNow', { x: t('lot.' + T.next) })}</p>` : g ? `<p class="small row tight">${t('closing.goal')}${g.text}${g.coins ? tag('ui_coin', num(g.coins), 24, lack(s.coins, g.coins)) : ''}${g.petals ? tag('ui_petal', num(g.petals), 24, lack(s.town.petals, g.petals)) : ''}</p>` : ''}</div>${button('night', '', icon('ui_moon', 40) + t('next'), 'nightbtn')}</div>`, false, '#F6A98F')
  }
  night() { return `<button class="night" data-a="skip" aria-label="${t('skip')}">${icon('ui_moon', 110)}<span>${t('night')}</span><em>${t('skip')}</em></button>` }
  story() { const x = this.stories[0]; return this.frame('', `<div class="say">${icon(`cust_${x.customer}_happy`, 210)}<div><h2>${t('cust.' + x.customer)}</h2><p>${t(`story.${x.customer}.${x.step}`)}</p>${x.step === 1 ? `<div class="box y row"><span class="pile"><i>${icon('fx_sticker', 84)}</i><i>${icon(`cust_${x.customer}_happy`, 60)}</i></span><div><b>${t('rew.1')}</b><p class="small">${t('rew.1.how')}</p></div></div>` : ''}${x.step === 2 ? `<div class="box y row">${x.gift ? icon(x.gift, 80) : ''}<div>${x.gift ? `<b>${t('dec.' + x.gift)}</b>` : ''}<p class="small">${t('rew.2.how', { n: pct(BAL.palBonus) })}</p></div></div>` : ''}${x.step === 3 ? `<div class="box y row">${photo(x.customer)}${icon('crown', 66)}<div><b>${t('rew.3')}</b><p class="small">${t('rew.3.how')}</p></div></div>` : ''}</div></div><div class="row end">${button('close', '', t('ok'))}</div>`, false, '#CFC3E6') }
  intro() { return this.frame('sm', `<div class="say">${icon('cust_poppy_thanks', 170)}<div><h2>${t('cust.poppy')}</h2><p>${t('intro.text')}</p></div></div><div class="row end">${button('close', '', t('intro.ok'))}</div>`, true, '#CFC3E6') }
  basketPanel() { const b = this.basket; if (!b) return ''; return this.frame('sm back', `<div class="row">${icon('ui_basket', 100)}<div><h2>${t('basket.title')}</h2><p>${t('basket.desc')}</p><div class="row big2">${tag('ui_dew', '+' + b.dew, 38)}${b.coins ? tag('ui_coin', '+' + num(b.coins), 38) : ''}</div></div></div>${this.core.settings.tips ? this.recap() : ''}${b.coins ? `<div class="box s row sp"><b>${t('basket.triple')}</b>${this.pays('basket', BAL.basketTripleDew, false)}</div>` : ''}<div class="row mid">${button('basket', '', t('basket.take'))}</div>`, false) }
  /** Where the player left off, in one look: the day, the big plan, today's market and what comes next. */
  private recap() {
    const s = this.s, T = this.town, m = this.core.market, near = this.nearest()[0]
    return `<div class="box l recap"><p>${icon('ui_sun', 28)}${t('recap.day', { n: s.day, a: s.phase === 'CLOSING' ? this.core.total : s.ordersDone, b: this.core.total })} · ${this.seasonLine()}</p><p>${icon('m_post', 28)}${t('road.lots', { n: T.repaired, m: LOTS.length })} · ${t('road.feast')} ${Math.min(s.town.points, T.goal)}/${T.goal}</p><p>${icon(m ? marketIcon(m, T.seasonIndex) : 'ui_coin', 28)}${m ? t('market.today', { x: t('market.' + m) }) : t('recap.nomarket')}</p>${near ? `<p>${icon(near.ic, 28)}${near.text}</p>` : ''}<p><b>${t('closing.tomorrow')}</b></p>${this.preview()}</div>`
  }
  /** One card for each kind of money: what there is, every way it comes in and everything it buys, with today's real numbers. */
  moneyPanel() {
    const c = this.core, s = this.s, st = s.stats, T = this.town, k = this.money, f = BAL.friendshipSteps, B = BAL, rows = (l: (string | false)[][]) => l.filter((x) => x[0]).map(([a, b]) => stat(a as string, b as string)).join('')
    const next = T.next, cost = next && T.cost(next), day = Math.min(B.taskCoinsMax, B.taskCoins + B.taskCoinsPerDay * s.day), seeds = CROPS.filter((x) => x.season === undefined && x.unlockDay <= s.day).map((x) => c.seedPrice(x.id)), prices = c.recipes.map((x) => c.fullPrice(x)), span = (l: number[]) => { const a = Math.min(...l), b = Math.max(...l); return a === b ? num(a) : `${num(a)}–${num(b)}` }, deco = DECOR.filter((d) => d.price && !s.decor.owned.includes(d.id)).map((d) => d.price)
    const [title, have, ins, outs, today] = k === 'coin' ? [t('coins.title'), s.coins, [
      [t('in.orders'), span(prices)], [t('in.patience'), t('upto', { n: pct(B.patienceBonus[0]) })], [t('in.combo'), t('upto', { n: pct(B.comboMax - 1) })], [t('in.tip'), t('tip.share', { n: pct(c.tipShare) })], [s.day >= B.marketFromDay && t('in.market'), t('upto', { n: 50 })], [t('in.task'), '+' + day], [T.t.open && t('in.visit'), `+${B.visitCoins[0]}–${B.visitCoins.at(-1)}`], [!!T.t.lots.post && t('in.letter'), t('in.price')], [!!T.t.lots.bakery && t('in.bakery'), '×' + TOWN.extraBonus], [t('in.sell'), t('in.half')],
    ], [
      [t('out.seeds'), span(seeds)], [!!c.rareCrop && t('sum.rare'), num(B.rareSeed)], [!!cost && t('out.repair', { x: t('lot.' + next) }), num(cost ? cost.coins : 0)], [!next && LOTS.some((l) => T.t.lots[l] < 3) && t('out.upgrade'), TOWN.upgradeCoins.map(num).join(' / ')], [!!c.plotUpgrade && t('grow.plots', { n: c.plotUpgrade!.to }), num(c.plotUpgrade?.price ?? 0)], [!!c.shelfUpgrade && t('grow.shelf', { n: c.shelfUpgrade!.to }), num(c.shelfUpgrade?.price ?? 0)], [!!c.workUpgrade && t('grow.work', { n: c.workUpgrade!.to }), num(c.workUpgrade?.price ?? 0)], [!!c.helperUpgrade && t('helper.hire'), num(c.helperUpgrade?.price ?? 0)], [c.packOpen && t('pack.name'), num(B.packPrice)], [!!deco.length && t('out.decor'), deco.length ? span(deco) : ''],
    ], [0, Object.values(st.coins).filter((n) => n > 0).reduce((a, n) => a + n, 0), Object.values(st.coins).reduce((a, n) => a - Math.min(0, n), 0)]] as const : k === 'petal' ? [t('petals.title'), T.t.petals, [
      [t('in.orders'), '+' + TOWN.petalsPerOrder], [t('sum.close'), '+' + T.dayPetals], [t('in.task'), '+' + B.taskPetals], [t('in.letter'), `+${TOWN.letterDeep.petals} / +${TOWN.letterLight.petals}`], [s.day > 3 && t('market.petal'), t('in.each', { n: B.market.petal })], [!!c.rareCrop && t('sum.rare'), '+' + B.rarePetals], [(T.t.lots.kitchen > 0 || T.t.lots.greenhouse > 0) && t('sum.games'), t('in.round', { n: TOWN.petalsPerRound })], [!s.paid.includes('codex/50') && t('in.codex', { n: 50 }), '+' + B.codexRewards[1].petals],
    ], [
      [!!cost && t('out.repair', { x: t('lot.' + next) }), String(cost ? cost.petals : 0)], [!!T.gap.houses && t('out.houses', { n: T.gap.houses }), String(T.gap.petals)], [LOTS.some((l) => T.t.lots[l] < 3) && t('out.upgrade'), TOWN.upgradePetals.join(' / ')], [t('out.feast'), `${Math.min(T.t.points, T.goal)}/${T.goal}`],
    ], [0, st.petals, st.petalOut]] as const : [t('dew.title'), s.dew, [
      [t('dew.how.orders'), '+' + B.dewAllOrders], [t('dew.how.friend', { a: f[0], b: f[1], c: f[2] }), '+' + B.dewFriend], [t('dew.how.swipe', { a: B.comboForDew, n: B.dewPerDay }), '+1'], [t('in.task'), '+' + B.taskDew], [s.day >= B.marketFromDay && t('market.heart'), t('in.each', { n: B.market.heart })], [T.t.open && t('in.visit'), `+${B.visitDew[2]}–${B.visitDew.at(-1)}`], [t('dew.how.away', { n: B.basketHours }), '+' + B.basketDew], [t('dew.how.fest'), '+' + TOWN.festivalDew], [!s.paid.includes('codex/100') && t('in.codexAny'), '+5 / +20'],
    ], [
      [t('out.water'), String(B.ripenDew)], [t('sprinkler.title'), String(B.sprinklerDew)], [t('out.tip'), String(B.tipDew)], [t('out.basket'), String(B.basketTripleDew)], [(T.t.lots.kitchen > 0 || T.t.lots.greenhouse > 0) && t('out.games'), String(TOWN.powerDew)],
    ], [0, dewIn(st), dewOut(st)]] as const
    return this.frame('money', `<div class="row">${icon('ui_' + k, 58)}<div><h2>${title}</h2><p>${k === 'dew' && this.dewNeed ? t('dew.need', { n: this.dewNeed, m: have }) : t('money.have', { n: num(have) })} · ${t('money.today', { a: num(today[1]), b: num(today[2]) })}</p></div></div>
    <div class="cols"><div class="box s"><b>${t('money.in')}</b>${rows(ins as unknown as (string | false)[][])}</div><div class="box v"><b>${t('money.out')}</b>${rows(outs as unknown as (string | false)[][])}${k === 'petal' ? `<p class="small">${t('petals.note')}</p>` : ''}</div></div><div class="row mid">${button('close', '', t('close'))}</div>`, true, { coin: '#F3D9A0', petal: '#F6B8C1', dew: '#BFD3EA' }[k])
  }
  /** What starting over clears and what it keeps, item by item. */
  scope(k: 'reset' | 'day') { const li = (x: string, ok: boolean) => `<ul class="${ok ? 'keep' : 'gone'}">${t(x).split('|').map((y) => `<li>${y}</li>`).join('')}</ul>`; return `${t(`sure.${k}Desc`)}<span class="cols scope"><span class="box"><b>${t('sure.gone')}</b>${li(`sure.${k}.gone`, false)}</span><span class="box s"><b>${t('sure.keep')}</b>${li(`sure.${k}.keep`, true)}</span></span>` }
  sure(title: string, desc: string, act: string, yes: string, v = '') { return this.frame('sm sure', `<h2>${t(title)}</h2><div class="wide">${desc}</div><div class="row mid">${button('close', '', t('sure.no'), 'g')}${button(act, v, t(yes))}</div>`, true, '#F6A98F') }

  // ---- books and shopping ----
  private tabs(k: 'codex' | 'decor' | 'road', l: [string, string][]) { return `<div class="tabs" role="tablist">${l.map(([id, n]) => `<button role="tab" aria-selected="${this.tab[k] === id}" class="${this.tab[k] === id ? 'on' : ''}" data-a="tab" data-v="${k}.${id}">${n}</button>`).join('')}</div>` }
  codex() {
    const c = this.core, s = this.s, tab = this.tab.codex; let b = ''
    const when = (x: { unlockDay: number; season?: number }) => (x.season === undefined ? (x.unlockDay > s.day ? t('codex.day', { n: x.unlockDay }) : '') : x.season === this.town.seasonIndex && s.town.open ? '' : t('codex.season', { s: this.seasonName(x.season) }))
    const how = (x: { unlockDay: number; season?: number }, act: string) => when(x) || t(act)
    if (tab === 'moods') b = `<div class="grid three">${MOODS.map((m) => { const rs = giving(m).filter((r) => c.recipes.includes(r)), all = giving(m); return `<div class="tile">${icon('mood_' + m, 72)}<b>${t('mood.' + m)}</b><span class="small">${t('hint.' + m)}</span><span class="moods">${all.map((r) => icon(`prod_${r.id}_1`, 50, rs.includes(r) ? '' : 'dark')).join('')}</span><span class="small dim">${list(rs.map((r) => productName(r.id))) || t('codex.later')}</span></div>` }).join('')}</div><h3>${t('tab.crops')}</h3><div class="grid">${CROPS.map((x) => { const k = s.codex.crops.includes(x.id); return `<div class="tile">${icon(`crop_${x.id}_ripe`, 84, k ? '' : 'dark')}<b>${k ? t('crop.' + x.id) : how(x, 'codex.pick')}</b>${k ? `<span class="small">${t('lang.' + x.id)}</span>` : ''}<span class="tag small">${icon('ui_coin', 24)}${x.seed} · ${t('sec', { n: x.growSec })}</span></div>` }).join('')}</div>`
    if (tab === 'gifts') b = `<div class="grid">${RECIPES.flatMap((r) => ([1, 2] as const).map((q) => { const k = s.codex.products.includes(`${r.id}:${q}`); return `<div class="tile">${icon(`prod_${r.id}_${q}`, 84, k ? '' : 'dark')}<b>${k ? productName(r.id, q) : q === 2 ? t('codex.box') : how(r, 'codex.make')}</b>${!k && q === 2 ? `<span class="small dim">${s.day < BAL.giftFromDay ? t('codex.day', { n: BAL.giftFromDay }) : when(r) || t('codex.join')}</span>` : ''}<span class="moods">${k ? r.moods.map((m) => icon('mood_' + m, 34)).join('') : ''}</span></div>` })).join('')}</div>`
    if (tab === 'rules') b = this.howTo()
    if (tab === 'friends') b = CUSTOMERS.map((x) => {
      const f = s.friendship[x.id] ?? 0, st = c.friendshipStep(x.id), l = s.town.letters[x.id]
      return `<div class="box friend">${icon(`cust_${x.id}_idle`, 112)}<div><div class="row sp"><b class="name">${t('cust.' + x.id)}</b><span class="row tight">${!x.away && f < 30 ? `<span class="small dim">${t('rew.left', { n: BAL.friendshipSteps.find((n) => n > f)! - f })}</span>` : ''}${tag('ui_heart', String(f), 28)}</span></div><p>${t('bio.' + x.id)}</p>${l ? `<p>“${t(`reply.${x.id}.${l.gift}`)}”</p>` : ''}${x.away ? this.returning(x.id) : this.rewards(x.id, st) + [1, 2, 3].map((k) => `<p>${k <= st ? `“${t(`story.${x.id}.${k}`)}”` : ''}</p>`).join('')}</div></div>` }).join('')
    if (tab === 'orders') b = `<p>${t('codex.orders')}</p>${GUIDES.map((k) => `<div class="box guiderow">${this.sample(k)}${this.lesson(k)}</div>`).join('')}`
    if (tab === 'stickers') {
      // Earned ones carry their date; the others say what to do.
      const cell = (art: string, name: string, key: string, have: number, how: string) => `<div class="tile stick ${have ? 'on' : ''}">${art}<b>${name}${have > 1 ? ' ×' + have : ''}</b><span class="small dim">${have ? (s.dates[key] ? t('stick.date', { d: s.dates[key].replaceAll('-', '/') }) : t('stick.before')) : how}</span></div>`
      const pile = (ic: string, have: number) => `<span class="pile"><i>${icon('fx_sticker', 88, have ? '' : 'pale')}</i><i>${icon(ic, 50, have ? '' : 'dark')}</i></span>`
      b = `<div class="box y row sp"><div class="row tight">${icon('ui_star', 40)}<div><b>${t('stick.wish', { n: MOODS.filter((m) => s.stickers[m]).length, m: MOODS.length })}</b><p class="small">${t('stick.daily')}</p></div></div><span>${c.wishDone ? tag('ui_check', t('stick.today'), 28) : s.day < BAL.starFromDay ? t('codex.day', { n: BAL.starFromDay }) : t('stick.open')}</span></div><h3>${t('stick.moods')}</h3><div class="grid three">${MOODS.map((m) => { const n = s.stickers[m] ?? 0; return cell(pile('mood_' + m, n), t('mood.' + m), 'mood/' + m, n, t('stick.mood', { m: t('mood.' + m) })) }).join('')}</div>
      <h3>${t('stick.friends')}</h3><div class="grid five">${FRIENDS.map((x) => { const n = c.friendshipStep(x.id) ? 1 : 0; return cell(pile(`cust_${x.id}_happy`, n), t('cust.' + x.id), 'friend/' + x.id, n, t('stick.friend', { n: BAL.friendshipSteps[0] })) }).join('')}</div>
      <h3>${t('codex.stamps')}</h3><div class="grid">${SEASONS.map((_, i) => { const k = s.town.feasts[i]; return cell(icon(['item_cherry', 'item_watermelon', 'item_apple', 'item_winterberry'][i], 74, k ? '' : 'dark'), this.seasonName(i), 'stamp/' + i, k, t('stick.stamp', { s: this.seasonName(i) })) }).join('')}</div>`
    }
    return this.frame('wide shelfed', `<div class="row sp head"><h2>${t('codex')}</h2></div>${this.shelfOfGifts()}${this.tabs('codex', ['moods', 'gifts', 'orders', 'friends', 'stickers', 'rules'].map((k) => [k, t('tab.' + k)]))}<div class="scroll hit">${b}</div>`)
  }
  /** Friends who are away say exactly what brings them back. */
  private returning(id: string) {
    const T = this.s.town, back = id === 'bruno' ? T.lots.bakery > 0 : this.s.helper.level > 0
    return `<p class="${back ? '' : 'dim'}">${back ? icon('ui_check', 24) : icon('ui_map', 24)} ${t(`return.${id}${back ? '.here' : ''}`, { n: num(BAL.helperUpgrades[0].price) })}</p>`
  }
  /** Every rule the numbers in the shop follow, on one page. Answers to heart orders appear once that feeling has been met. */
  private howTo() {
    const c = this.core, B = BAL, box = (ic: string, h: string, text: string) => `<div class="box how">${icon(ic, 52)}<div><b>${t(h)}</b><p>${text}</p></div></div>`, mill = this.town.perk('mill')
    return box('ui_heart', 'how.patience', t('how.patience.text', { a: pct(B.patienceBonus[0]), b: pct(B.patienceBonus[1]) })) + box('ui_star', 'how.combo', t('how.combo.text', { n: pct(B.comboStep), m: pct(B.comboMax - 1), s: c.comboSec }))
      + box('ui_basket', 'how.fresh', t('how.fresh.text', { a: B.freshSec.bench + c.decorFx('fresh'), b: B.freshSec.pot + c.decorFx('fresh'), p: pct(c.tipShare) })) + box('station_bench', 'how.craft', t('how.craft.text') + (mill ? ' ' + t('how.craft.mill', { n: pct(mill) }) : ''))
      + box('ui_sun', 'how.season', `${t('season.days', { n: B.seasonDays })} ${t('season.rule', { s: this.seasonName() })} ${t('season.feast')}`) + box('ui_check', 'how.reset', `${t('board.reset')} ${t('stick.daily')} ${t('visit.reset')}`)
      + `<h3>${t('how.moods')}</h3><p class="small">${t('how.moods.text', { n: B.moodHearts })}</p><div class="grid three">${MOODS.map((m) => { const met = c.save.seen.includes('mood/' + m) || !!this.s.stickers[m], all = giving(m), open = all.filter((r) => c.recipes.includes(r)); return `<div class="tile answers ${met ? 'on' : ''}">${icon('mood_' + m, 56)}<b>${t('mood.' + m)}</b><span class="small">${t('hint.' + m)}</span>${met ? `<span class="moods">${all.map((r) => icon(`prod_${r.id}_1`, 42, open.includes(r) ? '' : 'dark')).join('')}</span><span class="small">${list(open.map((r) => productName(r.id))) || t('codex.later')}</span>` : `<span class="small dim">${t('how.unmet')}</span>`}</div>` }).join('')}</div>`
  }
  decor() {
    const c = this.core, s = this.s, tab = this.tab.decor; let b = ''
    if (tab === 'grow') {
      const item = (ic: string, v: 'plots' | 'shelf' | 'work', u: { to: number; price: number } | null) => `<div class="box row sp"><div class="row">${icon(ic, 80)}<div><b>${t('grow.' + v, { n: u?.to ?? (v === 'plots' ? s.plotCount : v === 'shelf' ? s.shelfOpen : s.work) })}</b><p class="small">${t(`grow.${v}.sub`)}</p></div></div>${u ? button('grow', v, tag('ui_coin', num(u.price)), s.coins < u.price ? 'short' : '') : tag('ui_check', t('grow.max'), 34)}</div>`
      b = item('crop_peony_ripe', 'plots', c.plotUpgrade) + item('prod_strawberry_jam_1', 'shelf', c.shelfUpgrade) + item('station_bench', 'work', c.workUpgrade) + this.pack() + this.helper()
    } else {
      const items = DECOR.filter((d) => d.slot === tab), look = items.find((d) => d.id === this.look)
      b = `<div class="grid ${['awning', 'lights', 'cloth'].includes(tab) ? 'three' : ''}">${items.map((d) => {
        const own = s.decor.owned.includes(d.id), on = s.decor.equipped[d.slot as DecorSlot] === d.id, n = d.theme ? Object.values(s.decor.equipped).filter((x) => x && decorItem(x).theme === d.theme).length : 0
        const from = d.gift ? t('decor.gift', { who: t('cust.' + d.gift) }) : d.season !== undefined ? t('decor.season', { s: this.seasonName(d.season) }) : ''
        return `<button class="tile ${on ? 'on' : ''} ${look === d ? 'look' : ''}" data-a="look" data-v="${d.id}"><span class="pv">${icon(d.id, tab === 'ground' ? 92 : tab === 'sign' || tab === 'mat' ? 150 : 290, !own && from ? 'dark' : '')}</span><b>${t('dec.' + d.id)}</b><span class="small ${d.fx ? 'fx' : 'dim'}">${this.fx(d.id)}</span>${d.theme ? `<span class="small dim">${t('decor.set', { t: t('theme.' + d.theme), n })}</span>` : ''}${on ? tag('ui_check', t('decor.used'), 26) : own ? `<span class="small">${t('decor.own')}</span>` : from ? `<span class="small dim">${from}</span>` : tag('ui_coin', num(d.price), 26, s.coins < d.price ? 'lack' : '')}</button>` }).join('')}</div>`
      if (look) { const own = s.decor.owned.includes(look.id), on = s.decor.equipped[look.slot] === look.id, buy = !own && look.gift === undefined && look.season === undefined, off = on && (tab === 'ground' || tab === 'mat')
        b = `<div class="box y row sp preview">${icon(look.id, 200)}<div><b>${t('dec.' + look.id)}</b><p class="small">${this.fx(look.id)}</p></div>${own ? (on && !off ? tag('ui_check', t('decor.used'), 30) : button('decor', look.id, t(off ? 'decor.off' : 'decor.use'), 'g sm')) : buy ? button('decor', look.id, t('decor.buy') + tag('ui_coin', num(look.price), 26), 'sm ' + (s.coins < look.price ? 'short' : '')) : `<span class="dim">${t('decor.locked')}</span>`}</div>` + b }
    }
    return this.frame('wide', `<div class="row sp head"><h2>${t('decor')}</h2>${tag('ui_coin', num(s.coins), 34)}</div>${this.tabs('decor', ['grow', 'awning', 'cloth', 'lights', 'sign', 'mat', 'ground'].map((k) => [k, t('decor.' + k)]))}<div class="scroll hit">${b}</div>`, true, '#B5C9B2')
  }
  /** The seed parcel: something to save for once the first houses stand. */
  private pack() {
    const c = this.core, left = c.packDaysLeft, x = CROPS.find((k) => k.season === this.town.seasonIndex)!, open = this.s.town.open && this.s.day >= BAL.rareFromDay
    return `<div class="box row sp"><div class="row">${icon('item_' + x.id, 74)}<div><b>${t('pack.name')}</b><p class="small">${t('pack.sub', { n: BAL.packPerDay, d: BAL.packDays, y: BAL.rareYield, m: BAL.rarePetals })}</p></div></div>${left ? tag('ui_check', t('pack.left', { n: left }), 30) : open ? button('pack', '', tag('ui_coin', num(BAL.packPrice)), this.s.coins < BAL.packPrice ? 'short' : '') : `<span class="tag">${icon('ui_lock', 28)}${t('codex.day', { n: BAL.rareFromDay })}</span>`}</div>`
  }
  /** The hamster lives with the other improvements. Once hired it can be told what to do, or to rest. */
  private helper() {
    const c = this.core, h = this.s.helper, u = c.helperUpgrade, modes = ['helper.rest', 'helper.pick', 'helper.plant'].slice(0, h.level + 1)
    return `<div class="box row sp helper"><div class="row">${icon('cust_hamster_idle', 80)}<div><b>${t(h.level ? 'helper.name' : 'helper.hire')}</b><p class="small">${t(u ? 'helper.sub.' + u.to : 'helper.sub.max', { n: BAL.helperKeep })}</p></div></div>
    <span class="row tight">${h.level ? modes.map((k, i) => `<button class="btn ${h.mode === i ? '' : 'g '}sm" data-a="helper" data-v="${i}" aria-pressed="${h.mode === i}">${t(k)}</button>`).join('') : ''}${u ? button('grow', 'helper', tag('ui_coin', num(u.price)), this.s.coins < u.price ? 'short' : '') : ''}</span></div>`
  }
  settings(day: boolean) {
    const s = this.core.settings
    const range = (k: 'music' | 'sfx', ic: string) => `<label class="set">${icon(ic, 40)}<span>${t('set.' + k)}</span><input type="range" name="${k}" min="0" max="100" value="${Math.round(s[k] * 100)}"></label>`
    const sw = (k: 'reducedMotion' | 'highContrast' | 'tips', n: string) => `<div class="row sp line"><span>${t(n)}</span><button class="sw ${s[k] ? 'on' : ''}" role="switch" aria-checked="${s[k]}" aria-label="${t(n)}" data-a="toggle" data-v="${k}"></button></div>`
    return this.frame('sm sets', `<h2>${t('settings')}</h2>${this.host.muted ? `<p>${t('set.muted')}</p>` : ''}${range('music', 'ui_music')}${range('sfx', 'ui_sound')}<div class="cols three sws">${sw('tips', 'set.tips')}${sw('reducedMotion', 'set.motion')}${sw('highContrast', 'set.contrast')}</div>
    <div class="row sp line"><span>${t('set.lang')}</span><span class="row tight">${button('lang', 'en', 'English', locale() === 'en' ? 'sm' : 'g sm')}${button('lang', 'zh', '繁體中文', locale() === 'zh' ? 'sm' : 'g sm')}</span></div>
    <p class="small box s">${t(this.host.name === 'crazygames' ? 'set.save.cloud' : 'set.save.local')}</p>
    <div class="row mid wrap tight">${button('howto', '', t('tab.rules'), 'g sm')}${button('teach', '', t('set.teach'), 'g sm')}${day ? button('ask', 'sureDay', t('set.day'), 'g sm') : ''}${button('ask', 'sureReset', t('set.reset'), 'b sm')}</div>`)
  }

  // ---- town ----
  effect(l: LotId, level: number) { const p = lotData(l).perks[level - 1]; return p ? t('perk.' + l, { n: l === 'post' ? p : pct(p) }) : t('perk.none.' + l) }
  /** All three levels at once, with price and effect, whatever is already built. */
  private chain(l: LotId, n: number) {
    const d = lotData(l), cost = [{ coins: d.coins, petals: d.petals }, ...TOWN.upgradeCoins.map((coins, i) => ({ coins, petals: TOWN.upgradePetals[i] }))]
    return `<div class="chain3">${cost.map((c, i) => `<div class="${i < n ? 'on' : i === n ? 'nextup' : ''}"><b>${t('lv', { n: i + 1 })}</b><span>${i === 0 ? t('perk.none.' + l) + (d.perks[i] ? t('dot') + this.effect(l, i + 1) : '') : this.effect(l, i + 1)}</span><span class="row tight">${i < n ? tag('ui_check', t(i === n - 1 ? 'lot.now' : 'rew.have'), 24) : tag('ui_coin', num(c.coins), 24, this.s.coins < c.coins ? 'lack' : '') + tag('ui_petal', num(c.petals), 24, this.s.town.petals < c.petals ? 'lack' : '')}</span></div>`).join('')}</div>`
  }
  lotPanel() {
    const l = this.lot, n = this.s.town.lots[l], c = this.town.cost(l), lock = this.town.lockedBy(l), s = this.s, T = s.town
    const price = (ic: string, have: number, need: number) => (need ? `<span class="tag ${have < need ? 'lack' : ''}">${icon(ic, 32)}${num(need)}${have < need ? `<small>${t('lot.short', { n: num(need - have) })}</small>` : ''}</span>` : '')
    let use = ''
    if (n) {
      if (l === 'post') { const got = Object.entries(T.letters); use = `<div class="box l"><b>${t('post.box')}</b><p>“${t('intro.text')}”</p>${got.map(([id, x]) => `<p>${t('post.sent', { who: t('cust.' + (id.startsWith('season') ? 'other' : id)), x: productName(x.gift) })}</p>`).join('')}</div>` + (this.town.letter ? `<div class="row mid">${button('go', 'desk', icon('ui_book', 30) + t('post.read'))}</div>` : `<p class="small">${t('post.wait')}</p>`) }
      if (l === 'fountain') use = `<div class="box y"><b>${t('fest.ready', { s: this.seasonName() })}</b><div class="row"><div class="bar long"><i style="width:${Math.min(100, (T.points / this.town.goal) * 100)}%"></i></div><span>${Math.min(T.points, this.town.goal)}/${this.town.goal}</span></div><p class="small">${t(this.town.canCelebrate ? 'fest.now' : this.town.festivalReady ? 'fest.tonight' : 'fest.how')}</p></div>${this.town.canCelebrate ? `<div class="row mid">${button('open', 'festival', t('town.festival', { s: this.seasonName() }), 'glow')}</div>` : ''}`
      if (l === 'bakery' && T.extra) { const x = T.extra; use = `<div class="box y row">${icon(`prod_${x.recipe}_1`, 76)}<div><b>${t('bakery.order')}</b><p>${productName(x.recipe)}</p></div>${icon('cust_bruno_idle', 70)}${x.done ? tag('ui_check', t('pay.done'), 32) : button('extra', '', t('bakery.give'), 'sm ' + (this.town.canMakeNow(x.recipe) ? '' : 'short'))}</div>` }
    }
    return this.frame('lot', `<div class="row">${l === 'mill' ? `<span class="pile mill"><i>${icon('b_mill' + (n ? '' : '_ruin'), 170)}</i><i>${icon('blades', 104)}</i></span>` : icon(`b_${l}${n ? '' : '_ruin'}`, 170)}<div><h2>${t('lot.' + l)}</h2><p>${t(n ? 'lot.level' : 'lot.none.' + l, { n })}</p></div></div>
    ${use}
    ${this.chain(l, n)}
    ${lock ? `<div class="box row">${icon('ui_lock', 40)}<p>${t('lot.needs', { x: t('lot.' + lock) })}</p></div>` : c ? `<div class="row sp pricerow"><span class="row">${price('ui_coin', s.coins, c.coins)}${price('ui_petal', T.petals, c.petals)}${c.coins + c.petals ? '' : `<b>${t('lot.free')}</b>`}</span>${button('build', l, t(n ? 'lot.up' : 'lot.fix'), this.town.canBuild(l) ? '' : 'short')}</div>${T.petals < c.petals ? `<p class="small">${t('lot.petals')}</p>` : ''}` : `<p class="small">${t('lot.done')}</p>`}`, true, '#B5C9B2')
  }
  board() {
    const T = this.s.town, l = this.town.letter, row = (ic: string, kind: string, text: string, right: string, extra = '') => `<div class="box quest">${icon(ic, 72)}<div><span class="small dim">${kind}</span><b>${text}</b>${extra}</div>${right}</div>`
    const next = this.town.next ?? LOTS.filter((x) => this.town.cost(x)).sort((a, b) => T.lots[a] - T.lots[b])[0], v = this.core.save.visit, coming = Math.min(BAL.visitCoins.length, v.step + 1) - 1
    const tasks = T.tasks.length ? `<div class="grid three tasks" role="group" aria-label="${t('board.daily')}">${T.tasks.map((q) => `<div class="tile ${q.done ? 'on' : ''}">${icon(taskIcon[q.kind], 54)}<b>${taskText(q)}</b><div class="row tight"><div class="bar"><i style="width:${(q.have / q.goal) * 100}%"></i></div><span class="small">${q.have}/${q.goal}</span></div>${q.done ? tag('ui_check', t('pay.done'), 28) : tag({ coins: 'ui_coin', petals: 'ui_petal', dew: 'ui_dew' }[q.pay], '+' + q.n, 28)}</div>`).join('')}</div>` : ''
    const visit = `<div class="box y visit"><div><b>${t('visit.title')}</b><p class="small">${t('visit.how')} ${t('visit.reset')}</p></div><div class="steps">${BAL.visitCoins.map((_, i) => `<i class="${i < v.step ? 'on' : ''}">${i + 1}</i>`).join('')}</div><span class="small nextv">${t('visit.next')}${tag('ui_coin', '+' + BAL.visitCoins[coming], 24)}${BAL.visitDew[coming] ? tag('ui_dew', '+' + BAL.visitDew[coming], 24) : ''}</span></div>`
    const wish = this.s.day >= BAL.starFromDay ? `<div class="box l row sp wishrow"><div class="row tight">${icon('ui_star', 40)}<div><b>${t('stick.wish', { n: MOODS.filter((m) => this.s.stickers[m]).length, m: MOODS.length })}</b><p class="small">${t('stick.daily')}</p></div></div>${this.core.wishDone ? tag('ui_check', t('stick.today'), 28) : `<span>${t('stick.open')}</span>`}</div>` : ''
    // Before the road opens there is only the shop's own list.
    const road = T.open ? `    ${l ? row(`cust_${l.who}_idle`, t('board.story'), t('cust.' + l.who), button('go', 'desk', t('post.read'), 'sm'), `<p class="small">${t('letter.' + l.id.replace(/\d+/, SEASONS[this.town.seasonIndex]))}</p>`) : row('ui_book', t('board.story'), t(T.lots.post ? 'post.wait' : 'board.nopost'), '')}
    ${next ? row(`b_${next}${T.lots[next] ? '' : '_ruin'}`, t('board.build'), t('lot.' + next), button('lot', next, t('board.look'), 'g sm')) : ''}` : ''
    return this.frame('board', `<div class="row sp"><h2>${t('board.title')}</h2><span class="small dim">${t('board.reset')}</span></div>${tasks}${T.open ? visit : ''}${wish}${road}`, true, '#CFC3E6')
  }
  festival() {
    const s = this.seasonName(), offers = this.town.offers(), pick = offers.find((o) => o.recipe === this.offer) ?? offers.find((o) => o.ready) ?? offers[0]; this.offer = pick.recipe
    return this.frame('', `<h2>${t('fest.title', { s })}</h2><p>${t('fest.bring')}</p><div class="row mid gifts">${offers.map((o) => `<button class="gift ${o === pick ? 'on' : ''} ${o.ready ? '' : 'dim'}" data-a="offer" data-v="${o.recipe}">${icon(`prod_${o.recipe}_1`, 96)}<b>${productName(o.recipe)} ×${o.count}</b><span class="small">${t(o.ready ? 'fest.have' : 'fest.lack')}</span></button>`).join('')}</div><p class="small">${t('fest.keep')}</p><div class="row mid">${button('close', '', t('fest.stay'), 'g')}${button('celebrate', pick.recipe, t('fest.go'), pick.ready ? '' : 'short')}</div>`, false, '#F6B8C1')
  }
  feastPanel() {
    const f = this.feast!, d = f.decor
    return this.frame('', `<div class="crowd">${FRIENDS.map((x) => icon(`cust_${x.id}_happy`, 96)).join('')}</div><h2>${t('fest.done', { s: this.seasonName(f.season) })}</h2><p>${t('fest.sub')}</p>
    <div class="box y row">${d ? `${icon(d, 150)}<div><b>${t('dec.' + d)}</b><p class="small">${t('fest.decor')}</p></div>` : ''}${tag('ui_dew', '+' + TOWN.festivalDew * (d ? 1 : 2), 34)}</div><p>${t('fest.after', { s: this.seasonName(f.season), n: this.town.seasonLeft })}</p>
    <div class="row mid">${button('season', '', t('guide.ok'))}</div>`, false, '#F6B8C1')
  }
  over(game: 'drop' | 'blocks') {
    const T = this.s.town, r = T.runs[game]!, d = T.runs.drop
    return this.frame('sm over', `${this.newBest ? `<span class="ribbon">${t('game.newBest')}</span>` : ''}<h2>${t(game + '.over')}</h2><div class="big">${num(r.score)}</div>
    <div class="cols"><div class="box">${stat(t('game.best'), num(T.best[game]))}${game === 'drop' ? stat(t('drop.top'), icon('fruit_' + d!.bestTier, 40)) : stat(t('blocks.lines'), String(T.runs.blocks!.lines))}</div><div class="box l">${stat(t('game.earned'), icon('ui_petal', 30) + '+' + r.petals)}${stat(t('petals'), num(T.petals))}</div></div>
    <div class="row mid">${button('go', 'town', t('game.leave'), 'g')}${button('round', game, t('game.again'))}</div>`, false, '#FCE8A6')
  }
  rules(game: 'drop' | 'blocks') { return this.frame('sm', `<h2>${t(game + '.title')}</h2><p class="wide">${t(game + '.how')}</p><p class="small">${t('game.petals', { n: game === 'drop' ? TOWN.dropPetalEvery : TOWN.blocksPetalEvery, m: TOWN.petalsPerRound })}</p><div class="row mid">${button('close', '', t('game.start'))}</div>`, true, '#FCE8A6') }
  merge(from: number) { const p = this.s.shelf[from]; if (!p) return ''; return this.frame('sm', `<div class="row mid">${icon(`prod_${p.recipe}_1`, 90)}<b>+</b>${icon(`prod_${p.recipe}_1`, 90)}<b>=</b>${icon(`prod_${p.recipe}_2`, 110)}</div><p class="wide">${t('merge.text', { x: productName(p.recipe, 2), n: Math.floor(recipe(p.recipe).price * BAL.giftMultiplier) })}</p><div class="row mid">${button('close', '', t('back'), 'g')}${button('merge', '', t('merge.yes'))}</div>`) }
}
