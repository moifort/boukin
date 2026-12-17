import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { portraitsFoundByHand } = await import(
  '~/system/migration/migrations/070-portraits-found-by-hand'
)
const { AUTHOR_PORTRAITS, NARRATOR_PORTRAITS } = await import(
  '~/system/migration/migrations/070-portraits-found-by-hand.data'
)

let fake = resetFakeFirestore()
const migrate = () => portraitsFoundByHand.migrate({ db: fakeDb() as never })
const everyone = NARRATOR_PORTRAITS.length + AUTHOR_PORTRAITS.length

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 70: portraits found by hand', () => {
  test('a described narrator keeps their description and takes the face, for good', async () => {
    fake.seed('narrators', 'thierry-blanc', {
      key: 'thierry-blanc',
      name: 'Thierry Blanc',
      biography: 'Comédien.',
      portraitUrl: 'https://upload.wikimedia.org/homonym.jpg',
      cataloguedAt: new Date('2026-11-01'),
    })

    expect(await migrate()).toEqual({ ok: true, transformed: everyone })

    expect(fake.data('narrators', 'thierry-blanc')).toMatchObject({
      biography: 'Comédien.',
      portraitUrl: expect.stringContaining('Thierry+Blanc'),
      corrected: ['portraitUrl'],
    })
  })

  test('an author nobody opened holds the face alone, still to be catalogued', async () => {
    await migrate()

    expect(fake.data('authors', 'brandon-sanderson')).toMatchObject({
      name: 'Brandon Sanderson',
      portraitUrl: expect.stringContaining('Brandon_Sanderson'),
      corrected: ['portraitUrl'],
    })
    expect(fake.data('authors', 'brandon-sanderson')).not.toHaveProperty('bibliographies')
  })

  test('a face a reader set by hand is left alone', async () => {
    fake.seed('narrators', 'thierry-blanc', {
      key: 'thierry-blanc',
      name: 'Thierry Blanc',
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: everyone - 1 })
    expect(fake.data('narrators', 'thierry-blanc')?.portraitUrl).toBe(
      'https://example.com/chosen.jpg',
    )
  })
})
