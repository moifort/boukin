import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/migration/migrations/102-goodreads-ratings.data', () => ({
  GOODREADS_RATINGS: {
    'project-hail-mary--andy-weir--en': { stars: 4.5, count: 1_200_000 },
    'gaston--franquin--fr': null,
  },
}))

const { goodreadsRatings } = await import('~/system/migration/migrations/102-goodreads-ratings')

const amazon = { stars: 4.7, count: 290_159 }
const goodreads = { stars: 4.5, count: 1_200_000, source: 'goodreads' }
const hailMary = { title: 'Project Hail Mary', authors: ['Andy Weir'], language: 'en' }

let fake = resetFakeFirestore()
const migrate = () => goodreadsRatings.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader-1', format: 'book', ...fields })
const lookup = (key: string, rating?: unknown) =>
  fake.seed('public-ratings', key, {
    key,
    lookedUpAt: new Date('2026-12-19'),
    ...(rating ? { rating } : {}),
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 102: Goodreads ratings', () => {
  test('replaces Amazon’s rating on the book and on the shared lookup', async () => {
    book('a', { ...hailMary, publicRating: amazon })
    lookup('project-hail-mary--andy-weir--en', amazon)

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'a')).toMatchObject({ ...hailMary, publicRating: goodreads })
    expect(fake.data('public-ratings', 'project-hail-mary--andy-weir--en')?.rating).toEqual(
      goodreads,
    )
  })

  test('rates a book Amazon did not', async () => {
    book('a', hailMary)
    lookup('project-hail-mary--andy-weir--en')

    await migrate()

    expect(fake.data('books', 'a')?.publicRating).toEqual(goodreads)
    expect(fake.data('public-ratings', 'project-hail-mary--andy-weir--en')?.rating).toEqual(
      goodreads,
    )
  })

  test('signs Amazon’s where Goodreads rates no such book', async () => {
    book('g', { title: 'Gaston', authors: ['Franquin'], language: 'fr', publicRating: amazon })
    lookup('gaston--franquin--fr', amazon)

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    const signed = { ...amazon, source: 'amazon' }
    expect(fake.data('books', 'g')?.publicRating).toEqual(signed)
    expect(fake.data('public-ratings', 'gaston--franquin--fr')?.rating).toEqual(signed)
  })

  test('leaves an imported recording its listeners’ rating, signed by Audible', async () => {
    const heard = { stars: 4.9, count: 319_399 }
    book('r', { ...hailMary, format: 'audiobook', audibleAsin: 'B08G9PRS1K', publicRating: heard })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    expect(fake.data('books', 'r')?.publicRating).toEqual({ ...heard, source: 'audible' })
  })

  test('forgets the rating of any other recording, whose source nothing tells', async () => {
    book('r', { ...hailMary, format: 'audiobook', publicRating: amazon })
    lookup('project-hail-mary--andy-weir--en--audio', amazon)

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'r')).not.toHaveProperty('publicRating')
    expect(fake.data('public-ratings', 'project-hail-mary--andy-weir--en--audio')).toBeNull()
  })

  test('forgets that nobody rated a recording Goodreads was never asked of', async () => {
    lookup('artemis--andy-weir--en--audio')

    await migrate()

    expect(fake.data('public-ratings', 'artemis--andy-weir--en--audio')).toBeNull()
  })

  test('leaves the ratings that name their source, found since the deploy', async () => {
    const found = { stars: 4.2, count: 900, source: 'goodreads' }
    book('n', { title: 'Artemis', authors: ['Andy Weir'], language: 'en', publicRating: found })
    book('r', { ...hailMary, format: 'audiobook', publicRating: found })
    lookup('artemis--andy-weir--en', found)
    lookup('project-hail-mary--andy-weir--en--audio', found)

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('forgets the rating of a book met since, so its page asks again', async () => {
    book('n', { title: 'Artemis', authors: ['Andy Weir'], language: 'en', publicRating: amazon })
    lookup('artemis--andy-weir--en', amazon)

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'n')).not.toHaveProperty('publicRating')
    expect(fake.data('public-ratings', 'artemis--andy-weir--en')).toBeNull()
  })

  test('forgets that nobody rated a book met since', async () => {
    lookup('artemis--andy-weir--en')

    await migrate()

    expect(fake.data('public-ratings', 'artemis--andy-weir--en')).toBeNull()
  })

  test('settles a lookup no store had answered', async () => {
    const key = 'project-hail-mary--andy-weir--en'
    fake.seed('public-ratings', key, { key, lookedUpAt: new Date(), unreachable: true })

    await migrate()

    expect(fake.data('public-ratings', key)?.rating).toEqual(goodreads)
    expect(fake.data('public-ratings', key)).not.toHaveProperty('unreachable')
  })

  test('a second run writes nothing', async () => {
    book('a', { ...hailMary, publicRating: amazon })
    book('n', { title: 'Artemis', authors: ['Andy Weir'], language: 'en', publicRating: amazon })
    book('g', { title: 'Gaston', authors: ['Franquin'], language: 'fr', publicRating: amazon })
    book('r', { ...hailMary, format: 'audiobook', audibleAsin: 'B1', publicRating: amazon })
    lookup('project-hail-mary--andy-weir--en', amazon)
    lookup('gaston--franquin--fr', amazon)
    lookup('artemis--andy-weir--en', amazon)
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
