import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { kindleCoversByAsin } = await import(
  '~/system/migration/migrations/066-kindle-covers-by-asin'
)

let fake = resetFakeFirestore()
const migrate = () => kindleCoversByAsin.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    title: 'Overwatch',
    authors: ['Robert Brooks'],
    format: 'comic',
    language: 'fr',
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'fr' })
})

describe('migration 66: Kindle covers by ASIN', () => {
  test('a coverless Kindle import takes the cover of its ASIN', async () => {
    book('a', { kindleAsin: 'B01GGOEM7K' })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    expect(fake.data('books', 'a')?.kindleCoverUrl).toBe(
      'https://m.media-amazon.com/images/P/B01GGOEM7K.01._SCLZZZZZZZ_.jpg',
    )
  })

  test('a book that draws a cover, or an ASIN not in the list, is left alone', async () => {
    book('a', { kindleAsin: 'B01GGOEM7K', publishedCoverUrl: 'https://covers.example/a.jpg' })
    book('b', { kindleAsin: 'B000000000' })
    book('c', {})

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('books', 'a')?.kindleCoverUrl).toBeUndefined()
  })
})
