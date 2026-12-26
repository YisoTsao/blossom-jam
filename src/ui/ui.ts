import './style.css'
import { icon } from '../assets'
import type { Sound } from '../audio'
import { BAL, CROPS, CUSTOMERS, DECOR, MOODS, RECIPES, basePrice, crop, decorItem, recipe } from '../core/data'
import type { Game } from '../core/game'
import { LOTS, TOWN, type LotId, type TownEvent } from '../core/town'
import type { DecorSlot, GameEvent, Order } from '../core/types'
import { locale, productName, setLocale, t } from '../i18n'
import { track, type Platform } from '../platform'
import { AGAIN_X, RECIPE_Y, SEED_Y, custX, jobPos, plotX, plotY, recipeX, seedX, slotX, slotY } from '../scenes/layout'
import type { Screen } from '../scenes/base'
import type { SceneUI, ShopScene } from '../scenes/ShopScene'
import { Places } from './places'

type Overlay = 'codex' | 'decor' | 'settings' | 'closing' | 'morning' | 'story' | 'basket' | 'night' | 'dew' | 'sureReset' | 'sureDay' | 'lot' | 'board' | 'festival' | 'over' | 'sureRun'
/** Moves between screens; main.ts owns the scenes. */
export interface Nav { load(s: Screen): Promise<void>; show(s: Screen): void; restart(g: 'drop' | 'blocks'): void; shaken(): void; season(n: number): Promise<void>; refresh(): void; blocksChanged(): void }
/** Reading these must cost nothing: growth, crafting, patience and combo wait. */
const PAUSES: Overlay[] = ['codex', 'decor', 'settings', 'dew', 'sureReset', 'sureDay']
const CLOSABLE: Overlay[] = [...PAUSES, 'lot', 'board', 'festival', 'sureRun']
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const num = (n: number) => n.toLocaleString('en-US')

/** HUD and panels in HTML, laid over the canvas in the same 1280x720 space. */
export class UI implements SceneUI {
  private seedId = 'daisy'
  private stack: Overlay[] = []
  private pick: number | null = null
  private sellSlot: number | null = null
  private stories: { customer: string; step: number; gift?: string }[] = []
  private basket: { dew: number; coins: number } | null = null
  private tab = { codex: 'crops', decor: 'grow' as string }
  private busy = false; private dewNeed = 0
  private lock: { plot: number } | 'shelf' | null = null; private lockT = 0
  private dayEndsAt = 0
  private shown = { coins: -1, hearts: -1, dew: -1 }
  private hud: HTMLElement; private layer: HTMLElement; private pop: HTMLElement; private hand: HTMLElement; private coach: HTMLElement; private toasts: HTMLElement
  private swept = false; private handAt = 0; private keys: Record<string, string> = {}
  scene!: ShopScene; nav!: Nav
  screen: Screen = 'shop'; private places: Places; private place: HTMLElement; private moving = false; private playingNow = false
  constructor(private el: HTMLElement, private core: Game, private sound: Sound, private platform: Platform, private saveNow: () => void, private wipe: () => void) {
    el.dataset.screen = 'shop'; this.places = new Places(core)
    el.innerHTML = '<div id="hud"></div><div id="place"></div><div id="toasts" aria-live="polite"></div><div id="pop"></div><div class="hand" hidden></div><div class="coach" hidden></div><div id="layer"></div><div class="fade" hidden></div>'
    ;[this.hud, this.place, this.toasts, this.pop, this.hand, this.coach, this.layer] = [...el.children] as HTMLElement[]
    const turn = document.createElement('div'); turn.className = 'turn'; document.getElementById('root')!.append(turn)
    // Seeds and recipes answer on press, so a counter refresh between press and release can never swallow the tap.
    const quick = ['seed', 'craft', 'again'], hit = (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('[data-a]'); return b && !(b as HTMLButtonElement).disabled ? b : null }
    el.addEventListener('pointerdown', (e) => { const b = hit(e); if (b && e.button === 0 && quick.includes(b.dataset.a!)) { this.sound.unlock(); this.act(b.dataset.a!, b.dataset.v ?? '', b) } })
    el.addEventListener('click', (e) => { const b = hit(e); if (b && (e.detail === 0 || !quick.includes(b.dataset.a!))) { this.sound.unlock(); this.act(b.dataset.a!, b.dataset.v ?? '', b) } })
    el.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; const s = this.core.s.settings; if (i.name === 'music' || i.name === 'sfx') { s[i.name] = Number(i.value) / 100; this.sound.unlock(); this.sound.setVolumes(s.music, s.sfx); if (i.name === 'sfx') this.sound.tap() } })
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (this.pick !== null) this.closePick(); else if (this.stack.length && CLOSABLE.includes(this.stack.at(-1)!)) this.close() } })
    core.on((e) => this.onEvent(e)); core.town.on((e) => this.onTown(e))
    this.refreshText()
  }
  refreshText() { document.querySelector('.turn')!.innerHTML = icon('ui_rotate', 120) + `<span>${t('rotate')}</span>`; document.title = t('title'); this.keys = {}; this.shown = { coins: -1, hearts: -1, dew: -1 }; this.renderHud(); this.placeHud(); this.renderLayer() }

  // ---- what the scene asks ----
  seed() { return this.seedId }
  paused() { return this.stack.length > 0 || this.pick !== null || this.screen !== 'shop' }
  /** True while a panel covers the current screen. */
  blocked() { return this.stack.length > 0 || this.moving }
  tapped() { this.sound.unlock(); if (this.lock) this.showLock(null); if (this.pick !== null) this.closePick() }
  swipeEnded() { this.swept = true }
  toast(msg: string, ic = '') { this.toasts.innerHTML = `<div class="toast">${ic}${esc(msg)}</div>`; clearTimeout(this.toastT); this.toastT = window.setTimeout(() => (this.toasts.innerHTML = ''), 2300) }
  private toastT = 0
  combo(n: number, x: number, y: number) { const d = document.createElement('div'); d.className = 'combo'; d.textContent = '×' + n; d.style.left = x + 'px'; d.style.top = y + 'px'; this.el.insertBefore(d, this.pop); setTimeout(() => d.remove(), 700) }
  sellButton(i: number | null) { this.sellSlot = i; this.renderPop() }
  private wantText(o: Order) { const w = this.core.wants(o); return w.length ? [...new Set(w.map((p) => productName(p.recipe, p.tier)))].join(' + ') : '' }
  /** Says which step is missing before this order can be handed over, and points at it. */
  hintFor(o: Order) {
    const step = this.core.missingStep(o)
    if (step === 'shelve') { this.toast(t('toast.shelve')); this.scene.glowShelf(); return }
    if (step === 'making') { this.toast(t('toast.making')); return }
    if (o.kind === 'mood') { this.toast(t('toast.mood')); this.pulse('[data-a=open][data-v=codex]'); return }
    const w = this.core.wants(o)[0]
    this.pulse(`[data-a=craft][data-v=${w.recipe}]`)
    this.toast(w.tier === 2 ? t('morning.merge') : t('toast.make', { x: productName(w.recipe) }))
  }
  private pulse(sel: string) { const c = this.hud.querySelector<HTMLElement>(sel); if (!c) return; c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse') }
  /** A small button over something locked, saying what opens it. Tapping it goes to the Grow page. */
  lockAt(i: number) { this.showLock({ plot: i }) }
  showLock(l: { plot: number } | 'shelf' | null) { this.lock = l; clearTimeout(this.lockT); if (l) this.lockT = window.setTimeout(() => this.showLock(null), 3500); this.renderPop() }
  pickFor(slot: number) { this.pick = slot; this.renderPop() }
  private closePick() { this.pick = null; this.renderPop() }

  // ---- overlays ----
  open(o: Overlay) { this.pick = null; this.sellSlot = null; if (!this.stack.includes(o)) this.stack.push(o); this.lock = null; this.renderPop(); this.renderLayer(); this.play() }
  close() { this.stack.pop(); this.renderLayer(); this.saveNow(); this.play() }
  /** Tells the host site when real play starts and stops, once per change. */
  play() {
    const run = this.screen === 'drop' || this.screen === 'blocks' ? this.core.s.town.runs[this.screen] : null
    const on = !this.stack.length && !this.moving && (this.screen === 'shop' ? this.core.s.phase === 'SERVICE' : !!run && !run.over)
    if (on !== this.playingNow) { this.playingNow = on; if (on) this.platform.gameplayStart(); else this.platform.gameplayStop() }
  }

  // ---- moving between screens ----
  async go(to: Screen) {
    if (this.moving || to === this.screen) return
    const c = this.core.town, s = this.core.s, fade = this.el.querySelector<HTMLElement>('.fade')!
    this.moving = true; this.scene.select(-1); this.showLock(null); this.closePick(); this.play(); fade.hidden = false; void fade.offsetWidth; fade.classList.add('on')
    const slow = new Promise((r) => setTimeout(r, s.settings.reducedMotion ? 60 : 260))
    if (to === 'town') { if (!s.town.visited) track('town_visited'); s.town.visited = true }
    if (to === 'drop' && (!s.town.runs.drop || s.town.runs.drop.over)) c.startDrop()
    if (to === 'blocks' && (!s.town.runs.blocks || s.town.runs.blocks.over)) c.startBlocks()
    const clear = () => { fade.classList.remove('on'); setTimeout(() => { if (!this.moving) fade.hidden = true }, 300) }
    try { await Promise.all([slow, this.nav.load(to)]) } catch { this.moving = false; clear(); this.toast(t('toast.load')); this.play(); return } // offline: stay where we are
    this.stack = []; this.screen = to; this.el.dataset.screen = to; this.nav.show(to); this.moving = false
    if (to === 'shop') this.resume(); else this.renderLayer()
    this.renderHud(); this.placeHud(); this.saveNow(); this.play(); clear()
  }
  placeHud() { if (this.screen === 'shop') { this.put('place', this.place, ''); return } this.put('place', this.place, this.places.hud(this.screen)) }
  private onTown(e: TownEvent) {
    switch (e.type) {
      case 'opened': if (this.el.dataset.screen === 'shop') { track('town_opened'); setTimeout(() => { if (this.screen !== 'shop' || this.stack.length) return; this.toast(t('town.fresh'), icon('ui_map', 38)); this.pulse('[data-v=town]') }, 2600) } break
      case 'questDone': this.toast(t('quest.done'), icon('ui_check', 34)); break
      case 'built': this.sound.fanfare(); track('town_built', { lot: e.lot, level: e.level }); this.close(); if (this.core.town.finished) setTimeout(() => { if (this.screen === 'town' && !this.stack.length) { this.platform.happytime(); this.sound.fanfare(); this.open('festival') } }, 1800); break
      case 'poor': this.sound.no(); if (e.what === 'dew') { this.dewNeed = TOWN.powerDew; this.open('dew') } else this.toast(t('toast.' + e.what)); break
      case 'over': this.places.newBest = e.best; track('round_over', { game: e.game, score: this.core.s.town.runs[e.game]!.score }); setTimeout(() => { if (this.screen === e.game && this.core.s.town.runs[e.game]?.over) { this.sound.fanfare(); this.open('over') } }, 1100); this.play(); break
      case 'petals': if (e.from === 'quest' || e.from === 'blocks' || e.from === 'drop') this.sound.dew(); break
    }
    this.placeHud(); this.renderHud()
  }
  get basketWaiting() { return !!this.basket }
  offerBasket(b: { dew: number; coins: number }) { this.basket = b; track('offline_return'); this.open('basket') }
  resume() { const p = this.core.s.phase; if (p === 'CLOSING') this.stack.unshift('closing'); if (p === 'MORNING') this.stack.unshift('morning'); this.renderLayer() }

  private onEvent(e: GameEvent) {
    const s = this.core.s
    switch (e.type) {
      case 'harvested': track('first_harvest'); break
      case 'craftStarted': track('first_craft'); break
      case 'partial': this.toast(t('toast.partial')); break
      case 'refused': { const o = s.orders[e.slot]; if (o) this.toast(t('toast.wrong', { x: this.wantText(o) })); break }
      case 'rescue': this.toast(t('toast.rescue', { n: e.coins }), icon('ui_coin', 34)); break
      case 'planted': if (e.crop === 'strawberry' && s.tutorial >= 4 && s.tutorial < 6) s.tutorial = 6; break
      case 'delivered':
        track('first_delivery'); if (e.order.kind === 'mood') track('mood_order_result', { mood: e.order.mood, right: e.result === 'right', step: s.day })
        s.tutorial = Math.max(s.tutorial, 4); if (e.featured) this.toast(t('toast.featured'), icon('mood_' + this.core.featured, 34))
        this.saveNow()
        if (this.core.dayFinished) this.dayEndsAt = Date.now() + 2100
        break
      case 'merged': track('merge_done'); break
      case 'story': this.stories.push(e); break
      case 'sticker': this.toast(t('toast.sticker'), icon('mood_' + e.mood, 36)); this.sound.fanfare(); break
      case 'blocked':
        this.sound.no()
        if (e.reason === 'dew') break // the button that asked opens the help panel
        if (e.reason === 'seed') { const id = e.crop ?? this.seedId; this.shake(`[data-a=seed][data-v=${id}]`); this.toast(t('toast.seed', { n: crop(id).seed }), icon('ui_coin', 34)); break }
        this.toast(e.reason === 'ingredients' ? t('toast.ingredients', { x: this.missing }) : t('toast.' + e.reason)); break
      case 'phase':
        this.saveNow()
        if (e.phase === 'CLOSING') { track('day_complete', { day: s.day }); this.platform.happytime(); this.sound.play('night'); this.sound.fanfare(); this.open('closing'); if (this.stories.length) this.open('story') }
        if (e.phase === 'MORNING') { this.sound.play('day'); this.stack = []; this.open('morning') }
        if (e.phase === 'SERVICE') { this.stack = []; this.renderLayer(); this.play() }
        break
      case 'decor': if (e.bought) { track('decor_bought', { id: e.id }); this.sound.deliver(true); if (this.core.completeTheme() && decorItem(e.id).theme === this.core.completeTheme()) this.toast(t('decor.setDone')) } else this.sound.tap(); this.saveNow(); this.renderLayer(); break
      case 'upgraded': this.sound.fanfare(); this.saveNow(); this.renderLayer(); break
    }
    this.renderHud()
  }
  private missing = ''

  private act(a: string, v: string, b: HTMLElement) {
    const c = this.core, s = c.s
    if (this.busy) return
    switch (a) {
      case 'seed': this.seedId = v; this.sound.tap(); this.renderHud(); break
      case 'again': {
        if (this.paused()) break
        const r = c.replantAll(); if (!r.planted) { if (!r.missed) this.sound.no(); break }
        this.sound.tap(); this.floatCost(r.cost)
        if (r.missed) this.toast(t('toast.again', { a: r.planted, b: r.missed }), icon('ui_coin', 34))
        if (s.tutorial === 6) s.tutorial = 7
        this.renderHud(); break
      }
      case 'craft': {
        if (this.paused()) { if (this.pick !== null) this.closePick(); else return }
        const r = recipe(v); this.missing = Object.entries(r.inputs).filter(([k, n]) => (s.inventory[k] ?? 0) < n).map(([k, n]) => `${t('crop.' + k)} ×${n - (s.inventory[k] ?? 0)}`).join(locale() === 'zh' ? '、' : ', ')
        if (!c.craft(v)) this.shake(b)
        this.renderHud(); break
      }
      case 'sell': if (this.sellSlot !== null) { const i = this.sellSlot; this.scene.select(-1); c.sellShelf(i) } break
      case 'give': { const slot = this.pick; this.closePick(); if (slot !== null) c.deliver(slot, Number(v)); break }
      case 'unpick': this.closePick(); break
      case 'lock': this.sound.tap(); this.tab.decor = 'grow'; this.open('decor'); break
      case 'dewhelp': this.sound.tap(); this.dewNeed = 0; this.open('dew'); break
      case 'book': this.sound.tap(); this.tab.codex = 'moods'; this.open('codex'); break
      case 'open': this.sound.tap(); if (v === 'decor' && this.tab.decor === 'grow' && s.day === 1) this.tab.decor = 'cloth'; this.open(v as Overlay); break
      case 'close': this.sound.tap(); if (this.stack.at(-1) === 'story') { this.stories.shift(); if (this.stories.length) { this.renderLayer(); break } } this.close(); break
      case 'tab': { const [k, x] = v.split('.'); this.tab[k as 'codex' | 'decor'] = x; this.sound.tap(); this.renderLayer(); break }
      case 'decor': c.chooseDecor(v); break
      case 'grow': if (v === 'plots') c.buyPlots(); else if (v === 'shelf') c.buyShelf(); else c.buyStation(v as 'bench' | 'pot'); break
      case 'go': this.sound.tap(); void this.go(v as Screen); break
      case 'lot': this.sound.tap(); this.places.lot = v as LotId; this.open('lot'); break
      case 'build': if (LOTS.includes(v as LotId)) { c.town.build(v as LotId); this.saveNow() } break
      case 'claim': c.town.claim(Number(v)); this.saveNow(); this.renderLayer(); break
      case 'season': this.sound.tap(); void this.turnSeason(); break
      case 'round': { const g = v as 'drop' | 'blocks'; if (g === 'drop') c.town.startDrop(); else c.town.startBlocks(); this.stack = []; this.nav.restart(g); this.renderLayer(); this.placeHud(); this.saveNow(); this.play(); break }
      case 'power': if (c.town.power(v as 'drop' | 'blocks')) { if (v === 'drop') this.nav.shaken(); else { this.sound.merge(); this.nav.blocksChanged() } this.placeHud(); this.saveNow() } break
      case 'night': void this.goodnight(); break
      case 'start': this.sound.tap(); c.openShop(); break
      case 'tip': c.takeTip(); break
      case 'dew': this.spend(v as 'sprinkler' | 'tip' | 'basket'); break
      case 'basket': c.claimBasket(this.basket!, false); this.basket = null; this.sound.fanfare(); this.close(); break
      case 'toggle': { const k = v as 'reducedMotion' | 'highContrast'; s.settings[k] = !s.settings[k]; document.documentElement.classList.toggle('calm', s.settings.reducedMotion); this.scene.syncAll(); this.sound.tap(); this.renderLayer(); break }
      case 'lang': s.settings.locale = v as 'en' | 'zh'; setLocale(s.settings.locale); this.scene.syncAll(); this.refreshText(); break
      case 'ask': this.sound.tap(); this.open(v as Overlay); break
      case 'reset': this.wipe(); break
      case 'restart': this.sound.tap(); c.restartDay(); this.saveNow(); break
    }
  }
  private shake(x: string | HTMLElement) { const b = typeof x === 'string' ? this.hud.querySelector<HTMLElement>(x) : x; if (!b) return; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake') }
  private floatCost(n: number) { const d = document.createElement('div'); d.className = 'combo cost'; d.innerHTML = `−${n}${icon('ui_coin', 30)}`; d.style.left = AGAIN_X + 'px'; d.style.top = SEED_Y - 80 + 'px'; this.el.insertBefore(d, this.pop); setTimeout(() => d.remove(), 1100) }
  /** Every dewdrop button: spend when possible, otherwise explain where dewdrops come from. */
  private spend(spot: 'sprinkler' | 'tip' | 'basket') {
    const c = this.core, need = { sprinkler: BAL.sprinklerDew, tip: BAL.tipDew, basket: BAL.basketTripleDew }[spot]
    if (c.s.dew < need) { this.sound.no(); this.dewNeed = need; this.open('dew'); return }
    if (spot === 'sprinkler') c.useSprinkler()
    if (spot === 'tip') c.doubleTip()
    if (spot === 'basket' && this.basket && c.claimBasket(this.basket, true)) { this.basket = null; this.sound.fanfare(); this.close() }
    this.renderHud(); this.renderLayer()
  }
  private async turnSeason() {
    if (!this.core.town.finished || this.moving) return
    this.stack = []; this.moving = true; this.renderLayer(); const fade = this.el.querySelector<HTMLElement>('.fade')!; fade.hidden = false; void fade.offsetWidth; fade.classList.add('on')
    try { await Promise.all([new Promise((r) => setTimeout(r, 420)), this.nav.season(this.core.s.town.season + 1)]); this.core.town.nextSeason(); this.nav.refresh(); this.sound.fanfare(); this.saveNow() } catch { this.toast(t('toast.load')) }
    this.moving = false; this.placeHud(); fade.classList.remove('on'); setTimeout(() => (fade.hidden = true), 300)
  }
  private async goodnight() {
    this.busy = true; this.stack = ['night']; this.renderLayer(); this.scene.setTone('night')
    if (this.platform.adsAvailable && this.core.s.day >= 3) { await this.platform.requestAd('midgame', () => this.sound.setAdMute(true)); this.sound.setAdMute(false) }
    await new Promise((r) => setTimeout(r, 2600)); this.busy = false; this.core.nextDay()
  }

  // ---- rendering ----
  private put(key: string, host: HTMLElement, html: string) { if (this.keys[key] === html) return false; this.keys[key] = html; host.innerHTML = html; return true }
  renderHud() {
    const c = this.core, s = c.s
    if (!this.hud.children.length || !this.keys.frame) { this.keys.frame = '1'; this.hud.innerHTML = '<div class="hud" style="left:14px"></div><div class="hud" style="left:50%;transform:translateX(-50%)"></div><div class="hud" style="right:8px;gap:0;top:0"></div><div class="tray"></div><div class="chips"></div><div class="streak"></div>' }
    const [res, day, btn, tray, chips] = [...this.hud.children] as HTMLElement[]
    const shown = this.shown, now = { coins: s.coins, hearts: s.hearts, dew: s.dew }
    if (now.coins !== shown.coins || now.hearts !== shown.hearts || now.dew !== shown.dew) {
      const pill = (k: 'coins' | 'hearts' | 'dew', ic: string, tag = 'div', x = '') => `<${tag} ${x} class="pill ${shown[k] >= 0 && now[k] > shown[k] ? 'bump' : ''}" aria-label="${k === 'dew' ? t('dew.how') : k}">${icon(ic, 40)}<span>${num(now[k])}</span></${tag}>`
      this.put('res', res, pill('coins', 'ui_coin') + pill('hearts', 'ui_heart') + pill('dew', 'ui_dew', 'button', `data-a="dewhelp" title="${t('dew.how')}"`)); this.shown = now
    }
    this.put('day', day, `<div class="pill day"><span>${t('day', { n: s.day })}</span>${s.phase === 'SERVICE' ? `<span class="dots" aria-label="${s.ordersDone}/${c.total}">${Array.from({ length: c.total }, (_, i) => `<i class="${i < s.ordersDone ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div>`)
    this.put('btn', btn, (s.town.open ? `<button class="top" data-a="go" data-v="town" aria-label="${t('town')}" title="${t('town')}">${icon('ui_map', 42)}<span>${t('town')}</span>${c.town.waiting ? '<i class="dot"></i>' : ''}</button>` : '') + (['codex', 'decor', 'settings'] as const).map((k) => `<button class="top" data-a="open" data-v="${k}" aria-label="${t(k)}" title="${t(k)}">${icon({ codex: 'ui_book', decor: 'ui_decor', settings: 'ui_gear' }[k], 42)}<span>${t(k)}</span></button>`).join(''))
    if (!c.crops.some((x) => x.id === this.seedId)) this.seedId = 'daisy'
    this.put('tray', tray, CROPS.map((x) => x.unlockDay <= s.day ? `<button class="card ${this.seedId === x.id ? 'on' : ''} ${s.coins < x.seed ? 'poor' : ''}" data-a="seed" data-v="${x.id}" aria-label="${t('crop.' + x.id)}, ${t('codex.seed', { n: x.seed })}" title="${t('crop.' + x.id)}">${icon('item_' + x.id, 54)}<i class="count">${s.inventory[x.id] ?? 0}</i><b>${icon('ui_coin', 22)}${x.seed}</b></button>` : `<div class="card locked" title="${t('day', { n: x.unlockDay })}">${icon('ui_lock', 40)}</div>`).join('') + `<button class="card again" data-a="again" aria-label="${t('replant')}" title="${t('replant')}">${icon('ui_again', 56)}</button>`)
    const order = [...RECIPES].sort((a, b) => (a.station === b.station ? a.unlockDay - b.unlockDay : a.station === 'bench' ? -1 : 1))
    this.put('chips', chips, order.map((r) => r.unlockDay <= s.day ? `<button class="chip ${r.station} ${c.canCraft(r) ? '' : 'dim'}" data-a="craft" data-v="${r.id}" aria-label="${productName(r.id)}" title="${productName(r.id)}">${icon(`prod_${r.id}_1`, Object.keys(r.inputs).length > 1 ? 46 : 60, 'prod')}<span class="need">${Object.entries(r.inputs).map(([k, n]) => { const have = s.inventory[k] ?? 0; return `<span class="${have < n ? 'miss' : ''}">${icon('item_' + k, 22)}${Math.min(have, n)}/${n}</span>` }).join('')}</span></button>` : `<div class="chip locked" title="${t('day', { n: r.unlockDay })}">${icon('ui_lock', 34)}</div>`).join(''))
  }
  private renderPop() {
    const c = this.core, s = c.s
    let h = ''
    if (this.sellSlot !== null && s.shelf[this.sellSlot]) { const p = s.shelf[this.sellSlot]!; h = `<button class="sell" data-a="sell" style="left:${slotX(this.sellSlot)}px;top:${slotY(this.sellSlot) - 38}px">${t('sell')} ${icon('ui_coin', 30)}${Math.floor(basePrice(p.recipe, p.tier) * BAL.quickSellMultiplier)}</button>` }
    if (this.lock) {
      const u = c.plotUpgrade, cost = (n: number) => icon('ui_coin', 28) + num(n)
      const [x, y, k, v] = this.lock === 'shelf' ? [slotX(5) + 44, slotY(4) - 30, 'lock.shelf', { n: '' }] as const : [Math.max(170, plotX(this.lock.plot)), plotY(this.lock.plot) - 40, u && this.lock.plot < u.to ? 'lock.expand' : 'lock.first', { n: '', a: u?.to ?? 0 }] as const
      h += `<button class="sell lock" data-a="lock" style="left:${x}px;top:${y}px">${icon('ui_lock', 32)}${t(k, v)}${cost(this.lock === 'shelf' ? BAL.shelfUpgrade : u?.price ?? 0)}<b>›</b></button>`
    }
    if (this.pick !== null && s.orders[this.pick]) {
      const seen = new Set<string>(), opts = s.shelf.flatMap((p, i) => { const k = p && p.recipe + p.tier; if (!p || seen.has(k!)) return []; seen.add(k!); return `<button data-a="give" data-v="${i}" aria-label="${productName(p.recipe, p.tier)}, ${recipe(p.recipe).moods.map((m) => t('mood.' + m)).join(', ')}">${icon(`prod_${p.recipe}_${p.tier}`, 74)}<span class="moods">${recipe(p.recipe).moods.map((m) => icon('mood_' + m, 42)).join('')}</span></button>` })
      const w = Math.max(520, Math.min(4, opts.length) * 122 + 40), x = Math.min(1268 - w / 2, custX(this.pick))
      h += `<div class="pick" style="left:${x}px;width:${w}px"><div class="row sp"><span>${t('pick.title')}</span><button class="mini" data-a="book">${icon('ui_book', 34)}${t('pick.book')}</button></div><div class="opts">${opts.join('')}</div></div>`
    }
    this.pop.innerHTML = h
  }
  private pays(spot: string, dew: number, done: boolean, text = t('pay.dew', { n: dew })) {
    if (done) return `<span class="tag">${icon('ui_check', 36)}${t(spot === 'tip' ? 'tip.doubled' : 'pay.done')}</span>`
    return `<button class="btn b ${spot === 'tip' ? 'sm' : ''} ${this.core.s.dew < dew ? 'short' : ''}" data-a="dew" data-v="${spot}">${icon('ui_dew', 32)}${text}</button>`
  }
  renderLayer() {
    const top = this.stack.at(-1)
    // In town only the guests wait: crops and crafts keep going while the player is out.
    this.core.setPaused(this.screen !== 'shop' || this.stack.some((o) => PAUSES.includes(o)), this.screen !== 'shop')
    this.el.classList.toggle('calm', this.core.s.settings.reducedMotion)
    this.el.classList.toggle('asleep', top === 'night')
    if (!top) { this.keys.layer = ''; this.layer.innerHTML = ''; return }
    const old = this.layer.querySelector('.scroll')?.scrollTop ?? 0, same = this.keys.layer === top
    const html = { codex: () => this.codex(), decor: () => this.decorPanel(), settings: () => this.settings(), closing: () => this.closing(), morning: () => this.morning(), story: () => this.story(), basket: () => this.basketPanel(), dew: () => this.dewPanel(), sureReset: () => this.sure('sure.reset', t('sure.resetDesc'), 'reset', 'sure.resetYes'), sureDay: () => this.sure('sure.day', t('set.dayDesc'), 'restart', 'sure.dayYes'), lot: () => this.frame('', this.places.lotPanel(), true, '#B5C9B2'), board: () => this.frame('', this.places.board(), true, '#CFC3E6'), festival: () => this.frame('', this.places.festival(), false, '#F6B8C1'), over: () => this.frame('sm', this.places.over(this.screen as 'drop' | 'blocks'), false, '#FCE8A6'), sureRun: () => this.sure('sure.run', t('sure.runDesc'), 'round', 'sure.runYes', this.screen), night: () => `<div class="night">${icon('ui_moon', 110)}</div>` }[top]()
    this.layer.innerHTML = html; this.keys.layer = top
    if (same) { const p = this.layer.querySelector<HTMLElement>('.panel'); if (p) p.style.animation = 'none'; const sc = this.layer.querySelector('.scroll'); if (sc) sc.scrollTop = old }
  }
  private frame(cls: string, body: string, x = true, color = '') { return `<div class="veil ${x ? '' : 'soft'}"><div class="panel ${cls}" role="dialog" style="${color ? '--c1:' + color : ''}">${x ? `<button class="x" data-a="close" aria-label="${t('close')}">×</button>` : ''}${body}</div></div>` }
  private closing() {
    const c = this.core, s = c.s, st = s.stats, tm = c.tomorrow(), fest = s.day + 1 === BAL.festivalDay, dew = st.dew, dewSum = dew.close + dew.orders + dew.friend + dew.swipe
    // Everyone who came today, friends first. These add up to the day's hearts.
    const regular = CUSTOMERS.filter((x) => x.regular), came = [...regular.map((x) => x.id), ...Object.keys(st.guests).filter((id) => !regular.some((x) => x.id === id))]
    const guests = came.map((id) => {
      const fr = regular.some((x) => x.id === id), f = s.friendship[id] ?? 0, next = BAL.friendshipSteps.find((n) => n > f) ?? 30, n = st.guests[id] ?? 0
      return `<div class="guest ${n ? '' : 'away'}">${id === 'other' ? icon('ui_heart', 40) : icon(`cust_${id}_${n ? 'happy' : 'idle'}`, 50)}<div><span class="nm">${t('cust.' + id)}</span>${fr ? `<div class="bar"><i style="width:${Math.min(100, (f / next) * 100)}%"></i></div>` : ''}</div><b>${n ? '+' + n : '–'}</b></div>` }).join('')
    const stat = (k: string, v: string, cls = '') => `<div class="stat ${cls}"><span>${t(k)}</span><b>${v}</b></div>`
    const coin = (n: number, sign = '') => icon('ui_coin', 26) + sign + num(n)
    return this.frame('close', `<div class="row sp"><div><h2>${t('closing.title')}</h2><p>${t('closing.sub', { n: s.day })}</p></div><div class="row">${s.town.open ? `<button class="btn b" data-a="go" data-v="town">${icon('ui_map', 40)}${t('closing.town')}</button>` : ''}<button class="btn g" data-a="open" data-v="decor">${icon('ui_decor', 40)}${t('decor')}</button></div></div>
    <div class="cols"><div class="box">${stat('closing.income', coin(st.income))}${st.tips ? stat('closing.tips', coin(st.tips), 'sub') : ''}${st.rawSold ? stat('closing.raw', coin(st.rawSold), 'sub') : ''}${stat('closing.seeds', coin(st.seeds, st.seeds ? '−' : ''))}${s.day >= BAL.moodOrderFromDay ? stat('closing.mood', String(st.moodRight)) : st.bestCombo > 1 ? stat('closing.combo', '×' + st.bestCombo) : ''}</div>
    <div class="box l">${stat('closing.guests', icon('ui_heart', 26) + '+' + st.hearts)}<div class="guests">${guests}</div></div>
    <div class="box s"><div class="row">${icon('ui_basket', 50)}<div><b>${t('tip.title')}</b><p>${t('tip.desc', { n: num(c.tipAmount * (st.tipDoubled ? 2 : 1)) })}</p></div></div><div class="row wrap" style="margin-top:8px;gap:10px">${st.tipTaken ? (st.tipDoubled ? '' : `<span class="tag">${icon('ui_check', 32)}${t('tip.got')}</span>`) : `<button class="btn sm" data-a="tip">${icon('ui_coin', 28)}${t('tip.take')}</button>`}${this.pays('tip', BAL.tipDew, st.tipDoubled, t('tip.double', { n: BAL.tipDew }))}</div></div>
    <div class="box v">${stat('dew.title', icon('ui_dew', 28) + '+' + dewSum)}${(['close', 'orders', 'friend', 'swipe'] as const).filter((k) => dew[k]).map((k) => stat('dew.' + k, '+' + dew[k], 'sub')).join('')}${stat('closing.petals', icon('ui_petal', 28) + '+' + c.town.dayPetals)}</div></div>
    <div class="row sp"><div class="box y row next">${tm.crop ? icon(`crop_${tm.crop.id}_ripe`, 58, 'dark') : tm.recipe ? icon(`prod_${tm.recipe.id}_1`, 58, 'dark') : fest ? icon('mood_blessing', 54) : icon(`cust_${CUSTOMERS[s.day % 3].id}_idle`, 58)}<div><b>${t('closing.tomorrow')}</b><p>${fest ? t('closing.festival') : tm.crop || tm.recipe ? t('closing.new') : t('closing.friend', { who: t('cust.' + CUSTOMERS[s.day % 3].id) })}</p></div></div><button class="btn" data-a="night">${icon('ui_moon', 38)}${t('next')}</button></div>`, false, '#F6A98F')
  }
  private dewPanel() {
    const li = (ic: string, x: string) => `<div class="row" style="min-height:52px">${icon(ic, 42)}<span>${x}</span></div>`, f = BAL.friendshipSteps, have = this.core.s.dew
    return this.frame('sm', `<div class="row">${icon('ui_dew', 60)}<div><h2>${t('dew.how')}</h2><p>${this.dewNeed ? t('dew.need', { n: this.dewNeed, m: have }) : t('dew.have', { n: have })}</p></div></div>
    <div class="box v" style="margin:16px 0">${li('ui_moon', t('dew.how.close', { n: BAL.dewClose }))}${li('ui_check', t('dew.how.orders', { n: BAL.dewAllOrders }))}${li('ui_heart', t('dew.how.friend', { a: f[0], b: f[1], c: f[2], n: BAL.dewFriend }))}${li('item_daisy', t('dew.how.swipe', { a: BAL.comboForDew, n: BAL.dewPerDay }))}${li('ui_basket', t('dew.how.away', { n: BAL.basketHours }))}${this.core.s.town.season || this.core.s.town.visited ? li('ui_map', t('dew.how.fest', { n: TOWN.festivalDew })) : ''}</div>
    <div class="row" style="justify-content:center"><button class="btn" data-a="close">${t('close')}</button></div>`, true, '#CFC3E6')
  }
  private sure(title: string, desc: string, act: string, yes: string, v = '') { return this.frame('sm', `<h2>${t(title)}</h2><p style="margin:16px 0 24px">${desc}</p><div class="row" style="justify-content:center"><button class="btn g" data-a="close">${t('sure.no')}</button><button class="btn" data-a="${act}" data-v="${v}">${t(yes)}</button></div>`, true, '#F6A98F') }
  private morning() {
    const c = this.core, s = c.s, crops = CROPS.filter((x) => x.unlockDay === s.day), recs = RECIPES.filter((x) => x.unlockDay === s.day)
    const wish = s.day >= BAL.moodOrderFromDay && s.wishDate !== new Date(this.scene.now).toLocaleDateString('en-CA').replace(/-0?/g, '-')
    const note = s.day === BAL.festivalDay ? t('morning.festival') : s.day === BAL.bigOrderFromDay ? t('morning.big') : s.day === BAL.moodOrderFromDay ? t('morning.mood') : s.day === BAL.mergeFromDay ? t('morning.merge') : c.featured ? t('morning.featured', { m: t('mood.' + c.featured) }) : ''
    const noteIcon = s.day === BAL.bigOrderFromDay ? 'ui_basket' : s.day === BAL.mergeFromDay ? 'ui_merge' : c.featured ? 'mood_' + c.featured : s.day === BAL.moodOrderFromDay ? 'mood_love' : 'fx_petal'
    const fresh = [...crops.map((x) => ({ i: 'item_' + x.id, n: t('crop.' + x.id) })), ...recs.map((x) => ({ i: `prod_${x.id}_1`, n: productName(x.id) }))]
    return this.frame('sm', `<div class="row">${icon('ui_sun', 66)}<div><h2>${t('morning.title')}</h2><p>${t('day', { n: s.day })}</p></div></div>
    ${fresh.length ? `<div class="box" style="margin-top:16px"><b>${t('morning.new')}</b><div class="row" style="margin-top:8px;gap:28px">${fresh.map((f) => `<div class="row" style="gap:10px">${icon(f.i, 78)}<span>${f.n}</span></div>`).join('')}</div></div>` : ''}
    ${note ? `<div class="box l row" style="margin-top:14px">${icon(noteIcon, 54)}<p>${note}</p></div>` : !fresh.length ? `<div class="box l" style="margin-top:14px"><p>${t('morning.none', { n: c.total })}</p></div>` : ''}
    ${wish ? `<div class="box y row" style="margin-top:14px">${icon('ui_star', 50)}<div><b>${t('morning.wish')}</b><p>${t('morning.wishDesc')}</p></div></div>` : ''}
    <div class="box s" style="margin-top:14px"><div class="row">${icon('ui_sprinkler', 54)}<div><b>${t('sprinkler.title')}</b><p>${t('sprinkler.desc')}</p></div></div><div style="margin-top:8px">${this.pays('sprinkler', BAL.sprinklerDew, s.sprinkler)}</div></div>
    <div class="row" style="justify-content:center;margin-top:18px"><button class="btn" data-a="start">${t('open')}</button></div>`, false, '#FAD2BC')
  }
  private story() { const x = this.stories[0]; return this.frame('', `<div class="say">${icon(`cust_${x.customer}_happy`, 230)}<div><h2>${t('cust.' + x.customer)}</h2><p style="margin:14px 0">${t(`story.${x.customer}.${x.step}`)}</p>${x.gift ? `<div class="box y row">${icon(x.gift, 92)}<b>${t('dec.' + x.gift)}</b></div>` : ''}</div></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-a="close">${t('ok')}</button></div>`, false, '#CFC3E6') }
  private basketPanel() { const b = this.basket; if (!b) return ''; return this.frame('sm', `<div class="row">${icon('ui_basket', 110)}<div><h2>${t('basket.title')}</h2><p>${t('basket.desc')}</p><div class="row" style="margin-top:8px;font-size:30px">${icon('ui_dew', 40)}+${b.dew}${b.coins ? icon('ui_coin', 40) + '+' + num(b.coins) : ''}</div></div></div>${b.coins ? `<div class="box s" style="margin:16px 0"><b>${t('basket.triple')}</b><div style="margin-top:8px">${this.pays('basket', BAL.basketTripleDew, false)}</div></div>` : ''}<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" data-a="basket">${t('basket.take')}</button></div>`, false) }
  private tabs(k: 'codex' | 'decor', list: [string, string][]) { return `<div class="tabs">${list.map(([id, n]) => `<button class="${this.tab[k] === id ? 'on' : ''}" data-a="tab" data-v="${k}.${id}">${n}</button>`).join('')}</div>` }
  private codex() {
    const c = this.core, s = c.s, tab = this.tab.codex
    let b = ''
    if (tab === 'crops') b = `<div class="grid three">${CROPS.map((x) => { const k = s.codex.crops.includes(x.id); return `<div class="tile">${icon(`crop_${x.id}_ripe`, 112, k ? '' : 'dark')}<b>${k ? t('crop.' + x.id) : t('codex.day', { n: x.unlockDay })}</b><span class="tag">${icon('ui_coin', 26)}${t('codex.seed', { n: x.seed })}<span class="dim" style="margin-left:12px">${t('sec', { n: x.growSec })}</span></span><span class="dim small">${t('codex.sell', { n: x.sell })}</span></div>` }).join('')}</div>`
    if (tab === 'gifts') b = `<div class="grid">${RECIPES.flatMap((r) => ([1, 2] as const).map((q) => { const k = s.codex.products.includes(`${r.id}:${q}`); return `<div class="tile">${icon(`prod_${r.id}_${q}`, 92, k ? '' : 'dark')}<b>${k ? productName(r.id, q) : t('codex.day', { n: q === 2 ? Math.max(r.unlockDay, BAL.mergeFromDay) : r.unlockDay })}</b><span class="moods">${r.unlockDay <= s.day ? r.moods.map((m) => icon('mood_' + m, 38)).join('') : ''}</span></div>` })).join('')}</div>`
    if (tab === 'moods') b = `<div class="grid three">${MOODS.map((m) => { const rs = RECIPES.filter((r) => r.moods.includes(m)); return `<div class="tile">${icon('mood_' + m, 84)}<b>${t('mood.' + m)}</b><span class="small">${t('hint.' + m)}</span><span class="moods" style="gap:8px">${rs.map((r) => icon(`prod_${r.id}_1`, 60, r.unlockDay <= s.day ? '' : 'dark')).join('')}</span><span class="small dim">${rs.filter((r) => r.unlockDay <= s.day).map((r) => productName(r.id)).join(locale() === 'zh' ? '、' : ', ') || t('codex.day', { n: Math.min(...rs.map((r) => r.unlockDay)) })}</span></div>` }).join('')}</div>`
    if (tab === 'friends') b = CUSTOMERS.filter((x) => x.regular).map((x) => { const f = s.friendship[x.id] ?? 0, st = c.friendshipStep(x.id); return `<div class="box" style="margin-bottom:12px"><div class="row">${icon(`cust_${x.id}_idle`, 120)}<div style="flex:1"><div class="row sp"><b style="font-size:27px">${t('cust.' + x.id)}</b><span class="tag">${icon('ui_heart', 28)}${f}</span></div><p>${t('bio.' + x.id)}</p>${[1, 2, 3].map((k) => `<p style="margin-top:6px">${k <= st ? `“${t(`story.${x.id}.${k}`)}”` : `<span class="dim tag">${icon('ui_lock', 26)}${t('codex.story', { n: k })}, ${t('codex.need', { n: BAL.friendshipSteps[k - 1] })}</span>`}</p>`).join('')}</div></div></div>` }).join('')
    if (tab === 'stickers') b = `<p style="margin-bottom:14px">${t('codex.wish')}</p><div class="grid three">${MOODS.map((m) => { const n = s.stickers[m] ?? 0; return `<div class="tile"><span style="display:grid;place-items:center"><span style="grid-area:1/1">${icon('fx_sticker', 118)}</span><span style="grid-area:1/1">${icon('mood_' + m, 60, n ? '' : 'dark')}</span></span><b>${n ? '×' + n : '–'}</b></div>` }).join('')}</div>${s.town.open ? this.places.stampRow() : ''}`
    return this.frame('wide', `<div class="row sp" style="margin-bottom:12px"><h2>${t('codex')}</h2><span>${t('codex.done', { n: Math.round(c.codexShare * 100) })}</span></div>${this.tabs('codex', ['crops', 'gifts', 'moods', 'friends', 'stickers'].map((k) => [k, t('tab.' + k)]))}<div class="scroll hit">${b}</div>`)
  }
  private decorPanel() {
    const c = this.core, s = c.s, tab = this.tab.decor
    const price = (n: number) => `<span class="tag">${icon('ui_coin', 28)}${num(n)}</span>`
    let b = ''
    if (tab === 'grow') {
      const u = c.plotUpgrade, item = (ic: string, name: string, cost: number | null, v: string) => `<div class="box row sp" style="margin-bottom:12px"><div class="row">${icon(ic, 92)}<b>${name}</b></div>${cost === null ? `<span class="tag">${icon('ui_check', 36)}${t('grow.max')}</span>` : `<button class="btn" data-a="grow" data-v="${v}" ${s.coins < cost ? 'disabled' : ''}>${price(cost)}</button>`}</div>`
      b = item('crop_peony_ripe', t('grow.plots', { n: u?.to ?? 12 }), u?.price ?? null, 'plots') + item('prod_strawberry_jam_1', t('grow.shelf'), s.shelfOpen < BAL.shelfSlots ? BAL.shelfUpgrade : null, 'shelf') + item('station_bench', t('grow.bench'), s.stations.bench < 2 ? BAL.stationUpgrades.bench : null, 'bench') + item('station_pot', t('grow.pot'), s.stations.pot < 2 ? BAL.stationUpgrades.pot : null, 'pot')
    } else b = `<div class="grid ${tab === 'awning' || tab === 'lights' || tab === 'cloth' ? 'three' : ''}">${DECOR.filter((d) => d.slot === tab).map((d) => {
      const own = s.decor.owned.includes(d.id), on = s.decor.equipped[d.slot as DecorSlot] === d.id, n = d.theme ? Object.values(s.decor.equipped).filter((x) => x && decorItem(x).theme === d.theme).length : 0
      return `<div class="tile ${on ? 'on' : ''}"><div class="pv">${icon(d.id, tab === 'ground' ? 86 : tab === 'sign' ? 170 : 520, !own && d.gift ? 'dark' : '')}</div><b>${t('dec.' + d.id)}</b>${d.theme ? `<span class="dim">${t('decor.set', { t: t('theme.' + d.theme), n })}</span>` : ''}${on && tab !== 'ground' ? `<span class="tag">${icon('ui_check', 30)}${t('decor.used')}</span>` : own ? `<button class="btn g" data-a="decor" data-v="${d.id}">${on ? icon('ui_check', 30) + t('decor.used') : t('decor.use')}</button>` : d.gift ? `<span class="dim">${t('decor.gift', { who: t('cust.' + d.gift) })}</span>` : `<button class="btn" data-a="decor" data-v="${d.id}" ${s.coins < d.price ? 'disabled' : ''}>${price(d.price)}</button>`}</div>` }).join('')}</div>`
    return this.frame('wide', `<div class="row sp" style="margin-bottom:12px"><h2>${t('decor')}</h2><span class="tag" style="font-size:27px">${icon('ui_coin', 36)}${num(s.coins)}</span></div>${this.tabs('decor', ['grow', 'awning', 'cloth', 'lights', 'sign', 'ground'].map((k) => [k, t('decor.' + k)]))}<div class="scroll hit">${b}</div>`, true, '#B5C9B2')
  }
  private settings() {
    const s = this.core.s.settings
    const range = (k: 'music' | 'sfx', ic: string) => `<label class="set">${icon(ic, 42)}<span>${t('set.' + k)}</span><input type="range" name="${k}" min="0" max="100" value="${Math.round(s[k] * 100)}"></label>`
    const sw = (k: 'reducedMotion' | 'highContrast', n: string) => `<div class="row sp" style="min-height:64px"><span>${t(n)}</span><button class="sw ${s[k] ? 'on' : ''}" role="switch" aria-checked="${s[k]}" aria-label="${t(n)}" data-a="toggle" data-v="${k}"></button></div>`
    return this.frame('sm', `<h2 style="margin-bottom:8px">${t('settings')}</h2>${this.platform.muted ? `<p>${t('set.muted')}</p>` : ''}${range('music', 'ui_music')}${range('sfx', 'ui_sound')}${sw('reducedMotion', 'set.motion')}${sw('highContrast', 'set.contrast')}
    <div class="row sp" style="min-height:70px"><span>${t('set.lang')}</span><span class="row" style="gap:8px"><button class="btn ${locale() === 'en' ? '' : 'g'}" data-a="lang" data-v="en">English</button><button class="btn ${locale() === 'zh' ? '' : 'g'}" data-a="lang" data-v="zh">繁體中文</button></span></div>
    <div class="row" style="justify-content:center;margin-top:12px;gap:12px">${this.core.s.phase === 'SERVICE' && this.screen === 'shop' ? `<button class="btn g sm" data-a="ask" data-v="sureDay">${t('set.day')}</button>` : ''}<button class="btn b sm" data-a="ask" data-v="sureReset">${t('set.reset')}</button></div>`)
  }

  // ---- every frame: combo timer, end of day, and the first-minute coach ----
  tick(now: number) {
    const s = this.core.s
    if (this.dayEndsAt && Date.now() > this.dayEndsAt && !this.stack.length && this.screen === 'shop' && !this.moving) { this.dayEndsAt = 0; if (this.core.dayFinished) this.core.closeShop() }
    const cb = this.core.combo, bar = this.hud.children[5] as HTMLElement | undefined
    if (bar) this.put('streak', bar, cb.n && s.phase === 'SERVICE' ? `<div class="pill"><span>${t('combo.next', { n: cb.n, m: cb.mult.toFixed(1) })}</span><div class="bar"><i style="width:${Math.ceil(cb.left / BAL.comboSec * 20) * 5}%"></i></div><span class="s">${t('sec', { n: Math.ceil(cb.left) })}</span></div>` : '')
    const step = this.lesson(), path = step?.path ?? null
    this.hand.hidden = this.coach.hidden = !step; if (!step || !path) { this.handAt = now; return }
    if (step.text !== this.coach.textContent) { this.coach.textContent = step.text; this.handAt = now }
    this.coach.style.left = step.at[0] + 'px'; this.coach.style.top = step.at[1] + 'px'
    if (!this.hand.innerHTML) this.hand.innerHTML = icon('ui_hand', 92)
    const k = ((now - this.handAt) / 1900) % 1, e = k < 0.12 ? 0 : k > 0.82 ? 1 : (1 - Math.cos(((k - 0.12) / 0.7) * Math.PI)) / 2
    const [a, b] = [path[0], path[1] ?? path[0]], tap = step.still ? 0 : path.length === 1 ? Math.abs(Math.sin(k * Math.PI * 2)) * 14 : k < 0.12 || k > 0.86 ? 12 : 0
    const low = a[1] > 560 // near the bottom edge the hand points down so it stays on screen
    this.hand.style.transform = `translate(${a[0] + (b[0] - a[0]) * e - (low ? 50 : 30)}px,${a[1] + (b[1] - a[1]) * e + (low ? -112 - tap : tap - 4)}px) rotate(${low ? 180 : 0}deg)`
    this.hand.style.opacity = path.length === 2 && k > 0.92 ? '0' : '1'
  }
  /** What the coach shows now. The first delivery is read from the shop itself, so each step stays until it is really done. */
  private lesson(): { path: [number, number][]; text: string; at: [number, number]; still?: boolean } | null {
    const c = this.core, s = c.s, garden: [number, number] = [300, 124], tray: [number, number] = [330, 566]
    if (s.tutorial >= 7 || s.phase !== 'SERVICE' || this.paused()) return null
    const row = (l: number[]): [number, number][] => { const r = l.filter((i) => Math.floor(i / 4) === Math.floor(l[0] / 4)); return [[plotX(r[0]), plotY(r[0])], [plotX(r.at(-1)!) + (r.length > 1 ? 0 : 60), plotY(r[0])]] }
    if (s.tutorial === 0) {
      if (this.swept && (s.inventory.daisy ?? 0) >= 2) s.tutorial = 1
      const ripe = s.plots.map((_, i) => i).filter((i) => c.stage(i) === 'ripe')
      return ripe.length ? { path: row(ripe), text: t('coach.harvest'), at: garden } : null
    }
    if (s.tutorial < 4) {
      const who = s.orders.findIndex((o) => o?.recipe === 'spring_posy'); if (who < 0) return null
      if (c.matchFor(who) >= 0) return { path: [[custX(who), 300]], text: t('coach.deliver'), at: [custX(who), 412] }
      const p = jobPos('bench', 0, s.stations.bench)
      if (s.jobs.bench[0]?.recipe === 'spring_posy') {
        if (c.jobProgress('bench', 0) < 1) return { path: [[p.x, p.y]], text: t('coach.wait'), at: [960, 412], still: true }
        const free = c.freeSlot; this.scene.glowShelf(free)
        return { path: free < 0 ? [[p.x, p.y]] : [[p.x, p.y], [slotX(free), slotY(free)]], text: t('coach.shelve'), at: [960, 412] }
      }
      return c.canCraft(recipe('spring_posy')) ? { path: [[recipeX(0), RECIPE_Y]], text: t('coach.craft'), at: [860, 566] } : null
    }
    const cost = crop('strawberry').seed, empty = s.plots.map((_, i) => i).filter((i) => i < s.plotCount && c.stage(i) === 'empty')
    if (s.tutorial < 6) {
      if (s.coins < cost || !empty.length) return null
      return this.seedId !== 'strawberry' ? { path: [[seedX(1), SEED_Y]], text: t('coach.seed'), at: tray } : { path: row(empty), text: t('coach.plant', { n: cost }), at: garden }
    }
    const again = c.replantable
    return again.length >= 2 && !this.scene.swiping && s.coins >= again.slice(0, 2).reduce((n, i) => n + crop(s.plots[i].last!).seed, 0) ? { path: [[AGAIN_X, SEED_Y]], text: t('coach.again'), at: tray } : null
  }
}
