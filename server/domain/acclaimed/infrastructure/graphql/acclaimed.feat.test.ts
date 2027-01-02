import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))
mock.module('~/system/identity', () => ({
  deleteAuthUser: async () => undefined,
}))
const { schema } = await import('~/domain/shared/graphql/schema')

const reader = 'reader' as UserId
const french = { node: { req: { headers: { 'accept-language': 'fr-FR' } } } }
const ask = (source: string, variableValues?: Record<string, unknown>) =>
  graphql({ schema, source, contextValue: { event: french, userId: reader }, variableValues })

let fake: FakeFirestore

const shelve = (id: string, title: string) =>
  fake.seed('books', id, {
    id,
    userId: reader,
    title,
    authors: ['Somebody'],
    format: 'book',
    media: ['print'],
    genre: 'science-fiction',
    subgenres: [],
    narrators: [],
    language: 'fr',
    status: 'read',
    hidden: false,
    addedAt: new Date(),
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  shelve('one', 'Fondation')
  shelve('two', 'Hypérion')
  shelve('three', 'Ubik')
  fake.seed('acclaimed-charts', 'fr~science-fiction', {
    id: 'fr~science-fiction',
    language: 'fr',
    genres: ['science-fiction'],
    readAt: new Date(),
    books: [
      {
        key: 'silo--hugh-howey',
        title: 'Silo',
        authors: ['Hugh Howey'],
        language: 'fr',
        format: 'book',
        stars: 4.6,
        count: 2362,
        source: 'goodreads',
        isbn13: '9782253183532',
        coverUrl: 'https://images-eu.ssl-images-amazon.com/images/I/silo.jpg',
      },
    ],
  })
})

const RAIL = `{
  acclaimedBooks {
    id key format genre stars ratingsCount ratingSource wishableFormats
    release { title authors coverUrl }
  }
}`

describe('« Populaires »', () => {
  test('lists what the chart of the reader’s genre acclaims, with its rating and genre', async () => {
    const result = await ask(RAIL)
    expect(result.errors).toBeUndefined()
    expect(result.data?.acclaimedBooks).toEqual([
      {
        id: 'silo--hugh-howey--book--fr',
        key: 'silo--hugh-howey',
        format: 'BOOK',
        genre: 'SCIENCE_FICTION',
        stars: 4.6,
        ratingsCount: 2362,
        ratingSource: 'GOODREADS',
        wishableFormats: ['BOOK'],
        release: expect.objectContaining({ title: 'Silo', authors: ['Hugh Howey'] }),
      },
    ])
  })

  test('drops a book the reader turns down', async () => {
    const dismissed = await ask('mutation { dismissAcclaimedBook(key: "silo--hugh-howey") }')
    expect(dismissed.errors).toBeUndefined()
    expect((await ask(RAIL)).data?.acclaimedBooks).toEqual([])

    await ask('mutation { reconsiderAcclaimedBook(key: "silo--hugh-howey") }')
    expect((await ask(RAIL)).data?.acclaimedBooks).toHaveLength(1)
  })

  test('lists one genre’s chart to a reader who never read it, and nothing without a chart', async () => {
    fake.seed('acclaimed-charts', 'fr~romance', {
      id: 'fr~romance',
      language: 'fr',
      genres: ['romance'],
      readAt: new Date(),
      books: [
        {
          key: 'fourth-wing--rebecca-yarros',
          title: 'Fourth Wing',
          authors: ['Rebecca Yarros'],
          language: 'fr',
          format: 'book',
          stars: 5,
          count: 721,
        },
      ],
    })
    const result = await ask(`{
      romance: acclaimedBooks(genre: ROMANCE) { key genre ratingSource }
      poetry: acclaimedBooks(genre: POETRY) { key genre }
    }`)
    expect(result.errors).toBeUndefined()
    expect(result.data as Record<string, unknown>).toEqual({
      // A chart kept before the source was recorded.
      romance: [{ key: 'fourth-wing--rebecca-yarros', genre: 'ROMANCE', ratingSource: null }],
      poetry: [],
    })
  })
})
