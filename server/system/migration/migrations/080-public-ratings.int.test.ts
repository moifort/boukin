import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/migration/migrations/080-public-ratings.data', () => ({
  LOOKED_UP_AT: '2026-12-19T12:00:00.000Z',
  ratedKeyOf: (title: string, author: string | undefined, language: string) =>
    [title, author ?? '', language].join(' | '),
  AMAZON_RATINGS: {
    'Project Hail Mary | Andy Weir | en': { stars: 4.7, count: 290_159 },
    'Le Nom du vent | Patrick Rothfuss | fr': { stars: 4.5, count: 3_014 },
    'Unrated | Nobody | fr': null,
  },
  AUDIBLE_RATINGS: { B08G9PRS1K: { stars: 4.9, count: 12_402 } },
}))

const { publicRatings } = await import('~/system/migration/migrations/080-public-ratings')

let fake = resetFakeFirestore()
const migrate = () => publicRatings.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader-1', ...fields })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 80: public ratings', () => {
  test('gives a book Amazon’s rating, by title, first author and language', async () => {
    book('a', {
      title: 'Project Hail Mary',
      authors: ['Andy Weir', 'Someone'],
      language: 'en',
    })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    expect(fake.data('books', 'a')?.publicRating).toEqual({
      stars: 4.7,
      count: 290_159,
    })
  })

  test('gives an Audible recording Audible’s rating', async () => {
    book('r', {
      title: 'Project Hail Mary',
      authors: ['Andy Weir'],
      language: 'en',
      format: 'audiobook',
      audibleAsin: 'B08G9PRS1K',
    })

    await migrate()

    expect(fake.data('books', 'r')?.publicRating).toEqual({
      stars: 4.9,
      count: 12_402,
    })
  })

  test('replaces no rating a book holds, and leaves an unrated one without', async () => {
    book('a', {
      title: 'Project Hail Mary',
      authors: ['Andy Weir'],
      language: 'en',
      publicRating: { stars: 4.2, count: 10 },
    })
    book('u', { title: 'Unrated', authors: ['Nobody'], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    expect(fake.data('books', 'a')?.publicRating).toEqual({
      stars: 4.2,
      count: 10,
    })
    expect(fake.data('books', 'u')).not.toHaveProperty('publicRating')
  })

  test('keeps every Amazon answer as the shared lookup, a book it does not rate included', async () => {
    fake.seed('public-ratings', 'nom-du-vent--patrick-rothfuss--fr', {
      key: 'nom-du-vent--patrick-rothfuss--fr',
      lookedUpAt: new Date('2026-12-01'),
      rating: { stars: 4.6, count: 3_100 },
    })

    await migrate()

    expect(fake.data('public-ratings', 'project-hail-mary--andy-weir--en')).toMatchObject({
      rating: { stars: 4.7, count: 290_159 },
    })
    expect(fake.data('public-ratings', 'unrated--nobody--fr')).toMatchObject({
      key: 'unrated--nobody--fr',
    })
    expect(fake.data('public-ratings', 'unrated--nobody--fr')).not.toHaveProperty('rating')
    expect(fake.data('public-ratings', 'nom-du-vent--patrick-rothfuss--fr')?.rating).toEqual({
      stars: 4.6,
      count: 3_100,
    })
  })

  test('a second run writes nothing', async () => {
    book('a', {
      title: 'Project Hail Mary',
      authors: ['Andy Weir'],
      language: 'en',
    })
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
