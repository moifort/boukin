import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

const written: { path: string; type: string }[] = []

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({
    write: async (path: string, _body: Buffer, type: string) => {
      written.push({ path, type })
    },
  }),
}))

const { influencerPhotosFromTheirNetwork } =
  await import('~/system/migration/migrations/091-influencer-photos-from-their-network')

let fake = resetFakeFirestore()
const realFetch = globalThis.fetch
const asked: string[] = []

beforeEach(() => {
  fake = resetFakeFirestore()
  written.length = 0
  asked.length = 0
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input)
    asked.push(url)
    return url.includes('/tiktok/')
      ? new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })
      : new Response('{}', { status: 403, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('influencer photos from their network', () => {
  test('replaces the picture with the first network that serves a photo', async () => {
    fake.seed('influencers', 'altharic~fr', {
      key: 'altharic',
      language: 'fr',
      accounts: [
        { platform: 'instagram', handle: 'altharic' },
        { platform: 'tiktok', handle: '@Altharic' },
      ],
      avatarPath: 'influencers/old',
    })

    const result = await influencerPhotosFromTheirNetwork.migrate({ db: fakeDb() })

    expect(result).toEqual({ ok: true, transformed: 1 })
    expect(asked).toEqual([
      'https://unavatar.io/instagram/altharic?fallback=false',
      'https://unavatar.io/tiktok/Altharic?fallback=false',
    ])
    expect(written).toHaveLength(1)
    expect(written[0]?.type).toBe('image/jpeg')
    expect(fake.data('influencers', 'altharic~fr')?.avatarPath).toBe(written[0]?.path)
  })

  test('leaves an account no network answers for as it was', async () => {
    fake.seed('influencers', 'lea~fr', {
      key: 'lea',
      language: 'fr',
      accounts: [{ platform: 'instagram', handle: 'lea' }],
      avatarPath: 'influencers/kept',
    })

    const result = await influencerPhotosFromTheirNetwork.migrate({ db: fakeDb() })

    expect(result).toEqual({ ok: true, transformed: 0 })
    expect(written).toEqual([])
    expect(fake.data('influencers', 'lea~fr')?.avatarPath).toBe('influencers/kept')
  })
})
