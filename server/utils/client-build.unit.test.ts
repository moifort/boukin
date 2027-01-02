import { describe, expect, test } from 'bun:test'
import { clientBuildOf, userAgentOf } from '~/utils/client-build'

describe('clientBuildOf', () => {
  test('a build run from Xcode is a debug build', () => {
    expect(clientBuildOf('Boukin/1 CFNetwork/3896.200.61 Darwin/27.2.0')).toEqual({
      client: 'Boukin/1',
      debugBuild: true,
      e2eBuild: false,
    })
  })

  test('an Android debug build is one too', () => {
    expect(clientBuildOf('Boukin/1 (Android 16; com.polyforms.shiori.app)')).toEqual({
      client: 'Boukin/1',
      debugBuild: true,
      e2eBuild: false,
    })
  })

  test('the Android end-to-end build is a test build, and a debug one', () => {
    expect(clientBuildOf('Boukin-E2E/1 (Android 16; com.polyforms.shiori.app.e2e)')).toEqual({
      client: 'Boukin-E2E/1',
      debugBuild: true,
      e2eBuild: true,
    })
  })

  test('a TestFlight, App Store or Google Play build is not', () => {
    expect(clientBuildOf('Boukin/1572 CFNetwork/3860.600.12 Darwin/25.5.0')).toEqual({
      client: 'Boukin/1572',
      debugBuild: false,
      e2eBuild: false,
    })
    expect(clientBuildOf('Boukin/12 CFNetwork/3860.600.12 Darwin/25.5.0').debugBuild).toBe(false)
    expect(clientBuildOf('Boukin/1690 (Android 16; com.polyforms.shiori.app)').debugBuild).toBe(
      false,
    )
  })

  test('a build of the app under its first name is read the same way', () => {
    expect(clientBuildOf('Shiori/1 CFNetwork/3896.200.61 Darwin/27.2.0').debugBuild).toBe(true)
    expect(clientBuildOf('Shiori/2415 CFNetwork/3896.200.61 Darwin/27.2.0')).toEqual({
      client: 'Shiori/2415',
      debugBuild: false,
      e2eBuild: false,
    })
    expect(clientBuildOf('Shiori-E2E/1 (Android 16; com.polyforms.shiori.app.e2e)')).toEqual({
      client: 'Shiori-E2E/1',
      debugBuild: true,
      e2eBuild: true,
    })
  })

  test('another client keeps its first token', () => {
    expect(clientBuildOf('okhttp/5.3.0')).toEqual({
      client: 'okhttp/5.3.0',
      debugBuild: false,
      e2eBuild: false,
    })
  })

  test('no user agent is an unknown client', () => {
    expect(clientBuildOf(undefined)).toEqual({
      client: 'unknown',
      debugBuild: false,
      e2eBuild: false,
    })
    expect(clientBuildOf('  ')).toEqual({ client: 'unknown', debugBuild: false, e2eBuild: false })
  })
})

describe('userAgentOf', () => {
  test('reads the header off the event, and nothing off an event with no request', () => {
    expect(userAgentOf({ node: { req: { headers: { 'user-agent': 'Boukin/1' } } } })).toBe(
      'Boukin/1',
    )
    expect(userAgentOf({})).toBeUndefined()
    expect(userAgentOf(undefined)).toBeUndefined()
  })
})
