import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { coversFoundByHand } = await import('~/system/migration/migrations/067-covers-found-by-hand')

let fake = resetFakeFirestore()
const migrate = () => coversFoundByHand.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader', format: 'book', ...fields })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'sr' })
})

describe('migration 67: covers found by hand', () => {
  test('a coverless book takes the cover found for its work', async () => {
    book('a', { title: 'Sumrak', authors: ['Stepen Majer'], language: 'sr' })
    book('b', { title: 'Dune', authors: [], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'a')?.publishedCoverUrl).toBe(
      'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/418396.jpg',
    )
    expect(fake.data('books', 'b')?.publishedCoverUrl).toBe(
      'https://m.media-amazon.com/images/P/2266320483.01._SCLZZZZZZZ_.jpg',
    )
  })

  test('a book that draws a cover, or another work, is left alone', async () => {
    book('a', { title: 'Sumrak', authors: ['Stepen Majer'], language: 'sr', coverPath: 'c/a.jpg' })
    book('b', { title: 'Sumrak', authors: ['Someone Else'], language: 'sr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
