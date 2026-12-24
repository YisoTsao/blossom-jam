/** Everything the game needs from its host. The local version runs offline; the CrazyGames version wraps SDK v3. */
export type AdKind = 'rewarded' | 'midgame'
export type AdResult = 'finished' | 'adsDisabled' | 'unfilled' | 'adblock' | 'adCooldown' | 'other'
export interface Platform {
  name: string
  adsAvailable: boolean
  adblock: boolean
  muted: boolean
  locale: string
  loadingStart(): void
  loadingStop(): void
  gameplayStart(): void
  gameplayStop(): void
  happytime(): void
  load(key: string): string | null
  save(key: string, value: string): boolean
  /** onStart fires only when the video really begins: mute and pause there, not before. */
  requestAd(kind: AdKind, onStart: () => void): Promise<AdResult>
  onMuteChange(f: (muted: boolean) => void): void
}
/** Turn on for Full Launch. Basic Launch must not show ad buttons. */
export const ADS_ENABLED = false

class LocalPlatform implements Platform {
  name = 'local'; adsAvailable = false; adblock = false; muted = false; locale = navigator.language
  private memory: Record<string, string> = {}
  loadingStart() {} loadingStop() {} gameplayStart() {} gameplayStop() {} happytime() {} onMuteChange() {}
  load(k: string) { try { return localStorage.getItem(k) } catch { return this.memory[k] ?? null } }
  save(k: string, v: string) { this.memory[k] = v; try { localStorage.setItem(k, v); return true } catch { return false } }
  requestAd(): Promise<AdResult> { return Promise.resolve('adsDisabled') }
}
interface SDK {
  environment: string; init(): Promise<void>
  game: { gameplayStart(): void; gameplayStop(): void; loadingStart(): void; loadingStop(): void; happytime(): void; settings?: { muteAudio?: boolean }; addSettingsChangeListener(f: (s: { muteAudio?: boolean }) => void): void }
  ad: { requestAd(k: AdKind, cb: { adStarted(): void; adFinished(): void; adError(e: { code?: string }): void }): void; hasAdblock(): Promise<boolean> }
  data: { getItem(k: string): string | null; setItem(k: string, v: string): void }
  user?: { systemInfo?: { locale?: string } }
}
class CrazyPlatform implements Platform {
  name = 'crazygames'; adsAvailable = ADS_ENABLED; adblock = false; muted = false; locale: string
  constructor(private sdk: SDK) {
    this.locale = this.quiet(() => sdk.user?.systemInfo?.locale) ?? navigator.language
    this.muted = !!this.quiet(() => sdk.game.settings?.muteAudio)
    if (ADS_ENABLED) sdk.ad.hasAdblock().then((b) => { this.adblock = b }, () => {})
  }
  private quiet<T>(f: () => T): T | undefined { try { return f() } catch (e) { console.warn('CrazyGames SDK', e); return undefined } }
  loadingStart() { this.quiet(() => this.sdk.game.loadingStart()) }
  loadingStop() { this.quiet(() => this.sdk.game.loadingStop()) }
  gameplayStart() { this.quiet(() => this.sdk.game.gameplayStart()) }
  gameplayStop() { this.quiet(() => this.sdk.game.gameplayStop()) }
  happytime() { this.quiet(() => this.sdk.game.happytime()) }
  load(k: string) { return this.quiet(() => this.sdk.data.getItem(k)) ?? null }
  save(k: string, v: string) { return this.quiet(() => { this.sdk.data.setItem(k, v); return true }) ?? false }
  onMuteChange(f: (m: boolean) => void) { this.quiet(() => this.sdk.game.addSettingsChangeListener((s) => { this.muted = !!s.muteAudio; f(this.muted) })) }
  requestAd(kind: AdKind, onStart: () => void): Promise<AdResult> {
    if (!ADS_ENABLED) return Promise.resolve('adsDisabled')
    return new Promise((done) => {
      const fail = (code?: string) => { if (code === 'adsDisabled') this.adsAvailable = false; if (code === 'adblock') this.adblock = true; done((code as AdResult) ?? 'other') }
      try { this.sdk.ad.requestAd(kind, { adStarted: onStart, adFinished: () => done('finished'), adError: (e) => fail(e?.code) }) } catch { fail('other') }
    })
  }
}
const onCrazyGames = () => /(^|\.)(crazygames\.[a-z.]+|1001juegos\.com)$/.test(location.hostname) || new URLSearchParams(location.search).has('useLocalSdk')
export async function createPlatform(): Promise<Platform> {
  if (!onCrazyGames()) return new LocalPlatform()
  try {
    await new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'; s.onload = () => ok(); s.onerror = () => no(new Error('SDK blocked')); document.head.append(s) })
    const sdk = (window as unknown as { CrazyGames: { SDK: SDK } }).CrazyGames.SDK
    await sdk.init()
    return sdk.environment === 'disabled' ? new LocalPlatform() : new CrazyPlatform(sdk)
  } catch (e) { console.warn('Falling back to local platform', e); return new LocalPlatform() }
}
/** Anonymous funnel events. Kept in memory until a real analytics sink is chosen. */
export const analytics: { name: string; at: number; data?: object }[] = []
const once = new Set<string>()
export function track(name: string, data?: object) { if (name.startsWith('first_')) { if (once.has(name)) return; once.add(name) } analytics.push({ name, at: Date.now(), data }); if (analytics.length > 300) analytics.shift() }
