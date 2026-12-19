import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { ReleaseUseCase } = await import('~/domain/release/use-case')
const { AuthorKey } = await import('~/domain/author/primitives')
const { BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('authors', 'stuart-turton', {
    key: 'stuart-turton',
    name: 'Stuart Turton',
    cataloguedAt: new Date('2026-12-17'),
    bibliographies: {
      fr: {
        series: [],
        books: [{ title: 'Le Diable et l’Eau sombre', language: 'fr', publishedIn: 2021 }],
        cataloguedAt: new Date('2026-12-17'),
      },
    },
  })
})

// Only what the page of the reader's language offers is described: nothing
// the device names beyond the author and a title it was shown.
describe('a book an author’s page offers, described for its page', () => {
  test('is not found outside the bibliography of the reader’s language', async () => {
    const key = AuthorKey('stuart-turton')
    const devil = BookTitle('Le Diable et l’Eau sombre')

    expect(await ReleaseUseCase.describeAuthorWork(reader, key, devil, 'en')).toBe('not-found')
    expect(await ReleaseUseCase.describeAuthorWork(reader, key, BookTitle('Inventé'), 'fr')).toBe(
      'not-found',
    )
    expect(await ReleaseUseCase.describeAuthorWork(reader, AuthorKey('nobody'), devil, 'fr')).toBe(
      'not-found',
    )
  })
})
