import { describe, expect, test } from 'bun:test'
import { releaseShownOf as winnerShownOf } from '~/domain/award/business-rules'
import { CoverUrl as CoverUrlOf } from '~/domain/book/primitives'
import type { CoverUrl, Isbn13 } from '~/domain/book/types'
import type { ReleaseDescription } from '~/domain/discovery/types'
import {
  authorWorkReleaseOf,
  correctedOriginalLanguage,
  describedFromOf,
  DESCRIPTION_KEPT_DAYS,
  isDescriptionFresh,
  keptDescriptionOf,
  knownCoversOf,
  listedCoverOf,
  releaseAnnouncerOf,
  releaseCoverChoicesOf,
  releaseKeyOf,
  releaseSellerOf,
  releaseViewOf,
  watchedWorkOf,
  watchedWorkReleaseOf,
} from '~/domain/release/business-rules'
import type { KeptDescription, ReleaseShown } from '~/domain/release/types'
import type { ReleaseDate, SeriesId, SeriesName, VolumeNumber } from '~/domain/series/types'
import { AuthorName, BookTitle } from '~/domain/shared/primitives'

const now = new Date('2026-11-14T08:00:00Z')
const DAY = 86_400_000

const description = {
  book: {
    recognized: true,
    title: 'La ragazza nella nebbia',
    authors: ['Donato Carrisi'],
    synopsis: 'Une adolescente disparaît.',
    pageCount: 380,
    isbn13: '9788830443829',
    coverUrl: 'https://covers.example/described.jpg',
    publisher: 'Longanesi',
    subgenres: ['Giallo'],
  },
  narrators: ['Alberto Angrisano'],
  durationMinutes: 455,
} as unknown as ReleaseDescription

const kept = (describedAt = now, describedFrom = 'ragazza-nella-nebbia~it'): KeptDescription => ({
  description,
  describedAt,
  describedFrom,
})

const shown = (overrides: Partial<ReleaseShown> = {}): ReleaseShown =>
  ({
    key: 'ragazza-nella-nebbia--donato-carrisi--audiobook--fr',
    seed: {
      title: 'La ragazza nella nebbia',
      authors: ['Donato Carrisi'],
      format: 'audiobook',
      language: 'it',
    },
    originalTitle: 'La ragazza nella nebbia',
    originalLanguage: 'it',
    language: 'fr',
    releaseFormat: 'audiobook',
    state: 'unannounced',
    watched: true,
    ...overrides,
  }) as ReleaseShown

describe('releaseKeyOf', () => {
  test('folds the title and the author, so every list converges on one release', () => {
    expect(releaseKeyOf('La Ragazza  nella nebbia', 'donato carrisi', 'audiobook', 'fr')).toBe(
      releaseKeyOf('La ragazza nella nebbia', 'Donato Carrisi', 'audiobook', 'fr'),
    )
  })

  test('tells the recording and the edition apart', () => {
    const key = releaseKeyOf('Silo', 'Hugh Howey', 'book', 'fr')
    expect(releaseKeyOf('Silo', 'Hugh Howey', 'audiobook', 'fr')).not.toBe(key)
    expect(releaseKeyOf('Silo', 'Hugh Howey', 'book', 'en')).not.toBe(key)
  })
})

describe('keptDescriptionOf', () => {
  const release = { descriptions: { fr: kept() } }

  test('answers the description of the book shown, in the app’s language', () => {
    expect(
      keptDescriptionOf(
        release,
        { title: 'La ragazza nella nebbia', language: 'it' } as never,
        'fr',
      ),
    ).toEqual(kept())
    expect(
      keptDescriptionOf(
        release,
        { title: 'La ragazza nella nebbia', language: 'it' } as never,
        'en',
      ),
    ).toBeUndefined()
  })

  test('drops the original’s once the edition is found under its own title', () => {
    expect(
      keptDescriptionOf(release, { title: 'La fille dans le brouillard' } as never, 'fr'),
    ).toBeUndefined()
    expect(describedFromOf({ title: 'La fille dans le brouillard' } as never)).toBe(
      'fille-dans-le-brouillard~-',
    )
  })
})

describe('releaseViewOf', () => {
  test('keys its saga in the edition shown, so its page opens the row and the saga', () => {
    const view = releaseViewOf(
      shown({ series: { name: 'The Sun Eater', volume: 4 } } as never),
      undefined,
      'fr',
      now,
    )
    expect(view.series).toEqual({
      seriesId: 'sun-eater--donato-carrisi--audio~fr',
      name: 'The Sun Eater',
      volume: 4,
    } as never)
  })

  test('keeps the saga a printed edition is a volume of, in the language awaited', () => {
    const view = releaseViewOf(
      shown({
        releaseFormat: 'book',
        seed: { title: 'Silo', authors: ['Hugh Howey'], format: 'book', language: 'en' },
        series: { name: 'Silo', volume: 1 },
      } as never),
      undefined,
      'fr',
      now,
    )
    expect(view.series?.seriesId).toBe('silo--hugh-howey~fr' as never)
  })

  test('completes the book shown with its description, kept the book shown', () => {
    const view = releaseViewOf(shown(), { descriptions: { fr: kept() } }, 'fr', now)
    expect(view).toMatchObject({
      title: 'La ragazza nella nebbia',
      authors: ['Donato Carrisi'],
      synopsis: 'Une adolescente disparaît.',
      publisher: 'Longanesi',
      narrators: ['Alberto Angrisano'],
      durationMinutes: 455,
      describedCoverUrl: 'https://covers.example/described.jpg',
      described: true,
    })
  })

  test('says the language of the book shown, the original’s while nothing is announced', () => {
    const view = releaseViewOf(shown(), undefined, 'fr', now)
    expect(view.language).toBe('it' as never)
    expect(view.editionLanguage).toBe('fr' as never)
  })

  test('says the language it is drawn in, when the item names one', () => {
    const view = releaseViewOf(shown({ drawnLanguage: 'fr' as never }), undefined, 'fr', now)
    expect(view.language).toBe('fr' as never)
    expect(view.originalLanguage).toBe('it' as never)
  })

  test('gives a recording no pages, nor the ISBN of the print', () => {
    const view = releaseViewOf(shown(), { descriptions: { fr: kept() } }, 'fr', now)
    expect(view.pageCount).toBeUndefined()
    expect(view.isbn13).toBeUndefined()
  })

  test('draws the edition’s cover first, then the book shown’s, then the description’s', () => {
    const found = { title: 'X', coverUrl: 'https://covers.example/found.jpg' }
    const withSeed = shown({ seed: { ...shown().seed, coverUrl: 'https://c/seed.jpg' } as never })
    expect(releaseViewOf(shown({ found } as never), undefined, 'fr', now).coverUrl).toBe(
      'https://covers.example/found.jpg' as never,
    )
    expect(releaseViewOf(withSeed, undefined, 'fr', now).coverUrl).toBe(
      'https://c/seed.jpg' as never,
    )
  })

  test('draws the translation a catalogue lists while nobody found the edition', () => {
    const translation = {
      lookedUpAt: now,
      edition: {
        title: 'La fille dans le brouillard',
        coverUrl: 'https://covers.example/fr.jpg',
        isbn13: '9782253259220',
        series: { name: 'Les enquêtes de Vogel', volume: 1 },
      },
    } as never
    const view = releaseViewOf(
      shown({ coverPath: 'users/u/photo.jpg' as never }),
      { translation },
      'fr',
      now,
    )
    expect(view.title).toBe('La fille dans le brouillard' as never)
    expect(view.originalTitle).toBe('La ragazza nella nebbia' as never)
    expect(view.coverUrl).toBe('https://covers.example/fr.jpg' as never)
    expect(view.coverPath).toBeUndefined()
    expect(view.language).toBe('fr' as never)
    expect(view.series?.name).toBe('Les enquêtes de Vogel' as never)
  })

  test('draws the edition found before the translation, and the original when none is listed', () => {
    const translation = { lookedUpAt: now, edition: { title: 'Traduit' } } as never
    const found = { title: 'Le livre audio', coverUrl: 'https://covers.example/found.jpg' }
    const announced = releaseViewOf(shown({ found } as never), { translation }, 'fr', now)
    expect(announced.title).toBe('La ragazza nella nebbia' as never)
    expect(announced.coverUrl).toBe('https://covers.example/found.jpg' as never)
    const untranslated = releaseViewOf(shown(), { translation: { lookedUpAt: now } }, 'fr', now)
    expect(untranslated.title).toBe('La ragazza nella nebbia' as never)
    expect(untranslated.language).toBe('it' as never)
  })

  test('still draws a stale description, and says it is to be asked again', () => {
    const { synopsis: _, ...book } = description.book
    const stale = {
      ...kept(new Date(now.getTime() - 61 * DAY)),
      description: { ...description, book },
    }
    const view = releaseViewOf(shown(), { descriptions: { fr: stale } }, 'fr', now)
    expect(view.publisher).toBe('Longanesi' as never)
    expect(view.described).toBe(false)
  })

  test('names the house of a recording only where Audible or its watch did', () => {
    const publisherOf = (
      overrides: Partial<ReleaseShown>,
      narrators: string[],
      durationMinutes?: number,
    ) =>
      releaseViewOf(
        shown(overrides),
        {
          descriptions: {
            fr: {
              ...kept(),
              description: { ...description, narrators, durationMinutes } as ReleaseDescription,
            },
          },
        },
        'fr',
        now,
      ).publisher as string | undefined
    const found = { title: 'La Fille dans le brouillard', publisher: 'Lizzie' } as never

    expect(publisherOf({}, ['Alberto Angrisano'])).toBe('Longanesi')
    expect(publisherOf({}, [], 455)).toBe('Longanesi')
    expect(publisherOf({}, [])).toBeUndefined()
    expect(publisherOf({ found }, [])).toBe('Lizzie')
    expect(publisherOf({ releaseFormat: 'book' }, [])).toBe('Longanesi')
  })

  // One title may be sold in several readings; the description, shared by all of
  // them, tells the first Audible sells.
  test('names who reads the recording it was found with, never another reading', () => {
    const found = { title: 'X', narrators: ['Alberto Angrisano'] } as never
    const describedBy = (narrators: string[]) => ({
      descriptions: {
        fr: { ...kept(), description: { ...description, narrators } as ReleaseDescription },
      },
    })
    const narratorsOf = (
      overrides: Partial<ReleaseShown>,
      release?: Parameters<typeof releaseViewOf>[1],
    ) => releaseViewOf(shown(overrides), release, 'fr', now).narrators as string[]

    expect(narratorsOf({})).toEqual([])
    expect(narratorsOf({ found })).toEqual(['Alberto Angrisano'])
    expect(narratorsOf({ found }, describedBy([]))).toEqual(['Alberto Angrisano'])
    expect(narratorsOf({}, describedBy(['Jeff Hays']))).toEqual(['Jeff Hays'])
    expect(narratorsOf({ found }, describedBy(['Jeff Hays']))).toEqual(['Alberto Angrisano'])
    expect(narratorsOf({ found }, describedBy(['Jeff Hays', 'Alberto Angrisano']))).toEqual([
      'Jeff Hays',
      'Alberto Angrisano',
    ])
  })

  test('leaves out the running time of another reading', () => {
    const found = { title: 'X', narrators: ['Alberto Angrisano'] } as never
    const lasting = (narrators: string[]) =>
      releaseViewOf(
        shown({ found }),
        {
          descriptions: {
            fr: {
              ...kept(),
              description: { ...description, narrators, durationMinutes: 600 } as never,
            },
          },
        },
        'fr',
        now,
      ).durationMinutes as number | undefined

    expect(lasting(['Alberto Angrisano'])).toBe(600)
    expect(lasting(['Jeff Hays'])).toBeUndefined()
  })

  test('keeps a complete description for good, however old', () => {
    const old = kept(new Date(now.getTime() - 400 * DAY))
    const view = releaseViewOf(shown(), { descriptions: { fr: old } }, 'fr', now)
    expect(view.described).toBe(true)
  })

  // On 2026-12-19 « La Pleureuse » was described again without the saga the
  // release itself was looked for in, and its page lost its row.
  test('draws the saga the release was looked for in when nothing else names one', () => {
    const series = {
      name: 'Erica Falck et Patrik Hedström' as SeriesName,
      volume: 12 as VolumeNumber,
    }
    const view = releaseViewOf(shown(), { descriptions: { fr: kept() }, series }, 'fr', now)
    expect(view.series?.name).toBe(series.name)
    expect(view.series?.volume).toBe(series.volume)
  })

  test('is not described without a description of the book shown', () => {
    expect(releaseViewOf(shown(), undefined, 'fr', now)).toMatchObject({
      described: false,
      narrators: [],
      subgenres: [],
    })
  })
})

describe('the ISBN a release is sold under', () => {
  const described = (isbn13: string, title: string, language?: string) => ({
    descriptions: {
      fr: {
        ...kept(now, describedFromOf({ title, language } as never)),
        description: { ...description, book: { ...description.book, isbn13 } } as never,
      },
    },
  })
  const printed = (language: string, overrides: Partial<ReleaseShown> = {}) =>
    shown({
      seed: { title: 'The Fountainhead', authors: ['Ayn Rand'], format: 'book', language } as never,
      language: 'en',
      releaseFormat: 'book',
      state: 'available',
      watched: false,
      ...overrides,
    })
  const sold = (view: ReleaseShown, isbn13 = '9780452273337') =>
    releaseViewOf(view, described(isbn13, view.seed.title, view.seed.language), 'fr', now)
      .storeIsbn13

  test('is its description’s when its list knew none', () => {
    const found = { title: 'The Fountainhead' } as never
    expect(sold(printed('en', { found }))).toBe('9780452273337' as Isbn13)
    // A chart's book, and a winner or a suggestion nobody looked up.
    expect(sold(printed('en'))).toBe('9780452273337' as Isbn13)
    expect(sold(printed('en', { state: 'unannounced' }))).toBe('9780452273337' as Isbn13)
  })

  test('is its description’s for a winner out in the language it was written in', () => {
    const winner = winnerShownOf({
      watchKey: 'fountainhead',
      work: { title: 'The Fountainhead', authors: ['Ayn Rand'], language: 'en' },
      format: 'book',
      language: 'en',
      state: 'available',
    } as never)
    expect(winner.seed.language).toBeUndefined()
    expect(sold(winner)).toBe('9780452273337' as Isbn13)
  })

  test('is the catalogue’s for a translation, else its description’s in that language', () => {
    const view = printed('fr', { language: 'fr' })
    const soldAs = (edition: object, isbn13: string) =>
      releaseViewOf(
        view,
        {
          ...described(isbn13, view.seed.title, 'fr'),
          translation: { lookedUpAt: now, edition } as never,
        },
        'fr',
        now,
      ).storeIsbn13
    const title = 'La Source vive'
    expect(soldAs({ title, isbn13: '9782259000000' }, '9782221252055')).toBe(
      '9782259000000' as Isbn13,
    )
    expect(soldAs({ title }, '9782221252055')).toBe('9782221252055' as Isbn13)
    expect(soldAs({ title }, '9780452273337')).toBeUndefined()
  })

  test('is stated only when its group does not name another language', () => {
    const volume = printed('fr', {
      language: 'fr',
      state: 'announced',
      watched: true,
      found: { title: 'The Fountainhead' } as never,
    })
    const stated = (isbn13: string) =>
      releaseViewOf(volume, described(isbn13, volume.seed.title, 'fr'), 'fr', now).isbn13
    expect(stated('9780452273337')).toBeUndefined()
    expect(stated('9782221252055')).toBe('9782221252055' as Isbn13)
    // Published alone on Amazon, and a group the app knows no language of.
    expect(stated('9798452273330')).toBe('9798452273330' as Isbn13)
    expect(stated('9789151252055')).toBe('9789151252055' as Isbn13)
  })

  test('is the one it was found by before its description’s', () => {
    const found = { title: 'The Fountainhead', isbn13: '9780451191151' } as never
    expect(sold(printed('en', { found }))).toBe('9780451191151' as Isbn13)
    expect(sold(printed('en', { found, state: 'announced' }))).toBe('9780451191151' as Isbn13)
  })

  test('is never the original’s for a translation', () => {
    expect(sold(printed('en', { language: 'fr' }))).toBeUndefined()
    // Found under a title it shares with the original, described by the latter's ISBN.
    const seed = { title: 'Dune', authors: ['Frank Herbert'], format: 'book' } as never
    const found = { title: 'Dune' } as never
    expect(sold(printed('en', { seed, found, language: 'fr' }))).toBeUndefined()
    expect(sold(printed('en', { seed, found, language: 'fr' }), '9782221252055')).toBe(
      '9782221252055' as Isbn13,
    )
  })

  test('is unknown while the edition is announced or awaited, and for a recording', () => {
    expect(sold(printed('en', { state: 'announced' }))).toBeUndefined()
    expect(sold(printed('en', { state: 'unannounced', watched: true }))).toBeUndefined()
    expect(sold(printed('en', { state: 'unannounced', drawnLanguage: 'en' }))).toBeUndefined()
    expect(sold(printed('en', { releaseFormat: 'audiobook' }))).toBeUndefined()
  })
})

describe('isDescriptionFresh', () => {
  const day = 86_400_000
  const describedAt = new Date('2026-03-10T12:00:00Z')
  const { synopsis: _, ...thin } = description.book
  const kept = { describedAt, description: { ...description, book: thin } }
  const later = new Date(describedAt.getTime() + (DESCRIPTION_KEPT_DAYS + 1) * day)

  test('keeps a description made after the book came out for good', () => {
    expect(isDescriptionFresh(kept, later, '2026-03-09' as never)).toBe(true)
    expect(isDescriptionFresh(kept, later, '2025' as never)).toBe(true)
  })

  test('asks again for one made before the book was out, once it is old', () => {
    expect(isDescriptionFresh(kept, later, '2026-03-20' as never)).toBe(false)
    expect(
      isDescriptionFresh(kept, new Date(describedAt.getTime() + day), '2026-03-20' as never),
    ).toBe(true)
  })

  test('counts a month or a year from its last day, and a book out that very day as not yet out', () => {
    expect(isDescriptionFresh(kept, later, '2026-03' as never)).toBe(false)
    expect(isDescriptionFresh(kept, later, '2026' as never)).toBe(false)
    expect(isDescriptionFresh(kept, later, '2026-03-10' as never)).toBe(false)
  })

  test('keeps a description with a summary for good', () => {
    expect(isDescriptionFresh({ describedAt, description }, later)).toBe(true)
    expect(isDescriptionFresh({ describedAt, description }, later, '2026-03-20' as never)).toBe(
      true,
    )
  })

  test('keeps the sixty days for a book with no date', () => {
    expect(isDescriptionFresh(kept, later)).toBe(false)
    expect(isDescriptionFresh(kept, new Date(describedAt.getTime() + day))).toBe(true)
  })
})

describe('a cover picked for a release', () => {
  const picked = 'https://covers.example/picked.jpg' as CoverUrl

  test('is what the view draws first, whatever the edition found', () => {
    const view = releaseViewOf(
      shown({ found: { coverUrl: 'https://covers.example/found.jpg' } as never }),
      { chosenCover: { url: picked, chosenAt: now } },
      'fr',
      now,
    )
    expect(view.chosenCoverUrl).toBe(picked)
    expect(view.coverUrl).toBe('https://covers.example/found.jpg' as CoverUrl)
  })

  test('is absent from a view of a release nobody picked a cover for', () => {
    expect(releaseViewOf(shown(), undefined, 'fr', now).chosenCoverUrl).toBeUndefined()
  })

  test('is among the covers the release knows, each image once', () => {
    expect(
      knownCoversOf({
        chosenCover: { url: picked, chosenAt: now },
        found: { coverUrl: picked } as never,
        descriptions: { fr: kept() },
      }),
    ).toEqual([picked, 'https://covers.example/described.jpg' as CoverUrl])
  })
})

describe('the cover a list draws for a work it found', () => {
  const own = 'https://covers.example/own.jpg' as CoverUrl
  const picked = 'https://covers.example/picked.jpg' as CoverUrl
  const found = 'https://covers.example/found.jpg' as CoverUrl

  test('is the one its page described when the list found none', () => {
    expect(listedCoverOf({ descriptions: { fr: kept() } }, undefined)).toBe(
      'https://covers.example/described.jpg' as CoverUrl,
    )
  })

  test('is the description’s before the edition found, as the page draws it', () => {
    expect(
      listedCoverOf(
        { found: { coverUrl: found } as never, descriptions: { fr: kept() } },
        undefined,
      ),
    ).toBe('https://covers.example/described.jpg' as CoverUrl)
  })

  test('keeps its own over what the page found', () => {
    expect(listedCoverOf({ found: { coverUrl: found } as never }, own)).toBe(own)
  })

  test('is the one a reader picked, over its own', () => {
    expect(listedCoverOf({ chosenCover: { url: picked, chosenAt: now } }, own)).toBe(picked)
  })

  test('is the bibliography’s when it lists the work, its own only for want of any other', () => {
    const listed = { coverUrl: 'https://covers.example/listed.jpg' as CoverUrl }
    expect(listedCoverOf({ descriptions: { fr: kept() } }, own, { listed })).toBe(listed.coverUrl)
    expect(listedCoverOf(undefined, own, { listed: {} })).toBe(own)
  })

  test('is its own when nobody described the work', () => {
    expect(listedCoverOf(undefined, own)).toBe(own)
    expect(listedCoverOf(undefined, undefined)).toBeUndefined()
  })
})

describe('releaseCoverChoicesOf', () => {
  const drawn = 'https://covers.openlibrary.org/b/isbn/1-L.jpg' as CoverUrl
  const amazon = 'https://m.media-amazon.com/images/I/a.jpg' as CoverUrl
  const other = 'https://covers.example/other.jpg' as CoverUrl

  test('offers the cover drawn first, marked current, then each other image once', () => {
    const choices = releaseCoverChoicesOf(drawn, [drawn, other], {
      amazon,
      openLibrary: drawn,
      otherEditions: [other],
    })
    expect(choices).toEqual([
      { source: 'open-library', url: drawn, current: true },
      { source: 'web', url: other, current: false },
      { source: 'amazon', url: amazon, current: false },
    ])
  })

  test('marks none current when the page draws no cover', () => {
    const choices = releaseCoverChoicesOf(undefined, [], { amazon, otherEditions: [] })
    expect(choices).toEqual([{ source: 'amazon', url: amazon, current: false }])
  })
})

describe('the language a book was written in, as its translation corrects it', () => {
  const identity = { originalLanguage: 'fr', language: 'fr' } as const

  test("is the translation's source for a book labelled in the language awaited", () => {
    expect(correctedOriginalLanguage(identity, { originalLanguage: 'en' })).toBe('en')
  })

  test('is nothing to correct otherwise', () => {
    expect(correctedOriginalLanguage(identity, undefined)).toBeUndefined()
    expect(correctedOriginalLanguage(identity, {})).toBeUndefined()
    expect(
      correctedOriginalLanguage(
        { originalLanguage: 'it', language: 'fr' },
        { originalLanguage: 'en' },
      ),
    ).toBeUndefined()
  })
})

describe('the release of a book an author’s page offers', () => {
  test('is the edition the rail shows, found by its ISBN, its cover drawn last', () => {
    const { identity, shown } = authorWorkReleaseOf(
      AuthorName('Stuart Turton'),
      {
        title: BookTitle('Le Diable et l’Eau sombre'),
        language: 'fr',
        isbn13: '9782355847844' as Isbn13,
        coverUrl: CoverUrlOf('https://covers.example/diable.jpg'),
      },
      'fr',
    )

    expect(identity).toEqual({
      key: releaseKeyOf('Le Diable et l’Eau sombre', 'Stuart Turton', 'book', 'fr'),
      title: BookTitle('Le Diable et l’Eau sombre'),
      author: AuthorName('Stuart Turton'),
      originalLanguage: 'fr',
      format: 'book',
      language: 'fr',
    })
    expect(shown.found).toEqual({
      title: BookTitle('Le Diable et l’Eau sombre'),
      isbn13: '9782355847844' as Isbn13,
    })
    expect(shown.fallbackCoverUrl).toBe(CoverUrlOf('https://covers.example/diable.jpg'))
    expect(shown.seed.isbn13).toBe('9782355847844' as Isbn13)
  })

  test('is the original for a book never translated into the reader’s language', () => {
    const { identity } = authorWorkReleaseOf(
      AuthorName('Stuart Turton'),
      { title: BookTitle('The Last Murder at the End of the World'), language: 'en' },
      'fr',
    )

    expect(identity.key).toBe(
      releaseKeyOf('The Last Murder at the End of the World', 'Stuart Turton', 'book', 'en'),
    )
  })
})

describe('the release of a saga an author’s page offers by its first volume', () => {
  test('names the saga, so its page shows the saga’s row', () => {
    const saga = {
      seriesId: 'sommet-des-dieux--baku-yumemakura~fr' as SeriesId,
      name: 'Le Sommet des dieux' as SeriesName,
      volume: 1 as VolumeNumber,
    }
    const { identity, shown } = authorWorkReleaseOf(
      AuthorName('Baku Yumemakura'),
      { title: BookTitle('Le Sommet des dieux, tome 1'), language: 'fr' },
      'fr',
      saga,
    )

    expect(identity.series).toEqual({ name: saga.name, volume: saga.volume })
    expect(shown.series).toEqual(saga)
  })
})

describe('the release of a recording a narrator’s page offers', () => {
  test('is a recording, keyed apart from the book', () => {
    const work = { title: BookTitle('L’Étranger'), language: 'fr' as const }
    const heard = authorWorkReleaseOf(
      AuthorName('Albert Camus'),
      work,
      'fr',
      undefined,
      'audiobook',
    )
    const read = authorWorkReleaseOf(AuthorName('Albert Camus'), work, 'fr')

    expect(heard.identity.format).toBe('audiobook')
    expect(heard.shown.releaseFormat).toBe('audiobook')
    expect(heard.shown.key).not.toBe(read.shown.key)
  })
})

describe('a work an author’s watch announced', () => {
  const watch = (format: 'book' | 'audiobook', title: string) => ({
    key: `stephen-king--${format}--fr`,
    authorKey: 'stephen-king',
    name: AuthorName('Stephen King'),
    format,
    language: 'fr' as const,
    checkedAt: now,
    works: [
      {
        title: BookTitle(title),
        date: '2026-12-10' as ReleaseDate,
        coverUrl: CoverUrlOf('https://covers.example/gwendy.jpg'),
      },
    ],
  })

  test('is found in the first watch listing its title, with that watch’s format', () => {
    const found = watchedWorkOf(
      [watch('audiobook', 'La Dernière Mission de Gwendy'), watch('book', 'Autre')] as never,
      BookTitle('La Dernière Mission de Gwendy'),
    )

    expect(found?.format).toBe('audiobook')
    expect(found?.author).toBe(AuthorName('Stephen King'))
    expect(watchedWorkOf([watch('book', 'Autre')] as never, BookTitle('Gwendy'))).toBeUndefined()
  })

  test('is the edition its watch looked up, announced until the last day of its date has passed', () => {
    const found = watchedWorkOf(
      [watch('audiobook', 'La Dernière Mission de Gwendy')] as never,
      BookTitle('La Dernière Mission de Gwendy'),
    )
    if (!found) throw new Error('found')

    const before = watchedWorkReleaseOf(found, '2026-12-10')
    const after = watchedWorkReleaseOf(found, '2026-12-11')

    expect(before.shown.state).toBe('announced')
    expect(after.shown.state).toBe('available')
    expect(after.shown.releaseFormat).toBe('audiobook')
    expect(after.shown.seed.format).toBe('audiobook')
    expect(after.identity.key).toBe(
      releaseKeyOf('La Dernière Mission de Gwendy', 'Stephen King', 'audiobook', 'fr'),
    )
    expect(after.shown.seed.releasedOn).toBe('2026-12-10' as ReleaseDate)
    expect(after.shown.fallbackCoverUrl).toBe(CoverUrlOf('https://covers.example/gwendy.jpg'))
  })

  test('is shown with its house and where it is ordered', () => {
    const seller = { name: 'Audiolib', pages: { fr: 'https://www.audiolib.fr/gwendy' } }
    const announced = watch('audiobook', 'Gwendy')
    const found = watchedWorkOf(
      [
        { ...announced, works: [{ ...announced.works[0], publisher: 'Audiolib', seller }] },
      ] as never,
      BookTitle('Gwendy'),
    )
    if (!found) throw new Error('found')

    const view = releaseViewOf(
      watchedWorkReleaseOf(found, '2026-12-01').shown,
      undefined,
      'fr',
      now,
    )

    expect(view.publisher as string).toBe('Audiolib')
    expect(releaseAnnouncerOf(view)).toBe('Audiolib')
    expect(releaseSellerOf(view, 'fr') as object).toEqual({
      name: 'Audiolib',
      url: 'https://www.audiolib.fr/gwendy',
    })
    expect(releaseSellerOf(view, 'en')).toBeUndefined()
  })

  test('is never announced, recorded, by the house its description names for the book', () => {
    const recording = { state: 'announced', releaseFormat: 'audiobook', publisher: 'Albin Michel' }

    expect(releaseAnnouncerOf(recording as never)).toBeUndefined()
    expect(releaseAnnouncerOf({ ...recording, releaseFormat: 'book' } as never)).toBe(
      'Albin Michel',
    )
  })
})
