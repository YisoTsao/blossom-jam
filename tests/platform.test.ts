import { afterEach, describe, expect, it, vi } from 'vitest'
import { ADS_ENABLED, createPlatform, shouldUseSDK } from '../src/platform'
const init = (opts: { environment?: string; blocked?: boolean; search?: string } = {}) => {
  const localGet = vi.fn(() => 'ordinary-web-save'), localSet = vi.fn()
  const values = new Map<string, string>()
  let settingsListener: (settings: { muteAudio: boolean }) => void = () => {}
  let authListener: (user: object) => void = () => {}
  const sdk = {
    environment: opts.environment ?? 'local', init: vi.fn(async () => {}),
    game: { settings: { muteAudio: true }, loadingStart: vi.fn(), loadingStop: vi.fn(), gameplayStart: vi.fn(), gameplayStop: vi.fn(), happytime: vi.fn(), addSettingsChangeListener: (f: typeof settingsListener) => { settingsListener = f } },
    ad: {requestAd: vi.fn(), hasAdblock: vi.fn(async () => false)},
    data: {getItem: vi.fn((k: string) => values.get(k) ?? null), setItem: vi.fn((k:string, v:string) => { values.set(k, v) })},
    user: { systemInfo: {locale: 'en-US', device: { type: 'desktop' }}, addAuthListener: (f: typeof authListener) => { authListener = f } },
  }
  const append = vi.fn((s: {src: string; onload: () => void; onerror: () => void}) => { if (opts.blocked) s.onerror(); else s.onload() })
  vi.stubGlobal('document', {createElement: () => ({}), head: {append}})
  vi.stubGlobal('window', {CrazyGames: {SDK: sdk}})
  vi.stubGlobal('location', {hostname: 'example.test', search: opts.search ?? ''})
  vi.stubGlobal('navigator', {language: 'en-US'})
  vi.stubGlobal('localStorage', {getItem: localGet,setItem: localSet})
  return { sdk, append, localGet, localSet, emitMute: (muteAudio: boolean) => settingsListener({muteAudio}), emitAuth: () => authListener({username: 'new-player'}) }
}
afterEach(() => vi.unstubAllGlobals())
describe('CrazyGames release integration', () => {
  it('does not require a specific host for the upload build, preserves standalone web', () => {
    expect(shouldUseSDK('crazygames','preview.example.test','')).toBe(true)
    expect(shouldUseSDK('production','blossom-jam.vercel.app','')).toBe(false)
    expect(shouldUseSDK('production','games.crazygames.com','')).toBe(true)
    expect(shouldUseSDK('production','localhost','?useLocalSdk=true')).toBe(true)
    expect(shouldUseSDK('production','blossom-jam.vercel.app','?isCrazyGames=true')).toBe(true)
    expect(shouldUseSDK('production','blossom-jam.vercel.app','?isCrazyGames=false')).toBe(false)
  })
  it('keeps plain web saves local and makes no SDK network request', async () => {
    const {append,localGet} = init()
    const p = await createPlatform('production')
    expect(p.name).toBe('local')
    expect(p.read('save')).toEqual({ok:true,value:'ordinary-web-save'})
    expect(localGet).toHaveBeenCalledOnce()
    expect(append).not.toHaveBeenCalled()
  })
  it('initializes SDK, uses only SDK data, handles settings and auth, sends events without Basic ads', async () => {
    const h = init()
    const p = await createPlatform('crazygames')
    expect(h.append).toHaveBeenCalledWith(expect.objectContaining({src:'https://sdk.crazygames.com/crazygames-sdk-v3.js'}))
    expect(h.sdk.init).toHaveBeenCalledOnce()
    expect(p.name).toBe('crazygames')
    expect(p.muted).toBe(true)
    const mute = vi.fn(), auth = vi.fn()
    p.onMuteChange(mute); p.onAccountChange(auth); h.emitMute(false); h.emitAuth()
    expect(p.muted).toBe(false); expect(mute).toHaveBeenCalledWith(false); expect(auth).toHaveBeenCalledOnce()
    p.loadingStart(); p.loadingStop(); p.gameplayStart(); p.gameplayStop()
    for (const f of [h.sdk.game.loadingStart,h.sdk.game.loadingStop,h.sdk.game.gameplayStart,h.sdk.game.gameplayStop]) expect(f).toHaveBeenCalledOnce()
    expect(p.write('save','data')).toBe(true); expect(p.read('save')).toEqual({ok:true,value:'data'})
    expect(h.localGet).not.toHaveBeenCalled(); expect(h.localSet).not.toHaveBeenCalled()
    expect(ADS_ENABLED).toBe(false)
    expect(await p.requestAd('rewarded',vi.fn())).toBe('adsDisabled')
    expect(h.sdk.ad.requestAd).not.toHaveBeenCalled(); expect(h.sdk.ad.hasAdblock).not.toHaveBeenCalled()
  })
  it('fails safely when SDK is disabled or blocked rather than overwriting a local save', async () => {
    for (const config of [{environment:'disabled'},{blocked:true}]) {
      const h = init(config)
      const p = await createPlatform('crazygames')
      expect(p.problem).toBe('sdk')
      expect(p.read('save')).toEqual({ok:false}); expect(p.write('save','new')).toBe(false)
      expect(h.localGet).not.toHaveBeenCalled(); expect(h.localSet).not.toHaveBeenCalled()
    }
  })
})
