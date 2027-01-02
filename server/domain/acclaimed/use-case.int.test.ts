import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import type { PublicRating } from '~/domain/public-rating/types'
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
/** The charts only one of their two stores answers for. */
let halfAnswered: string[] = []
const chartsAsked: string[] = []
/** What Audible lists further down, by `{chart}#{page}`, and the volumes it
 *  numbers Apple's titles. */
let further: Record<string, ChartedBook[] | 'down'> = {}
const pagesAsked: string[] = []
let volumes: Record<string, number | 'unreachable'> = {}
const volumesAsked: string[] = []
mock.module('~/domain/acclaimed/infrastructure/store-chart', () => ({
  readChart: async (chart: StoreChart) => {
    chartsAsked.push(chart.id)
    const listed = stores[chart.id] ?? []
    return listed === 'down'
      ? { books: [], isWhole: false }
      : { books: listed, isWhole: !halfAnswered.includes(chart.id) }
  },
  readAudiblePage: async (chart: StoreChart, page: number) => {
    pagesAsked.push(`${chart.id}#${page}`)
    const listed = further[`${chart.id}#${page}`] ?? []
    return listed === 'down' ? 'unreachable' : listed
  },
  readVolume: async (_chart: StoreChart, book: ChartedBook) => {
    volumesAsked.push(book.title)
    return volumes[book.title]
  },
}))

/** What the readers' sites count for a title, or `down` when none answers:
 *  Goodreads' readers as many as the chart says, unless the test says else. */
let votes: Record<string, PublicRating | 'nobody' | 'down'> = {}
const votesAsked: string[] = []
mock.module('~/domain/public-rating/use-case', () => ({
  PublicRatingUseCase: {
    lookupOf: async ({ title }: { title: string }) => {
      votesAsked.push(title)
      const found = votes[title] ?? { stars: 4.3, count: 12_000, source: 'goodreads' as const }
      if (found === 'down') return { key: title, lookedUpAt: now, unreachable: true }
      return { key: title, lookedUpAt: now, ...(found === 'nobody' ? {} : { rating: found }) }
    },
  },
}))

const { AcclaimedUseCase } = await import('~/domain/acclaimed/use-case')
const { editionWatchKeyOf } = await import('~/domain/awaited-edition/business-rules')
const { clearLibraryCache } = await import('~/domain/book/infrastructure/library-cache')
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
  further = {}
  volumes = {}
  votes = {}
  votesAsked.length = 0
  halfAnswered = []
  volumesAsked.length = 0
  chartsAsked.length = 0
  pagesAsked.length = 0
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
    expect(chartsAsked).toHaveLength(19)
    expect(chartsAsked.at(-1)).toBe('fr~fantasy')
    expect(counts).toEqual({ read: 17, failed: 1 })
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
    expect(fake.data('acclaimed-charts', 'fr~fantasy')).toMatchObject({ reading: 5 })
  })

  const titlesOf = (chart: string) =>
    (fake.data('acclaimed-charts', chart) as { books: { title: string }[] }).books.map(
      (book) => book.title,
    )

  test('leaves out a later volume Apple does not say is one', async () => {
    stores = {
      'fr~romance': [
        charted(undefined, 'Fourth Wing', 'Rebecca Yarros'),
        charted(undefined, 'Onyx Storm', 'Rebecca Yarros'),
        charted(undefined, 'Iron Flame, Tome 2', 'Rebecca Yarros'),
        charted(undefined, 'À peine lu', 'Somebody', 4.8, 3),
        { ...charted(undefined, 'Déjà numéroté', 'Somebody'), source: 'audible' },
      ],
    }
    volumes = { 'Fourth Wing': 1, 'Onyx Storm': 3 }
    await AcclaimedUseCase.watchCharts(now, 0)

    expect(titlesOf('fr~romance')).toEqual(['Fourth Wing', 'Déjà numéroté'])
    // Neither a book the chart leaves out anyway nor one Audible lists itself.
    expect(volumesAsked).toEqual(['Fourth Wing', 'Onyx Storm'])
  })

  test('keeps what more than 500 readers voted for, or 100 of Audible’s listeners', async () => {
    const listened = (title: string, count: number): ChartedBook => ({
      ...charted(undefined, title, 'Somebody', 4.8, count),
      source: 'audible',
    })
    const readers = (source: 'goodreads' | 'amazon', count: number, stars = 4.3) => ({
      stars,
      count,
      source,
    })
    stores = {
      'fr~romance': [
        charted(undefined, 'Tout juste', 'Somebody'),
        charted(undefined, 'Un de plus', 'Somebody'),
        charted(undefined, 'Chez Amazon', 'Somebody'),
        charted(undefined, 'Sans note', 'Somebody'),
        listened('Peu lu, écouté', 100),
        listened('Lu et écouté', 400),
      ],
    }
    votes = {
      'Tout juste': readers('goodreads', 500),
      'Un de plus': readers('goodreads', 501),
      'Chez Amazon': readers('amazon', 6414, 4.6),
      'Sans note': 'nobody',
      'Peu lu, écouté': readers('goodreads', 30),
      'Lu et écouté': readers('goodreads', 90_000, 4.4),
    }
    await AcclaimedUseCase.watchCharts(now, 0)

    const { books } = fake.data('acclaimed-charts', 'fr~romance') as {
      books: { title: string; stars: number; count: number; source: string }[]
    }
    expect(books.map((b) => [b.title, b.stars, b.count, b.source])).toEqual([
      ['Chez Amazon', 4.6, 6414, 'amazon'],
      ['Lu et écouté', 4.4, 90_000, 'goodreads'],
      ['Un de plus', 4.3, 501, 'goodreads'],
      // Better rated, by listeners alone: after every book its readers rate.
      ['Peu lu, écouté', 4.8, 100, 'audible'],
    ])
    expect(books.every((book) => !('listeners' in book))).toBe(true)
  })

  test('keeps what it held when the sites counting the votes are silent, not for one book', async () => {
    held('fr~romance', 'Le mois dernier')
    const titles = ['Romance A', 'Romance B', 'Romance C']
    stores = { 'fr~romance': titles.map((title) => charted(undefined, title, 'Somebody')) }
    votes = { 'Romance A': 'down', 'Romance B': 'down' }
    expect(await AcclaimedUseCase.watchCharts(now, 0)).toEqual({ read: 17, failed: 1 })
    expect(titlesOf('fr~romance')).toEqual(['Le mois dernier'])

    startFakeRequest()
    votes = { 'Romance A': 'down' }
    expect(await AcclaimedUseCase.watchCharts(now, 0)).toEqual({ read: 1, failed: 0 })
    expect(titlesOf('fr~romance')).toEqual(['Romance B', 'Romance C'])
  })

  test('reads past the books too few voted for, however many the chart lists', async () => {
    const titled = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) =>
        charted(undefined, `${prefix} ${String.fromCharCode(65 + i)}`, 'Somebody', 4.8),
      )
    const ignored = titled('Peu lu', 22)
    const read = titled('Très lu', 4).map((book) => ({ ...book, stars: 4.5 }))
    stores = { 'fr~romance': [...ignored, ...read] }
    further = { 'fr~romance#1': titled('Plus bas', 7) }
    votes = Object.fromEntries(ignored.map(({ title }) => [title, 'nobody'] as const))
    await AcclaimedUseCase.watchCharts(now, 0)

    expect(titlesOf('fr~romance')).toHaveLength(11)
    expect(pagesAsked).not.toContain('fr~romance#2')
  })

  const held = (id: string, title: string) =>
    fake.seed('acclaimed-charts', id, {
      id,
      language: 'fr',
      genres: ['romance'],
      books: [{ key: 'held', title, authors: ['Somebody'], language: 'fr', format: 'book' }],
      readAt: lastMonth,
      reading: 4,
    })

  test('keeps what it held rather than half a chart, and asks it again', async () => {
    held('fr~romance', 'Le mois dernier')
    halfAnswered = ['fr~romance', 'fr~history']
    stores = {
      'fr~romance': [charted(undefined, 'Moitié', 'Somebody')],
      'fr~history': [charted(undefined, 'Moitié', 'Somebody')],
    }
    const counts = await AcclaimedUseCase.watchCharts(now, 0)

    expect(counts).toEqual({ read: 16, failed: 2 })
    expect(titlesOf('fr~romance')).toEqual(['Le mois dernier'])
    // Half a chart is better than none, until the next pass reads it whole.
    expect(titlesOf('fr~history')).toEqual(['Moitié'])

    startFakeRequest()
    halfAnswered = []
    expect(await AcclaimedUseCase.watchCharts(now, 0)).toEqual({ read: 2, failed: 0 })
    expect(titlesOf('fr~romance')).toEqual(['Moitié'])
  })

  test('takes Audible for silent after a few volumes left unanswered, not after one', async () => {
    const titles = Array.from({ length: 12 }, (_, i) => `Romance ${String.fromCharCode(65 + i)}`)
    stores = { 'fr~romance': titles.map((title) => charted(undefined, title, 'Somebody')) }
    held('fr~romance', 'Le mois dernier')
    volumes = { 'Romance A': 'unreachable' }
    await AcclaimedUseCase.watchCharts(now, 0)
    expect(titlesOf('fr~romance')).toHaveLength(12)

    startFakeRequest()
    held('fr~romance', 'Le mois dernier')
    volumesAsked.length = 0
    volumes = Object.fromEntries(titles.map((title) => [title, 'unreachable'] as const))
    expect(await AcclaimedUseCase.watchCharts(now, 0)).toEqual({ read: 0, failed: 1 })
    expect(titlesOf('fr~romance')).toEqual(['Le mois dernier'])
    // Both readings of the chart gave up within the first lookups in flight.
    expect(volumesAsked.length).toBeLessThanOrEqual(12)
  })

  test('reads further down Audible’s best-sellers while a chart is short, and no further', async () => {
    const shelfful = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) =>
        charted(undefined, `${prefix} ${String.fromCharCode(65 + i)}`, 'Somebody'),
      )
    stores = {
      'fr~history': shelfful('Page zéro', 3),
      'fr~crime': shelfful('Polar', 10),
      'fr~humor': shelfful('Drôle', 2),
    }
    further = {
      'fr~history#1': shelfful('Page une', 4),
      'fr~history#2': shelfful('Page deux', 4),
      'fr~history#3': shelfful('Page trois', 4),
      'fr~fantasy#4': shelfful('Trop bas', 4),
      'fr~humor#1': 'down',
      'fr~humor#2': shelfful('Jamais lue', 4),
    }
    await AcclaimedUseCase.watchCharts(now, 0)

    expect(titlesOf('fr~history')).toHaveLength(11)
    expect(pagesAsked.filter((page) => page.startsWith('fr~history'))).toEqual([
      'fr~history#1',
      'fr~history#2',
    ])
    expect(pagesAsked).not.toContain('fr~crime#1')
    expect(pagesAsked).toContain('fr~fantasy#3')
    expect(pagesAsked).not.toContain('fr~fantasy#4')
    expect(titlesOf('fr~humor')).toEqual(['Drôle A', 'Drôle B'])
    expect(pagesAsked).not.toContain('fr~humor#2')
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
  test('is empty without a read in a language no chart is read in', async () => {
    const before = { docs: fake.docReads, queries: fake.queryReads }
    expect(await AcclaimedUseCase.rail(reader, 'de')).toEqual([])
    expect(await AcclaimedUseCase.ofGenre(reader, 'romance', 'pt')).toEqual([])
    expect(fake.docReads - before.docs).toBe(0)
    expect(fake.queryReads - before.queries).toBe(0)
  })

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
    // The compact index of the charts, built once, is there for good.
    await AcclaimedUseCase.rail(reader, 'fr')
    startFakeRequest()
    const [docsBefore, queriesBefore] = [fake.docReads, fake.queryReads]
    const rail = await AcclaimedUseCase.rail(reader, 'fr')

    expect(rail.map(({ book, genre }) => `${book.title}:${genre}`)).toEqual([
      // Two equal averages: the one rated by the most readers first.
      'Silo:science-fiction',
      'Projet Dernière Chance:science-fiction',
    ])
    // The library, the dismissals, the wishes, the stories known, the editions awaited and what
    // the reader turned down among the month's discoveries and the prizes
    // (all but the first two shared with Découvrir's other sections); the
    // profile the library's cache is checked against (the request's own, read
    // for its language), the one chart of the reader's genre and, the rail being
    // short, the index of the others.
    expect(fake.queryReads - queriesBefore).toBeLessThanOrEqual(7)
    expect(fake.docReads - docsBefore).toBe(3)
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
      format: 'audiobook',
      language: 'fr',
      source: { ...pdc, ownerId: reader, language: 'fr' },
    })
    expect(
      (await AcclaimedUseCase.rail(reader, 'fr')).map(({ book }) => String(book.title)),
    ).toEqual(['Silo'])
  })

  /** « Projet Dernière Chance » awaited under its original title, and what the
   *  watch found of each title: one recording, by its ASIN. */
  const awaitTheOriginal = (chartedVolume?: number) => {
    const release = (title: string, extra: Record<string, unknown> = {}) => {
      const key = editionWatchKeyOf(
        { title: BookTitle(title), authors: [AuthorName('Andy Weir')] },
        'audiobook',
        'fr',
      )
      fake.seed('releases', key, {
        key,
        title,
        author: 'Andy Weir',
        originalLanguage: 'en',
        format: 'audiobook',
        language: 'fr',
        checkedAt: now,
        found: { title: 'Un titre de magasin', asin: 'B0ABCDEFGH' },
        ...extra,
      })
      return key
    }
    release(
      'Projet Dernière Chance',
      chartedVolume ? { series: { name: 'Projet', volume: chartedVolume } } : {},
    )
    fake.seed('awaited-editions', 'awaited-phm', {
      id: 'awaited-phm',
      userId: reader,
      watchKey: release('Project Hail Mary'),
      format: 'audiobook',
      language: 'fr',
      awaitedAt: now,
      source: {
        ownerId: reader,
        title: 'Project Hail Mary',
        authors: ['Andy Weir'],
        language: 'en',
        series: { name: 'Projet', volume: 1 },
      },
    })
  }
  const railTitles = async () =>
    (await AcclaimedUseCase.rail(reader, 'fr')).map(({ book }) => String(book.title))

  test('leaves out a book awaited under its original title, on one more read', async () => {
    awaitTheOriginal()
    // The compact index of the releases, built once, is there for good.
    await AcclaimedUseCase.rail(reader, 'fr')
    startFakeRequest()
    const [docsBefore, queriesBefore] = [fake.docReads, fake.queryReads]

    expect(await railTitles()).toEqual(['Silo'])

    // The profile, the chart and the others' index, as without anything awaited,
    // and the releases' index.
    expect(fake.docReads - docsBefore).toBe(4)
    expect(fake.queryReads - queriesBefore).toBeLessThanOrEqual(6)
  })

  test('still offers another volume than the one awaited, though one number was found for both', async () => {
    awaitTheOriginal(2)
    startFakeRequest()

    expect(await railTitles()).toEqual(['Silo', 'Projet Dernière Chance'])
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

  describe('short of ten books', () => {
    const listing = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) =>
        charted(undefined, `${prefix} ${String.fromCharCode(65 + i)}`, 'Somebody'),
      )
    const february = new Date(Date.UTC(2027, 1, 1, 6))
    const shown = async (userId: UserId, at = february) =>
      (await AcclaimedUseCase.rail(userId, 'fr', at)).map(
        ({ book, genre }) => `${book.title}:${genre}`,
      )
    beforeEach(async () => {
      stores = {
        ...stores,
        'fr~romance': listing('Romance', 4),
        'fr~fantasy': listing('Fantasy', 4),
        'fr~history': listing('Histoire', 4),
        'fr~horror': listing('Horreur', 4),
      }
      await AcclaimedUseCase.watchCharts(february, 0)
      startFakeRequest()
    })

    test('is completed from other genres, the reader’s own first', async () => {
      const rail = await shown(reader)
      expect(rail).toHaveLength(10)
      expect(rail.slice(0, 2)).toEqual([
        'Silo:science-fiction',
        'Projet Dernière Chance:science-fiction',
      ])
      expect(rail.slice(2).every((book) => !book.endsWith(':science-fiction'))).toBe(true)
      expect(new Set(rail).size).toBe(10)
    })

    test('keeps the genres drawn all month, and draws others for another reader', async () => {
      const first = await shown(reader)
      expect(await shown(reader, new Date(Date.UTC(2027, 1, 27)))).toEqual(first)
      const draws = await Promise.all(
        Array.from({ length: 8 }, (_, i) => shown(`newcomer-${i}` as UserId)),
      )
      expect(new Set(draws.map((draw) => draw.join())).size).toBeGreaterThan(1)
    })

    test('offers none of them the reader keeps or turned down', async () => {
      const offered = (await AcclaimedUseCase.rail(reader, 'fr', february)).slice(2)
      const [held, dismissed] = offered
      if (!held || !dismissed) throw new Error('the rail is completed')
      shelve('held', held.book.title, 'Somebody', held.genre, 'to-read')
      await AcclaimedUseCase.dismiss(reader, dismissed.book.key)
      startFakeRequest()
      clearLibraryCache()
      const titles = (await shown(reader)).map((book) => book.split(':')[0])
      expect(titles).toHaveLength(10)
      expect(titles).not.toContain(String(held.book.title))
      expect(titles).not.toContain(String(dismissed.book.title))
    })

    test('is drawn whole from them for a reader with no genre read enough', async () => {
      expect(await shown('newcomer' as UserId)).toHaveLength(10)
    })

    test('leaves one genre’s page to that genre', async () => {
      const offered = await AcclaimedUseCase.ofGenre(reader, 'romance', 'fr')
      expect(new Set(offered.map(({ genre }) => genre))).toEqual(new Set(['romance']))
      expect(offered).toHaveLength(4)
    })
  })

  test('opens one genre’s chart whole to a reader who never read it', async () => {
    stores = {
      'fr~romance': Array.from({ length: 15 }, (_, i) =>
        charted(undefined, `Romance ${String.fromCharCode(65 + i)}`, 'Somebody'),
      ),
    }
    await AcclaimedUseCase.watchCharts(new Date(Date.UTC(2027, 0, 1, 6)), 0)
    shelve('held', 'Romance A', 'Somebody', 'romance', 'to-read')
    await AcclaimedUseCase.dismiss(reader, AcclaimedKey('romance-b--somebody'))

    const offered = await AcclaimedUseCase.ofGenre(reader, 'romance', 'fr')
    expect(offered).toHaveLength(13)
    expect(new Set(offered.map(({ genre }) => genre))).toEqual(new Set(['romance']))
    expect(offered.map(({ book }) => String(book.title))).not.toContain('Romance B')
  })

  test('reads nothing for a genre no chart answers for', async () => {
    startFakeRequest()
    const [docsBefore, queriesBefore] = [fake.docReads, fake.queryReads]
    expect(await AcclaimedUseCase.ofGenre(reader, 'poetry', 'fr')).toEqual([])
    expect(fake.docReads - docsBefore).toBe(0)
    expect(fake.queryReads - queriesBefore).toBe(0)
  })

  test('is never the English charts for a French reader', async () => {
    expect(await AcclaimedUseCase.rail(reader, 'en')).toEqual([])
  })

  test('is described from a book the charts acclaim, never another', async () => {
    expect(await AcclaimedUseCase.describe(reader, 'nothing--nobody', 'book', 'fr', now)).toBe(
      'not-found',
    )
  })

  test('reads multiple store charts from the compact acclaimed-charts-index in 1 docRead', async () => {
    fake = resetFakeFirestore()
    const { AcclaimedQuery } = await import('~/domain/acclaimed/query')
    const { STORE_CHARTS } = await import('~/domain/acclaimed/business-rules')
    const picked = STORE_CHARTS.slice(0, 6)
    const ids = picked.map((chart) => chart.id)
    for (const chart of picked) {
      fake.seed('acclaimed-charts', chart.id, {
        id: chart.id,
        language: chart.language,
        genres: [...chart.genres],
        books: [],
        readAt: now,
        reading: 4,
      })
    }

    // First multi-chart read backfills `acclaimed-charts-index/current`.
    startFakeRequest()
    expect(await AcclaimedQuery.chartsByIds(ids)).toHaveLength(6)

    // Subsequent requests pay 1 docRead total instead of 6, and 0 queryReads.
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }
    const found = await AcclaimedQuery.chartsByIds(ids)
    expect(found).toHaveLength(6)
    expect(found[0]?.readAt).toBeInstanceOf(Date)
    expect(fake.docReads - before.docs).toBe(1)
    expect(fake.queryReads - before.queries).toBe(0)
  })
})
