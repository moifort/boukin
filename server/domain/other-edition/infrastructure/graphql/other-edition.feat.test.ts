import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/identity', () => ({ deleteAuthUser: async () => undefined }))
const { BookCommand } = await import('~/domain/book/command')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { schema } = await import('~/domain/shared/graphql/schema')

const reader = 'reader' as UserId
const key = 'endymion~dan-simmons~fr~audiobook'

const asked = (id: string) =>
  graphql({
    schema,
    source: `{ bookOtherEdition(id: "${id}") { store url takesFormat } }`,
    contextValue: { event: { node: { req: { headers: {} } } }, userId: reader },
  })

const keep = () =>
  BookCommand.add(reader, {
    title: BookTitle('Endymion'),
    authors: [AuthorName('Dan Simmons')],
    language: 'fr',
    format: 'book',
  })

let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('the other edition of a book', () => {
  test('names its store and its page', async () => {
    fake.seed('other-editions', key, {
      key,
      lookedUpAt: new Date(),
      isSold: true,
      asin: 'B07Q44JYLF',
    })

    const { data, errors } = await asked((await keep()).id)

    expect(errors).toBeUndefined()
    expect(data?.bookOtherEdition).toEqual({
      store: 'AUDIBLE',
      url: 'https://www.audible.fr/pd/B07Q44JYLF?tag=polyforms09-21',
      takesFormat: false,
    })
  })

  test('is null when nobody sells it, and for a book the reader does not hold', async () => {
    fake.seed('other-editions', key, { key, lookedUpAt: new Date(), isSold: false })

    for (const id of [(await keep()).id, 'nobody-s']) {
      const { data, errors } = await asked(id)
      expect(errors).toBeUndefined()
      expect(data?.bookOtherEdition).toBeNull()
    }
  })
})
