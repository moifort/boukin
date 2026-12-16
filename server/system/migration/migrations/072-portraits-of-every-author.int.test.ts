import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { portraitsOfEveryAuthor } = await import(
  '~/system/migration/migrations/072-portraits-of-every-author'
)
const { AUTHOR_PORTRAITS } = await import(
  '~/system/migration/migrations/072-portraits-of-every-author.data'
)

let fake = resetFakeFirestore()
const migrate = () => portraitsOfEveryAuthor.migrate({ db: fakeDb() as never })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 72: portraits of every author', () => {
  test('an author under a transliterated name takes the face of the original one', async () => {
    expect(await migrate()).toEqual({ ok: true, transformed: AUTHOR_PORTRAITS.length })

    expect(fake.data('authors', 'li-bardugo')).toMatchObject({
      name: 'Li Bardugo',
      portraitUrl: expect.stringContaining('commons.wikimedia.org'),
      corrected: ['portraitUrl'],
    })
  })

  test('a face a reader set by hand is left alone', async () => {
    fake.seed('authors', 'eiichiro-oda', {
      key: 'eiichiro-oda',
      name: 'Eiichiro Oda',
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: AUTHOR_PORTRAITS.length - 1 })
    expect(fake.data('authors', 'eiichiro-oda')).toMatchObject({
      portraitUrl: 'https://example.com/chosen.jpg',
    })
  })

  test('every name is unique', () => {
    expect(new Set(AUTHOR_PORTRAITS.map(([name]) => name)).size).toBe(AUTHOR_PORTRAITS.length)
  })
})
