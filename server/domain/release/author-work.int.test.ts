import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
/** Which reading was asked for, at each search by title. */
const askedOfAudible: object[] = []
// Audible sells the one recording, as it sells most the web names by title alone.
mock.module('~/domain/discovery/infrastructure/audible-catalogue', () => ({
  audibleEditionOf: async () => 'unknown',
  audibleNarratedBy: async () => 'unknown',
  audibleProductOf: async () => 'unknown',
  audibleSeriesOf: async () => 'unknown',
  audibleProductTitled: async (
    title: string,
    _author: string,
    _language: string,
    reading: object = {},
  ) => {
    askedOfAudible.push(reading)
    return title === 'La Dernière Mission de Gwendy'
      ? {
          asin: 'B0HNPC2DBH',
          title,
          releaseDate: '2026-12-11',
          coverUrl: 'https://covers.example/audible.jpg',
        }
      : 'unknown'
  },
}))

const { ReleaseUseCase } = await import('~/domain/release/use-case')
const { AuthorKey } = await import('~/domain/author/primitives')
const { NarratorKey } = await import('~/domain/narrator/primitives')
const { DiscoveryQuery } = await import('~/domain/discovery/query')
const { describedFromOf, releaseKeyOf } = await import('~/domain/release/business-rules')
const { BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
  askedOfAudible.length = 0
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

  const title = BookTitle('Le Diable et l’Eau sombre')
  const described = (book: object, chosen = {}) => {
    const key = releaseKeyOf(title, 'Stuart Turton', 'book', 'fr')
    fake.seed('releases', key, {
      key,
      ...chosen,
      descriptions: {
        fr: {
          describedAt: new Date('2026-12-20'),
          describedFrom: describedFromOf({ title, language: 'fr' }),
          description: { book: { title, authors: [], synopsis: 'Un navire.', ...book } },
        },
      },
    })
  }

  test('marks the reader’s kept lists stale when only its description knows its cover', async () => {
    described({ coverUrl: 'https://covers.example/described.jpg' })

    const view = await ReleaseUseCase.describeAuthorWork(
      reader,
      AuthorKey('stuart-turton'),
      title,
      'fr',
    )

    expect(view).toMatchObject({ describedCoverUrl: 'https://covers.example/described.jpg' })
    expect(await DiscoveryQuery.libraryChange(reader)).toBeDefined()
  })

  test('leaves the kept lists alone when its description found no cover', async () => {
    described({})

    await ReleaseUseCase.describeAuthorWork(reader, AuthorKey('stuart-turton'), title, 'fr')

    expect(await DiscoveryQuery.libraryChange(reader)).toBeUndefined()
  })
})

describe('a recording an author’s release watch found, described for its page', () => {
  const key = AuthorKey('stuart-turton')
  const title = BookTitle('La Dernière Mission de Gwendy')
  const now = new Date('2026-12-05T08:00:00Z')
  const watched = (format: 'book' | 'audiobook', work: object, language = 'fr') =>
    fake.seed('author-watches', `stuart-turton--${format}--${language}`, {
      key: `stuart-turton--${format}--${language}`,
      authorKey: 'stuart-turton',
      name: 'Stuart Turton',
      format,
      language,
      checkedAt: new Date('2026-12-01'),
      works: [work],
    })
  const described = (
    format: 'book' | 'audiobook',
    named: string = title,
    language: 'fr' | 'en' = 'fr',
  ) => {
    const release = releaseKeyOf(named, 'Stuart Turton', format, language)
    fake.seed('releases', release, {
      key: release,
      descriptions: {
        fr: {
          describedAt: now,
          describedFrom: describedFromOf({ title: BookTitle(named), language }),
          description: { book: { title: named, authors: [], synopsis: 'Une boîte.' } },
        },
      },
    })
  }

  test('is the recording, on the page Audible sells it from', async () => {
    watched('audiobook', { title, date: '2026-12' })
    described('audiobook')

    const view = await ReleaseUseCase.describeAuthorWork(reader, key, title, 'fr', now, 'audiobook')

    expect(view).toMatchObject({
      releaseFormat: 'audiobook',
      state: 'announced',
      date: '2026-12-11',
      asin: 'B0HNPC2DBH',
      coverUrl: 'https://covers.example/audible.jpg',
    })
  })

  test('leaves the day and the cover of its page to the lists drawn from its watch', async () => {
    watched('audiobook', { title, date: '2026-12' })
    described('audiobook')

    await ReleaseUseCase.describeAuthorWork(reader, key, title, 'fr', now, 'audiobook')

    expect(fake.data('author-watches', 'stuart-turton--audiobook--fr')).toMatchObject({
      works: [{ title, date: '2026-12-11', asin: 'B0HNPC2DBH' }],
      releaseDays: ['2026-12-11'],
    })
    expect(await DiscoveryQuery.libraryChange(reader)).toBeDefined()
  })

  test('is not the book of the same title, which its bibliography lists', async () => {
    const devil = BookTitle('Le Diable et l’Eau sombre')
    watched('audiobook', { title: devil, date: '2026-12-11' })
    described('audiobook', devil)

    const view = await ReleaseUseCase.describeAuthorWork(reader, key, devil, 'fr', now, 'audiobook')

    expect(view).toMatchObject({ releaseFormat: 'audiobook', date: '2026-12-11' })
  })

  // A title no translation changes stands on the watches of both languages.
  test('is not what opens for a book announced in another language', async () => {
    const gwendy = BookTitle('Gwendy')
    watched('book', { title: gwendy, date: '2027-02-02' }, 'en')
    watched('audiobook', { title: gwendy, date: '2026-12-11' })
    described('book', gwendy, 'en')
    described('audiobook', gwendy)

    const asked = [
      await ReleaseUseCase.describeAuthorWork(reader, key, gwendy, 'fr', now, 'book'),
      // An installed build names no format.
      await ReleaseUseCase.describeAuthorWork(reader, key, gwendy, 'fr', now),
    ]

    for (const view of asked)
      expect(view).toMatchObject({ releaseFormat: 'book', date: '2027-02-02' })
  })

  test('is asked of Audible around the day announced', async () => {
    watched('audiobook', { title, date: '2026-12' })
    described('audiobook')

    await ReleaseUseCase.describeAuthorWork(reader, key, title, 'fr', now, 'audiobook')

    expect(askedOfAudible).toEqual([{ announcedFor: '2026-12' }])
  })

  test('is left as the web named it when announced without a day', async () => {
    watched('audiobook', { title })
    described('audiobook')

    const view = await ReleaseUseCase.describeAuthorWork(reader, key, title, 'fr', now, 'audiobook')

    expect(view).toMatchObject({ releaseFormat: 'audiobook' })
    expect(view).not.toHaveProperty('asin', 'B0HNPC2DBH')
    expect(askedOfAudible).toEqual([])
  })

  test('is not found when only the book is announced', async () => {
    watched('book', { title, date: '2026-12-11' })

    expect(
      await ReleaseUseCase.describeAuthorWork(reader, key, title, 'fr', now, 'audiobook'),
    ).toBe('not-found')
  })

  test('is sold on Audible too when a narrator’s page offers it', async () => {
    fake.seed('narrators', 'bernard-gabay', {
      key: 'bernard-gabay',
      name: 'Bernard Gabay',
      recordings: [{ title, author: 'Stuart Turton', language: 'fr' }],
    })
    described('audiobook')

    const view = await ReleaseUseCase.describeNarratorWork(
      reader,
      NarratorKey('bernard-gabay'),
      title,
      'fr',
      now,
    )

    expect(view).toMatchObject({
      releaseFormat: 'audiobook',
      asin: 'B0HNPC2DBH',
      narrators: ['Bernard Gabay'],
    })
    expect(askedOfAudible).toEqual([{ narrator: 'Bernard Gabay' }])
  })

  const narrated = (work: object, language = 'fr') =>
    fake.seed('narrator-watches', `bernard-gabay--${language}`, {
      key: `bernard-gabay--${language}`,
      narratorKey: 'bernard-gabay',
      name: 'Bernard Gabay',
      language,
      checkedAt: new Date('2026-12-01'),
      works: [work],
    })
  const opened = (named = title) =>
    ReleaseUseCase.describeNarratorWork(reader, NarratorKey('bernard-gabay'), named, 'fr', now)

  test('is what the narrator’s watch told, when their catalogue does not list it', async () => {
    narrated({
      title,
      authors: ['Stuart Turton'],
      date: '2026-11-20',
      asin: 'B0HNPC2DBH',
      coverUrl: 'https://covers.example/watch.jpg',
    })
    described('audiobook')

    expect(await opened()).toMatchObject({
      releaseFormat: 'audiobook',
      state: 'available',
      authors: ['Stuart Turton'],
      date: '2026-11-20',
      asin: 'B0HNPC2DBH',
      coverUrl: 'https://covers.example/watch.jpg',
      narrators: ['Bernard Gabay'],
    })
    // Audible named it when the narrator was looked up: nothing left to ask.
    expect(askedOfAudible).toEqual([])
  })

  test('is still announced before its day, on the watch of another language too', async () => {
    narrated({ title, authors: ['Stuart Turton'], date: '2027-01-15', asin: 'B0HNPC2DBH' }, 'en')
    described('audiobook', title, 'en')

    expect(await opened()).toMatchObject({ state: 'announced', date: '2027-01-15' })
  })

  // The app speaks French and English; a reader may hear a narrator in German.
  test('is found in the language the reader hears the narrator in', async () => {
    fake.seed('discovery-readers', reader, {
      userId: reader,
      language: 'fr',
      sagas: [],
      syncedAt: now,
      notified: [],
      narrators: [{ narratorKey: 'bernard-gabay', name: 'Bernard Gabay', language: 'de' }],
    })
    narrated({ title, authors: ['Stuart Turton'], date: '2026-11-20', asin: 'B0HNPC2DBH' }, 'de')
    fake.seed('releases', releaseKeyOf(title, 'Stuart Turton', 'audiobook', 'de'), {
      key: releaseKeyOf(title, 'Stuart Turton', 'audiobook', 'de'),
      descriptions: {
        fr: {
          describedAt: now,
          describedFrom: describedFromOf({ title, language: 'de' }),
          description: { book: { title, authors: [], synopsis: 'Une boîte.' } },
        },
      },
    })

    expect(await opened()).toMatchObject({ asin: 'B0HNPC2DBH', language: 'de' })
  })

  // « Dune » bears one title in French and in English, and another reader's
  // French watch of the same narrator may list it too.
  test('is the one of the language the reader hears the narrator in first', async () => {
    fake.seed('discovery-readers', reader, {
      userId: reader,
      language: 'fr',
      sagas: [],
      syncedAt: now,
      notified: [],
      narrators: [{ narratorKey: 'bernard-gabay', name: 'Bernard Gabay', language: 'en' }],
    })
    narrated({ title, authors: ['Stuart Turton'], date: '2026-10-01', asin: 'B0FRENCH00' }, 'fr')
    narrated({ title, authors: ['Stuart Turton'], date: '2026-11-20', asin: 'B0HNPC2DBH' }, 'en')
    described('audiobook', title, 'en')

    expect(await opened()).toMatchObject({ asin: 'B0HNPC2DBH', language: 'en' })
  })

  test('names everybody who wrote and reads it', async () => {
    narrated({
      title,
      authors: ['Stuart Turton', 'Neil Gaiman'],
      narrators: ['Bernard Gabay', 'Kelly Marot'],
      date: '2026-11-20',
      asin: 'B0HNPC2DBH',
    })
    described('audiobook')

    expect(await opened()).toMatchObject({
      authors: ['Stuart Turton', 'Neil Gaiman'],
      narrators: ['Bernard Gabay', 'Kelly Marot'],
    })
  })

  test('is told as the watch dates it when the catalogue lists it by its title alone', async () => {
    fake.seed('narrators', 'bernard-gabay', {
      key: 'bernard-gabay',
      name: 'Bernard Gabay',
      recordings: [{ title, author: 'Stuart Turton', language: 'fr' }],
    })
    narrated({ title, authors: ['Stuart Turton'], date: '2027-01-15', asin: 'B0HNPC2DBH' })
    described('audiobook')

    expect(await opened()).toMatchObject({ state: 'announced', date: '2027-01-15' })
    expect(askedOfAudible).toEqual([])
  })

  test('is not found when neither the narrator’s catalogue nor their watch lists it', async () => {
    narrated({ title, authors: ['Stuart Turton'], date: '2026-11-20', asin: 'B0HNPC2DBH' })

    expect(await opened(BookTitle('Inventé'))).toBe('not-found')
  })

  test('is asked of Audible once, however many times a narrator’s page opens it', async () => {
    fake.seed('narrators', 'bernard-gabay', {
      key: 'bernard-gabay',
      name: 'Bernard Gabay',
      recordings: [
        { title, author: 'Stuart Turton', language: 'fr' },
        { title: 'Autre', author: 'Stuart Turton', language: 'fr' },
      ],
    })
    described('audiobook')
    const open = () => {
      startFakeRequest()
      return ReleaseUseCase.describeNarratorWork(
        reader,
        NarratorKey('bernard-gabay'),
        title,
        'fr',
        now,
      )
    }

    await open()
    const again = await open()

    expect(again).toMatchObject({ asin: 'B0HNPC2DBH' })
    expect(askedOfAudible).toHaveLength(1)
    expect(fake.data('narrators', 'bernard-gabay')).toMatchObject({
      recordings: [{ title, asin: 'B0HNPC2DBH' }, { title: 'Autre' }],
    })
  })
})
