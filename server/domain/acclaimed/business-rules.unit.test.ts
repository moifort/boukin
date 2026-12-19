import { describe, expect, test } from 'bun:test'
import {
  acclaimedOf,
  bookTitleOf,
  byAcclaim,
  chartsFor,
  coverUrlOf,
  isbn13Of,
  isLaterVolume,
  languageOfAsin,
  railOf,
  readGenresOf,
  STORE_CHARTS,
} from '~/domain/acclaimed/business-rules'
import type { AcclaimedBook, ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import type { AuthorName, BookTitle } from '~/domain/shared/types'

const frenchSf = STORE_CHARTS.find((chart) => chart.id === 'fr~science-fiction') as StoreChart

const charted = (over: Partial<ChartedBook>): ChartedBook => ({
  asin: '2266320483',
  title: 'Dune - tome 1 : Dune',
  author: 'Frank Herbert',
  binding: 'Poche',
  stars: 4.7,
  count: 3216,
  ...over,
})

describe('a book a chart acclaims', () => {
  // The page's best-sellers sit between 4.3 and 4.5: only the top is kept,
  // and only once many readers rated it.
  test('is rated 4.6 or more by 600 readers or more', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({}),
      charted({
        asin: '2253255297',
        title: 'La Voix de l’arbre',
        author: 'Bernard Werber',
        stars: 4.4,
        count: 791,
      }),
      charted({
        asin: '2330181051',
        title: 'Le Problème à trois corps',
        author: 'Cixin Liu',
        stars: 4.8,
        count: 550,
      }),
    ])
    expect(kept.map((book) => String(book.title))).toEqual(['Dune'])
  })

  test('is the book itself, never a boxed set or a later volume', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({
        asin: '2330196814',
        title: 'Coffret Babel Le Problème à trois corps',
        author: 'Cixin Liu',
      }),
      charted({ asin: '2266320505', title: 'Dune - Tome 3 : Les Enfants de Dune (3)' }),
      charted({
        asin: '2017080446',
        title: 'Red Rising - Tome 2 - Golden Son',
        author: 'Pierce Brown',
      }),
    ])
    expect(kept).toEqual([])
  })

  // An English paperback sold on amazon.fr is not offered to a French reader.
  test('is in the chart’s language', () => {
    expect(acclaimedOf(frenchSf, [charted({ asin: '0441172717', title: 'Dune' })])).toEqual([])
  })

  test('is named by its title alone, as the reader’s shelf names it', () => {
    const [book] = acclaimedOf(frenchSf, [charted({})])
    expect(book).toMatchObject({
      key: 'dune--frank-herbert',
      title: 'Dune',
      authors: ['Frank Herbert'],
      language: 'fr',
      format: 'book',
      isbn13: '9782266320481',
    })
  })

  test('is never a recording the chart sells on Audible', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({
        asin: 'B0DW94YBY4',
        title: 'Projet Dernière Chance',
        author: 'Andy Weir',
        binding: 'Livres audio Audible',
      }),
    ])
    expect(kept).toEqual([])
  })

  test('is listed once, at its best rating', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({ count: 700 }),
      charted({ asin: '2221255720', title: 'Dune (édition collector)', stars: 4.8, count: 3216 }),
    ])
    expect(kept).toHaveLength(1)
    expect(kept[0]?.count).toBe(3216)
  })
})

describe('the order', () => {
  test('puts the best average first, then the most rated among equal averages', () => {
    const books = [
      { stars: 4.7, count: 90_000 },
      { stars: 4.8, count: 400 },
      { stars: 4.8, count: 12_000 },
    ]
    expect(books.sort(byAcclaim)).toEqual([
      { stars: 4.8, count: 12_000 },
      { stars: 4.8, count: 400 },
      { stars: 4.7, count: 90_000 },
    ])
  })

  test('ranks a chart’s books by it', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({ asin: '2266320481', title: 'Dune', stars: 4.7, count: 50_000 }),
      charted({ asin: '2253183539', title: 'Silo', author: 'Hugh Howey', stars: 4.8, count: 1200 }),
      charted({
        asin: '2290341207',
        title: 'Ubik',
        author: 'Philip K. Dick',
        stars: 4.8,
        count: 4000,
      }),
    ])
    expect(kept.map((book) => String(book.title))).toEqual(['Ubik', 'Silo', 'Dune'])
  })
})

describe('a later volume', () => {
  test.each([
    'Dune - Tome 2 : Le Messie de Dune (2)',
    'Iron Flame (The Empyrean Book 2)',
    'Dune, Tome 5 : Les Hérétiques de Dune (5)',
    'Last Ride: Expeditionary Force, Book 20',
  ])('is “%s”', (title) => expect(isLaterVolume(title)).toBe(true))

  test.each([
    'Dune - tome 1 : Dune',
    'Fourth Wing (The Empyrean Book 1)',
    '1984',
    'Silo (Silo, Tome 1)',
  ])('is not “%s”', (title) => expect(isLaterVolume(title)).toBe(false))
})

describe('a chart’s title', () => {
  test.each([
    ['Dune - tome 1 : Dune', 'Dune'],
    ['Silo (Silo, Tome 1)', 'Silo'],
    ['Project Hail Mary: A Novel', 'Project Hail Mary'],
    ['Projet Dernière Chance', 'Projet Dernière Chance'],
    ['Fourth Wing - Version française', 'Fourth Wing'],
    ['Fourth Wing - Version française: Fourth Wing, T1', 'Fourth Wing'],
    [
      'Harry Potter et le prisonnier d’Azkaban - Édition illustrée interactive',
      'Harry Potter et le prisonnier d’Azkaban',
    ],
    ['La Quête d’Ewilan - Tome 1 : D’un monde à l’autre', 'La Quête d’Ewilan'],
    [
      'Hunger Games - Lever de soleil sur la moisson',
      'Hunger Games - Lever de soleil sur la moisson',
    ],
  ])('“%s” is “%s”', (title, expected) => expect(bookTitleOf(title)).toBe(expected))
})

describe('the language of a chart’s book', () => {
  test('is the ISBN’s language group, the store’s for a Kindle edition', () => {
    expect(languageOfAsin('2266320483', 'fr')).toBe('fr')
    expect(languageOfAsin('0593135229', 'en')).toBe('en')
    expect(languageOfAsin('B0BGDM197Q', 'en')).toBe('en')
    expect(languageOfAsin('0441172717', 'fr')).toBeUndefined()
  })
})

test('an ISBN-10 is the ISBN-13 printed on the book', () => {
  expect(isbn13Of('2266320483')).toBe('9782266320481')
  expect(isbn13Of('B0BGDM197Q')).toBeUndefined()
})

test('a chart’s thumbnail is drawn at its full size', () => {
  expect(
    coverUrlOf(
      'https://images-eu.ssl-images-amazon.com/images/I/61HLU-TCZ8L._AC_UL300_SR300,200_.jpg',
    ),
  ).toBe('https://images-eu.ssl-images-amazon.com/images/I/61HLU-TCZ8L.jpg')
})

const read = (genre: string, status = 'read', rating?: number) =>
  ({ genre, status, rating, finishedAt: new Date(Date.UTC(2026, 0, 1)) }) as never

describe('the genres the reader reads', () => {
  test('need three books, the most read first, only those a chart answers for', () => {
    expect(
      readGenresOf([
        read('fantasy'),
        read('fantasy'),
        read('science-fiction', 'read', 5),
        read('science-fiction'),
        read('science-fiction'),
        read('poetry'),
        read('poetry'),
        read('poetry'),
        read('crime', 'to-read'),
        read('crime', 'to-read'),
        read('crime', 'to-read'),
      ]),
    ).toEqual(['science-fiction'])
  })
})

test('the charts of the reader’s genres are the app’s language’s, each once', () => {
  expect(
    chartsFor(['crime', 'thriller', 'fantasy'], 'en').map(
      ({ chart, genre }) => `${chart.id}:${genre}`,
    ),
  ).toEqual(['en~crime:crime', 'en~fantasy:fantasy'])
})

const acclaimed = (title: string, stars: number, isbn13?: string): AcclaimedBook => ({
  key: `${title.toLowerCase()}--author` as never,
  title: title as BookTitle,
  authors: ['Author' as AuthorName],
  language: 'fr',
  format: 'book',
  stars,
  count: 1000,
  ...(isbn13 ? { isbn13 } : {}),
})

describe('the rail', () => {
  test('takes one genre after the other, leaving out what the reader keeps or turned down', () => {
    const rail = railOf(
      [
        {
          chart: {
            books: [acclaimed('Dune', 4.7), acclaimed('Silo', 4.6), acclaimed('Ubik', 4.5)],
          },
          genre: 'science-fiction',
        },
        {
          chart: { books: [acclaimed('Ewilan', 4.7, '9782266320481'), acclaimed('Eragon', 4.6)] },
          genre: 'fantasy',
        },
      ],
      [
        { title: 'Dune' as BookTitle, authors: ['Author' as AuthorName] },
        { title: 'X' as BookTitle, authors: [], isbn13: '9782266320481' as never },
      ],
      new Set(['silo--author' as never]),
      'fr',
    )
    expect(rail.map(({ book, genre }) => `${book.title}:${genre}`)).toEqual([
      'Ubik:science-fiction',
      'Eragon:fantasy',
    ])
  })
})
