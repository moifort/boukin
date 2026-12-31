import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { AuthorKey } from '~/domain/author/types'
import type { SagaKey } from '~/domain/series/types'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { AuthorCommand } = await import('~/domain/author/command')
const { AuthorQuery } = await import('~/domain/author/query')
const { SeriesOpinionCommand } = await import('~/domain/series-opinion/command')
const { SeriesOpinionQuery } = await import('~/domain/series-opinion/query')
const { WishCommand } = await import('~/domain/wish/command')
const { WishQuery } = await import('~/domain/wish/query')
const { UserCommand } = await import('~/domain/user/command')
const { UserQuery } = await import('~/domain/user/query')
const { AuthorName, BookTitle, PersonName, StarRating } = await import('~/domain/shared/primitives')
const { atomically } = await import('~/utils/firestore')
const { storeCachedUserCollection } = await import('~/system/user-collection-cache')

const reader = 'reader-1' as UserId
const NOW = new Date('2026-12-28T10:00:00Z')

let fake: FakeFirestore

beforeEach(async () => {
  fake = resetFakeFirestore()
  await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
})

describe('cross-request user collection cache', () => {
  test('serves 50 series opinions, 25 author favorites and 40 wishes at 0 query reads once warm', async () => {
    for (let i = 0; i < 50; i += 1) {
      await SeriesOpinionCommand.rate(reader, `saga-${i}` as SagaKey, StarRating(5))
    }
    for (let i = 0; i < 25; i += 1) {
      await AuthorCommand.setFavorite(reader, `author-${i}` as AuthorKey, true)
    }
    for (let i = 0; i < 40; i += 1) {
      await WishCommand.save({
        id: `${reader}--wish-${i}` as never,
        userId: reader,
        title: BookTitle(`Wish ${i}`),
        authors: [AuthorName(`Author ${i}`)],
        format: 'book',
        language: 'fr',
        origin: { kind: 'discovery' },
        wishedAt: NOW,
      })
    }

    // First request warms all three collections alongside `users/{reader}`.
    startFakeRequest()
    await UserQuery.languageOf(reader)
    expect(await SeriesOpinionQuery.all(reader)).toHaveLength(50)
    expect((await AuthorQuery.favoriteKeys(reader)).size).toBe(25)
    expect(await WishQuery.byUser(reader)).toHaveLength(40)

    // Second request: 1 profile read validates all three caches → 0 queryReads, 0 queriedDocs.
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads, queriedDocs: fake.queriedDocs }
    await UserQuery.languageOf(reader)
    const opinions = await SeriesOpinionQuery.all(reader)
    const favorites = await AuthorQuery.favoriteKeys(reader)
    const wishes = await WishQuery.byUser(reader)

    expect(opinions).toHaveLength(50)
    expect(favorites.size).toBe(25)
    expect(wishes).toHaveLength(40)
    expect(fake.docReads - before.docs).toBe(1)
    expect(fake.queryReads - before.queries).toBe(0)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
  })

  test('invalidates immediately when another instance writes to a cached collection', async () => {
    await AuthorCommand.setFavorite(reader, 'author-1' as AuthorKey, true)
    startFakeRequest()
    await UserQuery.languageOf(reader)
    const initial = await AuthorQuery.favoriteKeys(reader)
    expect(initial.size).toBe(1)

    // Simulate another instance hearting a second author while this instance
    // still holds the pre-write cached entry at the stale version.
    const staleVersion = (await fakeDb().collection('users').doc(reader).get()).data()
      ?.userCollectionVersions?.['author-favorites'] as string | undefined
    await AuthorCommand.setFavorite(reader, 'author-2' as AuthorKey, true)
    storeCachedUserCollection('author-favorites', reader, staleVersion, [
      { userId: reader, authorKey: 'author-1', heartedAt: NOW },
    ])

    startFakeRequest()
    await UserQuery.languageOf(reader)
    const refreshed = await AuthorQuery.favoriteKeys(reader)
    expect(refreshed.size).toBe(2)
    expect(refreshed.has('author-2' as AuthorKey)).toBe(true)
  })

  test('revising a wish stamps a fresh version and invalidates the warm cache', async () => {
    const wish = {
      id: `${reader}--wish-revise` as never,
      userId: reader,
      title: BookTitle('Dune'),
      authors: [AuthorName('Frank Herbert')],
      format: 'book' as const,
      language: 'fr' as const,
      origin: { kind: 'discovery' as const },
      wishedAt: NOW,
    }
    await WishCommand.save(wish)

    startFakeRequest()
    await UserQuery.languageOf(reader)
    expect(await WishQuery.byUser(reader)).toHaveLength(1)

    // Revise in a new request and confirm another read sees the updated wish.
    startFakeRequest()
    await WishCommand.revise(wish, (current) => ({
      ...current,
      title: BookTitle('Dune (Édition collector)'),
    }))

    startFakeRequest()
    await UserQuery.languageOf(reader)
    const after = await WishQuery.byUser(reader)
    expect(after[0]?.title).toBe(BookTitle('Dune (Édition collector)'))
  })

  test('a batch filled over a warm collection is read as committed by the next request', async () => {
    const saga = 'saga-1' as SagaKey
    await SeriesOpinionCommand.rate(reader, saga, StarRating(2))
    startFakeRequest()
    await UserQuery.languageOf(reader)
    await SeriesOpinionQuery.all(reader)

    startFakeRequest()
    await UserQuery.languageOf(reader)
    await atomically(async (batch) => {
      await SeriesOpinionCommand.rate(reader, saga, StarRating(5), batch)
      // Read before the commit, which warms the collection again with the old rating.
      expect((await SeriesOpinionQuery.all(reader))[0]?.rating).toBe(StarRating(2))
    })
    startFakeRequest()
    await UserQuery.languageOf(reader)
    expect((await SeriesOpinionQuery.of(reader, saga))?.rating).toBe(StarRating(5))
    expect((await SeriesOpinionQuery.all(reader))[0]?.rating).toBe(StarRating(5))
  })

  test('after a batch, the lookups of a list never read the whole collection each', async () => {
    const sagas = ['saga-1', 'saga-2', 'saga-3'] as SagaKey[]
    for (const saga of sagas) await SeriesOpinionCommand.rate(reader, saga, StarRating(2))
    startFakeRequest()
    await UserQuery.languageOf(reader)
    await SeriesOpinionQuery.all(reader)

    startFakeRequest()
    await UserQuery.languageOf(reader)
    await atomically((batch) =>
      SeriesOpinionCommand.rate(reader, 'saga-1' as SagaKey, StarRating(5), batch),
    )
    // Another request keeps the collection again meanwhile, and this one holds the reader's document.
    storeCachedUserCollection('series-opinions', reader, 'elsewhere', [])
    await UserQuery.languageOf(reader)
    const before = fake.queryReads
    const found = await Promise.all(sagas.map((saga) => SeriesOpinionQuery.of(reader, saga)))
    expect(found.map((opinion) => opinion?.rating)).toEqual([5, 2, 2].map(StarRating))
    expect(fake.queryReads).toBe(before)
  })

  test('UserQuery.namesOf shares users/{friendId} with friend series-opinions cache', async () => {
    const friend = 'friend-1' as UserId
    await UserCommand.completeOnboarding(friend, PersonName('Camille'), 'fr')
    for (let i = 0; i < 30; i += 1) {
      await SeriesOpinionCommand.rate(friend, `friend-saga-${i}` as SagaKey, StarRating(5))
    }

    // First request warms the friend's series-opinions cache.
    startFakeRequest()
    await Promise.all([UserQuery.namesOf([friend]), SeriesOpinionQuery.all(friend)])

    // Second request: UserQuery.namesOf reads users/{friend} once; SeriesOpinionQuery.all
    // joins that exact read and hits the warm cache at 0 query reads.
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads, queriedDocs: fake.queriedDocs }
    const [names, opinions] = await Promise.all([
      UserQuery.namesOf([friend]),
      SeriesOpinionQuery.all(friend),
    ])
    expect(names.get(friend)).toBe(PersonName('Camille'))
    expect(opinions).toHaveLength(30)
    expect(fake.docReads - before.docs).toBe(1)
    expect(fake.queryReads - before.queries).toBe(0)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
  })
})
