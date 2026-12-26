import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  inConcurrentFakeRequests,
  resetFakeFirestore,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))

const { NewsUseCase } = await import('~/domain/news/use-case')

const reader = 'reader' as UserId
const marc = 'marc' as UserId
const sophie = 'sophie' as UserId
const yesterday = new Date('2026-10-30T09:00:00Z')
let fake: FakeFirestore

const shelve = (id: string, owner: UserId, title: string, extra: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: owner,
    title,
    authors: ['Auteur'],
    format: 'book',
    media: ['print'],
    subgenres: [],
    narrators: [],
    language: 'fr',
    status: 'read',
    hidden: false,
    addedAt: yesterday,
    ...extra,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  for (const friend of [marc, sophie]) {
    fake.seed('friendships', `${friend}--reader`, {
      id: `${friend}--reader`,
      userIds: [friend, reader],
      since: yesterday,
    })
    fake.seed('users', friend, { userId: friend, firstName: friend })
  }
  shelve('m1', marc, 'Vagabond', {
    status: 'reading',
    startedAt: yesterday,
  })
  shelve('m2', marc, 'Arabe', {
    rating: 5,
    favorite: true,
    favoritedAt: new Date('2026-10-31T06:00:00Z'),
    finishedAt: new Date('2026-10-31T06:00:00Z'),
  })
  shelve('m3', marc, 'Secret', { status: 'reading', startedAt: yesterday, hidden: true })
  shelve('s1', sophie, 'Vagabond', { status: 'reading', startedAt: yesterday })
  shelve('r1', reader, 'Vagabond', {})
})

describe('the news feed', () => {
  test('merges the friends, hides what they keep to themselves and carries the stars', async () => {
    const page = await NewsUseCase.feed(reader, 20)
    const ids = page.events.map((event) => event.id)
    expect(ids).toContain('marc~loved~m2')
    expect(ids).not.toContain('marc~started~m3')
    const vagabond = page.events.find((event) => event.id === 'sophie~started~s1')
    expect(vagabond?.alsoStartedBy).toBe(1)
    expect(vagabond?.inLibrary).toBe(true)
    expect(page.events.find((event) => event.kind === 'loved')?.rating).toBe(5 as never)
  })

  test('reads a constant number of documents, whatever the size of the page', async () => {
    const measure = async (limit: number) => {
      const before = { queries: fake.queryReads, docs: fake.queriedDocs }
      await inConcurrentFakeRequests([() => NewsUseCase.feed(reader, limit)])
      return { queries: fake.queryReads - before.queries, docs: fake.queriedDocs - before.docs }
    }
    // The first read builds the friends' stored views; the budget is the steady state.
    await measure(1)
    const small = await measure(1)
    const large = await measure(50)
    expect(large).toEqual(small)
    // Friendships, the reader's library, the names, the stored views and the
    // two shelves rebuilt: never a read per event.
    expect(small.queries).toBeLessThanOrEqual(8)
  })

  test('pages by cursor', async () => {
    const first = await NewsUseCase.feed(reader, 1)
    expect(first.events).toHaveLength(1)
    expect(first.nextCursor).toBeDefined()
    const second = await NewsUseCase.feed(reader, 1, first.nextCursor)
    expect(second.events[0]?.id).not.toBe(first.events[0]?.id)
  })

  test('offers what the friends liked, never what they hide nor what the reader holds', async () => {
    const rated = new Date('2026-10-29T09:00:00Z')
    shelve('s2', sophie, 'Bruit', { rating: 4, ratedAt: rated, finishedAt: rated })
    shelve('s3', sophie, 'Tiède', { rating: 3.5, ratedAt: rated, finishedAt: rated })
    shelve('s4', sophie, 'Caché', { rating: 5, ratedAt: rated, finishedAt: rated, hidden: true })
    shelve('s5', sophie, 'Tenu', { rating: 5, ratedAt: rated, finishedAt: rated })
    shelve('r2', reader, 'Tenu', {})

    const events = await NewsUseCase.friendsLiked(reader)

    expect(events.map((event) => event.id)).toEqual(['marc~loved~m2', 'sophie~finished~s2'])
    expect(events[1]?.rating).toBe(4 as never)
    expect(events[1]?.at).toEqual(rated)
  })

  test('reads the friends once for the feed and what they liked, asked together', async () => {
    const measure = async (work: () => Promise<unknown>) => {
      const before = { queries: fake.queryReads, docs: fake.docReads }
      await inConcurrentFakeRequests([work])
      return { queries: fake.queryReads - before.queries, docs: fake.docReads - before.docs }
    }
    // The first read builds the friends' stored views.
    await measure(() => NewsUseCase.feed(reader, 20))
    const feed = await measure(() => NewsUseCase.feed(reader, 20))
    const both = await measure(() =>
      Promise.all([NewsUseCase.feed(reader, 20), NewsUseCase.friendsLiked(reader)]),
    )
    expect(both).toEqual(feed)
  })

  test('narratorNews skips reading the library when no narrator is hearted', async () => {
    const before = { queries: fake.queryReads, queriedDocs: fake.queriedDocs }

    expect(await NewsUseCase.narratorNews(reader)).toEqual([])
    // Only the narrator-favorites check (1 empty query); books are never scanned.
    expect(fake.queryReads - before.queries).toBe(1)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
  })

  test('yearReleases reads saga volumes from fresh projections without re-reading catalogues or watches', async () => {
    const today = new Date('2026-10-30T09:00:00Z')
    for (let i = 0; i < 6; i++) {
      const saga = `saga-${i}--auteur`
      shelve(`s-vol-${i}`, reader, `Saga ${i} Tome 1`, {
        series: { id: `${saga}~fr`, saga, name: `Saga ${i}`, volume: 1, kind: 'main' },
      })
      fake.seed('series', `${saga}~fr`, {
        id: `${saga}~fr`,
        saga,
        name: `Saga ${i}`,
        author: 'Auteur',
        language: 'fr',
        catalogedAt: yesterday,
        volumes: [
          { number: 1, title: `Saga ${i} Tome 1`, kind: 'main', publishedIn: 2024 },
          { number: 2, title: `Saga ${i} Tome 2`, kind: 'main', publishedIn: 2026 },
        ],
      })
      fake.seed('saga-watches', `${saga}--fr`, {
        key: `${saga}--fr`,
        seriesId: saga,
        name: `Saga ${i}`,
        author: 'Auteur',
        language: 'fr',
        checkedAt: yesterday,
        volumes: [{ number: 2, title: `Saga ${i} Tome 2`, date: '2026-06-15' }],
      })
    }

    // First call builds the Découvrir projections (including yearVolumes).
    const first = await inConcurrentFakeRequests([
      () => NewsUseCase.yearReleases(reader, 'fr', today),
    ])
    expect(first[0]).toHaveLength(6)

    // Second call reads from fresh projections: 0 series catalogues and 0 saga watches.
    const before = { docs: fake.docReads, queries: fake.queryReads, queriedDocs: fake.queriedDocs }
    const again = await inConcurrentFakeRequests([
      () => NewsUseCase.yearReleases(reader, 'fr', today),
    ])
    expect(again[0]).toEqual(first[0])
    // 2 projections + 1 libraryChange + 6 release views (no 6 series + 6 saga-watches).
    expect(fake.docReads - before.docs).toBe(9)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
  })
})
