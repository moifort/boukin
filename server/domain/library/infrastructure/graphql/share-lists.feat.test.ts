import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))

const { schema } = await import('~/domain/shared/graphql/schema')
const { BookCommand } = await import('~/domain/book/command')
const { StarRating } = await import('~/domain/book/primitives')
const { SeriesOpinionCommand } = await import('~/domain/series-opinion/command')
const { SagaKey, SeriesName, VolumeNumber } = await import('~/domain/series/primitives')
const { BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId

beforeEach(() => {
  resetFakeFirestore()
  startFakeRequest()
})

const ask = async (source: string) => {
  const result = await graphql({
    schema,
    source,
    contextValue: {
      event: { node: { req: { headers: { 'accept-language': 'fr-FR' } } } },
      userId: reader,
    },
  })
  expect(result.errors).toBeUndefined()
  return JSON.parse(JSON.stringify(result.data))
}

const read = async (title: string, hidden = false) => {
  const { id } = await BookCommand.add(reader, { title: BookTitle(title) }, new Date())
  await BookCommand.setStatus(reader, id, 'read', new Date())
  await BookCommand.rate(reader, id, StarRating(5))
  if (hidden) await BookCommand.setHidden(reader, id, true)
}

describe('shareLists', () => {
  test('answers nothing for an empty library', async () => {
    expect(await ask('{ shareLists { kind } }')).toEqual({ shareLists: [] })
  })

  test('answers each list with its count and the books its image draws', async () => {
    await read('Dune')
    await read('Secret', true)

    const books = [{ title: 'Dune', coverUrl: null, rating: 5 }]
    expect(await ask('{ shareLists { kind count books { title coverUrl rating } } }')).toEqual({
      shareLists: [
        { kind: 'LOVED', count: 1, books },
        { kind: 'READ_LAST_YEAR', count: 1, books },
      ],
    })
  })
})

describe('libraryPage(shareable: true)', () => {
  test('leaves out what the reader marked "do not share"', async () => {
    await read('Dune')
    await read('Secret', true)

    const { all, shareable } = await ask(`{
      all: libraryPage(favorite: true) { books { title } }
      shareable: libraryPage(favorite: true, shareable: true) { books { title } }
    }`)

    expect(all.books).toHaveLength(2)
    expect(shareable.books).toEqual([{ title: 'Dune' }])
  })

  test('leaves it out of the books read too', async () => {
    await read('Dune')
    await read('Secret', true)

    const { libraryPage } = await ask(
      '{ libraryPage(status: READ, shareable: true) { books { title } } }',
    )

    expect(libraryPage.books).toEqual([{ title: 'Dune' }])
  })
})

describe('lovedSeries(shareable: true)', () => {
  test('leaves out a hearted saga whose every volume is marked "do not share"', async () => {
    const { id } = await BookCommand.add(
      reader,
      {
        title: BookTitle('Blackwater'),
        series: {
          saga: SagaKey('blackwater--x'),
          name: SeriesName('Blackwater'),
          volume: VolumeNumber(1),
          kind: 'main',
        },
      },
      new Date(),
    )
    await BookCommand.setHidden(reader, id, true)
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('blackwater--x'), true)

    const { libraryShelves } = await ask(`{
      libraryShelves {
        all: lovedSeries { name }
        shareable: lovedSeries(shareable: true) { name }
      }
    }`)

    expect(libraryShelves).toEqual({ all: [{ name: 'Blackwater' }], shareable: [] })
  })
})
