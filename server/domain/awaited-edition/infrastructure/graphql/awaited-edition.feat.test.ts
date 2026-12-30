import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
/** Stands in for Open Library: a cover for every book but the ones it misses. */
const catalogueAsked: string[] = []
mock.module('~/domain/suggestion/infrastructure/catalogue', () => ({
  coverOf: async (title: string) => {
    catalogueAsked.push(title)
    return title === 'Unknown'
      ? undefined
      : `https://covers.openlibrary.test/${encodeURIComponent(title)}.jpg`
  },
}))
// The publishers' covers stay off the web: what they found would change the
// covers these tests draw with whatever the stores list that day.
mock.module('~/domain/book/infrastructure/amazon-cover', () => ({
  amazonCoverOf: async () => undefined,
  kindleCoverOf: async () => undefined,
}))
mock.module('~/domain/book/infrastructure/epagine-cover', () => ({
  epagineCoverOf: async () => undefined,
}))
// The translation of what is awaited is asked of the BnF before the web: never the
// real catalogue, whose answer and delay are the network's.
mock.module('~/domain/scan/infrastructure/bnf', () => ({
  bnfEditionsOf: async () => [],
  bnfTranslationsOf: async () => [],
}))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))
// Both look the web up for what they await: without Premium nothing is searched. Every
// other setting stays unconfigured, as outside Nitro: the cover and catalogue services
// that read one fail, and the free catalogue cover stands in.
mock.module('~/system/config', () => ({
  config: () =>
    new Proxy({ premiumUserIds: ['alice', 'bob'] } as Record<string, unknown>, {
      get: (settings, key) => {
        if (key in settings) return settings[key as string]
        throw new ReferenceError(`${String(key)} is not configured`)
      },
    }),
}))
mock.module('~/system/identity', () => ({
  deleteAuthUser: async () => undefined,
}))
const { schema } = await import('~/domain/shared/graphql/schema')
const { BookUseCase } = await import('~/domain/book/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { describedFromOf, releaseKeyOf } = await import('~/domain/release/business-rules')

const alice = 'alice' as UserId
const bob = 'bob' as UserId
const french = { node: { req: { headers: { 'accept-language': 'fr-FR' } } } }
const as = (userId: UserId) => (source: string, variableValues?: Record<string, unknown>) =>
  graphql({ schema, source, contextValue: { event: french, userId }, variableValues })

let fake: FakeFirestore

const shelve = async (
  userId: UserId,
  title: string,
  language: 'en' | 'fr',
  format: 'book' | 'audiobook' = 'book',
) =>
  (
    await BookUseCase.add(userId, {
      title: BookTitle(title),
      authors: [AuthorName('Brandon Sanderson')],
      status: 'to-read',
      language,
      format,
    })
  ).id

/** What the web found of Wind and Truth, as the hourly pass would have kept
 *  it: every edition awaited below is watched already, so no model is asked. */
const watched = (format: 'book' | 'audiobook', announced?: Record<string, unknown>) => {
  const key = `wind-and-truth--brandon-sanderson--${format}--fr`
  fake.seed('releases', key, {
    key,
    title: 'Wind and Truth',
    author: 'Brandon Sanderson',
    originalLanguage: 'en',
    format,
    language: 'fr',
    checkedAt: new Date(),
    found: announced ?? {
      title: 'Vent et vérité',
      date: '2026-09-20',
      ...(format === 'audiobook' ? { asin: 'B0DM67WR2V' } : {}),
    },
  })
}

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('analytics', bob, { userId: bob, audiobookCount: 2 })
  watched('book')
  watched('audiobook')
})

const AWAITED = `id format state title originalTitle authors date storeUrl coverUrl`

describe('awaiting a book of one’s own', () => {
  test('offers its edition in the app’s language, and awaits it', async () => {
    const bookId = await shelve(bob, 'Wind and Truth', 'en')

    const offer = await as(bob)(
      'query ($bookId: BookId!) { bookEditionOffer(bookId: $bookId) { formats awaited { id } } }',
      { bookId },
    )
    expect(offer.data?.bookEditionOffer).toEqual({ formats: ['BOOK', 'AUDIOBOOK'], awaited: [] })

    const awaited = await as(bob)(
      `mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: AUDIOBOOK) { ${AWAITED} } }`,
      { bookId },
    )
    expect(awaited.errors).toBeUndefined()
    expect(awaited.data?.awaitBookEdition).toMatchObject({
      format: 'AUDIOBOOK',
      state: 'AVAILABLE',
      title: 'Vent et vérité',
      originalTitle: 'Wind and Truth',
      authors: ['Brandon Sanderson'],
      date: '2026-09-20',
      storeUrl: 'https://www.audible.fr/pd/B0DM67WR2V',
    })

    const listed = await as(bob)('{ awaitedEditions(format: AUDIOBOOK) { title state } }')
    expect(listed.data?.awaitedEditions).toEqual([{ title: 'Vent et vérité', state: 'AVAILABLE' }])
  })

  test('refuses a format the page does not offer', async () => {
    const bookId = await shelve(bob, 'Oathbringer', 'fr')

    const result = await as(bob)(
      'mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: BOOK) { id } }',
      { bookId },
    )

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  test('records who recommended an edition, and only on the reader’s own', async () => {
    const bookId = await shelve(bob, 'Wind and Truth', 'en')
    const awaited = await as(bob)(
      'mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: BOOK) { id } }',
      { bookId },
    )
    const { id } = (awaited.data as { awaitBookEdition: { id: string } }).awaitBookEdition
    const recommend = `mutation ($id: AwaitedEditionId!, $recommendation: RecommendationInput) {
      setAwaitedEditionRecommendation(id: $id, recommendation: $recommendation) {
        recommendedBy recommendation { recommenderName comment }
      }
    }`
    const recommendation = { recommenderName: 'Marie', comment: 'Lis-le.' }

    const refused = await as(alice)(recommend, { id, recommendation })
    expect(refused.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
    expect((await as(bob)(recommend, { id, recommendation })).data).toEqual({
      setAwaitedEditionRecommendation: { recommendedBy: null, recommendation },
    })
    expect((await as(bob)(recommend, { id, recommendation: null })).data).toEqual({
      setAwaitedEditionRecommendation: { recommendedBy: null, recommendation: null },
    })
  })

  test('stops awaiting an edition', async () => {
    const bookId = await shelve(bob, 'Wind and Truth', 'en')
    const awaited = await as(bob)(
      'mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: BOOK) { id } }',
      { bookId },
    )
    const { id } = (awaited.data as { awaitBookEdition: { id: string } }).awaitBookEdition

    const stopped = await as(bob)(
      'mutation ($id: AwaitedEditionId!) { stopAwaitingEdition(id: $id) }',
      { id },
    )

    expect(stopped.data?.stopAwaitingEdition).toBe(true)
    const listed = await as(bob)('{ awaitedEditions(format: BOOK) { id } }')
    expect(listed.data?.awaitedEditions).toEqual([])
  })
})

describe('who announced an edition, and where it is ordered', () => {
  const date = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10)
  const seller = {
    name: 'Lizzie',
    pages: { fr: 'https://www.lizzie.audio/fr/wind', en: 'https://www.lizzie.audio/en/wind' },
  }
  const RELEASE = 'announcer publisher storeUrl seller { name url }'
  const shown = async (format: 'book' | 'audiobook', found: Record<string, unknown>) => {
    watched(format, { title: 'Vent et vérité', date, ...found })
    await as(bob)(
      `mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: ${format.toUpperCase()}) { id } }`,
      { bookId: await shelve(bob, 'Wind and Truth', 'en') },
    )
    const { data, errors } = await as(bob)(
      `{ wishlist { awaited { release { ${RELEASE} } } } wishlistReleases { announcer authorKeys } }`,
    )
    expect(errors).toBeUndefined()
    const { wishlist, wishlistReleases } = data as {
      wishlist: { awaited: { release: Record<string, unknown> }[] }
      wishlistReleases: { announcer: string | null; authorKeys: string[] }[]
    }
    const release = wishlist.awaited[0]?.release
    // A list and the page it opens name the same one.
    expect(wishlistReleases[0]?.announcer).toBe(release?.announcer as string)
    expect(wishlistReleases[0]?.authorKeys).toEqual(['brandon-sanderson'])
    return release
  }

  test('are the platform and its page in the reader’s language, never in `storeUrl`', async () => {
    expect(await shown('audiobook', { publisher: 'Lizzie Éditeur', seller })).toEqual({
      announcer: 'Lizzie',
      publisher: 'Lizzie Éditeur',
      storeUrl: null,
      seller: { name: 'Lizzie', url: 'https://www.lizzie.audio/fr/wind' },
    })
  })

  test('are Audible and its link as soon as it sells the recording', async () => {
    expect(await shown('audiobook', { asin: 'B0DM67WR2V', publisher: 'Lizzie', seller })).toEqual({
      announcer: 'Audible',
      publisher: 'Lizzie',
      storeUrl: 'https://www.audible.fr/pd/B0DM67WR2V',
      seller: null,
    })
  })

  test('are the house of a printed book and its page on Amazon', async () => {
    expect(
      await shown('book', { isbn13: '9782253244554', publisher: 'Le Livre de Poche', seller }),
    ).toMatchObject({ announcer: 'Le Livre de Poche', seller: null })
  })

  test('are no seller to a reader whose store does not have it', async () => {
    const abroad = { ...seller, pages: { en: seller.pages.en } }

    expect(await shown('audiobook', { seller: abroad })).toMatchObject({
      announcer: 'Lizzie',
      seller: null,
    })
  })

  test('are nobody once it is out', async () => {
    expect(await shown('audiobook', { date: '2026-09-20', seller })).toMatchObject({
      announcer: null,
      seller: { name: 'Lizzie' },
    })
  })
})

describe('awaiting a book from a scan, without adding it', () => {
  const AWAIT_SCANNED = `mutation ($book: ScannedBookInput!) {
    awaitScannedEdition(book: $book, format: AUDIOBOOK) { id state title sourceBookId }
  }`
  const scanned = {
    title: 'Wind and Truth',
    authors: ['Brandon Sanderson'],
    format: 'BOOK',
    language: 'EN',
  }

  test('awaits it with no book on the shelf, and lists it', async () => {
    const result = await as(bob)(AWAIT_SCANNED, { book: scanned })

    expect(result.errors).toBeUndefined()
    const awaited = (result.data as { awaitScannedEdition: Record<string, unknown> })
      .awaitScannedEdition
    expect(awaited).toMatchObject({
      state: 'AVAILABLE',
      title: 'Vent et vérité',
      sourceBookId: null,
    })
    expect(fake.snapshot('books').size).toBe(0)
    const listed = await as(bob)('{ awaitedEditions(format: AUDIOBOOK) { title sourceBookId } }')
    expect(listed.data?.awaitedEditions).toEqual([{ title: 'Vent et vérité', sourceBookId: null }])
  })

  test('says the scan’s book is wanted already once its recording is awaited', async () => {
    const WANTED = `query { draftWantedFormats(title: "Wind and Truth", author: "Brandon Sanderson") }`
    expect((await as(bob)(WANTED)).data?.draftWantedFormats).toEqual([])

    await as(bob)(AWAIT_SCANNED, { book: scanned })
    await as(bob)(
      `mutation { wishBook(book: { title: "Wind and Truth", authors: ["Brandon Sanderson"], format: BOOK }, origin: DISCOVERY) { id } }`,
    )

    expect((await as(bob)(WANTED)).data?.draftWantedFormats).toEqual(['BOOK', 'AUDIOBOOK'])
    expect((await as(alice)(WANTED)).data?.draftWantedFormats).toEqual([])
  })

  test('says what the reader keeps of the scan’s book, for its review to open', async () => {
    await as(bob)(AWAIT_SCANNED, { book: scanned })
    await as(bob)(
      `mutation { wishBook(book: { title: "Wind and Truth", authors: ["Brandon Sanderson"], format: BOOK }, origin: DISCOVERY) { id } }`,
    )
    const HOLDINGS = `query { draftHoldings(title: "Wind and Truth", author: "Brandon Sanderson") {
      ownedCopy { title } wish { title format } awaited { title format state }
    } }`

    const kept = await as(bob)(HOLDINGS)

    expect(kept.errors).toBeUndefined()
    expect(kept.data?.draftHoldings).toEqual({
      ownedCopy: null,
      wish: { title: 'Wind and Truth', format: 'BOOK' },
      awaited: [{ title: 'Vent et vérité', format: 'AUDIOBOOK', state: 'AVAILABLE' }],
    })
    expect((await as(alice)(HOLDINGS)).data?.draftHoldings).toEqual({
      ownedCopy: null,
      wish: null,
      awaited: [],
    })
  })

  test('draws it in the wishlist with the catalogue’s cover when it brings none', async () => {
    // 2026-12-06: awaited from Découvrir, whose page drew Open Library's cover.
    await as(bob)(AWAIT_SCANNED, {
      book: { ...scanned, title: 'The Lies of Locke Lamora', authors: ['Scott Lynch'] },
    })

    const listed = await as(bob)('{ wishlist { awaited { coverUrl release { coverUrl } } } }')

    const cover = 'https://covers.openlibrary.test/The%20Lies%20of%20Locke%20Lamora.jpg'
    expect(listed.errors).toBeUndefined()
    expect(listed.data?.wishlist).toEqual({
      awaited: [{ coverUrl: cover, release: { coverUrl: cover } }],
    })
  })

  test('keeps where it was awaited from, as a wish does', async () => {
    // 2026-12-06: awaited from Découvrir, it was filed with the scans.
    await as(bob)(
      `mutation ($book: ScannedBookInput!) {
        awaitScannedEdition(book: $book, format: AUDIOBOOK, origin: DISCOVERY) { origin }
      }`,
      { book: scanned },
    )
    await as(bob)(AWAIT_SCANNED, { book: { ...scanned, title: 'Oathbringer' } })

    const listed = await as(bob)('{ wishlist { awaited { title origin } } }')

    expect(listed.errors).toBeUndefined()
    expect(listed.data).toBeDefined()
    const awaited = (
      (listed.data as Record<string, unknown>).wishlist as {
        awaited: { title: string; origin: string | null }[]
      }
    ).awaited
    const originOf = (title: string) => awaited.find((edition) => edition.title === title)?.origin
    expect(originOf('Vent et vérité')).toBe('DISCOVERY')
    expect(awaited.filter((edition) => edition.origin === null)).toHaveLength(1)
  })

  test('says the network a shared screenshot came from, until awaited from elsewhere', async () => {
    const awaitFrom = (from: string) =>
      as(bob)(
        `mutation ($book: ScannedBookInput!) {
          awaitScannedEdition(book: $book, format: AUDIOBOOK, ${from}) { origin sharedOn }
        }`,
        { book: scanned },
      )
    const listed = async () => (await as(bob)('{ wishlist { awaited { sharedOn } } }')).data

    expect((await awaitFrom('origin: SCAN, sharedOn: TIKTOK')).data).toEqual({
      awaitScannedEdition: { origin: 'SCAN', sharedOn: 'TIKTOK' },
    })
    expect(await listed()).toEqual({ wishlist: { awaited: [{ sharedOn: 'TIKTOK' }] } })

    expect((await awaitFrom('origin: DISCOVERY, sharedOn: TIKTOK')).data).toEqual({
      awaitScannedEdition: { origin: 'DISCOVERY', sharedOn: null },
    })
    expect(await listed()).toEqual({ wishlist: { awaited: [{ sharedOn: null }] } })
  })

  test('refuses a friend’s origin, awaited with its own mutation', async () => {
    const result = await as(bob)(
      `mutation ($book: ScannedBookInput!) {
        awaitScannedEdition(book: $book, format: AUDIOBOOK, origin: FRIEND) { id }
      }`,
      { book: scanned },
    )

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  test('shows it awaited on the book’s page once the book is added after all', async () => {
    await as(bob)(AWAIT_SCANNED, { book: scanned })
    const bookId = await shelve(bob, 'Wind and Truth', 'en')

    const offer = await as(bob)(
      'query ($bookId: BookId!) { bookEditionOffer(bookId: $bookId) { awaited { format } } }',
      { bookId },
    )

    expect(offer.data?.bookEditionOffer).toEqual({ awaited: [{ format: 'AUDIOBOOK' }] })
  })

  test('refuses a format the review does not offer', async () => {
    const result = await as(bob)(
      `mutation ($book: ScannedBookInput!) { awaitScannedEdition(book: $book, format: BOOK) { id } }`,
      { book: { ...scanned, language: 'FR' } },
    )

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })
})

describe('a book a scan proposes, not added yet', () => {
  const FORMATS =
    'query ($language: BookLanguage!, $format: BookFormat!) { draftEditionFormats(language: $language, format: $format) }'

  test('is offered translated and recorded, to a reader who never listened too', async () => {
    const result = await as(alice)(FORMATS, { language: 'EN', format: 'BOOK' })
    expect(result.data?.draftEditionFormats).toEqual(['BOOK', 'AUDIOBOOK'])
  })

  test('is offered only recorded in the app’s language', async () => {
    const result = await as(bob)(FORMATS, { language: 'FR', format: 'BOOK' })
    expect(result.data?.draftEditionFormats).toEqual(['AUDIOBOOK'])
  })

  test('is offered nothing as a recording in the app’s language', async () => {
    const result = await as(bob)(FORMATS, { language: 'FR', format: 'AUDIOBOOK' })
    expect(result.data?.draftEditionFormats).toEqual([])
  })
})

describe('awaiting a friend’s book', () => {
  const befriend = async () => {
    const invitation = await as(alice)('mutation { inviteFriend { code } }')
    const { code } = (invitation.data as { inviteFriend: { code: string } }).inviteFriend
    await as(bob)('mutation ($code: String!) { acceptFriendInvitation(code: $code) { userId } }', {
      code,
    })
  }

  test('offers a printed book in the app’s language recorded', async () => {
    await befriend()
    const bookId = await shelve(alice, 'La Voie des rois', 'fr')

    const offer = await as(bob)(
      `query ($userId: UserId!, $bookId: BookId!) {
        friendBookEditionOffer(userId: $userId, bookId: $bookId) { formats }
      }`,
      { userId: alice, bookId },
    )

    expect(offer.errors).toBeUndefined()
    expect(offer.data?.friendBookEditionOffer).toEqual({ formats: ['AUDIOBOOK'] })
  })

  test('awaits it, remembering whose shelf it was seen on', async () => {
    await befriend()
    const bookId = await shelve(alice, 'Wind and Truth', 'en')

    const awaited = await as(bob)(
      `mutation ($userId: UserId!, $bookId: BookId!) {
        awaitFriendBookEdition(userId: $userId, bookId: $bookId, format: BOOK) { ownerId sourceBookId }
      }`,
      { userId: alice, bookId },
    )

    expect(awaited.errors).toBeUndefined()
    expect(awaited.data?.awaitFriendBookEdition).toEqual({ ownerId: alice, sourceBookId: bookId })
  })

  test('is refused for a stranger’s book', async () => {
    const bookId = await shelve(alice, 'Wind and Truth', 'en')

    const awaited = await as(bob)(
      `mutation ($userId: UserId!, $bookId: BookId!) {
        awaitFriendBookEdition(userId: $userId, bookId: $bookId, format: BOOK) { id }
      }`,
      { userId: alice, bookId },
    )

    expect(awaited.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
  })
})

describe('an awaited edition’s release', () => {
  test('draws on the wish the cover its page’s description found, and lists it nowhere else until announced', async () => {
    // Watched and found nowhere yet, as "La ragazza nella nebbia" on
    // 2026-11-14: the only cover is the one its page's description found.
    const key = 'wind-and-truth--brandon-sanderson--audiobook--fr'
    fake.seed('releases', key, {
      key,
      title: 'Wind and Truth',
      author: 'Brandon Sanderson',
      originalLanguage: 'en',
      format: 'audiobook',
      language: 'fr',
      checkedAt: new Date(),
      descriptions: {
        fr: {
          description: {
            book: { title: 'Wind and Truth', coverUrl: 'https://covers.test/wind.jpg' },
            narrators: [],
          },
          describedAt: new Date(),
          describedFrom: describedFromOf({ title: 'Wind and Truth', language: 'en' } as never),
        },
      },
    })
    const bookId = await shelve(bob, 'Wind and Truth', 'en')
    await as(bob)(
      'mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: AUDIOBOOK) { id } }',
      { bookId },
    )

    const { data, errors } = await as(bob)(`{
      wishlist { awaited { release { coverUrl } } }
      upcomingReleases { source coverUrl }
    }`)

    expect(errors).toBeUndefined()
    expect(data).toEqual({
      wishlist: { awaited: [{ release: { coverUrl: 'https://covers.test/wind.jpg' } }] },
      upcomingReleases: [],
    })
  })

  test('is drawn the same in the wishlist and on its page, described once', async () => {
    const key = 'wind-and-truth--brandon-sanderson--audiobook--fr'
    fake.seed('releases', key, {
      ...fake.snapshot('releases').get(key),
      descriptions: {
        fr: {
          description: {
            book: { title: 'Vent et vérité', synopsis: 'La guerre arrive.' },
            narrators: ['Michael Kramer'],
          },
          describedAt: new Date(),
          describedFrom: describedFromOf({ title: 'Vent et vérité' } as never),
        },
      },
    })
    // Awaiting it keeps what its page described: the watch is written beside.
    const bookId = await shelve(bob, 'Wind and Truth', 'en')
    await as(bob)(
      'mutation ($bookId: BookId!) { awaitBookEdition(bookId: $bookId, format: AUDIOBOOK) { id } }',
      { bookId },
    )
    const RELEASE =
      'key title authors authorKeys date storeUrl synopsis narrators narratorKeys described state'

    const listed = await as(bob)(`{ wishlist { awaited { id release { ${RELEASE} } } } }`)
    const wishlist = listed.data?.wishlist as
      { awaited: { id: string; release: unknown }[] } | undefined
    const awaited = wishlist?.awaited[0]
    const opened = await as(bob)(
      `mutation ($id: AwaitedEditionId!) { describeReleaseOf(item: { awaitedEditionId: $id }) { ${RELEASE} } }`,
      { id: awaited?.id ?? '' },
    )

    expect(listed.errors).toBeUndefined()
    expect(awaited?.release).toEqual({
      key,
      title: 'Vent et vérité',
      authors: ['Brandon Sanderson'],
      authorKeys: ['brandon-sanderson'],
      date: '2026-09-20',
      storeUrl: 'https://www.audible.fr/pd/B0DM67WR2V',
      synopsis: 'La guerre arrive.',
      narrators: ['Michael Kramer'],
      narratorKeys: ['michael-kramer'],
      described: true,
      state: 'AVAILABLE',
    })
    expect(opened.errors).toBeUndefined()
    expect(opened.data?.describeReleaseOf).toEqual(awaited?.release)
  })

  test('sells an author’s book by the ISBN its description brought, its list knowing none', async () => {
    const title = 'The Fountainhead'
    fake.seed('authors', 'ayn-rand', {
      key: 'ayn-rand',
      name: 'Ayn Rand',
      cataloguedAt: new Date(),
      bibliographies: {
        fr: { series: [], books: [{ title, language: 'en' }], cataloguedAt: new Date() },
      },
    })
    const key = releaseKeyOf(title, 'Ayn Rand', 'book', 'en')
    fake.seed('releases', key, {
      key,
      descriptions: {
        fr: {
          description: {
            book: { title, synopsis: 'Un architecte.', isbn13: '9780452273337' },
            narrators: [],
          },
          describedAt: new Date(),
          describedFrom: describedFromOf({ title, language: 'en' } as never),
        },
      },
    })

    const opened = await as(bob)(
      `mutation { describeReleaseOf(item: { authorWork: { authorKey: "ayn-rand", title: "${title}" } }) { isbn13 storeUrl } }`,
    )

    expect(opened.errors).toBeUndefined()
    expect(opened.data?.describeReleaseOf).toEqual({
      isbn13: '9780452273337',
      storeUrl: 'https://www.amazon.com/dp/0452273331',
    })
  })

  test('refuses an item named twice, or not at all', async () => {
    const result = await as(bob)('mutation { describeReleaseOf(item: {}) { key } }')
    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })
})
