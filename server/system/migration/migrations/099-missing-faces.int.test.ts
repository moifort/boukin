import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

const written: string[] = []

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({
    write: async (path: string) => {
      written.push(path)
    },
  }),
}))

const { missingFaces } = await import('~/system/migration/migrations/099-missing-faces')
const { AUTHOR_PORTRAITS, NARRATOR_PORTRAITS } =
  await import('~/system/migration/migrations/099-missing-faces.data')

let fake = resetFakeFirestore()
const realFetch = globalThis.fetch
const everyone = AUTHOR_PORTRAITS.length + NARRATOR_PORTRAITS.length
const migrate = () => missingFaces.migrate({ db: fakeDb() as never })
const answering = (response: () => Response) => {
  globalThis.fetch = (async () => response()) as unknown as typeof fetch
}

beforeEach(() => {
  fake = resetFakeFirestore()
  written.length = 0
  answering(() => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/jpeg' } }))
  fake.seed('influencers', 'culturythm~fr', { key: 'culturythm', language: 'fr', accounts: [] })
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('migration 99: missing faces', () => {
  test('authors, narrators and the influencer take their picture', async () => {
    fake.seed('authors', 'mark-lawrence', {
      key: 'mark-lawrence',
      name: 'Mark Lawrence',
      biography: 'Novelist.',
      cataloguedAt: new Date('2026-11-01'),
    })

    expect(await migrate()).toEqual({ ok: true, transformed: everyone + 1 })

    expect(fake.data('authors', 'mark-lawrence')).toMatchObject({
      biography: 'Novelist.',
      portraitUrl: expect.stringContaining('https://'),
      corrected: ['portraitUrl'],
    })
    expect(fake.data('narrators', 'sope-dirisu')?.portraitUrl).toContain('Sope_dirisu')
    expect(written).toHaveLength(1)
    expect(fake.data('influencers', 'culturythm~fr')?.avatarPath).toBe(written[0])
  })

  test('a second run changes nothing', async () => {
    await migrate()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('a picture not served leaves the influencer as they were', async () => {
    answering(() => new Response('{}', { status: 403 }))
    expect(await migrate()).toEqual({ ok: true, transformed: everyone })
    expect(fake.data('influencers', 'culturythm~fr')).not.toHaveProperty('avatarPath')
  })
})
