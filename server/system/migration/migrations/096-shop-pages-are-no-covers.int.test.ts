import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { shopPagesAreNoCovers } =
  await import('~/system/migration/migrations/096-shop-pages-are-no-covers')

let fake = resetFakeFirestore()
const migrate = () => shopPagesAreNoCovers.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader', title: id, ...fields })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'fr' })
})

describe('migration 96: shop pages are no covers', () => {
  test("drops a shop's page and keeps the cover picked since", async () => {
    const chosenCover = {
      source: 'url',
      url: 'https://images.epagine.fr/167/9791026815167_1_75.jpg',
    }
    book('a', {
      publishedCoverUrl: 'https://www.amazon.fr/MR-MIRACLE-0-KING-Tom/dp/B07NHRJ1QH/ref=mp_s_a_1_2',
      chosenCover,
    })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    expect(fake.data('books', 'a')).toEqual({ id: 'a', userId: 'reader', title: 'a', chosenCover })
    expect(fake.data('analytics', 'reader')).toMatchObject({ stale: true })
  })

  test("leaves every image, Amazon's included, and a book without a cover", async () => {
    const amazon = 'https://m.media-amazon.com/images/P/2266320483.01._SCLZZZZZZZ_.jpg'
    book('a', { publishedCoverUrl: amazon })
    book('b', {})
    book('c', { publishedCoverUrl: 'https://amazon.s3.amazonaws.com/cover.jpg' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    expect(fake.data('books', 'a')?.publishedCoverUrl).toBe(amazon)
    expect(fake.data('books', 'c')?.publishedCoverUrl).toBeDefined()
    expect(fake.data('analytics', 'reader')).toBeNull()
  })
})
