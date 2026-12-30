/** Everything the game needs from its host. The local version runs offline; the CrazyGames version wraps SDK v3. */
export type AdKind = 'rewarded' | 'midgame'
export type AdResult = 'finished' | 'adsDisabled' | 'unfilled' | 'adblock' | 'adCooldown' | 'other'
/** ok: false means the storage itself failed. That is not the same as "nothing saved yet". */
export type Read = { ok: true; value: string | null } | { ok: false }
export interface Storage { read(key: string): Read; write(key: string, value: string): boolean }
export interface Platform extends Storage {
  name: string
  /** Why progress can not be stored here, if it can not. */
  problem: 'sdk' | null
  device: 'desktop' | 'tablet' | 'mobile' | null
  adsAvailable: boolean
  adblock: boolean
  muted: boolean
  locale: string
  loadingStart(): void
  loadingStop(): void
  gameplayStart(): void
  gameplayStop(): void
  happytime(): void
  /** onStart fires only when the video really begins: mute and pause there, not before. */
  requestAd(kind: AdKind, onStart: () => void): Promise<AdResult>
  onMuteChange(f: (muted: boolean) => void): void
  /** Signing in or out swaps the player's data, so the game has to stop writing and start again. */
  onAccountChange(f: () => void): void
}
/** Turn on for Full Launch. Basic Launch must not show ad buttons. */
export const ADS_ENABLED = false

class LocalPlatform implements Platform {
  name = 'local'; adsAvailable = false; adblock = false; muted = false; locale = navigator.language; device = null
  constructor(readonly problem: Platform['problem'] = null) {}
  loadingStart() {} loadingStop() {} gameplayStart() {} gameplayStop() {} happytime() {} onMuteChange() {} onAccountChange() {}
  // With a problem set, this device's own storage may hold older progress than the account: touch nothing.
  read(k: string): Read { if (this.problem) return { ok: false }; try { return { ok: true, value: localStorage.getItem(k) } } catch { return { ok: false } } }
  write(k: string, v: string) { if (this.problem) return false; try { localStorage.setItem(k, v); return true } catch { return false } }
  requestAd(): Promise<AdResult> { return Promise.resolve('adsDisabled') }
}
interface SDK {
  environment: string; init(): Promise<void>
  game: { gameplayStart(): void; gameplayStop(): void; loadingStart(): void; loadingStop(): void; happytime(): void; settings?: { muteAudio?: boolean }; addSettingsChangeListener(f: (s: { muteAudio?: boolean }) => void): void }
  ad: { requestAd(k: AdKind, cb: { adStarted(): void; adFinished(): void; adError(e: { code?: string }): void }): void; hasAdblock(): Promise<boolean> }
  data: { getItem(k: string): string | null; setItem(k: string, v: string): void }
  user?: { systemInfo?: { locale?: string; device?: { type?: string } }; addAuthListener?(f: (u: unknown) => void): void }
}
class CrazyPlatform implements Platform {
  name = 'crazygames'; adsAvailable = ADS_ENABLED; adblock = false; muted = false; locale: string; problem = null; device: Platform['device']
  constructor(private sdk: SDK) {
    this.locale = this.quiet(() => sdk.user?.systemInfo?.locale) ?? navigator.language
    const d = this.quiet(() => sdk.user?.systemInfo?.device?.type); this.device = d === 'mobile' || d === 'tablet' || d === 'desktop' ? d : null
    this.muted = !!this.quiet(() => sdk.game.settings?.muteAudio)
    if (ADS_ENABLED) sdk.ad.hasAdblock().then((b) => { this.adblock = b }, () => {})
  }
  private quiet<T>(f: () => T): T | undefined { try { return f() } catch (e) { console.warn('CrazyGames SDK', e); return undefined } }
  loadingStart() { this.quiet(() => this.sdk.game.loadingStart()) }
  loadingStop() { this.quiet(() => this.sdk.game.loadingStop()) }
  gameplayStart() { this.quiet(() => this.sdk.game.gameplayStart()) }
  gameplayStop() { this.quiet(() => this.sdk.game.gameplayStop()) }
  happytime() { this.quiet(() => this.sdk.game.happytime()) }
  read(k: string): Read { try { return { ok: true, value: this.sdk.data.getItem(k) ?? null } } catch (e) { console.warn('CrazyGames data', e); return { ok: false } } }
  write(k: string, v: string) { return this.quiet(() => { this.sdk.data.setItem(k, v); return true }) ?? false }
  onAccountChange(f: () => void) { this.quiet(() => this.sdk.user?.addAuthListener?.(f)) }
  onMuteChange(f: (m: boolean) => void) { this.quiet(() => this.sdk.game.addSettingsChangeListener((s) => { this.muted = !!s.muteAudio; f(this.muted) })) }
  requestAd(kind: AdKind, onStart: () => void): Promise<AdResult> {
    if (!ADS_ENABLED) return Promise.resolve('adsDisabled')
    return new Promise((done) => {
      const fail = (code?: string) => { if (code === 'adsDisabled') this.adsAvailable = false; if (code === 'adblock') this.adblock = true; done((code as AdResult) ?? 'other') }
      try { this.sdk.ad.requestAd(kind, { adStarted: onStart, adFinished: () => done('finished'), adError: (e) => fail(e?.code) }) } catch { fail('other') }
    })
  }
}
/** A portal ZIP must activate the SDK even if the Preview tool uses a different host.
 * External hosting can explicitly add isCrazyGames=true; ordinary web deployment stays local. */
export function shouldUseSDK(mode: string, hostname: string, search: string) {
  const q = new URLSearchParams(search)
  return mode === 'crazygames' || /(^|\.)(crazygames\.[a-z.]+|1001juegos\.com)$/i.test(hostname) || q.has('useLocalSdk') || q.get('isCrazyGames') === 'true'
}
const URL_SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
async function late<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try { return await Promise.race([p, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('SDK timeout')), ms) })]) }
  finally { clearTimeout(timer) }
}
/** On CrazyGames a missing SDK is a problem to show, never a reason to quietly start a second, empty save. */
export async function createPlatform(mode = import.meta.env.MODE): Promise<Platform> {
  if (!shouldUseSDK(mode, location.hostname, location.search)) return new LocalPlatform()
  try {
    await late(new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = URL_SDK; s.onload = () => ok(); s.onerror = () => no(new Error('SDK blocked')); document.head.append(s) }), 10000)
    const sdk = (window as unknown as { CrazyGames: { SDK: SDK } }).CrazyGames.SDK
    await late(sdk.init(), 10000)
    if (sdk.environment === 'disabled') return new LocalPlatform('sdk')
    return new CrazyPlatform(sdk)
  } catch (e) { console.warn('CrazyGames SDK unavailable', e); return new LocalPlatform('sdk') }
}
/** Anonymous funnel events. Kept in memory until a real analytics sink is chosen. */
export const analytics: { name: string; at: number; data?: object }[] = []
const once = new Set<string>()
export function track(name: string, data?: object) { if (name.startsWith('first_')) { if (once.has(name)) return; once.add(name) } analytics.push({ name, at: Date.now(), data }); if (analytics.length > 300) analytics.shift() }
