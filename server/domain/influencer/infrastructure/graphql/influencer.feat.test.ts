import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'
import { offlineCatalogues } from '~/test/offline-catalogues'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
offlineCatalogues()
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))

let calls = 0
mock.module('~/system/gemini', () => ({
  generate: async () => {
    calls += 1
    return {
      value: {
        accounts: [{ platform: 'instagram', handle: '@lea.lit' }],
        biography: 'Fantasy et SF. Une critique chaque dimanche.',
        avatarUrl: null,
      },
      usage: { promptTokens: 10, outputTokens: 5, thinkingTokens: 20, searches: 1 },
    }
  },
}))
mock.module('~/domain/influencer/infrastructure/avatar', () => ({
  copiedAvatar: async (_key: string, sources: string[]) =>
    sources[0]?.includes('not-an-image') ? undefined : 'influencers/lea',
}))

const { schema } = await import('~/domain/shared/graphql/schema')

const userId = 'reader-1' as UserId
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  calls = 0
})

const sightLea = () =>
  fake.seed('influencer-sightings', `${userId}~@lecturesdelea`, {
    userId,
    key: '@lecturesdelea',
    handle: '@lecturesdelea',
    platforms: ['tiktok'],
    lastSeenAt: new Date('2026-12-01'),
  })

const execute = (source: string) => graphql({ schema, source, contextValue: { event: {}, userId } })

const addRecommended = async (title: string, by: string) => {
  const added = await execute(
    `mutation { addBook(input: { title: "${title}", authors: ["A"] }) { id } }`,
  )
  const id = (added.data?.addBook as { id: string }).id
  await execute(
    `mutation { setBookRecommendation(id: "${id}", recommendation: { recommenderName: "${by}" }) { id } }`,
  )
  return id
}

const PAGE = `{ influencer(name: "@LecturesDeLéa") {
  handle platforms links { platform url } recommendedCount readCount toReadCount averageRating
  toRead { title } read { title }
} }`

describe('influencer', () => {
  test('gathers the books an account recommended and the networks it was met on', async () => {
    fake.seed('influencer-sightings', `${userId}~@lecturesdelea`, {
      userId,
      key: '@lecturesdelea',
      handle: '@lecturesdelea',
      platforms: ['tiktok', 'instagram'],
      lastSeenAt: new Date('2026-12-01'),
    })
    await addRecommended('Dune', '@lecturesdelea')
    const read = await addRecommended('Fondation', '@lecturesdelea')
    await execute(`mutation { rateBook(id: "${read}", rating: 4) { id } }`)
    await addRecommended('Hypérion', 'Marie')

    const result = await execute(PAGE)

    expect(result.errors).toBeUndefined()
    expect(result.data?.influencer).toEqual({
      handle: '@lecturesdelea',
      platforms: ['TIKTOK', 'INSTAGRAM'],
      links: [
        { platform: 'TIKTOK', url: 'https://www.tiktok.com/@lecturesdelea' },
        { platform: 'INSTAGRAM', url: 'https://www.instagram.com/lecturesdelea/' },
      ],
      recommendedCount: 2,
      readCount: 1,
      toReadCount: 1,
      averageRating: 4,
      toRead: [{ title: 'Dune' }],
      read: [{ title: 'Fondation' }],
    })
  })

  test('drops a book whose recommendation was cleared', async () => {
    const id = await addRecommended('Dune', '@lecturesdelea')
    await execute(`mutation { setBookRecommendation(id: "${id}", recommendation: null) { id } }`)

    const result = await execute(PAGE)

    expect(result.data?.influencer).toBeNull()
  })

  test('is null for an account the reader holds nothing of', async () => {
    const result = await execute(PAGE)

    expect(result.errors).toBeUndefined()
    expect(result.data?.influencer).toBeNull()
  })

  // The sighting, the heart, the reader's profile for their language, the books
  // by an equality on their recommender, and the wishes — the awaited editions
  // come from the warm cache, and never the library, for a reader whose wishlist
  // holds none of theirs.
  test('reads three documents and two queries', async () => {
    await addRecommended('Dune', '@lecturesdelea')

    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }
    await execute('{ influencer(name: "@lecturesdelea") { handle toRead { title } } }')

    expect(fake.queryReads - before.queries).toBe(2)
    expect(fake.docReads - before.docs).toBe(3)
  })

  test('answers at once, then looks the account up when asked to wait', async () => {
    sightLea()
    await addRecommended('Dune', '@lecturesdelea')
    const ask = (wait: boolean) =>
      execute(`{ influencer(name: "@lecturesdelea", waitForCatalogue: ${wait}) {
        awaitingCatalogue biography avatarUrl links { platform url }
      } }`)

    const quick = await ask(false)
    const full = await ask(true)

    expect(quick.data?.influencer).toEqual({
      awaitingCatalogue: true,
      biography: null,
      avatarUrl: null,
      links: [{ platform: 'TIKTOK', url: 'https://www.tiktok.com/@lecturesdelea' }],
    })
    expect(full.errors).toBeUndefined()
    expect(full.data?.influencer).toEqual({
      awaitingCatalogue: false,
      biography: 'Fantasy et SF. Une critique chaque dimanche.',
      avatarUrl: 'https://fake.store/cover',
      links: [
        { platform: 'TIKTOK', url: 'https://www.tiktok.com/@lecturesdelea' },
        { platform: 'INSTAGRAM', url: 'https://www.instagram.com/lea.lit/' },
      ],
    })
    expect(calls).toBe(1)
  })

  test('lists the accounts met that recommend a book, and counts them for the Library', async () => {
    sightLea()
    await addRecommended('Dune', '@lecturesdelea')

    const result = await execute(`{
      influencers(order: NAME) { handle platforms avatarUrl recommendedCount books { title } }
      libraryShelves { influencerCount }
    }`)

    expect(result.errors).toBeUndefined()
    expect(result.data).toEqual({
      influencers: [
        {
          handle: '@lecturesdelea',
          platforms: ['TIKTOK'],
          avatarUrl: null,
          recommendedCount: 1,
          books: [{ title: 'Dune' }],
        },
      ],
      libraryShelves: { influencerCount: 1 },
    })
    expect(calls).toBe(0)
  })

  test('shows the books of the wishlist it recommended, with none on the shelf', async () => {
    sightLea()
    const awaited = (id: string, title: string, source: object, origin = 'scan') =>
      fake.seed('awaited-editions', `${userId}--${id}`, {
        id: `${userId}--${id}`,
        userId,
        format: 'audiobook',
        language: 'fr',
        source: { ownerId: userId, title, authors: ['A'], language: 'fr', ...source },
        watchKey: `${id}--a--audiobook--fr`,
        awaitedAt: new Date('2026-12-23'),
        origin,
      })
    awaited('veuf', 'Veuf', { recommenderName: '@LecturesDeLéa' })
    awaited('malice', 'Malice', { recommenderName: '@someone' })
    awaited('spin', 'Spin', {})
    await execute(`mutation { wishBook(
      book: { title: "Dune", authors: ["B"], format: BOOK }, origin: SCAN, originLabel: "@lecturesdelea"
    ) { id } }`)
    await execute(`mutation { wishBook(
      book: { title: "Solaris", authors: ["C"], format: BOOK }, origin: AWARD, originLabel: "@lecturesdelea"
    ) { id } }`)
    const drawn = 'recommendedCount wishes { title } awaited { title }'

    const result = await execute(`{
      influencer(name: "@lecturesdelea", waitForCatalogue: false) { ${drawn} toRead { title } }
      influencers(order: RECENT) { handle ${drawn} books { title } }
    }`)

    expect(result.errors).toBeUndefined()
    const theirs = {
      recommendedCount: 2,
      wishes: [{ title: 'Dune' }],
      awaited: [{ title: 'Veuf' }],
    }
    expect(result.data).toEqual({
      influencer: { ...theirs, toRead: [] },
      influencers: [{ handle: '@lecturesdelea', ...theirs, books: [] }],
    })
  })

  test('opens the page of an account named on a wish alone, never sighted', async () => {
    await execute(`mutation { wishBook(
      book: { title: "Dune", authors: ["B"], format: BOOK }, origin: SCAN, originLabel: "@lecturesdelea"
    ) { id } }`)

    const result = await execute('{ influencer(name: "@lecturesdelea") { handle correctable } }')

    expect(result.data?.influencer).toEqual({ handle: '@lecturesdelea', correctable: false })
  })

  test('hearts an account and takes the heart back', async () => {
    sightLea()
    await addRecommended('Dune', '@lecturesdelea')
    const heart = (favorite: boolean) =>
      execute(`mutation { setInfluencerFavorite(name: "@LecturesDeLéa", favorite: ${favorite}) }`)
    const favorite = async () =>
      (
        await execute(
          '{ influencer(name: "@lecturesdelea") { favorite } influencers(order: RECENT) { favorite } }',
        )
      ).data

    expect((await heart(true)).data?.setInfluencerFavorite).toBe(true)
    expect(await favorite()).toEqual({
      influencer: { favorite: true },
      influencers: [{ favorite: true }],
    })
    await heart(false)
    expect(await favorite()).toEqual({
      influencer: { favorite: false },
      influencers: [{ favorite: false }],
    })
  })

  test('corrects the biography and the accounts for good, no lookup after', async () => {
    sightLea()
    await addRecommended('Dune', '@lecturesdelea')

    const result = await execute(`mutation { correctInfluencer(
      name: "@lecturesdelea",
      biography: "Polars et romans noirs.",
      accounts: [{ platform: TIKTOK, handle: "@lea.reads" }, { platform: YOUTUBE, handle: "@lealit" }]
    ) { correctable biography accounts { platform handle } links { platform url } platforms } }`)
    const reopened = await execute(
      '{ influencer(name: "@lecturesdelea", waitForCatalogue: true) { biography awaitingCatalogue } }',
    )

    expect(result.errors).toBeUndefined()
    expect(result.data?.correctInfluencer).toEqual({
      correctable: true,
      biography: 'Polars et romans noirs.',
      accounts: [
        { platform: 'TIKTOK', handle: '@lea.reads' },
        { platform: 'YOUTUBE', handle: '@lealit' },
      ],
      links: [
        { platform: 'TIKTOK', url: 'https://www.tiktok.com/@lea.reads' },
        { platform: 'YOUTUBE', url: 'https://www.youtube.com/@lealit' },
      ],
      platforms: ['TIKTOK', 'YOUTUBE'],
    })
    expect(reopened.data?.influencer).toEqual({
      biography: 'Polars et romans noirs.',
      awaitingCatalogue: false,
    })
    expect(calls).toBe(0)
  })

  test('takes a picture that serves an image, and refuses one that does not', async () => {
    sightLea()
    await addRecommended('Dune', '@lecturesdelea')
    const correct = (url: string) =>
      execute(`mutation { correctInfluencer(name: "@lecturesdelea", avatarUrl: "${url}") {
        avatarUrl
      } }`)

    const taken = await correct('https://unavatar.io/tiktok/lecturesdelea')
    const refused = await correct('https://example.com/not-an-image')

    expect(taken.data?.correctInfluencer).toEqual({ avatarUrl: 'https://fake.store/cover' })
    expect(refused.errors?.[0]?.extensions?.code).toBe('PORTRAIT_NOT_AN_IMAGE')
  })

  test('refuses to correct a name typed by hand', async () => {
    await addRecommended('Dune', 'Marie')

    const result = await execute(
      'mutation { correctInfluencer(name: "Marie", biography: "Une amie.") { handle } }',
    )
    const choices = await execute('{ influencerPortraitChoices(name: "Marie") { url } }')

    expect(result.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
    expect(choices.data?.influencerPortraitChoices).toBeNull()
  })

  test('offers the photo of each network that serves one', async () => {
    sightLea()
    await addRecommended('Dune', '@lecturesdelea')
    await execute(`mutation { correctInfluencer(
      name: "@lecturesdelea",
      accounts: [{ platform: TIKTOK, handle: "@lecturesdelea" }, { platform: INSTAGRAM, handle: "lea" }]
    ) { handle } }`)
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (input: string | URL | Request) =>
      String(input).includes('/tiktok/')
        ? new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/jpeg' } })
        : new Response('{}', { status: 403 })) as typeof fetch

    try {
      const result = await execute(
        '{ influencerPortraitChoices(name: "@lecturesdelea") { platform url isCurrent } }',
      )

      expect(result.errors).toBeUndefined()
      expect(result.data?.influencerPortraitChoices).toEqual([
        {
          platform: 'TIKTOK',
          url: 'https://unavatar.io/tiktok/lecturesdelea?fallback=false',
          isCurrent: false,
        },
      ])
    } finally {
      globalThis.fetch = realFetch
    }
  })
})
