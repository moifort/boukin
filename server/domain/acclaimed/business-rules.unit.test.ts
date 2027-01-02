import { describe, expect, test } from 'bun:test'
import {
  acclaimedOf,
  bookTitleOf,
  byAcclaim,
  chartsFor,
  explorableChartsOf,
  isLaterVolume,
  languageOfChartedBook,
  railOf,
  ratedByReaders,
  readGenresOf,
  STORE_CHARTS,
} from '~/domain/acclaimed/business-rules'
import type { AcclaimedBook, ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import type { AuthorName, BookTitle } from '~/domain/shared/types'

const frenchSf = STORE_CHARTS.find((chart) => chart.id === 'fr~science-fiction') as StoreChart
const englishSf = STORE_CHARTS.find((chart) => chart.id === 'en~science-fiction') as StoreChart

const charted = (over: Partial<ChartedBook>): ChartedBook => ({
  source: 'apple',
  title: 'Dune - tome 1 : Dune',
  author: 'Frank Herbert',
  stars: 4.5,
  count: 224,
  isbn13: '9782266320481',
  imageUrl: 'https://is1-ssl.mzstatic.com/image/9782266320481.jpg/600x600bb.jpg',
  ...over,
})

describe('the votes a popular book stands on', () => {
  const [onApple] = acclaimedOf(frenchSf, [charted({})])
  const [onAudible] = acclaimedOf(frenchSf, [
    charted({ source: 'audible', stars: 4.8, count: 100 }),
  ])
  if (!onApple || !onAudible) throw new Error('both are acclaimed')
  const readers = (count: number, source?: 'goodreads' | 'amazon' | 'audible') => ({
    stars: 4.3,
    count,
    ...(source ? { source } : {}),
  })

  test('are more than 500 of Goodreads or Amazon', () => {
    expect(ratedByReaders(onApple, readers(500, 'goodreads'))).toBeUndefined()
    expect(ratedByReaders(onApple, readers(501, 'goodreads'))).toMatchObject({
      stars: 4.3,
      count: 501,
      source: 'goodreads',
    })
    expect(ratedByReaders(onApple, readers(501, 'amazon'))?.source).toBe('amazon')
    expect(ratedByReaders(onApple, readers(9000))).toBeUndefined()
    expect(ratedByReaders(onApple, undefined)).toBeUndefined()
  })

  test('are else 100 of Audible’s listeners', () => {
    expect(ratedByReaders(onAudible, readers(20, 'goodreads'))).toMatchObject({
      stars: 4.8,
      count: 100,
      source: 'audible',
    })
    const fewer = { ...onAudible, listeners: { stars: 4.8, count: 99 } }
    expect(ratedByReaders(fewer, undefined)).toBeUndefined()
  })

  test('rate it 4.3 at least, whatever Audible’s listeners think of it', () => {
    const disliked = { stars: 4.2, count: 90_000, source: 'goodreads' as const }
    expect(ratedByReaders(onApple, disliked)).toBeUndefined()
    expect(ratedByReaders(onAudible, disliked)).toBeUndefined()
  })

  test('keep the listeners of a book Apple Books rates higher', () => {
    const [merged] = acclaimedOf(frenchSf, [
      charted({ stars: 5, count: 5000 }),
      charted({ source: 'audible', stars: 4.7, count: 150 }),
    ])
    expect(merged).toMatchObject({ count: 5000, listeners: { stars: 4.7, count: 150 } })
  })
})

describe('a book a chart acclaims', () => {
  test('meets its source and market acclaim floor', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({}),
      charted({
        title: 'La Voix de l’arbre',
        author: 'Bernard Werber',
        stars: 4.0,
        count: 791,
      }),
      charted({
        title: 'Le Problème à trois corps',
        author: 'Cixin Liu',
        stars: 5.0,
        count: 10,
      }),
      charted({
        source: 'audible',
        title: 'Dungeon Crawler Carl',
        author: 'Matt Dinniman',
        language: 'fr',
        stars: 4.9,
        count: 1331,
        isbn13: undefined,
      }),
      charted({
        source: 'audible',
        title: 'Peu noté',
        author: 'Auteur',
        language: 'fr',
        stars: 4.8,
        count: 50,
        isbn13: undefined,
      }),
    ])
    expect(kept.map((book) => String(book.title))).toEqual(['Dungeon Crawler Carl', 'Dune'])
  })

  test('is the book itself, never a boxed set or a later volume by title or series metadata', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({
        title: 'Coffret Babel Le Problème à trois corps',
        author: 'Cixin Liu',
      }),
      charted({ title: 'Dune - Tome 3 : Les Enfants de Dune (3)' }),
      charted({
        title: 'Red Rising - Tome 2 - Golden Son',
        author: 'Pierce Brown',
      }),
      charted({
        source: 'audible',
        title: 'La nef du crépuscule',
        author: 'Robin Hobb',
        language: 'fr',
        stars: 4.9,
        count: 2519,
        seriesSequence: 4,
        isbn13: undefined,
      }),
    ])
    expect(kept).toEqual([])
  })

  // An English edition sold on the French storefront is not offered to a French reader.
  test('is in the chart’s language', () => {
    expect(acclaimedOf(frenchSf, [charted({ isbn13: '9780441172719', title: 'Dune' })])).toEqual([])
    expect(
      acclaimedOf(frenchSf, [
        charted({
          source: 'audible',
          language: 'en',
          stars: 4.9,
          count: 5000,
          isbn13: undefined,
        }),
      ]),
    ).toEqual([])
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

  test('merges duplicate listings across Apple Books and Audible, keeping ISBN-13 and best rating', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({ source: 'apple', stars: 4.5, count: 224, isbn13: '9782266320481' }),
      charted({
        source: 'audible',
        title: 'Dune',
        stars: 4.8,
        count: 1500,
        language: 'fr',
        isbn13: undefined,
        imageUrl: 'https://m.media-amazon.com/images/I/dune.jpg',
      }),
    ])
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatchObject({
      stars: 4.8,
      count: 1500,
      isbn13: '9782266320481',
    })
  })

  test('applies stricter rating count floors on English charts', () => {
    const kept = acclaimedOf(englishSf, [
      charted({ isbn13: '9780441172719', stars: 4.5, count: 150 }),
      charted({
        isbn13: '9780441172719',
        title: 'Red Rising',
        author: 'Pierce Brown',
        stars: 4.5,
        count: 8498,
      }),
    ])
    expect(kept.map((book) => String(book.title))).toEqual(['Red Rising'])
  })
})

describe('the order', () => {
  test('balances rating average with rating depth so a 20-vote 5.0 does not outrank a 1,100-vote 4.9', () => {
    const books = [
      { stars: 5.0, count: 20 },
      { stars: 4.9, count: 1115 },
      { stars: 4.8, count: 12_000 },
    ]
    expect(books.sort((a, b) => byAcclaim(a, b, 'fr'))).toEqual([
      { stars: 4.9, count: 1115 },
      { stars: 4.8, count: 12_000 },
      { stars: 5.0, count: 20 },
    ])
  })

  test('ranks a chart’s books by confidence-weighted acclaim', () => {
    const kept = acclaimedOf(frenchSf, [
      charted({ title: 'Dune', stars: 4.7, count: 50_000 }),
      charted({ title: 'Silo', author: 'Hugh Howey', stars: 4.8, count: 1200 }),
      charted({ title: 'Ubik', author: 'Philip K. Dick', stars: 4.8, count: 4000 }),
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
    'Boys of Tommen #2',
    'NEBULAR Recueil 5',
    'Dôme 2',
    'Dôme 2 - Version française',
    'Light Bringer (2 of 3) [Dramatized Adaptation]',
    'Le Messie de Dune (2)',
  ])('is “%s”', (title) => {
    expect(isLaterVolume(title)).toBe(true)
  })

  test.each([
    'Dune - tome 1 : Dune',
    'Fourth Wing (The Empyrean Book 1)',
    '1984',
    'Silo (Silo, Tome 1)',
    'Binding 13',
    'Alabama 1963',
    'Fahrenheit 451',
    'Catch-22',
    'Dune (1965)',
    'La déportation. Témoignages et itinéraires de déportés (1942-1945)',
    'Sapiens (10 ans)',
    'Empire of Silence (1 of 2) [Dramatized Adaptation]',
    'Boys of Tommen #1',
  ])('is not “%s”', (title) => {
    expect(isLaterVolume(title)).toBe(false)
  })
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
  ])('“%s” is “%s”', (title, expected) => {
    expect(bookTitleOf(title)).toBe(expected)
  })
})

describe('the language of a chart’s book', () => {
  test('uses explicit language, then ISBN-13 group, then the storefront language', () => {
    expect(languageOfChartedBook({ isbn13: '9782266320481' }, 'fr')).toBe('fr')
    expect(languageOfChartedBook({ isbn13: '9780593135228' }, 'en')).toBe('en')
    expect(languageOfChartedBook({ isbn13: '9780441172719' }, 'fr')).toBeUndefined()
    expect(languageOfChartedBook({ language: 'en' }, 'fr')).toBeUndefined()
    expect(languageOfChartedBook({}, 'fr')).toBe('fr')
  })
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

  test('leaves out a book sold under the name of the series whose first volume is kept', () => {
    const keeping = (title: string, volume: number) => ({
      title: title as BookTitle,
      authors: ['Author' as AuthorName],
      series: { name: 'Le Cycle de Fondation', volume, kind: 'main' } as never,
    })
    const railKeeping = (kept: ReturnType<typeof keeping>) =>
      railOf(
        [
          {
            chart: { books: [acclaimed('Le cycle de Fondation', 4.9)] },
            genre: 'science-fiction',
          },
        ],
        [kept],
        new Set(),
        'fr',
      )
    expect(railKeeping(keeping('Fondation', 1))).toEqual([])
    expect(railKeeping(keeping('Seconde Fondation', 3))).toHaveLength(1)
  })
})

describe('the charts a genre may be explored through', () => {
  const titles = ['Dune', 'Silo', 'Ubik', 'Hypérion', 'Solaris']
  const kept = (id: string, books = titles) => ({
    id,
    books: books.map((title) => acclaimed(title, 4.7)),
  })

  test('are those kept in the app’s language that offer five books, one for two genres', () => {
    expect([
      ...explorableChartsOf(
        [kept('fr~crime'), kept('fr~humor', titles.slice(1)), kept('en~romance')],
        [],
        'fr',
      ),
    ]).toEqual([
      ['crime', 'fr~crime'],
      ['thriller', 'fr~crime'],
    ])
  })

  test('do not count the books the reader keeps', () => {
    const shelf = [{ title: 'Dune' as BookTitle, authors: ['Author' as AuthorName] }]
    expect(explorableChartsOf([kept('fr~crime')], shelf, 'fr').size).toBe(0)
  })
})

test('no chart answers for a genre another one is the chart of', () => {
  for (const language of ['fr', 'en'] as const) {
    const genres = STORE_CHARTS.filter((chart) => chart.language === language).flatMap(
      (chart) => chart.genres,
    )
    expect(new Set(genres).size).toBe(genres.length)
  }
})
