import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { endersGamePages } = await import('~/system/migration/migrations/105-enders-game-pages')

let fake = resetFakeFirestore()
const migrate = () => endersGamePages.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    format: 'book',
    isbn13: '9780765317384',
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 105: the page count of Ender’s Game', () => {
  test('fills the empty count of that edition, once', async () => {
    book('a', {})

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('books', 'a')?.pageCount).toBe(256)
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('replaces no count, and leaves other editions and recordings alone', async () => {
    book('held', { pageCount: 324 })
    book('other', { isbn13: '9780812550702' })
    book('recording', { format: 'audiobook' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('books', 'held')?.pageCount).toBe(324)
    expect(fake.data('books', 'other')?.pageCount).toBeUndefined()
    expect(fake.data('books', 'recording')?.pageCount).toBeUndefined()
  })
})
