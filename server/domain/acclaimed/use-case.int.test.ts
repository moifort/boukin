import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

/** Stands in for the store chart APIs: what each chart lists, or `down` when
 *  both sources are unreachable. */
let stores: Record<string, ChartedBook[] | 'down'> = {}
const chartsAsked: string[] = []
mock.module('~/domain/acclaimed/infrastructure/store-chart', () => ({
  readChart: async (chart: StoreChart) => {
    chartsAsked.push(chart.id)
    const listed = stores[chart.id] ?? []
    return listed === 'down' ? 'unreachable' : listed
  },
}))

const { AcclaimedUseCase } = await import('~/domain/acclaimed/use-case')
const { editionWatchKeyOf } = await import('~/domain/awaited-edition/business-rules')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { AcclaimedKey } = await import('~/domain/acclaimed/primitives')

const reader = 'reader' as UserId
const now = new Date(Date.UTC(2026, 11, 21, 6))
const lastMonth = new Date(Date.UTC(2026, 10, 21, 6))
let fake: FakeFirestore

const shelve = (id: string, title: string, author: string, genre: string, status = 'read') =>
  fake.seed('books', id, {
    id,
    userId: reader,
    title,
    authors: [author],
    format: 'book',
    media: ['print'],
    genre,
    subgenres: [],
    narrators: [],
    language: 'fr',
    status,
    hidden: false,
    addedAt: now,
  })

const charted = (
  isbn13: string | undefined,
  title: string,
  author: string,
  stars = 4.7,
  count = 2000,
): ChartedBook => ({
  source: 'apple',
  title,
  author,
  stars,
  count,
  ...(isbn13 ? { isbn13 } : {}),
  imageUrl: 'https://is1-ssl.mzstatic.com/image/cover.jpg/600x600bb.jpg',
})

beforeEach(() => {
  fake = resetFakeFirestore()
  stores = {}
  chartsAsked.length = 0
  shelve('one', 'Fondation', 'Isaac Asimov', 'science-fiction')
  shelve('two', 'Hypérion', 'Dan Simmons', 'science-fiction')
  shelve('three', 'Ubik', 'Philip K. Dick', 'science-fiction')
  shelve('four', 'Dune', 'Frank Herbert', 'science-fiction', 'to-read')
})

describe('the monthly chart pass', () => {
  test('keeps what each chart acclaims, and what it held when Amazon turns it away', async () => {
    stores = {
      'fr~science-fiction': [
        charted('9782266320481', 'Dune - tome 1 : Dune', 'Frank Herbert'),
        charted('9782253183532', 'Silo (Silo, Tome 1)', 'Hugh Howey', 4.6, 2362),
        charted('9782253255291', 'La Voix de l’arbre', 'Bernard Werber', 4.4, 791),
      ],
      'fr~fantasy': 'down',
    }
    fake.seed('acclaimed-charts', 'fr~fantasy', {
      id: 'fr~fantasy',
      language: 'fr',
      genres: ['fantasy'],
      books: [],
      readAt: lastMonth,
    })

    const counts = await AcclaimedUseCase.watchCharts(now, 0)

    // The chart turned away is asked once more before the pass ends.
    expect(chartsAsked).toHaveLength(15)
    expect(chartsAsked.at(-1)).toBe('fr~fantasy')
    expect(counts).toEqual({ read: 13, failed: 1 })
    const sf = fake.data('acclaimed-charts', 'fr~science-fiction') as { books: { title: string }[] }
    expect(sf.books.map((book) => book.title)).toEqual(['Dune', 'Silo'])
    expect(fake.data('acclaimed-charts', 'fr~fantasy')).toMatchObject({ books: [] })
  })

  test('a pass forced again the same month reads a chart an older reading kept', async () => {
    fake.seed('acclaimed-charts', 'fr~fantasy', {
      id: 'fr~fantasy',
      language: 'fr',
      genres: ['fantasy'],
      books: [],
      readAt: now,
    })
    await AcclaimedUseCase.watchCharts(now, 0)

    expect(chartsAsked).toContain('fr~fantasy')
    expect(fake.data('acclaimed-charts', 'fr~fantasy')).toMatchObject({ reading: 3 })
  })

  test('a pass forced again the same month asks only the charts not read', async () => {
    stores = { 'fr~fantasy': 'down' }
    await AcclaimedUseCase.watchCharts(now, 0)
    chartsAsked.length = 0

    const counts = await AcclaimedUseCase.watchCharts(new Date(Date.UTC(2026, 11, 22, 6)), 0)

    expect(chartsAsked).toEqual(['fr~fantasy', 'fr~fantasy'])
    expect(counts).toEqual({ read: 0, failed: 1 })
  })
})

describe('the rail', () => {
  beforeEach(async () => {
    stores = {
      'fr~science-fiction': [
        charted('9782266320481', 'Dune - tome 1 : Dune', 'Frank Herbert'),
        charted('9782253183532', 'Silo (Silo, Tome 1)', 'Hugh Howey', 4.6, 2362),
        charted(undefined, 'Projet Dernière Chance', 'Andy Weir', 4.6, 1592),
      ],
    }
    await AcclaimedUseCase.watchCharts(now, 0)
  })

  test('offers what the charts of the reader’s genres acclaim that they do not keep', async () => {
    startFakeRequest()
    const [docsBefore, queriesBefore] = [fake.docReads, fake.queryReads]
    const rail = await AcclaimedUseCase.rail(reader, 'fr')

    expect(rail.map(({ book, genre }) => `${book.title}:${genre}`)).toEqual([
      // Two equal averages: the one rated by the most readers first.
      'Silo:science-fiction',
      'Projet Dernière Chance:science-fiction',
    ])
    // The library, the dismissals, the wishes, the editions awaited and what
    // the reader turned down among the month's discoveries and the prizes
    // (all but the first two shared with Découvrir's other sections); the
    // profile the library's cache is checked against (the request's own, read
    // for its language) and the one chart of the reader's genre.
    expect(fake.queryReads - queriesBefore).toBe(6)
    expect(fake.docReads - docsBefore).toBe(2)
  })

  test('leaves out what the reader turned down, until they take it back', async () => {
    await AcclaimedUseCase.dismiss(reader, AcclaimedKey('silo--hugh-howey'))
    expect(
      (await AcclaimedUseCase.rail(reader, 'fr')).map(({ book }) => String(book.title)),
    ).toEqual(['Projet Dernière Chance'])

    await AcclaimedUseCase.reconsider(reader, AcclaimedKey('silo--hugh-howey'))
    expect(await AcclaimedUseCase.rail(reader, 'fr')).toHaveLength(2)
  })

  test('leaves out a book the reader holds in another format or wishes for', async () => {
    fake.seed('books', 'silo-audio', {
      id: 'silo-audio',
      userId: reader,
      title: 'Silo',
      authors: ['Hugh Howey'],
      format: 'audiobook',
      media: [],
      genre: 'science-fiction',
      subgenres: [],
      narrators: [],
      language: 'fr',
      status: 'read',
      hidden: false,
      addedAt: now,
    })
    fake.seed('wishes', 'wish-pdc', {
      id: 'wish-pdc',
      userId: reader,
      title: 'Projet Dernière Chance',
      authors: ['Andy Weir'],
      format: 'book',
      origin: 'discovery',
      wishedAt: now,
    })
    expect(await AcclaimedUseCase.rail(reader, 'fr')).toEqual([])
  })

  test('leaves out a book whose edition the reader awaits, in any format', async () => {
    const pdc = {
      title: BookTitle('Projet Dernière Chance'),
      authors: [AuthorName('Andy Weir')],
    }
    fake.seed('awaited-editions', 'awaited-pdc', {
      id: 'awaited-pdc',
      userId: reader,
      watchKey: editionWatchKeyOf(pdc, 'audiobook', 'fr'),
    })
    expect(
      (await AcclaimedUseCase.rail(reader, 'fr')).map(({ book }) => String(book.title)),
    ).toEqual(['Silo'])
  })

  test('leaves out a book turned down among the discoveries or the prizes', async () => {
    fake.seed('suggestion-dismissals', `${reader}~pdc`, {
      userId: reader,
      key: 'pdc',
      title: 'Projet Dernière Chance',
      authors: ['Andy Weir'],
      dismissedAt: now,
    })
    fake.seed('award-dismissals', `${reader}~silo--hugh-howey`, {
      userId: reader,
      key: 'silo--hugh-howey',
      dismissedAt: now,
    })
    expect(await AcclaimedUseCase.rail(reader, 'fr')).toEqual([])
  })

  test('is empty for a reader with no genre read enough, without scanning dismissals or waits', async () => {
    const newcomer = 'newcomer' as UserId
    for (let i = 0; i < 10; i += 1)
      fake.seed('awaited-editions', `newcomer-awaited-${i}`, {
        id: `newcomer-awaited-${i}`,
        userId: newcomer,
        watchKey: `book-${i}--author--book--fr`,
      })
    const before = { queries: fake.queryReads, queriedDocs: fake.queriedDocs }

    expect(await AcclaimedUseCase.rail(newcomer, 'fr')).toEqual([])
    expect(fake.queryReads - before.queries).toBe(1)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
  })

  test('is never the English charts for a French reader', async () => {
    expect(await AcclaimedUseCase.rail(reader, 'en')).toEqual([])
  })

  test('is described from a book the charts acclaim, never another', async () => {
    expect(await AcclaimedUseCase.describe(reader, 'nothing--nobody', 'book', 'fr', now)).toBe(
      'not-found',
    )
  })
})
