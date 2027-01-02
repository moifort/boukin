import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { ratingsOfTheVolumeNamed } =
  await import('~/system/migration/migrations/113-ratings-of-the-volume-named')

const key = 'romans-durs-volume-7-1947-1949--georges-simenon--fr'
const wrong = { stars: 4.5, count: 156, source: 'amazon' }
const right = { stars: 4.6, count: 35, source: 'amazon' }

let fake = resetFakeFirestore()
const migrate = () => ratingsOfTheVolumeNamed.migrate({ db: fakeDb() as never })

const simenon = (id: string, volume: string, publicRating?: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    title: `Romans durs — ${volume}`,
    authors: ['Georges Simenon'],
    language: 'fr',
    format: 'book',
    ...(publicRating ? { publicRating } : {}),
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 113: volumes rated as another of their saga', () => {
  test('take their own rating, on the lookup and on the books, once', async () => {
    fake.seed('public-ratings', key, { key, rating: wrong })
    simenon('seventh', 'Volume 7 — 1947-1949', wrong)

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })
    expect(fake.data('public-ratings', key)?.rating).toEqual(right)
    expect(fake.data('books', 'seventh')?.publicRating).toEqual(right)
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('leaves alone another volume, another rating and none', async () => {
    const other = { stars: 4.2, count: 90, source: 'goodreads' }
    simenon('first', 'Volume 1 — 1931-1934', wrong)
    simenon('corrected', 'Volume 7 — 1947-1949', other)
    simenon('unrated', 'Volume 7 — 1947-1949')

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('books', 'first')?.publicRating).toEqual(wrong)
    expect(fake.data('books', 'corrected')?.publicRating).toEqual(other)
    expect(fake.data('books', 'unrated')?.publicRating).toBeUndefined()
  })
})
