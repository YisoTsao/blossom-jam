import './style.css'
import { icon } from '../assets'
import type { Sound } from '../audio'
import { BAL, CROPS, CUSTOMERS, DECOR, MOODS, RECIPES, basePrice, decorItem, recipe } from '../core/data'
import type { Game } from '../core/game'
import type { DecorSlot, GameEvent, Order } from '../core/types'
import { locale, productName, setLocale, t } from '../i18n'
import { track, type Platform } from '../platform'
import { RECIPE_Y, SEED_Y, custX, jobPos, plotX, plotY, recipeX, seedX, slotX, slotY } from '../scenes/layout'
import type { SceneUI, ShopScene } from '../scenes/ShopScene'

type Overlay = 'codex' | 'decor' | 'settings' | 'closing' | 'morning' | 'story' | 'basket' | 'night'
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
  private adMsg = ''; private armed = false; private busy = false
  private shown = { coins: -1, hearts: -1, dew: -1 }
  private hud: HTMLElement; private layer: HTMLElement; private pop: HTMLElement; private hand: HTMLElement; private toasts: HTMLElement
  private swept = false; private handAt = 0; private keys: Record<string, string> = {}
  scene!: ShopScene
  constructor(private el: HTMLElement, private core: Game, private sound: Sound, private platform: Platform, private saveNow: () => void, private wipe: () => void) {
    el.innerHTML = '<div id="hud"></div><div id="toasts" aria-live="polite"></div><div id="pop"></div><div class="hand" hidden></div><div id="layer"></div>'
    ;[this.hud, this.toasts, this.pop, this.hand, this.layer] = [...el.children] as HTMLElement[]
    const turn = document.createElement('div'); turn.className = 'turn'; document.getElementById('root')!.append(turn)
    // Seeds and recipes answer on press, so a counter refresh between press and release can never swallow the tap.
    const quick = ['seed', 'craft', 'again'], hit = (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('[data-a]'); return b && !(b as HTMLButtonElement).disabled ? b : null }
    el.addEventListener('pointerdown', (e) => { const b = hit(e); if (b && e.button === 0 && quick.includes(b.dataset.a!)) { this.sound.unlock(); this.act(b.dataset.a!, b.dataset.v ?? '', b) } })
    el.addEventListener('click', (e) => { const b = hit(e); if (b && (e.detail === 0 || !quick.includes(b.dataset.a!))) { this.sound.unlock(); this.act(b.dataset.a!, b.dataset.v ?? '', b) } })
    el.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; const s = this.core.s.settings; if (i.name === 'music' || i.name === 'sfx') { s[i.name] = Number(i.value) / 100; this.sound.unlock(); this.sound.setVolumes(s.music, s.sfx); if (i.name === 'sfx') this.sound.tap() } })
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (this.pick !== null) this.closePick(); else if (['codex', 'decor', 'settings'].includes(this.stack.at(-1) ?? '')) this.close() } })
    core.on((e) => this.onEvent(e))
    this.refreshText()
  }
  refreshText() { document.querySelector('.turn')!.innerHTML = icon('ui_rotate', 120) + `<span>${t('rotate')}</span>`; document.title = t('title'); this.keys = {}; this.shown = { coins: -1, hearts: -1, dew: -1 }; this.renderHud(); this.renderLayer() }

  // ---- what the scene asks ----
  seed() { return this.seedId }
  paused() { return this.stack.length > 0 || this.pick !== null }
  tapped() { this.sound.unlock(); if (this.pick !== null) this.closePick() }
  swipeEnded() { this.swept = true }
  toast(msg: string, ic = '') { this.toasts.innerHTML = `<div class="toast">${ic}${esc(msg)}</div>`; clearTimeout(this.toastT); this.toastT = window.setTimeout(() => (this.toasts.innerHTML = ''), 2300) }
  private toastT = 0
  combo(n: number, x: number, y: number) { const d = document.createElement('div'); d.className = 'combo'; d.textContent = '×' + n; d.style.left = x + 'px'; d.style.top = y + 'px'; this.el.insertBefore(d, this.pop); setTimeout(() => d.remove(), 700) }
  sellButton(i: number | null) { this.sellSlot = i; this.renderPop() }
  hintFor(o: Order) { if (!o.recipe) return; const c = this.hud.querySelector(`[data-a=craft][data-v=${o.recipe}]`); c?.classList.remove('pulse'); void (c as HTMLElement)?.offsetWidth; c?.classList.add('pulse'); if (o.tier === 2) this.toast(t('morning.merge')) }
  pickFor(slot: number) { this.pick = slot; this.renderPop() }
  private closePick() { this.pick = null; this.renderPop() }

  // ---- overlays ----
  open(o: Overlay) { const was = this.stack.length; this.pick = null; this.sellSlot = null; if (!this.stack.includes(o)) this.stack.push(o); this.adMsg = ''; this.armed = false; this.renderPop(); this.renderLayer(); if (!was && this.core.s.phase === 'SERVICE') this.platform.gameplayStop() }
  close() { this.stack.pop(); this.adMsg = ''; this.armed = false; this.renderLayer(); this.saveNow(); if (!this.stack.length && this.core.s.phase === 'SERVICE') this.platform.gameplayStart() }
  get basketWaiting() { return !!this.basket }
  offerBasket(b: { dew: number; coins: number }) { this.basket = b; track('offline_return'); this.open('basket') }
  resume() { const p = this.core.s.phase; if (p === 'CLOSING') this.stack.unshift('closing'); if (p === 'MORNING') this.stack.unshift('morning'); this.renderLayer() }

  private onEvent(e: GameEvent) {
    const s = this.core.s
    switch (e.type) {
      case 'harvested': track('first_harvest'); break
      case 'craftStarted': track('first_craft'); s.tutorial = Math.max(s.tutorial, 2); break
      case 'craftCollected': s.tutorial = Math.max(s.tutorial, 3); break
      case 'planted': if (e.crop === 'strawberry' && s.tutorial >= 4) s.tutorial = 6; break
      case 'delivered':
        track('first_delivery'); if (e.order.kind === 'mood') track('mood_order_result', { mood: e.order.mood, right: e.result === 'right', step: s.day })
        s.tutorial = Math.max(s.tutorial, 4); if (e.featured) this.toast(t('toast.featured'), icon('mood_' + this.core.featured, 34))
        this.saveNow()
        if (this.core.dayFinished) setTimeout(() => { if (this.core.dayFinished) this.core.closeShop() }, 2100)
        break
      case 'merged': track('merge_done'); break
      case 'story': this.stories.push(e); break
      case 'sticker': this.toast(t('toast.sticker'), icon('mood_' + e.mood, 36)); this.sound.fanfare(); break
      case 'blocked': this.sound.no(); this.toast(e.reason === 'ingredients' ? t('toast.ingredients', { x: this.missing }) : t('toast.' + e.reason)); break
      case 'phase':
        this.saveNow()
        if (e.phase === 'CLOSING') { track('day_complete', { day: s.day }); this.platform.gameplayStop(); this.platform.happytime(); this.sound.play('night'); this.sound.fanfare(); if (this.platform.adsAvailable) track('ad_offer_shown', { spot: 'tip' }); this.open('closing'); if (this.stories.length) this.open('story') }
        if (e.phase === 'MORNING') { this.sound.play('day'); this.stack = []; this.open('morning') }
        if (e.phase === 'SERVICE') { this.stack = []; this.renderLayer(); this.platform.gameplayStart() }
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
      case 'again': if (!this.paused() && c.replantAll()) this.sound.tap(); break
      case 'craft': {
        if (this.paused()) { if (this.pick !== null) this.closePick(); else return }
        const r = recipe(v); this.missing = Object.entries(r.inputs).filter(([k, n]) => (s.inventory[k] ?? 0) < n).map(([k, n]) => `${t('crop.' + k)} ×${n - (s.inventory[k] ?? 0)}`).join(locale() === 'zh' ? '、' : ', ')
        if (!c.craft(v)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake') }
        this.renderHud(); break
      }
      case 'sell': if (this.sellSlot !== null) { const i = this.sellSlot; this.scene.select(-1); c.sellShelf(i) } break
      case 'give': { const slot = this.pick; this.closePick(); if (slot !== null) c.deliver(slot, Number(v)); break }
      case 'unpick': this.closePick(); break
      case 'open': this.sound.tap(); if (v === 'decor' && this.tab.decor === 'grow' && s.day === 1) this.tab.decor = 'cloth'; this.open(v as Overlay); break
      case 'close': this.sound.tap(); if (this.stack.at(-1) === 'story') { this.stories.shift(); if (this.stories.length) { this.renderLayer(); break } } this.close(); break
      case 'tab': { const [k, x] = v.split('.'); this.tab[k as 'codex' | 'decor'] = x; this.sound.tap(); this.renderLayer(); break }
      case 'decor': c.chooseDecor(v); break
      case 'grow': if (v === 'plots') c.buyPlots(); else c.buyStation(v as 'bench' | 'pot'); break
      case 'night': void this.goodnight(); break
      case 'start': this.sound.tap(); c.openShop(); break
      case 'dew': this.reward(v, 'dew'); break
      case 'video': void this.video(v); break
      case 'basket': c.claimBasket(this.basket!, 'no'); this.basket = null; this.sound.fanfare(); this.close(); break
      case 'toggle': { const k = v as 'reducedMotion' | 'highContrast'; s.settings[k] = !s.settings[k]; document.documentElement.classList.toggle('calm', s.settings.reducedMotion); this.scene.syncAll(); this.sound.tap(); this.renderLayer(); break }
      case 'lang': s.settings.locale = v as 'en' | 'zh'; setLocale(s.settings.locale); this.scene.syncAll(); this.refreshText(); break
      case 'reset': if (this.armed) this.wipe(); else { this.armed = true; this.renderLayer() } break
    }
  }
  private reward(spot: string, paid: 'ad' | 'dew') {
    const c = this.core
    if (spot === 'sprinkler') c.useSprinkler(paid)
    if (spot === 'tip') c.takeTip(paid)
    if (spot === 'basket' && this.basket && c.claimBasket(this.basket, paid)) { this.basket = null; this.sound.fanfare(); this.close() }
    this.renderHud(); this.renderLayer()
  }
  private async video(spot: string) {
    this.busy = true
    const r = await this.platform.requestAd('rewarded', () => this.sound.setAdMute(true))
    this.sound.setAdMute(false); this.busy = false; track('ad_result', { spot, r })
    if (r === 'finished') this.reward(spot, 'ad'); else { this.adMsg = r === 'adblock' ? t('pay.block') : t('pay.none'); this.renderLayer() }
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
    if (!this.hud.children.length || !this.keys.frame) { this.keys.frame = '1'; this.hud.innerHTML = '<div class="hud" style="left:14px"></div><div class="hud" style="left:50%;transform:translateX(-50%)"></div><div class="hud" style="right:8px;gap:0;top:0"></div><div class="tray"></div><div class="chips"></div>' }
    const [res, day, btn, tray, chips] = [...this.hud.children] as HTMLElement[]
    const shown = this.shown, now = { coins: s.coins, hearts: s.hearts, dew: s.dew }
    if (now.coins !== shown.coins || now.hearts !== shown.hearts || now.dew !== shown.dew) {
      const pill = (k: 'coins' | 'hearts' | 'dew', ic: string) => `<div class="pill ${shown[k] >= 0 && now[k] > shown[k] ? 'bump' : ''}" aria-label="${k}">${icon(ic, 40)}<span>${num(now[k])}</span></div>`
      this.put('res', res, pill('coins', 'ui_coin') + pill('hearts', 'ui_heart') + pill('dew', 'ui_dew')); this.shown = now
    }
    this.put('day', day, `<div class="pill day"><span>${t('day', { n: s.day })}</span>${s.phase === 'SERVICE' ? `<span class="dots" aria-label="${s.ordersDone}/${c.total}">${Array.from({ length: c.total }, (_, i) => `<i class="${i < s.ordersDone ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div>`)
    this.put('btn', btn, (['codex', 'decor', 'settings'] as const).map((k) => `<button class="top" data-a="open" data-v="${k}" aria-label="${t(k)}" title="${t(k)}">${icon({ codex: 'ui_book', decor: 'ui_decor', settings: 'ui_gear' }[k], 54)}</button>`).join(''))
    if (!c.crops.some((x) => x.id === this.seedId)) this.seedId = 'daisy'
    this.put('tray', tray, CROPS.map((x) => x.unlockDay <= s.day ? `<button class="card ${this.seedId === x.id ? 'on' : ''}" data-a="seed" data-v="${x.id}" aria-label="${t('crop.' + x.id)}" title="${t('crop.' + x.id)}">${icon('item_' + x.id, 58)}<b>${s.inventory[x.id] ?? 0}</b></button>` : `<div class="card locked" title="${t('day', { n: x.unlockDay })}">${icon('ui_lock', 40)}</div>`).join('') + `<button class="card again" data-a="again" aria-label="${t('replant')}" title="${t('replant')}">${icon('ui_again', 56)}</button>`)
    const order = [...RECIPES].sort((a, b) => (a.station === b.station ? a.unlockDay - b.unlockDay : a.station === 'bench' ? -1 : 1))
    this.put('chips', chips, order.map((r) => r.unlockDay <= s.day ? `<button class="chip ${r.station} ${c.canCraft(r) ? '' : 'dim'}" data-a="craft" data-v="${r.id}" aria-label="${productName(r.id)}" title="${productName(r.id)}">${icon(`prod_${r.id}_1`, 60, 'prod')}<span class="need">${Object.entries(r.inputs).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => icon('item_' + k, 24, (s.inventory[k] ?? 0) > i ? '' : 'miss'))).join('')}</span></button>` : `<div class="chip locked" title="${t('day', { n: r.unlockDay })}">${icon('ui_lock', 34)}</div>`).join(''))
  }
  private renderPop() {
    const c = this.core, s = c.s
    let h = ''
    if (this.sellSlot !== null && s.shelf[this.sellSlot]) { const p = s.shelf[this.sellSlot]!; h = `<button class="sell" data-a="sell" style="left:${slotX(this.sellSlot)}px;top:${slotY(this.sellSlot) - 38}px">${t('sell')} ${icon('ui_coin', 30)}${Math.floor(basePrice(p.recipe, p.tier) * BAL.quickSellMultiplier)}</button>` }
    if (this.pick !== null && s.orders[this.pick]) {
      const seen = new Set<string>(), opts = s.shelf.flatMap((p, i) => { const k = p && p.recipe + p.tier; if (!p || seen.has(k!)) return []; seen.add(k!); return `<button data-a="give" data-v="${i}" aria-label="${productName(p.recipe, p.tier)}, ${recipe(p.recipe).moods.map((m) => t('mood.' + m)).join(', ')}">${icon(`prod_${p.recipe}_${p.tier}`, 74)}<span class="moods">${recipe(p.recipe).moods.map((m) => icon('mood_' + m, 42)).join('')}</span></button>` })
      const w = Math.max(400, Math.min(4, opts.length) * 122 + 40), x = Math.min(1268 - w / 2, custX(this.pick))
      h += `<div class="pick" style="left:${x}px;width:${w}px"><div class="row sp"><span>${t('pick.title')}</span></div><div class="opts">${opts.join('')}</div></div>`
    }
    this.pop.innerHTML = h
  }
  private pays(spot: string, dew: number, done: boolean) {
    if (done) return `<span class="tag">${icon('ui_check', 36)}${t('pay.done')}</span>`
    return `<div class="row wrap"><button class="btn b" data-a="dew" data-v="${spot}" ${this.core.s.dew < dew ? 'disabled' : ''}>${icon('ui_dew', 32)}${t('pay.dew', { n: dew })}</button>${this.platform.adsAvailable && !this.platform.adblock ? `<button class="btn b" data-a="video" data-v="${spot}">${icon('ui_video', 34)}${t('pay.video')}</button>` : ''}</div>${this.adMsg || (this.platform.adsAvailable && this.platform.adblock) ? `<p>${this.adMsg || t('pay.block')}</p>` : ''}`
  }
  renderLayer() {
    const top = this.stack.at(-1)
    this.el.classList.toggle('calm', this.core.s.settings.reducedMotion)
    this.el.classList.toggle('asleep', top === 'night')
    if (!top) { this.keys.layer = ''; this.layer.innerHTML = ''; return }
    const old = this.layer.querySelector('.scroll')?.scrollTop ?? 0, same = this.keys.layer === top
    const html = { codex: () => this.codex(), decor: () => this.decorPanel(), settings: () => this.settings(), closing: () => this.closing(), morning: () => this.morning(), story: () => this.story(), basket: () => this.basketPanel(), night: () => `<div class="night">${icon('ui_moon', 110)}</div>` }[top]()
    this.layer.innerHTML = html; this.keys.layer = top
    if (same) { const p = this.layer.querySelector<HTMLElement>('.panel'); if (p) p.style.animation = 'none'; const sc = this.layer.querySelector('.scroll'); if (sc) sc.scrollTop = old }
  }
  private frame(cls: string, body: string, x = true, color = '') { return `<div class="veil ${x ? '' : 'soft'}"><div class="panel ${cls}" role="dialog" style="${color ? '--c1:' + color : ''}">${x ? `<button class="x" data-a="close" aria-label="${t('close')}">×</button>` : ''}${body}</div></div>` }
  private closing() {
    const c = this.core, s = c.s, st = s.stats, tm = c.tomorrow(), fest = s.day + 1 === BAL.festivalDay
    const friends = CUSTOMERS.filter((x) => x.regular).map((x) => { const f = s.friendship[x.id] ?? 0, next = BAL.friendshipSteps.find((n) => n > f) ?? 30; return `<div class="row" style="gap:12px;margin-top:8px">${icon(`cust_${x.id}_happy`, 62)}<div style="flex:1"><div class="row sp"><span>${t('cust.' + x.id)}</span><span class="tag">${st.friends[x.id] ? '+' + st.friends[x.id] : ''} ${icon('ui_heart', 24)}</span></div><div class="bar"><i style="width:${Math.min(100, (f / next) * 100)}%"></i></div></div></div>` }).join('')
    const stat = (k: string, v: string) => `<div class="stat"><span>${t(k)}</span><b>${v}</b></div>`
    return this.frame('', `<div class="row sp"><div><h2>${t('closing.title')}</h2><p>${t('closing.sub', { n: s.day })}</p></div><button class="btn g" data-a="open" data-v="decor">${icon('ui_decor', 40)}${t('decor')}</button></div>
    <div class="cols"><div class="box">${stat('closing.income', icon('ui_coin', 30) + num(st.income))}${stat('closing.hearts', icon('ui_heart', 28) + st.hearts)}${s.day >= BAL.moodOrderFromDay ? stat('closing.mood', String(st.moodRight)) : ''}${st.rawSold ? stat('closing.raw', icon('ui_coin', 28) + st.rawSold) : ''}${st.bestCombo > 1 && s.day < BAL.moodOrderFromDay ? stat('closing.combo', '×' + st.bestCombo) : ''}</div><div class="box l">${friends}</div>
    <div class="box s"><div class="row">${icon('ui_basket', 50)}<div><b>${t('tip.title')}</b><p>${t('tip.desc', { n: num(c.tipAmount) })}</p></div></div><div style="margin-top:8px">${this.pays('tip', BAL.tipDew, st.tipTaken)}</div></div>
    <div class="box y"><b>${t('closing.tomorrow')}</b><div class="row" style="margin-top:6px">${tm.crop ? icon(`crop_${tm.crop.id}_ripe`, 88, 'dark') : tm.recipe ? icon(`prod_${tm.recipe.id}_1`, 88, 'dark') : fest ? icon('mood_blessing', 66) : icon(`cust_${CUSTOMERS[s.day % 3].id}_idle`, 88)}<p>${fest ? t('closing.festival') : tm.crop || tm.recipe ? t('closing.new') : t('closing.friend', { who: t('cust.' + CUSTOMERS[s.day % 3].id) })}</p></div></div></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-a="night">${icon('ui_moon', 38)}${t('next')}</button></div>`, false, '#F6A98F')
  }
  private morning() {
    const c = this.core, s = c.s, crops = CROPS.filter((x) => x.unlockDay === s.day), recs = RECIPES.filter((x) => x.unlockDay === s.day)
    const wish = s.day >= BAL.moodOrderFromDay && s.wishDate !== new Date(this.scene.now).toLocaleDateString('en-CA').replace(/-0?/g, '-')
    const note = s.day === BAL.festivalDay ? t('morning.festival') : s.day === BAL.moodOrderFromDay ? t('morning.mood') : s.day === BAL.mergeFromDay ? t('morning.merge') : c.featured ? t('morning.featured', { m: t('mood.' + c.featured) }) : ''
    const noteIcon = s.day === BAL.mergeFromDay ? 'ui_merge' : c.featured ? 'mood_' + c.featured : s.day === BAL.moodOrderFromDay ? 'mood_love' : 'fx_petal'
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
    if (tab === 'crops') b = `<div class="grid three">${CROPS.map((x) => { const k = s.codex.crops.includes(x.id); return `<div class="tile">${icon(`crop_${x.id}_ripe`, 112, k ? '' : 'dark')}<b>${k ? t('crop.' + x.id) : t('codex.day', { n: x.unlockDay })}</b><span class="tag">${icon('ui_coin', 26)}${x.sell}<span class="dim" style="margin-left:12px">${x.growSec}s</span></span></div>` }).join('')}</div>`
    if (tab === 'gifts') b = `<div class="grid">${RECIPES.flatMap((r) => ([1, 2] as const).map((q) => { const k = s.codex.products.includes(`${r.id}:${q}`); return `<div class="tile">${icon(`prod_${r.id}_${q}`, 92, k ? '' : 'dark')}<b>${k ? productName(r.id, q) : t('codex.day', { n: q === 2 ? Math.max(r.unlockDay, BAL.mergeFromDay) : r.unlockDay })}</b><span class="moods">${r.unlockDay <= s.day ? r.moods.map((m) => icon('mood_' + m, 38)).join('') : ''}</span></div>` })).join('')}</div>`
    if (tab === 'moods') b = `<div class="grid three">${MOODS.map((m) => { const rs = RECIPES.filter((r) => r.moods.includes(m)); return `<div class="tile">${icon('mood_' + m, 84)}<b>${t('mood.' + m)}</b><span class="moods" style="gap:8px">${rs.map((r) => icon(`prod_${r.id}_1`, 60, r.unlockDay <= s.day ? '' : 'dark')).join('')}</span></div>` }).join('')}</div>`
    if (tab === 'friends') b = CUSTOMERS.filter((x) => x.regular).map((x) => { const f = s.friendship[x.id] ?? 0, st = c.friendshipStep(x.id); return `<div class="box" style="margin-bottom:12px"><div class="row">${icon(`cust_${x.id}_idle`, 120)}<div style="flex:1"><div class="row sp"><b style="font-size:27px">${t('cust.' + x.id)}</b><span class="tag">${icon('ui_heart', 28)}${f}</span></div><p>${t('bio.' + x.id)}</p>${[1, 2, 3].map((k) => `<p style="margin-top:6px">${k <= st ? `“${t(`story.${x.id}.${k}`)}”` : `<span class="dim tag">${icon('ui_lock', 26)}${t('codex.story', { n: k })}, ${t('codex.need', { n: BAL.friendshipSteps[k - 1] })}</span>`}</p>`).join('')}</div></div></div>` }).join('')
    if (tab === 'stickers') b = `<p style="margin-bottom:14px">${t('codex.wish')}</p><div class="grid three">${MOODS.map((m) => { const n = s.stickers[m] ?? 0; return `<div class="tile"><span style="display:grid;place-items:center"><span style="grid-area:1/1">${icon('fx_sticker', 118)}</span><span style="grid-area:1/1">${icon('mood_' + m, 60, n ? '' : 'dark')}</span></span><b>${n ? '×' + n : '–'}</b></div>` }).join('')}</div>`
    return this.frame('wide', `<div class="row sp" style="margin-bottom:12px"><h2>${t('codex')}</h2><span>${t('codex.done', { n: Math.round(c.codexShare * 100) })}</span></div>${this.tabs('codex', ['crops', 'gifts', 'moods', 'friends', 'stickers'].map((k) => [k, t('tab.' + k)]))}<div class="scroll hit">${b}</div>`)
  }
  private decorPanel() {
    const c = this.core, s = c.s, tab = this.tab.decor
    const price = (n: number) => `<span class="tag">${icon('ui_coin', 28)}${num(n)}</span>`
    let b = ''
    if (tab === 'grow') {
      const u = c.plotUpgrade, item = (ic: string, name: string, cost: number | null, v: string) => `<div class="box row sp" style="margin-bottom:12px"><div class="row">${icon(ic, 92)}<b>${name}</b></div>${cost === null ? `<span class="tag">${icon('ui_check', 36)}${t('grow.max')}</span>` : `<button class="btn" data-a="grow" data-v="${v}" ${s.coins < cost ? 'disabled' : ''}>${price(cost)}</button>`}</div>`
      b = item('crop_peony_ripe', t('grow.plots', { n: u?.to ?? 12 }), u?.price ?? null, 'plots') + item('station_bench', t('grow.bench'), s.stations.bench < 2 ? BAL.stationUpgrades.bench : null, 'bench') + item('station_pot', t('grow.pot'), s.stations.pot < 2 ? BAL.stationUpgrades.pot : null, 'pot')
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
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn b" data-a="reset">${this.armed ? t('set.reset2') : t('set.reset')}</button></div>`)
  }

  // ---- first minute: gestures only, no text ----
  tick(now: number) {
    const s = this.core.s
    let path: [number, number][] | null = null
    if (s.tutorial < 6 && s.phase === 'SERVICE' && !this.paused()) {
      const ripe = s.plots.map((_, i) => i).filter((i) => this.core.stage(i) === 'ripe')
      if (s.tutorial === 0) { if (this.swept && (s.inventory.daisy ?? 0) >= 2) s.tutorial = 1; else if (ripe.length) { const r = ripe.filter((i) => Math.floor(i / 4) === Math.floor(ripe[0] / 4)); path = [[plotX(r[0]), plotY(r[0])], [plotX(r.at(-1)!) + (r.length > 1 ? 0 : 60), plotY(r[0])]] } }
      else if (s.tutorial === 1) path = [[recipeX(0), RECIPE_Y]]
      else if (s.tutorial === 2) { if (this.core.jobProgress('bench', 0) >= 1) { const p = jobPos('bench', 0, 1); path = [[p.x, p.y]] } }
      else if (s.tutorial === 3) { const i = s.orders.findIndex((o) => o?.recipe === 'spring_posy'); if (i >= 0) path = [[custX(i), 300]] }
      else if (this.seedId !== 'strawberry') path = [[seedX(1), SEED_Y]]
      else { const e = s.plots.map((_, i) => i).filter((i) => i < s.plotCount && this.core.stage(i) === 'empty'); if (e.length) { const r = e.filter((i) => Math.floor(i / 4) === Math.floor(e[0] / 4)); path = [[plotX(r[0]), plotY(r[0])], [plotX(r.at(-1)!), plotY(r[0])]] } }
    }
    this.hand.hidden = !path; if (!path) { this.handAt = now; return }
    if (!this.hand.innerHTML) this.hand.innerHTML = icon('ui_hand', 92)
    const k = ((now - this.handAt) / 1900) % 1, e = k < 0.12 ? 0 : k > 0.82 ? 1 : (1 - Math.cos(((k - 0.12) / 0.7) * Math.PI)) / 2
    const [a, b] = [path[0], path[1] ?? path[0]], tap = path.length === 1 ? Math.abs(Math.sin(k * Math.PI * 2)) * 14 : k < 0.12 || k > 0.86 ? 12 : 0
    const low = a[1] > 560 // near the bottom edge the hand points down so it stays on screen
    this.hand.style.transform = `translate(${a[0] + (b[0] - a[0]) * e - (low ? 50 : 30)}px,${a[1] + (b[1] - a[1]) * e + (low ? -112 - tap : tap - 4)}px) rotate(${low ? 180 : 0}deg)`
    this.hand.style.opacity = path.length === 2 && k > 0.92 ? '0' : '1'
  }
}
