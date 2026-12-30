import './style.css'
import { TOWN_POS, icon } from '../assets'
import type { Sound } from '../audio'
import { BAL, CROPS, RECIPES, crop, decorItem, recipe, sellPrice } from '../core/data'
import type { Game } from '../core/game'
import { LOTS, SEASONS, TOWN, type LotId, type TownEvent } from '../core/town'
import type { MarketId } from '../core/market'
import type { GameEvent, Order, StationId } from '../core/types'
import { productName, setLocale, t } from '../i18n'
import { track, type Platform } from '../platform'
import { custX, jobPos, plotX, plotY, slotX, slotY, stationX } from '../scenes/layout'
import type { Screen } from '../scenes/base'
import type { ShopScene } from '../scenes/ShopScene'
import type { SaveState } from '../store'
import { esc, giving, list, needs, num } from './html'
import { Panels, TALE, marketIcon, taskIcon, taskText, type Guide } from './panels'
import { Places, topButton } from './places'

type Overlay = 'codex' | 'decor' | 'settings' | 'closing' | 'morning' | 'story' | 'intro' | 'basket' | 'night' | 'money' | 'sureReset' | 'sureDay' | 'lot' | 'board' | 'festival' | 'feast' | 'over' | 'sureRun' | 'rules' | 'merge' | 'guide' | 'opening' | 'road' | 'seasoncard' | 'ending'
/** What main.ts does for the interface: scenes, storage and leaving. */
export interface Host {
  load(s: Screen): Promise<unknown>; show(s: Screen): void; restart(g: 'drop' | 'blocks'): void; shaken(): void; blocksChanged(): void
  loadSeason(n: number): Promise<unknown>; seasonChanged(): void; party(season: number): void; gift(id: string): void; built(l: LotId): void
  save(): void; wipe(): void; motion(calm: boolean): void
}
/** Menus and reading breaks stop SDK gameplay; merge, lot, board and festival are active decisions. */
const STOPS: Overlay[] = ['codex', 'decor', 'settings', 'closing', 'morning', 'night', 'basket', 'over', 'sureReset', 'sureDay', 'sureRun', 'money', 'feast', 'guide', 'opening', 'road', 'seasoncard', 'ending', 'story', 'intro', 'rules']
const STAY: Overlay[] = ['closing', 'morning', 'night', 'over', 'feast', 'basket']

const kindOf = (o: Order): Guide => (o.wish ? 'wish' : o.pal ? 'pal' : o.kind)
/** HUD and panels in HTML, laid over the canvas in the same 1280x720 space. */
export class UI {
  screen: Screen = 'shop'; watering = false; party = false
  /** The page has just opened and the clock has not started yet. */
  waiting = true
  private gameplayBlocked = false
  setGameplayBlocked(blocked: boolean) { this.gameplayBlocked = blocked; this.play() }
  scene!: ShopScene; host!: Host
  readonly panels: Panels; private places: Places
  private seedId = 'daisy'; private drawer: 'seed' | 'recipe' = 'seed'
  private stack: Overlay[] = []; private card: { kind: 'guest' | 'shelf' | 'station' | 'again'; i: number; st?: StationId; hint?: boolean; missed?: boolean } | null = null
  private lock: { plot: number } | 'shelf' | null = null; private lockT = 0; private pair: [number, number] | null = null
  private moving = false; private busy = false; private sleepy = false; private dayEndsAt = 0; private heldDay = 0; private nightDone: (() => void) | null = null; private playingNow = false
  private saveState: SaveState = 'saved'
  private hud: HTMLElement; private layer: HTMLElement; private pop: HTMLElement; private hand: HTMLElement; private coach: HTMLElement; private toasts: HTMLElement; private place: HTMLElement; private noteEl: HTMLElement; private fade: HTMLElement
  private keys: Record<string, string> = {}; private shown: Record<string, number> = {}
  private touchedAt = performance.now(); private coachAt = 0; private held: { el: HTMLElement; x: number; y: number } | null = null; private late = false
  constructor(private el: HTMLElement, private core: Game, private sound: Sound, private platform: Platform) {
    el.dataset.screen = 'shop'; this.places = new Places(core); this.panels = new Panels(core, platform)
    el.innerHTML = '<div id="hud"></div><div id="place"></div><div id="note"></div><div id="pop"></div><div class="hand" hidden></div><div class="coach" hidden role="status"></div><div id="layer"></div><div id="toasts" aria-live="polite"></div><div class="fade" hidden></div>'
    ;[this.hud, this.place, this.noteEl, this.pop, this.hand, this.coach, this.layer, this.toasts, this.fade] = [...el.children] as HTMLElement[]
    const turn = document.createElement('div'); turn.className = 'turn'; document.getElementById('root')!.append(turn)
    const hit = (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('[data-a]'); return b && !(b as HTMLButtonElement).disabled ? b : null }
    // A button acts on release, and only if the finger is still on it and has not been scrolling.
    el.addEventListener('pointerdown', (e) => { this.touchedAt = performance.now(); const b = hit(e); this.held = b && e.button === 0 ? { el: b, x: e.clientX, y: e.clientY } : null; clearTimeout(this.pressT); if (this.held && b!.dataset.a === 'pickguest') this.pressT = window.setTimeout(() => { if (this.held?.el === b) { this.held = null; this.details(Number(b!.dataset.v)) } }, 450) })
    el.addEventListener('pointermove', (e) => { if (this.held && Math.hypot(e.clientX - this.held.x, e.clientY - this.held.y) > 8) this.held = null })
    const free = () => { this.held = null; if (this.late) { this.late = false; this.renderHud() } }
    el.addEventListener('click', (e) => { const b = hit(e), h = this.held, key = e.detail === 0; if (b && (key || h?.el === b)) { this.sound.unlock(); this.act(b.dataset.a!, b.dataset.v ?? '', b) } free() })
    addEventListener('pointerup', () => setTimeout(() => { if (this.held || this.late) free() }, 0)); addEventListener('pointercancel', free)
    el.addEventListener('input', (e) => { const i = e.target as HTMLInputElement, s = this.core.settings; if (i.name === 'music' || i.name === 'sfx') { s[i.name] = Number(i.value) / 100; this.sound.unlock(); this.sound.setVolumes(s.music, s.sfx); if (i.name === 'sfx') this.sound.tap() } })
    addEventListener('keydown', (e) => this.onKey(e))
    core.on((e) => this.onEvent(e)); core.town.on((e) => this.onTown(e))
    if (core.s.day === 1 && core.s.tutorial < 4) this.drawer = core.canCraft(recipe('spring_posy')) ? 'recipe' : 'seed'
    this.refreshText()
  }
  private onKey(e: KeyboardEvent) {
    this.touchedAt = performance.now()
    if (e.key === 'Escape') { if (this.card || this.lock) this.closePop(); else if (this.stack.length) { if (!STAY.includes(this.stack.at(-1)!)) this.act('close', '', this.el) } else if (this.watering) this.setWater(false); else if (this.screen !== 'shop' && !this.party) void this.go(this.screen === 'town' ? 'shop' : 'town') }
    // Keep Tab inside the open panel.
    if (e.key === 'Tab' && this.stack.length) { const all = [...this.layer.querySelectorAll<HTMLElement>('button,input')]; if (!all.length) return; const i = all.indexOf(document.activeElement as HTMLElement); if (i < 0 || (e.shiftKey ? i === 0 : i === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus() } }
  }
  refreshText() { document.querySelector('.turn')!.innerHTML = icon('ui_rotate', 120) + `<span>${t('rotate')}</span>`; document.title = t('title'); this.keys = {}; this.renderAll() }
  renderAll() { this.renderHud(); this.placeHud(); this.renderPop(); this.renderLayer() }

  // ---- what the scenes ask ----
  get letterWho() { return this.places.reply?.letter.who ?? this.core.town.letter?.who ?? '' }
  seed() { return this.seedId }
  paused() { return this.stack.length > 0 || this.screen !== 'shop' }
  blocked() { return this.stack.length > 0 || this.moving || this.party }
  /** Guests only lose patience while the player can really serve them. */
  get guestsWait() { return this.screen === 'shop' }
  /** Growing, making and patience all stand still while something is there to be read: any panel, a letter, a guest's card, the replant list. */
  get reading() { return this.stack.length > 0 || this.screen === 'desk' || this.card?.kind === 'guest' || this.card?.kind === 'again' }
  tapped() { this.touchedAt = performance.now(); this.sound.unlock(); if (this.card || this.lock) this.closePop() }
  swipeEnded() { if (this.core.s.day === 1 && this.core.s.ordersDone < 3 && this.wanted().some((r) => this.core.canCraft(recipe(r)))) this.setDrawer('recipe') }
  private toastT = 0; private pressT = 0
  toast(msg: string, ic = '', ms = 2600) { this.toasts.innerHTML = `<div class="toast" style="animation-duration:${ms}ms">${ic ? icon(ic, 34) : ''}${esc(msg)}</div>`; clearTimeout(this.toastT); this.toastT = window.setTimeout(() => (this.toasts.innerHTML = ''), ms) }
  combo(n: number, x: number, y: number) { const d = document.createElement('div'); d.className = 'combo'; d.textContent = '×' + n; d.style.left = x + 'px'; d.style.top = y + 'px'; this.el.insertBefore(d, this.pop); setTimeout(() => d.remove(), 700) }
  shelfMenu(i: number | null) { this.card = i === null ? null : { kind: 'shelf', i }; this.renderPop() }
  station(st: StationId) { if (!this.core.s.jobs[st].length) { this.setDrawer('recipe'); return } this.card = { kind: 'station', i: 0, st }; this.renderPop() }
  showLock(l: { plot: number } | 'shelf' | null) { if (l) this.sound.no(); this.lock = l; clearTimeout(this.lockT); if (l) this.lockT = window.setTimeout(() => this.showLock(null), 4000); this.renderPop() }
  askMerge(from: number, to: number) { this.pair = [from, to]; this.open('merge') }
  private setWater(on: boolean) { this.watering = on; this.el.classList.toggle('watering', on); this.renderHud(); this.renderPop() }
  water(i: number) {
    const st = this.core.stage(i); if (st === 'empty' || st === 'ripe') { this.sound.no(); this.toast(t('water.' + st)); return }
    if (this.core.s.dew < BAL.ripenDew) { this.setWater(false); this.needDew(BAL.ripenDew); return }
    this.core.ripen(i); if (this.core.s.dew < BAL.ripenDew || !this.core.growing.length) this.setWater(false)
  }
  private needDew(n: number) { this.sound.no(); this.panels.dewNeed = n; this.panels.money = 'dew'; this.open('money') }
  private closePop() { const shelf = this.card?.kind === 'shelf'; const again = this.card?.kind === 'again'; this.card = null; if (again) this.renderHud(); if (shelf) this.scene.select(-1); clearTimeout(this.lockT); this.lock = null; this.renderPop() }
  /** The card of one order: what it asks for, and how to make it. Looking never changes who Deliver serves. */
  private details(uid: number) { const i = this.core.s.orders.findIndex((o) => o?.uid === uid); if (i < 0 || this.paused()) return; this.closePop(); this.sound.tap(); this.sound.voice(this.core.s.orders[i]!.customer); this.card = { kind: 'guest', i }; this.renderPop(); this.renderHud() }
  /** One matching gift is handed over at once; anything unclear opens the guest's card. */
  guest(c: number) {
    const o = this.core.s.orders[c]; if (!o) return
    const m = this.core.matches(c); if (o.kind !== 'mood' && m.length === 1) { this.core.deliver(c, m[0]); return }
    this.sound.tap(); this.sound.voice(o.customer); this.card = { kind: 'guest', i: c }; this.renderPop(); this.renderHud()
  }
  /** Recipes somebody at the counter is waiting for right now. */
  private wanted() { return this.core.s.orders.flatMap((o) => (o ? this.core.wants(o).map((p) => p.recipe) : [])) }

  // ---- panels ----
  open(o: Overlay) { this.closePop(); if (!this.stack.includes(o)) this.stack.push(o); this.renderLayer(); (this.layer.querySelector<HTMLElement>('.panel .foot>.btn, .tale .btn') ?? this.layer.querySelector<HTMLElement>('.panel .btn, .panel button'))?.focus({ preventScroll: true }); this.play() }
  close() { this.stack.pop(); this.renderLayer(); this.host.save(); this.play() }
  /** One place decides whether real play is going on; the host site hears each change once. */
  play() {
    const s = this.core.s, run = this.screen === 'drop' || this.screen === 'blocks' ? s.town.runs[this.screen] : null
    const on = !this.waiting && !this.gameplayBlocked && !this.party && !this.stack.some((x) => STOPS.includes(x)) && (this.screen === 'shop' ? s.phase === 'SERVICE' : run ? !run.over : true)
    if (on !== this.playingNow) { this.playingNow = on; if (on) this.platform.gameplayStart(); else this.platform.gameplayStop() }
  }
  resume() { const p = this.core.s.phase; if (p === 'CLOSING' && !this.stack.includes('closing')) this.stack.unshift('closing'); if (p === 'MORNING' && !this.stack.includes('morning')) this.stack.unshift('morning'); this.renderLayer(); this.play() }
  setSaveState(s: SaveState) { this.saveState = s; this.renderHud(); this.placeHud() }
  offerBasket(b: { id: string; dew: number; coins: number }) { this.panels.basket = b; track('offline_return'); this.open('basket') }
  get basketWaiting() { return !!this.panels.basket }

  // ---- moving between screens ----
  private veil(on: boolean) { const f = this.fade; if (on) { f.hidden = false; void f.offsetWidth; f.classList.add('on') } else { f.classList.remove('on'); setTimeout(() => { if (!this.moving) f.hidden = true }, 280) } }
  async go(to: Screen) {
    if (this.moving || to === this.screen) return
    const c = this.core.town, s = this.core.s; this.moving = true; this.setWater(false); this.closePop(); this.scene.select(-1); this.veil(true)
    try { await Promise.all([new Promise((r) => setTimeout(r, this.core.settings.reducedMotion ? 40 : 240)), this.host.load(to)]) } catch { this.moving = false; this.veil(false); this.toast(t('toast.load')); return } // offline: stay where we are
    if (to === 'town' && !s.town.visited) { s.town.visited = true; track('town_visited') }
    let first = false
    if (to === 'drop' || to === 'blocks') { const r = s.town.runs[to]; first = !s.town.best[to] && !r?.score; if (!r || r.over) { if (to === 'drop') c.startDrop(); else c.startBlocks() } }
    this.places.reply = null; this.stack = []; this.note(''); this.toasts.innerHTML = ''; this.screen = to; this.el.dataset.screen = to; this.host.show(to); this.moving = false
    if (to === 'shop') this.resume(); this.renderAll(); if (first) this.open('rules'); this.host.save(); this.play(); this.veil(false)
  }
  placeHud() { this.put('place', this.place, this.screen === 'shop' ? '' : this.places.hud(this.screen, this.party)); if (this.screen === 'desk') this.host.gift(this.places.gift) }
  private onTown(e: TownEvent) {
    switch (e.type) {
      case 'opened': track('town_unlock'); setTimeout(() => { if (this.screen !== 'shop' || this.stack.length) return; this.toast(t('town.fresh'), 'ui_map'); this.pulse('[data-v=town]') }, 1800); setTimeout(() => this.core.visit(), 5200); break
      case 'taskDone': this.sound.dew(); this.toast(t('quest.done', { x: taskText(e.task), n: e.task.n }), { coins: 'ui_coin', petals: 'ui_petal', dew: 'ui_dew' }[e.task.pay]); break
      case 'built': {
        this.sound.fanfare(); track('repair', { id: e.lot, level: e.level }); this.stack = []; this.host.save(); this.host.built(e.lot)
        const say = e.level > 1 ? 'lot.better' : 'built.' + e.lot; this.toast(t(say), 'ui_star')
        // What the house can do from now on stays on the map until it is read.
        if (e.level === 1) { const [a, v] = ({ post: ['go', 'desk'], kitchen: ['go', 'drop'], greenhouse: ['go', 'blocks'] } as Record<string, string[]>)[e.lot] ?? ['lot', e.lot]; setTimeout(() => { if (this.screen === 'town' && !this.stack.length && (e.lot !== 'post' || this.core.town.letter)) this.note(`<button class="note" data-a="${a}" data-v="${v}">${icon(e.lot === 'post' ? 'cust_poppy_thanks' : 'b_' + e.lot, 64)}<span><small>${t('built.new')}</small>${e.lot === 'post' ? t('town.mail') : this.panels.effect(e.lot, 1)}</span><b>${t(e.lot === 'post' ? 'post.read' : 'built.go')} ›</b></button>`) }, 1500) }
        break
      }
      case 'answered': this.sound.fanfare(); this.places.reply = { letter: e.letter, gift: e.gift, coins: e.coins, hearts: e.hearts, petals: e.petals }; track('letter', { id: e.letter.who, gift: e.gift }); this.host.save(); break
      case 'extra': this.sound.deliver(true); this.toast(t('bakery.done', { n: e.coins }), 'ui_coin'); this.host.save(); break
      case 'feast': this.panels.feast = { season: e.season, decor: e.decor }; track('season_end', { season: e.season }); this.host.save(); break
      case 'season': this.turned = true; track('season', { season: e.season }); break
      case 'poor': if (e.what === 'dew') this.needDew(TOWN.powerDew); else { this.sound.no(); this.toast(t('toast.' + e.what)) } break
      case 'over': this.panels.newBest = e.best; track('round_over', { game: e.game, score: this.core.s.town.runs[e.game]!.score }); this.host.save(); this.play(); setTimeout(() => { if (this.screen === e.game && this.core.s.town.runs[e.game]?.over && !this.stack.length) { this.sound.fanfare(); this.open('over') } }, 900); break
      case 'petals': if (e.from !== 'order' && e.from !== 'day') this.sound.dew(); if (e.from === 'drop' || e.from === 'blocks') this.host.save(); break
    }
    this.placeHud(); this.renderHud(); if (this.stack.length || this.layer.firstChild) this.renderLayer()
  }
  note(html: string) { this.noteEl.innerHTML = html }

  private onEvent(e: GameEvent) {
    const s = this.core.s
    switch (e.type) {
      case 'harvested': track('first_harvest'); if (e.rare) this.toast(t('rare.got', { n: e.amount, x: t('crop.' + e.crop), m: BAL.rarePetals }), 'ui_petal'); break
      case 'craftStarted': track('first_craft'); if (s.day === 1 && s.tutorial >= 4 && s.tutorial < 7) this.drawer = 'seed'; break
      case 'partial': this.toast(t('toast.partial')); break
      case 'refused': { const o = s.orders[e.slot]; if (o) { if (this.card?.kind === 'guest') this.card.missed = true; this.toast(o.kind === 'mood' ? `${t('wrong.' + o.mood)} ${this.panels.way(o.mood!)}` : t('toast.wrong', { x: this.wantText(o) }), '', o.kind === 'mood' ? 5000 : 2600) } break }
      case 'rescue': this.toast(t('toast.rescue', { n: e.coins }), 'ui_coin'); break
      case 'gifted': this.toast(t(e.why === 'spring' ? 'event.spring' : 'toast.daisies'), 'item_' + e.crop); break
      case 'rain': this.toast(t('event.rain'), 'ui_dew'); break
      case 'market': this.toast(t(e.decor ? 'event.market' : 'event.marketPetals', { n: e.petals }), e.decor ?? 'ui_petal'); break
      case 'orderArrived': if (e.order.mood) this.core.meet('mood/' + e.order.mood); break
      case 'pack': this.sound.fanfare(); this.toast(t('pack.got', { n: e.days }), 'item_' + (this.core.rareCrop?.id ?? 'cherry')); this.host.save(); this.renderLayer(); break
      case 'orderSwapped': this.closePop(); this.toast(t('toast.swapped')); break
      case 'planted': if (e.crop === 'strawberry' && s.tutorial >= 4 && s.tutorial < 6) s.tutorial = 6; break
      case 'delivered':
        track('first_delivery'); track('deliver', { id: e.product.recipe }); if (e.order.first) { this.drawer = 'seed'; this.seedId = 'strawberry'; this.note(`<button class="note" data-a="intro" data-v="">${icon('cust_poppy_thanks', 60)}<span>${t('intro.note')}</span><b>${t('post.read')} ›</b></button>`); setTimeout(() => { if (this.noteEl.querySelector('[data-a=intro]')) this.note('') }, 14000) }
        if (s.tutorial < 4) s.tutorial = 4; else if (s.tutorial >= 7) s.tutorial = 9
        if (e.featured) this.toast(t('toast.featured'), 'mood_' + this.core.featured)
        if (this.core.dayFinished) this.dayEndsAt = performance.now() + (this.core.settings.reducedMotion ? 900 : 2000)
        setTimeout(() => this.host.save(), 0); break
      case 'story': this.panels.stories.push(e); break
      case 'visit': track('visit', { step: e.step }); this.toast(t(e.dew ? 'visit.toastDew' : 'visit.toast', { s: e.step, n: e.coins, d: e.dew }), 'ui_coin'); setTimeout(() => this.host.save(), 0); break
      case 'codex': this.sound.fanfare(); this.toast(t('codex.gift', { n: e.at, x: [e.dew && t('codex.gift.dew', { n: e.dew }), e.petals && t('codex.gift.petals', { n: e.petals }), e.coins && t('codex.gift.coins', { n: e.coins }), e.decor && t('dec.' + e.decor)].filter(Boolean).join('') }), e.decor ? 'ui_decor' : e.petals ? 'ui_petal' : 'ui_dew'); setTimeout(() => this.host.save(), 0); break
      case 'sticker': this.toast(t('toast.sticker'), 'mood_' + e.mood); this.sound.fanfare(); break
      case 'blocked':
        this.sound.no(); if (e.reason === 'dew') break // the button that asked opens the help panel
        if (e.reason === 'growing') { this.toast(t('water.none')); break }
        if (e.reason === 'seed') { const id = e.crop ?? this.seedId; this.shake(`[data-a=seed][data-v=${id}]`); this.toast(t('toast.seed', { n: this.core.seedPrice(id) - s.coins }), 'ui_coin'); break }
        this.toast(e.reason === 'ingredients' ? t('toast.ingredients', { x: this.missing }) : t('toast.' + e.reason)); break
      case 'phase':
        this.card = null; this.note(''); this.dayEndsAt = 0
        if (e.phase === 'CLOSING') { track('day_end', { day: s.day }); if (s.day === 1) this.platform.happytime(); this.sound.play('night'); this.sound.fanfare(); this.open('closing') }
        if (e.phase === 'MORNING') { this.sound.play('day'); this.stack = []; if (this.turned) this.host.seasonChanged(); this.open('morning'); this.core.visit(); if (this.turned) { this.turned = false; if (this.core.meet('season/' + s.town.season)) this.showSeason(s.town.season) } }
        if (e.phase === 'SERVICE') { this.stack = []; this.renderPop(); this.renderLayer(); this.play(); if (e.restarted) this.toast(t('toast.restarted')) }
        setTimeout(() => this.host.save(), 0); break
      case 'decor': if (e.bought) { track('decor_bought', { id: e.id }); this.sound.deliver(true); if (this.core.completeTheme() && decorItem(e.id).theme === this.core.completeTheme()) this.toast(t('decor.setDone')) } else this.sound.tap(); this.host.save(); this.renderLayer(); break
      case 'upgraded': this.sound.fanfare(); this.host.save(); this.renderLayer(); break
      case 'craftCollected': case 'craftCancelled': case 'merged': case 'split': case 'sold': case 'state': if (this.card?.kind === 'station' || this.card?.kind === 'guest') this.renderPop(); break
    }
    if (e.type === 'craftCollected') this.shelvedAt = performance.now()
    if (this.card?.kind === 'again') this.renderPop()
    this.renderHud()
  }
  private missing = ''; private turned = false
  /** The guest picked for Deliver, by order. */
  private picked = -1; private pulseKey = ''; private pulseAt = 0; private shelvedAt = -1e9
  private wantText(o: Order) { return list([...new Set(this.core.wants(o).map((p) => productName(p.recipe, p.tier)))]) }
  /** Same answer for the picture on the button and for the press itself: the guest the player picked, ready or not, or else the least patient one who can be served. */
  private receiver() {
    const c = this.core, s = c.s, mood = s.shelf.some(Boolean) ? s.orders.flatMap((o, i) => (o?.kind === 'mood' ? [i] : [])) : []
    const own = s.orders.findIndex((o) => o?.uid === this.picked); if (own >= 0) return own
    const next = c.nextGuest(); return next >= 0 ? next : mood[0] ?? -1
  }
  private setDrawer(d: 'seed' | 'recipe') { this.drawer = d; this.renderHud(); if (d === 'recipe') { const w = this.wanted().find((r) => this.hud.querySelector(`[data-a=craft][data-v=${r}]`)); if (w) this.hud.querySelector(`[data-v=${w}]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) } }

  act(a: string, v: string, b: HTMLElement) {
    const c = this.core, s = c.s
    if (this.busy && a !== 'skip') return
    switch (a) {
      // shop
      case 'drawer': this.sound.tap(); this.setDrawer(v as 'seed' | 'recipe'); break
      case 'slide': this.hud.querySelector('.cards')?.scrollBy({ left: Number(v) * 400, behavior: c.settings.reducedMotion ? 'auto' : 'smooth' }); break
      case 'seed': if (v === 'rare') { if (!c.rareLeft) { this.sound.no(); this.toast(t('rare.none')); break } this.toast(t('rare.how', { x: t('crop.' + c.rareCrop!.id), n: BAL.rareYield, m: BAL.rarePetals, s: BAL.rareGrowSec }), 'ui_petal') }
        this.seedId = v; this.setWater(false); this.sound.tap(); this.renderHud(); break
      case 'plantfor': this.seedId = v; this.closePop(); this.setDrawer('seed'); this.sound.tap(); this.pulse(`[data-a=seed][data-v=${v}]`); break
      case 'craft': {
        if (this.paused()) return
        const r = recipe(v); this.missing = list(Object.entries(r.inputs).filter(([k, n]) => c.have(k) < n).map(([k, n]) => `${t('crop.' + k)} ×${n - c.have(k)}`))
        if (!c.craft(v)) this.shake(b); else if (this.card) this.closePop(); this.renderHud(); break
      }
      case 'harvest': if (this.paused()) break; if (!c.harvestAll()) { this.sound.no(); this.toast(t('toast.notripe')) } else this.swipeEnded(); break
      case 'again': { if (this.paused()) break
        // The first press shows what it will plant and for how much; the second one plants exactly that.
        if (this.card?.kind !== 'again') { this.setWater(false); if (c.replantPlan().items.length) { c.rescue(); this.closePop(); this.card = { kind: 'again', i: 0 }; this.sound.tap(); this.renderPop(); this.renderHud(); break } }
        const r = c.replantAll(); this.closePop(); if (!r.planted) { if (!r.missed) { this.sound.no(); this.toast(t('toast.noplot')) } break } this.sound.tap(); if (r.missed) this.toast(t('toast.again', { a: r.planted, b: r.missed }), 'ui_coin'); if (s.tutorial === 6) s.tutorial = 7; this.renderHud(); break }
      case 'water': this.closePop(); if (this.watering) { this.setWater(false); break } if (!c.growing.length) { this.sound.no(); this.toast(t('water.none')); break } if (s.dew < BAL.ripenDew) { this.needDew(BAL.ripenDew); break } this.sound.tap(); this.setWater(true); this.toast(t('toast.water', { n: BAL.ripenDew, m: c.growing.length }), 'ui_dew'); break
      case 'deliver': {
        if (this.paused()) break
        const to = this.receiver(), any = s.orders.findIndex(Boolean)
        const o = s.orders[to]; if (o && (o.kind === 'mood' || c.matches(to).length)) { this.guest(to); break }
        if (o) { this.scene.shakeGuest(to); this.sound.no(); this.card = { kind: 'guest', i: to }; this.renderPop(); this.renderHud(); break }
        if (any >= 0) { this.scene.shakeGuest(any); this.card = { kind: 'guest', i: any }; this.sound.no(); this.renderPop() } else this.toast(t('toast.nobody')); break
      }
      case 'pickguest': { // only chooses who Deliver serves. The card is one tap further, or a long press
        if (this.paused()) break; const o = s.orders.find((x) => x?.uid === Number(v)); if (!o) break
        this.closePop(); this.picked = o.uid; this.sound.tap(); this.renderHud(); this.pulse('[data-a=deliver]'); break
      }
      case 'details': this.details(Number(v)); break
      case 'season-day': this.sound.tap(); this.panels.tab.road = 'year'; this.open('road'); break
      case 'plan': this.sound.tap(); this.panels.tab.road = 'plan'; this.open('road'); break
      case 'friends': this.sound.tap(); this.panels.tab.codex = 'friends'; this.open('codex'); break
      case 'howto': this.sound.tap(); this.panels.tab.codex = 'rules'; this.open('codex'); break
      case 'closenow': this.note(''); this.dayEndsAt = 1; this.heldDay = s.day; break
      case 'pack': c.buyPack(); break
      case 'sell': if (this.card?.kind === 'shelf') { const i = this.card.i; this.scene.select(-1); c.sellShelf(i) } break
      case 'split': if (this.card?.kind === 'shelf') { const i = this.card.i; this.scene.select(-1); c.split(i) } break
      case 'give': { const slot = this.card?.i; const ok = slot !== undefined && c.deliver(slot, Number(v)); if (ok) this.closePop(); else { if (this.card) this.card.missed = true; this.renderPop() } break }
      case 'hint': if (this.card) { this.card.hint = true; this.sound.tap(); this.renderPop() } break
      case 'swap': if (this.card) c.swapOrder(this.card.i); break
      case 'cancel': if (this.card?.st) { this.sound.tap(); c.cancel(this.card.st, Number(v)); if (!s.jobs[this.card.st].length) this.closePop(); else this.renderPop() } break
      case 'unpop': this.sound.tap(); this.closePop(); break
      case 'lock': this.sound.tap(); this.panels.tab.decor = 'grow'; this.open('decor'); break
      case 'money': this.sound.tap(); this.panels.dewNeed = 0; this.panels.money = v as 'coin' | 'petal' | 'dew'; this.open('money'); break
      case 'retry': this.host.save(); if (this.saveState === 'saved') this.toast(t('save.ok'), 'ui_check'); break
      // panels
      case 'tale': this.sound.tap(); if (v === 'again') { this.stack = []; this.tale() } else this.turnPage(v === 'end'); break
      case 'seasoncard': this.sound.tap(); this.showSeason(Number(v)); break
      case 'intro': this.sound.tap(); this.note(''); this.open('intro'); break
      case 'open': this.sound.tap(); this.panels.look = null; this.open(v as Overlay); break
      case 'close': this.sound.tap(); if (this.stack.at(-1) === 'story') { this.panels.stories.shift(); if (this.panels.stories.length) { this.renderLayer(); break } if (this.sleepy) { void this.goodnight(); break } } this.close(); break
      case 'tab': { const [k, x] = v.split('.'); this.panels.tab[k as 'codex' | 'decor' | 'road'] = x; this.panels.look = null; this.sound.tap(); this.renderLayer(); const sc = this.layer.querySelector('.scroll'); if (sc) sc.scrollTop = 0; break }
      case 'look': this.panels.look = v; this.sound.tap(); this.renderLayer(); this.layer.querySelector('.scroll')?.scrollTo({ top: 0 }); break
      case 'decor': c.chooseDecor(v); break
      case 'grow': c.buy(v as 'plots' | 'shelf' | 'work' | 'helper'); break
      case 'helper': if (c.setHelper(Number(v))) { this.sound.tap(); this.renderLayer(); this.host.save() } break
      case 'merge': { const p = this.pair; this.close(); if (p) c.merge(...p); break }
      case 'teach': s.tutorial = Math.min(s.tutorial, s.ordersDone || s.day > 1 ? 4 : 0); this.stack = []; this.renderLayer(); this.touchedAt = -1e9; this.play(); this.toast(t('toast.teach')); break
      // places
      case 'go': this.sound.tap(); void this.go(v as Screen); break
      case 'lot': this.sound.tap(); this.note(''); this.panels.lot = v as LotId; this.stack = this.stack.filter((x) => x !== 'board'); if (this.screen === 'town') this.open('lot'); else void this.go('town').then(() => this.open('lot')); break
      case 'build': c.town.build(v as LotId); break
      case 'extra': c.town.fillExtra(); break
      case 'market': if (c.pickMarket(v as MarketId)) { this.sound.tap(); this.renderLayer(); this.host.save() } break
      case 'gift': this.places.gift = v; this.sound.tap(); this.placeHud(); break
      case 'send': c.town.answer(v); break
      case 'prepare': { const need = Object.keys(recipe(v).inputs).find((k) => c.have(k) < recipe(v).inputs[k] && c.seedOpen(k)); if (need) this.seedId = need; this.drawer = 'seed'; void this.go('shop'); break }
      case 'replied': this.sound.tap(); void this.go('town'); break
      case 'offer': this.panels.offer = v; this.sound.tap(); this.renderLayer(); break
      case 'celebrate': void this.celebrate(v); break
      case 'season': this.stack = []; this.panels.feast = null; this.host.seasonChanged(); this.renderAll(); this.host.save(); this.play(); break
      case 'round': { const g = v as 'drop' | 'blocks'; if (g === 'drop') c.town.startDrop(); else c.town.startBlocks(); this.stack = []; this.host.restart(g); this.renderLayer(); this.placeHud(); this.host.save(); this.play(); break }
      case 'power': if (c.town.power(v as 'drop' | 'blocks')) { if (v === 'drop') this.host.shaken(); else { this.sound.merge(); this.host.blocksChanged() } this.placeHud(); this.host.save() } else if (v === 'drop' && s.town.runs.drop?.shaken) this.toast(t('drop.once')); break
      // the day
      case 'night': void this.goodnight(); break
      case 'skip': this.nightDone?.(); break
      case 'start': if (s.market?.day === s.day && !s.market.pick) { this.sound.no(); this.toast(t('market.first')); this.layer.querySelectorAll<HTMLElement>('.markets .tile').forEach((x) => this.shake(x)); break } this.sound.tap(); c.openShop(); break
      case 'tip': c.takeTip(); break
      case 'dew': this.spend(v as 'sprinkler' | 'tip' | 'basket'); break
      case 'basket': { const b = this.panels.basket; this.panels.basket = null; if (b) c.claimBasket(b, false); this.sound.fanfare(); this.close(); break }
      // settings
      case 'toggle': { const k = v as 'reducedMotion' | 'highContrast' | 'tips'; c.settings[k] = !c.settings[k]; this.host.motion(c.settings.reducedMotion); this.scene.syncAll(); this.sound.tap(); this.renderHud(); this.renderLayer(); break }
      case 'lang': c.settings.locale = v as 'en' | 'zh'; setLocale(c.settings.locale); this.scene.syncAll(); this.refreshText(); break
      case 'ask': this.sound.tap(); this.open(v as Overlay); break
      case 'reset': this.host.wipe(); break
      case 'restart': this.sound.tap(); c.restartDay(); break
    }
  }
  private pulse(sel: string) { const c = this.el.querySelector<HTMLElement>(sel); if (!c) return; c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse') }
  private shake(x: string | HTMLElement) { const b = typeof x === 'string' ? this.hud.querySelector<HTMLElement>(x) : x; if (!b) return; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake') }
  /** Every dewdrop button: spend when possible, otherwise explain where dewdrops come from. */
  private spend(spot: 'sprinkler' | 'tip' | 'basket') {
    const c = this.core, need = { sprinkler: BAL.sprinklerDew, tip: BAL.tipDew, basket: BAL.basketTripleDew }[spot], b = this.panels.basket
    if (spot === 'sprinkler' && !c.growing.length) { this.sound.no(); this.toast(t('water.none')); return }
    if (c.s.dew < need) { this.needDew(need); return }
    if (spot === 'sprinkler') { const n = c.growing.length; if (c.useSprinkler()) { this.setWater(false); this.toast(t('sprinkler.done', { n }), 'ui_sprinkler') } }
    if (spot === 'tip') c.doubleTip()
    if (spot === 'basket' && b) { this.panels.basket = null; if (c.claimBasket(b, true)) { this.sound.fanfare(); this.close() } else this.panels.basket = b }
    this.renderHud(); this.renderLayer()
  }
  private wait(ms: number) { return new Promise<void>((ok) => { const id = setTimeout(done, ms); const self = this; function done() { clearTimeout(id); self.nightDone = null; ok() } this.nightDone = done }) }
  /** The rules settle the feast first; the evening in town is only the picture of it. */
  private async celebrate(gift: string) {
    if (!this.core.town.celebrate(gift)) return
    const f = this.panels.feast!; this.stack = []; this.party = true; this.renderAll(); this.play(); this.host.party(f.season); this.sound.play('night'); this.sound.fanfare(); this.platform.happytime()
    await this.wait(this.core.settings.reducedMotion ? 2500 : 7000); this.party = false; this.placeHud(); this.open('feast')
  }
  private async goodnight() {
    if (this.panels.stories.length) { this.sleepy = true; this.open('story'); return }
    this.sleepy = false
    // The next season's pictures are fetched before the night, so a lost connection never leaves the shop half painted.
    const n = this.core.tomorrow().season; if (n !== null) { this.busy = true; try { await this.host.loadSeason(n) } catch { this.toast(t('toast.load')); return } finally { this.busy = false } }
    this.busy = true; this.stack = ['night']; this.renderLayer(); this.scene.setTone('night'); this.host.save()
    await this.wait(3000); this.busy = false; this.core.nextDay()
  }

  // ---- drawing ----
  private put(key: string, host: HTMLElement, html: string) { if (this.keys[key] === html) return false; this.keys[key] = html; const f = document.activeElement as HTMLElement | null, sel = f && host.contains(f) && f.dataset.a ? `[data-a="${f.dataset.a}"][data-v="${f.dataset.v ?? ''}"]` : ''; host.innerHTML = html; if (sel) host.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true }); return true }
  renderHud() {
    if (this.held && this.hud.contains(this.held.el)) { this.late = true; return }
    const c = this.core, s = c.s
    if (!this.keys.frame) { this.keys.frame = '1'; this.hud.innerHTML = '<div class="hud left"></div><div class="hud mid"></div><div class="hud right"></div><div class="tools"></div><div class="tabs2"></div><div class="drawer"></div><div class="send"></div><div class="streak"></div><div class="save"></div><div class="notes"></div><div class="ticker"></div>' }
    const [res, day, btn, tools, tabs, drawer, send, , save, notes, ticker] = [...this.hud.children] as HTMLElement[]
    const now: Record<string, number> = { coin: s.coins, petal: s.town.petals, dew: s.dew }
    const pill = (k: string, tg = 'div', x = '') => `<${tg} ${x} class="pill ${this.shown[k] !== undefined && now[k] > this.shown[k] ? 'bump' : ''}">${icon('ui_' + k, 38)}<span>${num(now[k])}</span></${tg}>`
    if (!this.keys.res || Object.keys(now).some((k) => now[k] !== this.shown[k])) { this.put('res', res, pill('coin', 'button', `data-a="money" data-v="coin" aria-label="${t('coins')} ${s.coins}"`) + (s.town.open ? pill('petal', 'button', `data-a="money" data-v="petal" aria-label="${t('petals')} ${s.town.petals}"`) : '') + pill('dew', 'button', `data-a="money" data-v="dew" aria-label="${t('dew.title')} ${s.dew}"`)); this.shown = now }
    this.put('day', day, `<div class="pill day"><span>${t('day', { n: s.day })}</span>${s.phase === 'SERVICE' ? `<span class="dots" aria-label="${s.ordersDone}/${c.total}">${Array.from({ length: c.total }, (_, i) => `<i class="${i < s.ordersDone ? 'on' : ''}"></i>`).join('')}</span>` : ''}<button class="when ${c.town.seasonLeft <= BAL.seasonWarn ? 'soon' : ''}" data-a="season-day" data-v="" aria-label="${this.panels.seasonLine()}">${t('season.short', { s: t('season.' + SEASONS[c.town.seasonIndex]), n: c.town.seasonDay, m: BAL.seasonDays })}</button></div>`)
    this.put('btn', btn, (s.town.open ? topButton('go', 'town', 'ui_map', t('town'), c.town.waiting) + topButton('open', 'board', 'ui_check', t('tasks')) : '') + topButton('open', 'codex', 'ui_book', t('codex')) + topButton('open', 'decor', 'ui_decor', t('decor')) + topButton('open', 'settings', 'ui_gear', t('settings')))
    const plan = c.replantPlan()
    const tool = (a: string, ic: string, name: string, on = false, extra = '', off = false) => `<button class="tool ${on ? 'on' : ''} ${off ? 'off' : ''}" ${off ? 'aria-disabled="true"' : ''} data-a="${a}" data-v="" ${a === 'water' ? `aria-pressed="${on}"` : ''}>${icon(ic, 46)}<span>${name}</span>${extra}</button>`
    this.put('tools', tools, tool('harvest', 'ui_basket', t('tool.harvest')) + tool('water', 'prop_can', t('tool.water'), this.watering, `<i class="cost">${icon('ui_dew', 20)}${BAL.ripenDew}</i>`, !c.growing.length) + tool('again', 'ui_again', t('replant'), this.card?.kind === 'again', plan.items.length ? `<i class="cost ${plan.missed ? 'poor' : ''}">${icon('ui_coin', 20)}${plan.total}</i>` : '', !plan.items.length))
    if (!c.seedOpen(this.seedId)) this.seedId = 'daisy'
    const want = this.wanted(), can = c.recipes.some((r) => want.includes(r.id) && c.canCraft(r))
    this.put('tabs', tabs, (['seed', 'recipe'] as const).map((d) => `<button class="${this.drawer === d ? 'on' : ''}" data-a="drawer" data-v="${d}" aria-pressed="${this.drawer === d}">${icon(d === 'seed' ? 'item_daisy' : 'prod_spring_posy_1', 30)}${t('drawer.' + d)}${d === 'recipe' && can && this.drawer !== d ? '<i class="dot"></i>' : ''}</button>`).join(''))
    const old = drawer.querySelector('.cards')?.scrollLeft ?? 0, was = this.keys.which
    const locked = (x: { unlockDay: number }) => `<div class="card locked">${icon('ui_lock', 34)}<span>${t('codex.day', { n: x.unlockDay })}</span></div>`
    // One more card from the fourth day on: this season's rare seed, with how many are left today.
    const rare = () => { const x = c.rareCrop, n = c.rareLeft; return !x ? '' : `<button class="card rare ${this.seedId === 'rare' ? 'on' : ''} ${!n || s.coins < c.seedPrice('rare') ? 'poor' : ''}" data-a="seed" data-v="rare" ${n ? '' : 'aria-disabled="true"'} aria-label="${t('crop.rare', { x: t('crop.' + x.id) })}, ${t('codex.seed', { n: c.seedPrice('rare') })}">${icon('item_' + x.id, 50)}<i class="only">${t('rare.tag')}</i><i class="count">${n}</i><b>${c.rareFree ? t('rare.free') : n ? icon('ui_coin', 22) + c.seedPrice('rare') : t('rare.tomorrow')}</b></button>` }
    const seeds = () => CROPS.filter((x) => x.season === undefined || c.seedOpen(x.id)).map((x) => c.seedOpen(x.id) ? `<button class="card ${this.seedId === x.id ? 'on' : ''} ${s.coins < c.seedPrice(x.id) ? 'poor' : ''}" data-a="seed" data-v="${x.id}" aria-label="${t('crop.' + x.id)}, ${t('codex.seed', { n: c.seedPrice(x.id) })}, ${c.have(x.id)}">${icon('item_' + x.id, 52)}${x.season === undefined ? '' : `<i class="only">${t('only.' + SEASONS[x.season])}</i>`}<i class="count">${c.have(x.id)}</i><b>${icon('ui_coin', 22)}${c.seedPrice(x.id)}</b></button>` : x.unlockDay > s.day ? locked(x) : `<div class="card locked">${icon('item_' + x.id, 44, 'dark')}</div>`).join('') + rare()
    const crafts = () => { const l = RECIPES.filter((r) => c.recipeOpen(r) && c.stations.includes(r.station)), next = RECIPES.find((r) => r.season === undefined && !l.includes(r) && r.unlockDay > s.day); return l.map((r) => `<button class="card recipe r${Object.keys(r.inputs).length} ${c.canCraft(r) ? '' : 'dim'} ${want.includes(r.id) ? 'want' : ''}" data-a="craft" data-v="${r.id}" aria-label="${productName(r.id)}, ${t('recipe.info', { n: c.fullPrice(r), s: +(c.craftMs(r) / 1000).toFixed(1) })}">${icon(`prod_${r.id}_1`, 46)}<span class="needs n${Object.keys(r.inputs).length}">${needs(c, r.id, 20)}</span><b>${icon('ui_coin', 20)}${c.fullPrice(r)}<em>${t('sec', { n: +(c.craftMs(r) / 1000).toFixed(1) })}</em></b></button>`).join('') + (next ? locked(next) : '') }
    if (this.put('drawer', drawer, `<div class="cards hit">${this.drawer === 'seed' ? seeds() : crafts()}</div>`)) { const el = drawer.querySelector('.cards')!; if (was === this.drawer) el.scrollLeft = old; this.keys.which = this.drawer; const more = el.scrollWidth > el.clientWidth + 8; drawer.classList.toggle('more', more); if (more) drawer.insertAdjacentHTML('beforeend', `<button class="slide l" data-a="slide" data-v="-1" aria-label="‹">‹</button><button class="slide r" data-a="slide" data-v="1" aria-label="›">›</button>`) }
    const to = s.phase === 'SERVICE' ? this.receiver() : -1, o = s.orders[to], gift = o && o.kind !== 'mood' ? s.shelf[c.matches(to)[0]] : null, ready = !!o && (o.kind === 'mood' ? s.shelf.some(Boolean) : !!gift)
    // One small portrait per waiting guest, in the order they stand. The heart ones glow when there is something to choose from.
    const line = s.phase === 'SERVICE' && c.waiting ? `<div class="queueup" role="group" aria-label="${t('deliver.to')}">${s.orders.map((x, i) => (x ? `<button class="face ${i === to ? 'on' : ''} ${x.kind === 'mood' ? 'heart' + (s.shelf.some(Boolean) ? ' glows' : '') : c.matches(i).length ? 'can' : ''}" data-a="pickguest" data-v="${x.uid}" aria-pressed="${i === to}" aria-label="${t('deliver.pick', { who: t('cust.' + x.customer) })}">${icon(`cust_${x.customer}_idle`, 46)}${x.kind === 'mood' ? `<i>${icon('mood_' + x.mood, 26)}</i>` : c.matches(i).length ? `<i>${icon('ui_check', 24)}</i>` : ''}</button>` : '')).join('')}${o ? `<button class="face info" data-a="details" data-v="${o.uid}" aria-label="${t('deliver.info', { who: t('cust.' + o.customer) })}">i</button>` : ''}</div>` : ''
    this.put('send', send, `${line}<button class="btn deliver ${ready ? 'ready' : ''}" data-a="deliver" data-v="" aria-label="${t('deliver')}${o ? ': ' + t('cust.' + o.customer) + (gift ? ', ' + productName(gift.recipe, gift.tier) : '') : ''}">${o ? `<span class="handto">${gift ? icon(`prod_${gift.recipe}_${gift.tier}`, 50) : o.mood ? icon('mood_' + o.mood, 46) : icon(`prod_${c.wants(o)[0].recipe}_1`, 46, 'dark')}<em>›</em>${icon(`cust_${o.customer}_idle`, 54)}</span>` : icon('ui_basket', 50)}<span>${t(o?.kind === 'mood' ? 'deliver.choose' : o && !ready ? 'deliver.notyet' : 'deliver')}</span></button>`)
    // Today at a glance: three tasks and the market. A tap opens the notice board; nothing here ever interrupts.
    const mk = c.market
    const T = s.town, goal = `<button class="chips goal" data-a="plan" data-v="" aria-label="${t('road.title')}: ${t('road.lots', { n: c.town.repaired, m: LOTS.length })}, ${t('fest.ready', { s: '' })} ${T.points}/${c.town.goal}"><span>${icon('m_post', 34)}${c.town.finished ? t('road.freeShort') : `${c.town.repaired}/${LOTS.length}`}</span><span>${icon('ui_petal', 26)}${t('road.feast')}<span class="bar"><i style="width:${Math.min(100, Math.round((T.points / c.town.goal) * 100))}%"></i></span></span></button>`
    this.put('notes', notes, goal + (s.ordersDone || s.day > 1 ? `<button class="chips" data-a="open" data-v="board" aria-label="${t('board.daily')}: ${s.town.tasks.map((q) => `${taskText(q)} ${q.have}/${q.goal}`).join(', ')}">${s.town.tasks.map((q) => `<span class="${q.done ? 'done' : ''}">${icon(taskIcon[q.kind], 30)}${q.done ? icon('ui_check', 24) : `${q.have}/${q.goal}<em>${icon({ coins: 'ui_coin', petals: 'ui_petal', dew: 'ui_dew' }[q.pay], 20)}${q.n}</em>`}</span>`).join('')}</button>${mk ? `<div class="chips mkt" title="${t('market.' + mk)}" aria-label="${t('market.today', { x: t('market.' + mk) })}"><span>${icon(marketIcon(mk, c.town.seasonIndex), 30)}${mk === 'seeds' ? '−' : '+'}${BAL.market[mk] < 1 ? Math.round(BAL.market[mk] * 100) + '%' : BAL.market[mk]}</span></div>` : ''}` : ''))
    // One line for the nearest thing worth reaching. Reminders come first; it never covers the shop and never asks for anything.
    const lines = s.phase === 'SERVICE' && (s.day > 1 || s.tutorial >= 9) ? this.panels.nearest() : [], one = lines[Math.floor(performance.now() / 6000) % Math.max(1, lines.length)]
    this.put('ticker', ticker, one ? `<button class="chips tick ${one.now ? 'now' : ''}" data-a="${one.a ?? 'plan'}" data-v="${one.v ?? ''}">${icon(one.ic, 28)}<span>${one.text}</span></button>` : '')
    this.put('save', save, this.saveState === 'failed' ? `<button class="pill warn" data-a="retry" data-v="">${t('save.failed')}</button>` : this.saveState === 'practice' ? `<div class="pill warn">${t('save.practice')}</div>` : '')
  }
  private renderPop() {
    const c = this.core, s = c.s, k = this.card; let h = ''
    if (this.lock) {
      const u = this.lock === 'shelf' ? c.shelfUpgrade : c.plotUpgrade, [x, y] = this.lock === 'shelf' ? [1068, 190] : [Math.max(190, plotX(this.lock.plot)), plotY(this.lock.plot) - 36]
      if (u) h += `<button class="sell lock" data-a="lock" data-v="" style="left:${x}px;top:${y}px">${icon('ui_lock', 30)}${t(this.lock === 'shelf' ? 'lock.shelf' : 'lock.expand', { n: u.to })}${icon('ui_coin', 26)}${num(u.price)} ›</button>`
    }
    if (this.watering && !s.sprinkler) { const n = c.growing.length; h += `<button class="sell lock sprinkle" data-a="dew" data-v="sprinkler">${icon('ui_sprinkler', 36)}<span>${t('sprinkler.title')}<small>${t('sprinkler.now', { n })}</small></span>${icon('ui_dew', 24)}${BAL.sprinklerDew}</button>` }
    if (k?.kind === 'again') { const p = c.replantPlan()
      h += `<div class="sell plan"><div class="patch">${s.plots.slice(0, s.plotCount).map((x, i) => { const it = p.items.find((y) => y.plot === i); return `<span class="${it ? (it.ok ? '' : 'no') : 'busy'}">${icon('item_' + (it?.crop ?? x.crop), 36)}${it ? `<b>${it.price}</b>` : ''}</span>` }).join('')}</div>
      <p>${t(p.missed ? 'plan.some' : 'plan.all', { a: p.planted, b: p.items.length, n: p.total - s.coins })}</p><button class="btn sm" data-a="again" data-v="go">${t('plan.go', { n: p.planted })}${icon('ui_coin', 26)}${num(p.cost)}</button></div>` }
    if (k?.kind === 'shelf' && s.shelf[k.i]) { const p = s.shelf[k.i]!; h += `<div class="sell" style="left:${Math.min(1130, slotX(k.i))}px;top:${slotY(k.i) - 34}px"><span class="fr">${productName(p.recipe, p.tier)}<small>${((f) => t(f === 1 ? 'fresh.full' : f > 0 ? 'fresh.some' : 'fresh.none', { n: Math.max(1, Math.round(f * 100)) }))(c.freshness(p).tip)}</small></span>${p.tier === 2 ? `<button class="mini" data-a="split" data-v="">${icon('ui_merge', 26)}${t('split')}</button>` : ''}<button class="mini" data-a="sell" data-v="">${p.bound ? t('discard') : `${t('sell')} ${icon('ui_coin', 24)}${sellPrice(p.recipe, p.tier)}`}</button></div>` }
    if (k?.kind === 'station') { const jobs = s.jobs[k.st!], x = stationX[k.st!]
      h += `<div class="sell queue" style="left:${x}px;top:${jobPos(k.st!).y - 36}px">${jobs.map((j, i) => { const st = c.jobState(j); return `<span>${icon(`prod_${j.recipe}_1`, 44)}<em>${t('job.' + st)}</em>${st === 'queued' ? `<button class="mini" data-a="cancel" data-v="${i}" aria-label="${t('cancel')}">×</button>` : ''}</span>` }).join('')}</div>` }
    if (k?.kind === 'guest' && s.orders[k.i]) h += this.guestCard(k.i, !!k.hint)
    this.pop.innerHTML = h
  }
  private guestCard(i: number, hint: boolean) {
    const c = this.core, s = c.s, o = s.orders[i]!, ok = c.matches(i), x = Math.min(custX(i), 1000)
    const give = (list: number[]) => `<div class="opts">${list.map((k) => { const p = s.shelf[k]!; return `<button data-a="give" data-v="${k}" aria-label="${productName(p.recipe, p.tier)}">${icon(`prod_${p.recipe}_${p.tier}`, 64)}<span>${productName(p.recipe, p.tier)}</span></button>` }).join('')}</div>`
    const make = (id: string) => { const r = recipe(id), can = c.canCraft(r), short = Object.keys(r.inputs).find((k) => c.have(k) < r.inputs[k] && c.seedOpen(k)); return `<div class="make">${icon(`prod_${id}_1`, 54)}<div><b>${productName(id)}</b><span class="needs">${needs(c, id, 26)}</span></div>${can ? `<button class="btn sm" data-a="craft" data-v="${id}">${t('make')}</button>` : short ? `<button class="btn sm g" data-a="plantfor" data-v="${short}">${icon('item_' + short, 30)}${t('grow')}</button>` : ''}</div>` }
    let body = ''
    if (o.kind === 'mood') {
      const seen = new Set<string>(), all = s.shelf.flatMap((p, k) => (p && !seen.has(p.recipe + p.tier) && seen.add(p.recipe + p.tier) ? [k] : []))
      body = `<p>“${t(`line.${o.mood}.${o.line ?? 0}`)}”</p>${all.length ? give(all) : `<p class="small">${t('guest.none')}</p>`}${this.card?.missed ? `<p class="small tipline way">${icon('ui_hand', 26)}${this.panels.way(o.mood!)}</p>` : ''}${hint ? `<div class="box y"><b>${t('mood.' + o.mood)}</b><p class="small">${t('hint.' + o.mood)}</p>${giving(o.mood!).filter((r) => c.recipes.includes(r)).map((r) => make(r.id)).join('')}</div>` : `<button class="mini" data-a="hint" data-v="">${icon('ui_book', 28)}${t('guest.hint')}</button>`}`
    } else {
      const step = c.missingStep(o), wants = [...new Set(c.wants(o).map((p) => p.recipe))]
      body = `<p>“${t(o.pal ? 'ask.pal' : 'ask.' + o.kind, { x: this.wantText(o) })}”</p>` + (ok.length ? give(ok) : step === 'making' ? `<p class="small">${t('guest.making')}</p>` : step === 'full' ? `<p class="small">${t('toast.shelf')}</p>` : wants.map(make).join(''))
      if (o.recipe && recipe(o.recipe).season !== undefined) body += `<p class="small tipline">${icon('ui_petal', 24)}${t('season.rule', { s: this.panels.seasonName(recipe(o.recipe).season) })}</p>`
    }
    return `<div class="pick" style="left:${x}px"><div class="row sp"><b>${t('cust.' + o.customer)}${o.wish ? icon('ui_star', 28) : ''}</b><button class="mini" data-a="unpop" data-v="" aria-label="${t('close')}">×</button></div>${body}${c.canSwap(i) ? `<button class="mini" data-a="swap" data-v="">${icon('ui_swap', 28)}${t('guest.swap')}</button>` : ''}</div>`
  }
  renderLayer() {
    const top = this.stack.at(-1), p = this.panels
    this.el.classList.toggle('calm', this.core.settings.reducedMotion); this.el.classList.toggle('asleep', top === 'night')
    if (!top) { this.keys.layer = ''; this.layer.innerHTML = ''; return }
    const old = this.layer.querySelector('.scroll')?.scrollTop ?? 0, same = this.keys.layer === top, game = this.screen as 'drop' | 'blocks'
    const html = { codex: () => p.codex(), decor: () => p.decor(), settings: () => p.settings(this.core.canRestart && this.screen === 'shop'), closing: () => p.closing(), morning: () => p.morning(), story: () => p.story(), intro: () => p.intro(), basket: () => p.basketPanel(), money: () => p.moneyPanel(), sureReset: () => p.sure('sure.reset', p.scope('reset'), 'reset', 'sure.resetYes'), sureDay: () => p.sure('sure.day', p.scope('day'), 'restart', 'sure.dayYes'), lot: () => p.lotPanel(), board: () => p.board(), festival: () => p.festival(), feast: () => p.feastPanel(), over: () => p.over(game), rules: () => p.rules(game), sureRun: () => p.sure('sure.run', t('sure.runDesc'), 'round', 'sure.runYes', this.screen), night: () => p.night(), merge: () => p.merge(this.pair?.[0] ?? 0), guide: () => p.guidePanel(), opening: () => p.opening(), road: () => p.road(), seasoncard: () => p.seasonCard(), ending: () => p.ending() }[top]()
    const f = same ? (document.activeElement as HTMLElement | null) : null, sel = f && this.layer.contains(f) && f.dataset.a ? `[data-a="${f.dataset.a}"][data-v="${f.dataset.v ?? ''}"]` : ''
    this.layer.innerHTML = html; this.keys.layer = top
    if (same) { const q = this.layer.querySelector<HTMLElement>('.panel'); if (q) q.style.animation = 'none'; const sc = this.layer.querySelector('.scroll'); if (sc) sc.scrollTop = old; if (sel) this.layer.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true }) }
  }

  // ---- every frame: combo timer, end of the day, and the first-minute coach ----
  tick() {
    const c0 = this.core, s = c0.s, now = performance.now()
    if (this.dayEndsAt && now > this.dayEndsAt && !this.stack.length && this.screen === 'shop' && !this.moving) {
      // Everybody is served and one small task is still within reach: the shop stays open a little longer, and says so without stopping anything.
      const left = s.town.tasks.filter((q) => !q.done), q = left[0]
      if (c0.settings.tips && this.heldDay !== s.day && s.day > 1 && left.length === 1 && ['harvest', 'swipe', 'craft'].includes(q.kind)) {
        this.heldDay = s.day; this.dayEndsAt = now + BAL.lastTaskSec * 1000
        this.note(`<button class="note" data-a="closenow" data-v="">${icon(taskIcon[q.kind], 54)}<span><small>${t('tips.lastTask', { n: BAL.lastTaskSec })}</small>${taskText(q)} ${q.have}/${q.goal}</span><b>${t('tips.closeNow')} ›</b></button>`)
      } else { this.dayEndsAt = 0; this.note(''); this.core.closeShop() }
    }
    if (this.dayEndsAt && this.heldDay === s.day && this.dayEndsAt > now + 1500 && s.town.tasks.every((q) => q.done)) { this.note(''); this.dayEndsAt = now + 1500 }
    // Growing and patience change without any event, so the buttons that depend on them are checked here.
    if (s.phase === 'SERVICE' && this.screen === 'shop' && now > this.pulseAt) { this.pulseAt = now + 200; const to = this.receiver(), n = this.core.growing.length, key = `${n}/${s.orders[to]?.uid ?? -1}/${s.plots.filter((p) => p.crop).length}/${Math.floor(now / 6000)}`; if (key !== this.pulseKey) { this.pulseKey = key; if (this.watering && !n) this.setWater(false); else { this.renderHud(); if (this.watering) this.renderPop() } } }
    if (this.stack.at(-1) === 'opening' && now - this.pageAt > 4200) this.turnPage()
    if (now > this.guideAt && c0.town.finished && !c0.save.seen.includes('ending') && (this.screen === 'shop' || this.screen === 'town') && s.phase !== 'MORNING' && !this.stack.length && !this.card && !this.moving && !this.party && !this.busy) { c0.meet('ending'); this.open('ending'); this.sound.fanfare(); track('ending', { day: s.day }); this.host.save() }
    if (now > this.guideAt) { this.guideAt = now + 250; this.explain() }
    const cb = this.core.combo, bar = this.hud.children[7] as HTMLElement
    this.put('streak', bar, cb.n && s.phase === 'SERVICE' ? `<div class="pill"><span>${t('combo.next', { n: cb.n, m: cb.mult.toFixed(1) })}</span><div class="bar"><i style="width:${Math.ceil(cb.left / BAL.comboSec * 20) * 5}%"></i></div></div>` : '')
    const step = this.moving || this.party || this.stack.length || this.card || this.lock ? null : this.lesson()
    this.coach.hidden = !step; if (!step) { this.hand.hidden = true; this.keys.coach = ''; return }
    if (step.text !== this.keys.coach) { this.keys.coach = step.text; this.coach.textContent = step.text; this.coachAt = now }
    this.coach.style.left = step.at[0] + 'px'; this.coach.style.top = step.at[1] + 'px'
    // Words at once, the hand only for someone who has been still for five seconds.
    const idle = now - Math.max(this.touchedAt, this.coachAt) - 5000, path = step.path; this.hand.hidden = idle < 0 || !path; if (idle < 0 || !path) return
    if (!this.hand.innerHTML) this.hand.innerHTML = icon('ui_hand', 86)
    const k = (idle / 1900) % 1, e = k < 0.12 ? 0 : k > 0.82 ? 1 : (1 - Math.cos(((k - 0.12) / 0.7) * Math.PI)) / 2, [a, b] = [path[0], path[1] ?? path[0]], tap = this.core.settings.reducedMotion ? 0 : path.length === 1 ? Math.abs(Math.sin(k * Math.PI * 2)) * 12 : 0, low = a[1] > 560
    this.hand.style.transform = `translate(${a[0] + (b[0] - a[0]) * e - (low ? 48 : 28)}px,${a[1] + (b[1] - a[1]) * e + (low ? -104 - tap : tap - 4)}px) rotate(${low ? 180 : 0}deg)`
  }
  private guideAt = 0; private pageAt = 0
  /** Three pictures for a new save. They turn by themselves, so the shop still opens without a single press. */
  tale() { this.panels.page = 0; this.pageAt = performance.now(); this.open('opening') }
  private turnPage(end = false) {
    this.pageAt = performance.now(); if (!end && ++this.panels.page < TALE) { this.renderLayer(); return }
    this.core.meet('opening'); this.touchedAt = performance.now(); this.stack = this.stack.filter((x) => x !== 'opening'); this.renderLayer(); this.renderHud(); this.host.save(); this.play()
  }
  private showSeason(n: number) { this.panels.season = n; this.open('seasoncard') }
  /** The first order of each kind explains itself, once per save, and never in the middle of a swipe. */
  private explain() {
    const c = this.core, s = c.s; if (this.screen !== 'shop' || s.phase !== 'SERVICE' || this.stack.length || this.card || this.lock || this.moving || this.held || this.scene.busy) return
    if (s.town.season > 0 && c.meet('season/' + s.town.season)) { this.showSeason(s.town.season); return }
    const o = s.orders.find((x) => x && !x.first && s.guest - (x.arrivedAt ?? 0) > 900 && !c.save.seen.includes(kindOf(x))); if (!o) return
    const k: Guide = kindOf(o); c.meet(k); this.panels.guide = k; this.sound.tap(); this.open('guide'); this.host.save()
  }
  /** Onto the shelf, then to the guest. The shelf keeps its line a moment longer than the gift needs to land. */
  private handOver(who: number): { path?: [number, number][]; text: string; at: [number, number] } | null {
    const s = this.core.s, slot = s.shelf.findIndex(Boolean), beside: [number, number] = [650, 280]
    if (slot >= 0 && performance.now() - this.shelvedAt < 2400) return { path: [[slotX(slot), slotY(slot)]], text: t('coach.shelf'), at: beside }
    if (who >= 0 && this.core.matches(who).length) return { path: this.spot('[data-a=deliver]'), text: t('coach.deliver'), at: [780, 566] }
    return Object.values(s.jobs).some((j) => j.length) ? { text: t('coach.wait'), at: beside } : null
  }
  private spot(sel: string): [number, number][] | undefined { const b = this.el.querySelector(sel); if (!b) return; const r = b.getBoundingClientRect(), o = this.el.getBoundingClientRect(), k = 1280 / o.width; return [[(r.left + r.width / 2 - o.left) * k, (r.top + r.height / 2 - o.top) * k]] }
  /** Read from what is really there, so a reload or an odd order of doing things never leaves the player stuck. */
  private lesson(): { path?: [number, number][]; text: string; at: [number, number] } | null {
    const c = this.core, s = c.s, garden: [number, number] = [270, 222], tray: [number, number] = [716, 566 - 22]
    if (this.screen === 'town') { const post = !s.town.lots.post; return post ? { path: [[TOWN_POS.post[0] + 114, TOWN_POS.post[1] + 150]], text: t(c.town.canBuild('post') ? 'coach.post' : 'coach.postLater', { n: num(TOWN.lots[0].coins), m: TOWN.lots[0].petals }), at: [394, 348] } : null }
    if (this.screen !== 'shop' || s.phase !== 'SERVICE') return null
    if (s.town.open && !s.town.visited && (s.day > 1 || c.town.canBuild('post'))) return { path: this.spot('[data-v=town]'), text: t('coach.town'), at: [960, 104] }
    if (s.tutorial >= 9) return null
    const row = (l: number[]): [number, number][] => { const r = l.filter((i) => Math.floor(i / 4) === Math.floor(l[0] / 4)); return r.length > 1 ? [[plotX(r[0]), plotY(r[0])], [plotX(r.at(-1)!), plotY(r[0])]] : [[plotX(r[0]), plotY(r[0])]] }
    const ripe = s.plots.map((_, i) => i).filter((i) => i < s.plotCount && c.stage(i) === 'ripe'), tab = (d: string): { path?: [number, number][] } => ({ path: this.spot(`[data-a=drawer][data-v=${d}]`) })
    if (s.tutorial < 4) {
      const who = s.orders.findIndex((o) => o?.recipe === 'spring_posy'); if (who < 0) return null
      const last = this.handOver(who); if (last) return last
      if (c.canCraft(recipe('spring_posy'))) return this.drawer === 'recipe' ? { path: this.spot('[data-a=craft][data-v=spring_posy]'), text: t('coach.craft'), at: tray } : { ...tab('recipe'), text: t('coach.recipes'), at: tray }
      return ripe.length ? { path: row(ripe), text: t('coach.harvest'), at: garden } : null
    }
    // The last two steps are always spelled out: onto the shelf, then to the guest.
    const finish = () => {
      const who = c.nextGuest(), last = this.handOver(who), make = this.wanted().find((r) => c.canCraft(recipe(r))); if (last) return last
      if (make) return this.drawer === 'recipe' ? { path: this.spot(`[data-a=craft][data-v=${make}]`), text: t('coach.make'), at: tray } : { ...tab('recipe'), text: t('coach.recipes'), at: tray }
      return pick()
    }
    const pick = () => (ripe.length ? { path: row(ripe), text: t('coach.ripe'), at: garden } : null)
    if (s.tutorial >= 7) return finish()
    const cost = crop('strawberry').seed, empty = s.plots.map((_, i) => i).filter((i) => i < s.plotCount && c.stage(i) === 'empty')
    if (s.tutorial < 6) {
      if (s.coins < cost || !c.seedOpen('strawberry')) return s.day > 1 ? finish() : null
      if (!empty.length) return pick()
      if (this.seedId !== 'strawberry') return this.drawer === 'seed' ? { path: this.spot('[data-a=seed][data-v=strawberry]'), text: t('coach.seed'), at: tray } : { ...tab('seed'), text: t('coach.seeds'), at: tray }
      return { path: row(empty), text: t('coach.plant', { n: cost }), at: garden }
    }
    if (empty.length < 2) return s.day > 1 ? pick() : null
    return !this.scene.swiping && s.coins >= 10 ? { path: this.spot('[data-a=again]'), text: t('coach.again'), at: [250, 566] } : null
  }
}
