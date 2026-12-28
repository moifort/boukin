import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { writeRatingsFound } = await import('~/system/migration/ratings-found')

const found = { stars: 4.5, count: 1_200_000, source: 'goodreads' as const }
const heard = { stars: 4.9, count: 319_399, source: 'audible' as const }
const kept = { stars: 4.7, count: 290_159 }
const key = 'project-hail-mary--andy-weir--en'
const hailMary = { title: 'Project Hail Mary', authors: ['Andy Weir'], language: 'en' }

let fake = resetFakeFirestore()
const write = () => writeRatingsFound(fakeDb() as never, { [key]: found, [`${key}--audio`]: heard })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('the ratings a nightly catch-up found', () => {
  test('are written on the books without one, a recording by its listeners', async () => {
    fake.seed('books', 'a', { id: 'a', ...hailMary, format: 'book' })
    fake.seed('books', 'r', { id: 'r', ...hailMary, format: 'audiobook' })

    await write()

    expect(fake.data('books', 'a')?.publicRating).toEqual(found)
    expect(fake.data('books', 'r')?.publicRating).toEqual(heard)
  })

  test('settle the shared lookup that found nobody or reached no source', async () => {
    fake.seed('public-ratings', key, { key, lookedUpAt: new Date(), unreachable: true })

    await write()

    expect(fake.data('public-ratings', key)?.rating).toEqual(found)
    expect(fake.data('public-ratings', key)).not.toHaveProperty('unreachable')
  })

  test('replace no rating', async () => {
    fake.seed('books', 'a', { id: 'a', ...hailMary, format: 'book', publicRating: kept })
    fake.seed('public-ratings', key, { key, lookedUpAt: new Date(), rating: kept })

    await write()

    expect(fake.data('books', 'a')?.publicRating).toEqual(kept)
    expect(fake.data('public-ratings', key)?.rating).toEqual(kept)
  })

  test('are written once', async () => {
    fake.seed('books', 'a', { id: 'a', ...hailMary, format: 'book' })
    expect(await write()).toBe(3)
    expect(await write()).toBe(0)
  })
})
