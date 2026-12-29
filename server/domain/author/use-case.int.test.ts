import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import * as Sentry from '@sentry/bun'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
// The BnF is a network call: a French edition falls through to the grounded step.
mock.module('~/domain/scan/infrastructure/bnf', () => ({
  bnfEditionsOf: async () => [],
  bnfTranslationsOf: async () => [],
}))

/** Queued Gemini answers, consumed in call order: nobody pays Google in a test. */
let answers: unknown[] = []
const calls: string[] = []
mock.module('~/system/gemini', () => ({
  generate: async ({ step }: { step: string }) => {
    calls.push(step)
    const value = answers.shift()
    if (value === undefined) throw new Error(`no queued answer for step "${step}"`)
    if (value instanceof Error) throw value
    return { value, usage: { promptTokens: 10, outputTokens: 5, thinkingTokens: 20, searches: 1 } }
  },
}))
/** Open Library's covers by original title; the titles it was asked for, in order. */
const covers: Record<string, string> = {}
const coverSearches: string[] = []
/** Set, every Open Library search fails with it. */
let openLibraryFailure: Error | undefined
mock.module('~/domain/book/infrastructure/open-library', () => ({
  openLibraryWorksOf: async () => [],
  openLibraryEditionOf: async () => undefined,
  openLibraryIsbnsOf: async () => [],
  openLibraryCoverOf: async () => undefined,
  openLibraryCoverByTitle: async (title: string) => {
    coverSearches.push(title)
    if (openLibraryFailure) throw openLibraryFailure
    return covers[title]
  },
}))
/** The published covers by ISBN, and the covers found for an edition by its
 *  title in a language; what each was asked for, in order. */
const editionCovers: Record<string, string> = {}
const editionSearches: string[] = []
const shelfCovers: Record<string, string> = {}
const shelfSearches: string[] = []
mock.module('~/domain/book/infrastructure/published-cover', () => ({
  publishedCoverOf: async (isbn13: string) => {
    editionSearches.push(isbn13)
    return editionCovers[isbn13]
  },
  shelfCoverOf: async (book: { title: string; language: string }) => {
    shelfSearches.push(`${book.language}:${book.title}`)
    return shelfCovers[book.title]
  },
  isbnCoversOf: async () => ({}),
  otherEditionCoversOf: async () => [],
  isCoverGone: async () => false,
  isImageAt: async () => true,
}))
/** The authors Wikipedia has no photograph of; the names it was asked about, in order. */
const faceless = new Set<string>()
const portraitSearches: string[] = []
mock.module('~/domain/author/infrastructure/wikipedia', () => ({
  portraitOf: async (name: string, title?: string) => {
    portraitSearches.push(name)
    return faceless.has(name) ? undefined : `https://upload.wikimedia.org/${title ?? name}.jpg`
  },
}))

/** The authors Wikidata has a photograph of, by name. */
const wikidataFaces: Record<string, string> = {}
mock.module('~/domain/author/infrastructure/wikidata', () => ({
  wikidataPortraitOf: async (name: string) => wikidataFaces[name],
}))

/** The authors Open Library has a photograph of, by name. */
const openLibraryFaces: Record<string, string> = {}
mock.module('~/domain/author/infrastructure/open-library', () => ({
  openLibraryPortraitOf: async (name: string) => openLibraryFaces[name],
}))

const { AuthorUseCase } = await import('~/domain/author/use-case')
const { AuthorCommand } = await import('~/domain/author/command')
const { authorKeyOf } = await import('~/domain/author/primitives')
const { BookCommand } = await import('~/domain/book/command')
const { SeriesOpinionCommand } = await import('~/domain/series-opinion/command')
const { SagaKey, SeriesName, VolumeNumber } = await import('~/domain/series/primitives')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId

let fake = resetFakeFirestore()

/** What the platform throws when a fetch's `AbortSignal.timeout` runs out. */
const timedOut = () => new DOMException('The operation was aborted due to timeout', 'TimeoutError')

afterEach(() => {
  ;(Sentry.captureException as unknown as { mockRestore?: () => void }).mockRestore?.()
})

beforeEach(() => {
  fake = resetFakeFirestore()
  answers = []
  calls.length = 0
  coverSearches.length = 0
  openLibraryFailure = undefined
  faceless.clear()
  portraitSearches.length = 0
  for (const title of Object.keys(covers)) delete covers[title]
  for (const isbn of Object.keys(editionCovers)) delete editionCovers[isbn]
  for (const title of Object.keys(shelfCovers)) delete shelfCovers[title]
  editionSearches.length = 0
  shelfSearches.length = 0
  for (const name of Object.keys(openLibraryFaces)) delete openLibraryFaces[name]
  for (const name of Object.keys(wikidataFaces)) delete wikidataFaces[name]
})

/** One author per saga, each saga catalogued with three volumes. */
const writeSagas = async (count: number) => {
  for (let index = 0; index < count; index++) {
    const id = SagaKey(`saga-${index}`)
    fake.seed('series', id, {
      id,
      name: `Saga ${index}`,
      author: `Author ${index}`,
      volumes: [1, 2, 3].map((number) => ({ number, title: `Tome ${number}`, kind: 'main' })),
    })
    await BookCommand.add(reader, {
      title: BookTitle(`Saga ${index}, tome 1`),
      authors: [AuthorName(`Author ${index}`)],
      status: 'read',
      series: {
        saga: id,
        name: SeriesName(`Saga ${index}`),
        volume: VolumeNumber(1),
        kind: 'main',
      },
    })
  }
}

describe('a page of the Authors tab', () => {
  // The library, the opinions and the reader's hearted authors are one scan
  // each; the portraits come from the single compact `author-portraits/current`
  // index (lazily backfilled once, then 1 doc read regardless of page size).
  test('reads the library, the opinions, the hearts and the compact author portraits index', async () => {
    await writeSagas(12)
    // First call lazily backfills `author-portraits/current` once.
    const first = await AuthorUseCase.followedPage(reader, { limit: 5 }, {}, 'recent')
    expect(first.items).toHaveLength(5)
    expect(first.hasMore).toBe(true)

    startFakeRequest()
    const docReads = fake.docReads
    const queryReads = fake.queryReads
    const second = await AuthorUseCase.followedPage(reader, { limit: 12 }, {}, 'recent')

    expect(second.items).toHaveLength(12)
    expect(second.hasMore).toBe(false)
    // 1 `users/{reader}` read (library cache version) + 1 `author-portraits/current`
    // read instead of 12 `authors/{key}` reads.
    expect(fake.docReads - docReads).toBe(2)
    expect(fake.queryReads - queryReads).toBe(2)
  })

  test('serves 50 author portraits in 1 docRead, keeps them in sync on update, and falls back on overflow', async () => {
    const { AuthorQuery } = await import('~/domain/author/query')
    const { PortraitUrl } = await import('~/domain/author/primitives')
    const keys = Array.from({ length: 50 }, (_, i) => authorKeyOf(AuthorName(`Author ${i}`)))
    for (let i = 0; i < 50; i += 1) {
      fake.seed('authors', keys[i] ?? '', {
        key: keys[i],
        name: `Author ${i}`,
        portraitUrl: `https://covers.test/author-${i}.jpg`,
        bibliographies: {},
      })
    }

    // Backfill once, then read all 50 portraits in a fresh request.
    await AuthorQuery.portraitsOf(keys)
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }
    const portraits = await AuthorQuery.portraitsOf(keys)
    expect(portraits.size).toBe(50)
    expect(portraits.get(keys[0]!)).toBe(PortraitUrl('https://covers.test/author-0.jpg'))
    expect(fake.docReads - before.docs).toBe(1)
    expect(fake.queryReads - before.queries).toBe(0)

    // Updating an author's portrait updates the compact index in place.
    const updatedUrl = PortraitUrl('https://covers.test/author-0-new.jpg')
    await AuthorCommand.correct(
      { key: keys[0]!, name: AuthorName('Author 0'), bibliographies: {}, cataloguedAt: new Date() },
      keys[0]!,
      AuthorName('Author 0'),
      { portraitUrl: updatedUrl },
    )
    startFakeRequest()
    const refreshed = await AuthorQuery.portraitsOf([keys[0]!, keys[1]!])
    expect(refreshed.get(keys[0]!)).toBe(updatedUrl)

    // Past the document ceiling (`overflow: true`), falls back transparently to `findManyByKeys`.
    fake.seed('author-portraits', 'current', { overflow: true, updatedAt: new Date() })
    startFakeRequest()
    const fallback = await AuthorQuery.portraitsOf(keys.slice(0, 3))
    expect(fallback.size).toBe(3)
    expect(fallback.get(keys[0]!)).toBe(updatedUrl)
  })

  test('lists only the authors the reader hearted themself under Préférés', async () => {
    await writeSagas(4)
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('saga-2'), true)
    await AuthorCommand.setFavorite(reader, authorKeyOf(AuthorName('Author 0')), true)
    await AuthorCommand.setFavorite(reader, authorKeyOf(AuthorName('Author 3')), true)
    startFakeRequest()

    const { items, hasMore } = await AuthorUseCase.followedPage(reader, { limit: 10 }, {}, 'loved')

    expect(items.map((author) => String(author.name))).toEqual(['Author 0', 'Author 3'])
    expect(items.every((author) => author.favorite)).toBe(true)
    expect(hasMore).toBe(false)
  })

  test('lists nobody under Préférés before the reader hearts an author', async () => {
    await writeSagas(3)
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('saga-1'), true)

    const { items, hasMore } = await AuthorUseCase.followedPage(reader, { limit: 10 }, {}, 'loved')

    expect(items).toEqual([])
    expect(hasMore).toBe(false)
  })

  test('says which authors the reader hearted', async () => {
    await writeSagas(2)
    await AuthorCommand.setFavorite(reader, authorKeyOf(AuthorName('Author 0')), true)
    startFakeRequest()

    const { items } = await AuthorUseCase.followedPage(reader, { limit: 10 }, {}, 'name')
    const favorites = await AuthorUseCase.followedPage(reader, { limit: 10 }, { favorite: true })

    expect(items.map((author) => author.favorite)).toEqual([true, false])
    expect(favorites.items).toHaveLength(1)
  })

  test('takes the heart back', async () => {
    await writeSagas(1)
    const key = authorKeyOf(AuthorName('Author 0'))
    await AuthorCommand.setFavorite(reader, key, true)
    await AuthorCommand.setFavorite(reader, key, false)
    startFakeRequest()

    const { items } = await AuthorUseCase.followedPage(reader, { limit: 10 }, {}, 'name')

    expect(items[0]?.favorite).toBe(false)
  })

  test('ranks the hearted authors by the hearts their books carry', async () => {
    await writeSagas(3)
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('saga-2'), true)
    for (const index of [0, 1, 2])
      await AuthorCommand.setFavorite(reader, authorKeyOf(AuthorName(`Author ${index}`)), true)

    const { items } = await AuthorUseCase.followedPage(reader, { limit: 10 }, {}, 'loved')

    expect(items[0]?.name).toBe(AuthorName('Author 2'))
    expect(Number(items[0]?.favoriteCount)).toBe(1)
  })

  test('keeps only the authors with a heart in the favourites', async () => {
    await writeSagas(3)
    await SeriesOpinionCommand.setFavorite(reader, SagaKey('saga-1'), true)

    const { items, hasMore } = await AuthorUseCase.followedPage(
      reader,
      { limit: 10 },
      { favorite: true },
      'recent',
    )

    expect(items.map((author) => String(author.name))).toEqual(['Author 1'])
    expect(hasMore).toBe(false)
  })

  test('answers the same rows as a whole list, cut to the page', async () => {
    await writeSagas(4)

    const whole = await AuthorUseCase.followedPage(reader, { limit: 10 }, {}, 'recent')
    const first = await AuthorUseCase.followedPage(reader, { limit: 2 }, {}, 'recent')
    const second = await AuthorUseCase.followedPage(
      reader,
      { limit: 2, after: first.endCursor ?? undefined },
      {},
      'recent',
    )

    expect(second.items.map((author) => author.key)).toEqual(
      whole.items.slice(2, 4).map((author) => author.key),
    )
    expect(second.hasMore).toBe(false)
  })
})

const sanderson = {
  name: 'Brandon Sanderson',
  nationality: 'Américain',
  birthYear: 1975,
  deathYear: null,
  biography: 'Auteur de fantasy.',
  wikipediaTitle: 'Brandon Sanderson',
  series: [
    { name: 'Saga 0', volumeCount: 3, firstVolumeTitle: 'Tome 1' },
    { name: 'Skyward', volumeCount: 4, firstVolumeTitle: 'Skyward' },
  ],
  books: [
    { title: 'Elantris', publishedIn: 2005 },
    { title: 'Warbreaker', publishedIn: 2009 },
  ],
}

describe('an author’s page', () => {
  const holdSanderson = async () => {
    const id = SagaKey('saga-0--brandon-sanderson')
    await BookCommand.add(reader, {
      title: BookTitle('Tome 1'),
      authors: [AuthorName('Brandon Sanderson')],
      status: 'read',
      series: { saga: id, name: SeriesName('Saga 0'), volume: VolumeNumber(1), kind: 'main' },
    })
    await BookCommand.add(reader, {
      title: BookTitle('Elantris'),
      authors: [AuthorName('Brandon Sanderson')],
    })
  }

  test('answers at once without the model when asked not to wait, then builds', async () => {
    await holdSanderson()
    const key = authorKeyOf('Brandon Sanderson')

    const drawn = await AuthorUseCase.page(reader, key, 'fr', undefined, {
      waitForCatalogue: false,
    })

    expect(calls).toEqual([])
    expect(drawn?.catalogue).toBeUndefined()
    expect(drawn?.awaitingCatalogue).toBe(true)
    expect(drawn?.books.map((book) => String(book.title))).toEqual(['Elantris'])

    answers = [sanderson]
    const built = await AuthorUseCase.page(reader, key, 'fr')

    expect(calls).toEqual(['author'])
    expect(built?.awaitingCatalogue).toBe(false)
    expect(built?.catalogue).not.toBeNull()
  })

  test('draws a face set by hand at once, while the catalogue is still to be built', async () => {
    await holdSanderson()
    const key = authorKeyOf('Brandon Sanderson')
    const face = 'https://example.com/sanderson.jpg'
    await AuthorCommand.correct(undefined, key, AuthorName('Brandon Sanderson'), {
      portraitUrl: face as never,
    })

    const drawn = await AuthorUseCase.page(reader, key, 'fr', undefined, {
      waitForCatalogue: false,
    })

    expect(calls).toEqual([])
    expect(drawn?.awaitingCatalogue).toBe(true)
    expect(drawn?.catalogue).toBeUndefined()
    expect(String(drawn?.author.portraitUrl)).toBe(face)
  })

  test('does not await a catalogue already stored, or one the model just failed', async () => {
    await holdSanderson()
    const key = authorKeyOf('Brandon Sanderson')
    answers = [sanderson]
    await AuthorUseCase.page(reader, key, 'fr')

    const stored = await AuthorUseCase.page(reader, key, 'fr', undefined, {
      waitForCatalogue: false,
    })

    expect(stored?.awaitingCatalogue).toBe(false)
    expect(stored?.catalogue).not.toBeNull()
  })

  test('is built on the first opening, portrait included, and read after', async () => {
    await holdSanderson()
    answers = [sanderson]

    const first = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')
    const second = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(calls).toEqual(['author'])
    expect(String(first?.catalogue?.portraitUrl)).toBe(
      'https://upload.wikimedia.org/Brandon Sanderson.jpg',
    )
    expect(second?.catalogue?.biography).toBe(first?.catalogue?.biography)
    expect(String(second?.author.portraitUrl)).toBe(String(first?.catalogue?.portraitUrl))
  })

  // A catalogue built without a face asks Wikipedia again when the page is
  // opened, by the author's name, but not at every opening.
  test('asks again for a portrait missing from the catalogue, once in a while', async () => {
    await holdSanderson()
    faceless.add('Brandon Sanderson')
    answers = [sanderson]
    const key = authorKeyOf('Brandon Sanderson')

    const built = await AuthorUseCase.page(reader, key, 'fr')
    await AuthorUseCase.page(reader, key, 'fr')
    expect(built?.author.portraitUrl).toBeUndefined()
    expect(portraitSearches).toEqual(['Brandon Sanderson'])

    // A month on, Wikipedia has a photograph.
    const stored = fake.data('authors', key) as Record<string, unknown>
    fake.seed('authors', key, { ...stored, portraitSoughtAt: new Date('2026-01-01') })
    startFakeRequest()
    faceless.clear()
    const found = await AuthorUseCase.page(reader, key, 'fr')
    const after = await AuthorUseCase.page(reader, key, 'fr')

    expect(calls).toEqual(['author'])
    expect(portraitSearches).toEqual(['Brandon Sanderson', 'Brandon Sanderson'])
    expect(String(found?.author.portraitUrl)).toBe(
      'https://upload.wikimedia.org/Brandon Sanderson.jpg',
    )
    expect(String(after?.author.portraitUrl)).toBe(String(found?.author.portraitUrl))
  })

  // A catalogue stored before the lookup was retried has no `portraitSoughtAt`.
  test('asks for the portrait of a catalogue stored without one before', async () => {
    await holdSanderson()
    answers = [sanderson]
    const key = authorKeyOf('Brandon Sanderson')
    await AuthorUseCase.page(reader, key, 'fr')
    const { portraitUrl: _, ...stored } = fake.data('authors', key) as Record<string, unknown>
    fake.seed('authors', key, stored)
    startFakeRequest()
    portraitSearches.length = 0

    const page = await AuthorUseCase.page(reader, key, 'fr')

    expect(portraitSearches).toEqual(['Brandon Sanderson'])
    expect(page?.author.portraitUrl).toBeDefined()
  })

  // The rail shows the editions a reader of the page's language finds: by the
  // ISBN the model gave when it is one of that language's, else by the title
  // in that language; the original's cover only for a book never translated.
  test('finds each cover of the edition in the reader’s language, once, when the page is built', async () => {
    await holdSanderson()
    editionCovers['9782352945055'] = 'https://covers.example/voie-des-rois.jpg'
    shelfCovers['Le Rythme de la guerre'] = 'https://covers.example/rythme.jpg'
    covers.Warbreaker = 'https://covers.openlibrary.org/b/id/2-M.jpg?default=false'
    answers = [
      {
        ...sanderson,
        series: [
          {
            name: 'Les Archives de Roshar',
            firstVolumeTitle: 'La Voie des rois',
            firstVolumeOriginalTitle: 'The Way of Kings',
            firstVolumeIsbn13: '978-2-35294-505-5',
          },
        ],
        books: [
          { title: 'Warbreaker', originalTitle: 'Warbreaker', language: 'en', publishedIn: 2009 },
          // The English edition's ISBN, given for the French one: not trusted.
          {
            title: 'Le Rythme de la guerre',
            originalTitle: 'Rhythm of War',
            language: 'fr',
            publishedIn: 2021,
            isbn13: '9780765326386',
          },
          { title: 'Arcanum illimité', language: 'fr' },
        ],
      },
    ]

    const first = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')
    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(editionSearches).toEqual(['9782352945055'])
    expect(shelfSearches).toEqual([
      'en:Warbreaker',
      'fr:Le Rythme de la guerre',
      'fr:Arcanum illimité',
    ])
    expect(coverSearches).toEqual(['Warbreaker'])
    expect(String(first?.bibliography?.series[0]?.coverUrl)).toBe(editionCovers['9782352945055'])
    expect(
      first?.bibliography?.books.map((work) => work.coverUrl && String(work.coverUrl)),
    ).toEqual([covers.Warbreaker, shelfCovers['Le Rythme de la guerre'], undefined])
    expect(first?.bibliography?.books.map((work) => work.isbn13)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
    // Never translated into French: not offered to a French reader.
    expect(first?.booksNotHeld.map((work) => String(work.title))).toEqual([
      'Le Rythme de la guerre',
      'Arcanum illimité',
    ])
  })

  // Open Library times out in bursts, and a scan waits on these lookups: once
  // one failed, the rest of the bibliography keeps the placeholder unasked.
  test('stops asking Open Library at its first failure, and builds the page anyway', async () => {
    await holdSanderson()
    openLibraryFailure = timedOut()
    const books = Array.from({ length: 12 }, (_, index) => ({
      title: `Book ${index}`,
      language: 'en',
    }))
    answers = [{ ...sanderson, series: [], books }]

    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(coverSearches).toHaveLength(5)
    expect(page?.bibliography?.books).toHaveLength(12)
    expect(page?.bibliography?.books.every((work) => work.coverUrl === undefined)).toBe(true)
  })

  // The cutoff is three seconds, past which the bibliography keeps its
  // placeholders: running out of time is the design working, nothing to fix.
  test('reports Open Library running out of time to no one', async () => {
    await holdSanderson()
    openLibraryFailure = timedOut()
    answers = [{ ...sanderson, series: [], books: [{ title: 'Book', language: 'en' }] }]
    const reports = spyOn(Sentry, 'captureException')

    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(reports).not.toHaveBeenCalled()
  })

  test('reports Open Library failing for any other reason, once', async () => {
    await holdSanderson()
    openLibraryFailure = new Error('Open Library title search answered 503')
    const books = Array.from({ length: 12 }, (_, index) => ({
      title: `Book ${index}`,
      language: 'en',
    }))
    answers = [{ ...sanderson, series: [], books }]
    const reports = spyOn(Sentry, 'captureException')

    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(reports).toHaveBeenCalledTimes(1)
  })

  test('sets what the reader holds apart from what they could add', async () => {
    await holdSanderson()
    answers = [sanderson]

    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(page?.sagas.map((saga) => String(saga.name))).toEqual(['Saga 0'])
    expect(page?.bibliography?.series.map((saga) => String(saga.name))).toEqual([
      'Saga 0',
      'Skyward',
    ])
    expect(page?.books.map((book) => String(book.title))).toEqual(['Elantris'])
    expect(page?.booksNotHeld.map((work) => String(work.title))).toEqual(['Warbreaker'])
  })

  // The defect: an author the model found nothing on made every opening of
  // their page wait on the same grounded call. Now it is asked once, and only
  // the reader's refresh asks again.
  test('still shows the reader’s books when the model found nothing, and does not ask again', async () => {
    await holdSanderson()
    answers = [{ name: 'Brandon Sanderson', series: [], books: [] }]

    const failed = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')
    const reopened = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(failed?.catalogue).toBeUndefined()
    expect(failed?.books).toHaveLength(1)
    expect(reopened?.catalogue).toBeUndefined()
    expect(calls).toEqual(['author'])
  })

  // The defect: Isaac Asimov's page came back with a biography and no book at
  // all, was stored as known, and never showed more than the reader's shelf.
  test('stores no catalogue whose bibliography came back empty, biography or not', async () => {
    await holdSanderson()
    answers = [{ ...sanderson, series: [], books: [] }]

    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(page?.catalogue).toBeUndefined()
    expect(fake.snapshot('authors').size).toBe(0)
  })

  test('remembers no miss when the caller without Premium is refused the model', async () => {
    const { SubscriptionRequired } = await import('~/system/subscriber-gate')
    await holdSanderson()
    answers = [new SubscriptionRequired(), sanderson]

    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')
    // A subscriber opening the same shared author next is not stopped by a miss.
    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(fake.snapshot('author-misses').size).toBe(0)
    expect(page?.catalogue?.biography).toBeDefined()
    expect(calls).toEqual(['author', 'author'])
  })

  test('does not ask again after a failed call either', async () => {
    await holdSanderson()

    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')
    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(calls).toEqual(['author'])
  })

  test('is built again when the reader asks, after the model found nothing', async () => {
    await holdSanderson()
    answers = [{ name: 'Brandon Sanderson', series: [], books: [] }, sanderson]
    await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    // A day after the miss: a refresh asks again once the day is out.
    const refreshed = await AuthorUseCase.recatalogue(
      reader,
      authorKeyOf('Brandon Sanderson'),
      'fr',
      new Date(Date.now() + 24 * 60 * 60 * 1000),
    )
    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(refreshed?.biography).toBeDefined()
    expect(page?.catalogue?.biography).toBe(refreshed?.biography)
    expect(calls).toEqual(['author', 'author'])
  })

  test('keeps the stored catalogue when a refresh finds nothing', async () => {
    await holdSanderson()
    answers = [sanderson, { name: 'Brandon Sanderson', series: [], books: [] }]
    const built = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    const refreshed = await AuthorUseCase.recatalogue(
      reader,
      authorKeyOf('Brandon Sanderson'),
      'fr',
      new Date(Date.now() + 24 * 60 * 60 * 1000),
    )
    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(refreshed).toBeUndefined()
    expect(page?.catalogue?.biography).toBe(built?.catalogue?.biography)
  })

  test('asks the model once a day at most, however often the reader refreshes', async () => {
    await holdSanderson()
    answers = [sanderson, sanderson, sanderson]
    const key = authorKeyOf('Brandon Sanderson')
    await AuthorUseCase.page(reader, key, 'fr')

    const again = await AuthorUseCase.recatalogue(reader, key, 'fr')
    await AuthorUseCase.recatalogue(reader, key, 'fr', new Date(Date.now() + 60 * 60 * 1000))

    expect(again?.biography).toBeDefined()
    expect(calls).toEqual(['author'])
    await AuthorUseCase.recatalogue(reader, key, 'fr', new Date(Date.now() + 25 * 60 * 60 * 1000))
    expect(calls).toEqual(['author', 'author'])
  })

  test('keeps the portrait when a refresh finds no photograph', async () => {
    await holdSanderson()
    answers = [sanderson, sanderson]
    const key = authorKeyOf('Brandon Sanderson')
    const built = await AuthorUseCase.page(reader, key, 'fr')

    faceless.add('Brandon Sanderson')
    const refreshed = await AuthorUseCase.recatalogue(
      reader,
      key,
      'fr',
      new Date(Date.now() + 25 * 60 * 60 * 1000),
    )

    expect(String(refreshed?.portraitUrl)).toBe(String(built?.catalogue?.portraitUrl))
    expect(refreshed?.portraitSoughtAt).toBeUndefined()
    expect(String((await AuthorUseCase.page(reader, key, 'fr'))?.author.portraitUrl)).toBe(
      String(built?.catalogue?.portraitUrl),
    )
  })

  test('takes the photograph from Open Library when Wikipedia has none', async () => {
    await holdSanderson()
    faceless.add('Brandon Sanderson')
    openLibraryFaces['Brandon Sanderson'] =
      'https://covers.openlibrary.org/a/olid/OL1394865A-M.jpg?default=false'
    answers = [sanderson]

    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(String(page?.catalogue?.portraitUrl)).toBe(
      'https://covers.openlibrary.org/a/olid/OL1394865A-M.jpg?default=false',
    )
    expect(page?.catalogue?.portraitSoughtAt).toBeUndefined()
  })

  test('takes Wikidata’s photograph over Open Library’s when Wikipedia has none', async () => {
    await holdSanderson()
    faceless.add('Brandon Sanderson')
    wikidataFaces['Brandon Sanderson'] = 'https://upload.wikimedia.org/sanderson.jpg'
    openLibraryFaces['Brandon Sanderson'] =
      'https://covers.openlibrary.org/a/olid/OL1394865A-M.jpg?default=false'
    answers = [sanderson]

    const page = await AuthorUseCase.page(reader, authorKeyOf('Brandon Sanderson'), 'fr')

    expect(String(page?.catalogue?.portraitUrl)).toBe('https://upload.wikimedia.org/sanderson.jpg')
  })

  test('refreshes nothing for an author the reader holds no book of', async () => {
    expect(await AuthorUseCase.recatalogue(reader, authorKeyOf('Nobody'), 'fr')).toBeUndefined()
    expect(calls).toEqual([])
  })

  test('answers nothing for an author the reader holds no book of', async () => {
    expect(await AuthorUseCase.page(reader, authorKeyOf('Nobody'), 'fr')).toBeUndefined()
    expect(calls).toEqual([])
  })

  // The defect: an author a friend loves, opened from Découvrir, is by
  // definition one the reader holds nothing of, and the page came back empty.
  test('is built from the name Découvrir offers for an author the reader holds nothing of', async () => {
    answers = [sanderson]

    const page = await AuthorUseCase.page(
      reader,
      authorKeyOf('Brandon Sanderson'),
      'fr',
      AuthorName('Brandon Sanderson'),
    )

    expect(calls).toEqual(['author'])
    expect(String(page?.author.name)).toBe('Brandon Sanderson')
    expect(page?.author.books).toEqual([])
    expect(page?.sagas).toEqual([])
    expect(page?.books).toEqual([])
    expect(page?.booksNotHeld.map((work) => String(work.title))).toEqual(['Elantris', 'Warbreaker'])
  })

  test('answers nothing when the name offered is another author’s', async () => {
    expect(
      await AuthorUseCase.page(reader, authorKeyOf('Nobody'), 'fr', AuthorName('Somebody')),
    ).toBeUndefined()
    expect(calls).toEqual([])
  })

  test('reads the reader’s own books whatever name is offered', async () => {
    await holdSanderson()
    answers = [sanderson]

    const page = await AuthorUseCase.page(
      reader,
      authorKeyOf('Brandon Sanderson'),
      'fr',
      AuthorName('brandon sanderson'),
    )

    expect(String(page?.author.name)).toBe('Brandon Sanderson')
    expect(page?.books.map((book) => String(book.title))).toEqual(['Elantris'])
  })
})

describe('an author’s page in another language', () => {
  const holdTurton = async (title: string, language: 'fr' | 'en') => {
    await BookCommand.add(reader, {
      title: BookTitle(title),
      authors: [AuthorName('Stuart Turton')],
      language,
    })
  }
  const turton = {
    name: 'Stuart Turton',
    nationality: 'Anglais',
    birthYear: 1980,
    biography: 'Romancier britannique.',
    wikipediaTitle: 'Stuart Turton',
    series: [],
    books: [
      {
        title: 'Les Sept Morts d’Evelyn Hardcastle',
        originalTitle: 'The Seven Deaths of Evelyn Hardcastle',
        language: 'fr',
        publishedIn: 2019,
      },
      {
        title: 'Le Dernier Meurtre au bout du monde',
        originalTitle: 'The Last Murder at the End of the World',
        language: 'fr',
        publishedIn: 2024,
      },
    ],
  }
  const inEnglish = {
    series: [],
    books: [
      { title: 'The Seven Deaths of Evelyn Hardcastle', language: 'en', publishedIn: 2018 },
      { title: 'The Last Murder at the End of the World', language: 'en', publishedIn: 2024 },
    ],
  }

  // The defect: the rail offered the very book the reader holds, under
  // another wording of its title, or in the original.
  test('never offers a book the reader holds under another title or in another language', async () => {
    await holdTurton('Dernier meurtre au bout du monde', 'fr')
    answers = [turton]

    const page = await AuthorUseCase.page(reader, authorKeyOf('Stuart Turton'), 'fr')

    expect(page?.booksNotHeld.map((work) => String(work.title))).toEqual([
      'Les Sept Morts d’Evelyn Hardcastle',
    ])
  })

  test('asks once for the works of a second language, keeping the face and the facts', async () => {
    await holdTurton('The Last Murder at the End of the World', 'en')
    const key = authorKeyOf('Stuart Turton')
    answers = [turton, inEnglish]

    const french = await AuthorUseCase.page(reader, key, 'fr')
    const waiting = await AuthorUseCase.page(reader, key, 'en', undefined, {
      waitForCatalogue: false,
    })
    const english = await AuthorUseCase.page(reader, key, 'en')
    const again = await AuthorUseCase.page(reader, key, 'en')

    expect(calls).toEqual(['author', 'author-bibliography'])
    expect(french?.booksNotHeld.map((work) => String(work.title))).toEqual([
      'Les Sept Morts d’Evelyn Hardcastle',
    ])
    expect(waiting?.awaitingCatalogue).toBe(true)
    expect(waiting?.author.portraitUrl).toBeDefined()
    expect(waiting?.booksNotHeld).toEqual([])
    expect(english?.awaitingCatalogue).toBe(false)
    expect(english?.booksNotHeld.map((work) => String(work.title))).toEqual([
      'The Seven Deaths of Evelyn Hardcastle',
    ])
    expect(String(english?.catalogue?.biography)).toBe('Romancier britannique.')
    expect(again?.booksNotHeld).toHaveLength(1)
    const stored = fake.data('authors', key) as { bibliographies: Record<string, unknown> }
    expect(Object.keys(stored.bibliographies).sort()).toEqual(['en', 'fr'])
  })

  // A failed call is not asked again at every opening: the language holds an
  // empty bibliography until the reader's refresh.
  test('remembers a failed bibliography rather than asking at every opening', async () => {
    await holdTurton('The Last Murder at the End of the World', 'en')
    const key = authorKeyOf('Stuart Turton')
    answers = [turton, new Error('Gemini answered 500')]

    await AuthorUseCase.page(reader, key, 'fr')
    const failed = await AuthorUseCase.page(reader, key, 'en')
    const reopened = await AuthorUseCase.page(reader, key, 'en')

    expect(calls).toEqual(['author', 'author-bibliography'])
    expect(failed?.booksNotHeld).toEqual([])
    expect(reopened?.awaitingCatalogue).toBe(false)
  })
})
