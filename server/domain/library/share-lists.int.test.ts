import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { BookId } from '~/domain/book/types'
import type { ShareListKind } from '~/domain/library/types'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async (path: string) => `https://fake.store/${path}` }),
}))

const { BookCommand } = await import('~/domain/book/command')
const { BookQuery } = await import('~/domain/book/query')
const { StarRating } = await import('~/domain/book/primitives')
const { LibraryUseCase } = await import('~/domain/library/use-case')
const { SeriesOpinionCommand } = await import('~/domain/series-opinion/command')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { SagaKey, SeriesName, VolumeNumber } = await import('~/domain/series/primitives')
const { WishUseCase } = await import('~/domain/wish/use-case')

const reader = 'reader-1' as UserId
const NOW = new Date('2026-12-26T10:00:00.000Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000)

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  startFakeRequest()
})

const read = async (
  title: string,
  days: number,
  { rating, hidden, saga }: { rating?: number; hidden?: boolean; saga?: string } = {},
): Promise<BookId> => {
  const { id } = await BookCommand.add(
    reader,
    {
      title: BookTitle(title),
      series: saga
        ? {
            saga: SagaKey(`${saga.toLowerCase()}--x`),
            name: SeriesName(saga),
            volume: VolumeNumber(1),
            kind: 'main',
          }
        : undefined,
    },
    daysAgo(days),
  )
  await BookCommand.setStatus(reader, id, 'read', daysAgo(days))
  if (rating) await BookCommand.rate(reader, id, StarRating(rating))
  if (hidden) await BookCommand.setHidden(reader, id, true)
  return id
}

const wish = (title: string, days: number) =>
  WishUseCase.wish(
    reader,
    { title: BookTitle(title), authors: [AuthorName('Susanna Clarke')], format: 'book' },
    { kind: 'discovery' },
    daysAgo(days),
  )

const awaitEdition = (title: string, date: string, days: number) => {
  fake.seed('awaited-editions', title, {
    id: title,
    userId: reader,
    format: 'book',
    language: 'fr',
    watchKey: title,
    awaitedAt: daysAgo(days),
    source: { title: `${title} (original)`, authors: ['Brandon Sanderson'], language: 'en' },
  })
  fake.seed('releases', title, {
    key: title,
    title: `${title} (original)`,
    originalLanguage: 'en',
    language: 'fr',
    format: 'book',
    checkedAt: daysAgo(1),
    found: { title, date, isbn13: '9791028105914', coverUrl: `https://covers.test/${title}.jpg` },
  })
}

const listOf = async (kind: ShareListKind) =>
  (await LibraryUseCase.shareLists(reader, 'fr', NOW)).find((list) => list.kind === kind)

const titlesOf = (list?: { books: { title: string }[] }) =>
  list?.books.map((book) => String(book.title))

describe('the lists a reader sends a friend', () => {
  test('leave out the empty ones', async () => {
    expect(await LibraryUseCase.shareLists(reader, 'fr', NOW)).toEqual([])
  })

  test('hold what was read over twelve months, the best rated first', async () => {
    await read('Dune', 10, { rating: 4 })
    await read('Hypérion', 20, { rating: 5 })
    await read('Silo', 5)
    await read('Fondation', 400, { rating: 5 })

    const list = await listOf('read-last-year')

    expect(list?.count).toBe(3)
    expect(titlesOf(list)).toEqual(['Hypérion', 'Dune', 'Silo'])
    expect(list?.books.map((book) => book.rating)).toEqual([
      StarRating(5),
      StarRating(4),
      undefined,
    ])
  })

  test('hold the loved books, a volume left unrated judged by its saga', async () => {
    await read('Dune', 10, { rating: 5 })
    await read('Blackwater', 5, { saga: 'Blackwater' })
    await read('Silo', 2, { rating: 3 })
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('blackwater--x'), true)

    expect(titlesOf(await listOf('loved'))).toEqual(['Blackwater', 'Dune'])
  })

  test('never hold a book marked "do not share"', async () => {
    await read('Dune', 10, { rating: 5 })
    await read('Secret', 5, { rating: 5, hidden: true })

    const lists = await LibraryUseCase.shareLists(reader, 'fr', NOW)

    expect(lists.map((list) => [list.kind, list.count, titlesOf(list)])).toEqual([
      ['loved', 1, ['Dune']],
      ['read-last-year', 1, ['Dune']],
    ])
  })

  test('count every book and draw nine', async () => {
    for (let book = 0; book < 12; book++) await read(`Book ${book}`, book + 1)

    const list = await listOf('read-last-year')

    expect(list?.count).toBe(12)
    expect(list?.books).toHaveLength(9)
  })

  test('offer as gifts the wishes and the editions out, those with a cover first', async () => {
    // Seeded first: wishing reads the editions awaited, then kept in memory.
    awaitEdition('Les mensonges de Locke Lamora', '2026-12-01', 60)
    awaitEdition('Vent et vérité', '2027-03-12', 60)
    await wish('Piranesi', 1)

    const list = await listOf('gift-ideas')

    expect(list?.count).toBe(2)
    expect(list?.books).toEqual([
      {
        title: BookTitle('Les mensonges de Locke Lamora'),
        coverUrl: 'https://covers.test/Les mensonges de Locke Lamora.jpg',
      },
      { title: BookTitle('Piranesi'), coverUrl: undefined },
    ])
  })
})

describe('a list written into a message', () => {
  test('pages through the books read less those marked "do not share"', async () => {
    await read('Dune', 1)
    await read('Secret', 2, { hidden: true })
    await read('Silo', 3)
    const view = { status: 'read', shareable: true } as const

    const first = await BookQuery.libraryPage(reader, { limit: 1 }, view)
    const second = await BookQuery.libraryPage(
      reader,
      { limit: 1, after: first.books[0]?.id },
      view,
    )

    expect([...first.books, ...second.books].map((book) => String(book.title))).toEqual([
      'Dune',
      'Silo',
    ])
    expect([first.hasMore, second.hasMore]).toEqual([true, false])
  })

  test('leaves out a hearted saga whose every volume is marked "do not share"', async () => {
    await read('Blackwater', 5, { saga: 'Blackwater', hidden: true })
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('blackwater--x'), true)

    expect(await LibraryUseCase.lovedSeries(reader, {})).toHaveLength(1)
    expect(await LibraryUseCase.lovedSeries(reader, {}, true)).toEqual([])
  })
})
