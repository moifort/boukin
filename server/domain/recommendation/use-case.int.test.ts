import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
const pushed: string[] = []
mock.module('~/system/apns', () => ({
  Apns: {
    send: async (_device: unknown, message: { body: string }) => {
      pushed.push(message.body)
      return 'sent'
    },
  },
}))

const { RecommendationUseCase } = await import('~/domain/recommendation/use-case')
const { BookId } = await import('~/domain/book/primitives')
const { NotificationCommand } = await import('~/domain/notification/command')
const { DeviceToken } = await import('~/domain/notification/primitives')

const reader = 'reader' as UserId
const marc = 'marc' as UserId
const when = new Date('2026-11-20T09:00:00Z')
let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
  pushed.length = 0
  fake.seed('friendships', 'marc--reader', {
    id: 'marc--reader',
    userIds: [marc, reader],
    since: when,
  })
  fake.seed('users', marc, { userId: marc, firstName: 'Marc' })
  for (const id of ['Projet', 'Silo'])
    fake.seed('books', id, {
      id,
      userId: marc,
      title: id,
      authors: ['Andy Weir'],
      format: 'book',
      media: ['print'],
      subgenres: [],
      narrators: [],
      status: 'read',
      hidden: false,
      addedAt: when,
    })
})

describe('a recommendation', () => {
  test('is pushed in the friend’s language, not the sender’s', async () => {
    fake.seed('users', reader, { userId: reader, firstName: 'Alix', language: 'en' })
    await NotificationCommand.registerDevice(reader, DeviceToken('ab'.repeat(32)), 'production')

    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)

    expect(pushed).toEqual(['I recommend Projet, by Andy Weir.'])
  })

  test('is pushed in the sender’s to a friend whose account holds no language yet', async () => {
    await NotificationCommand.registerDevice(reader, DeviceToken('ab'.repeat(32)), 'production')

    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)

    expect(pushed).toEqual(["Je te conseille Projet, d'Andy Weir."])
  })
})

describe('the recommendations received', () => {
  // Books shelved before narrators were recorded hold no such field.
  test('take a book stored without its narrators', async () => {
    const { narrators: _, ...older } = fake.data('books', 'Projet') as { narrators: string[] }
    fake.seed('books', 'Projet', older)
    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)
    startFakeRequest()

    const received = await RecommendationUseCase.received(reader, {}, when)

    expect(received.map((item) => item.book.title)).toEqual(['Projet'] as never)
  })

  test('are read in one query each, whatever their number', async () => {
    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)
    await RecommendationUseCase.recommend(marc, BookId('Silo'), [reader], 'fr', when)
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }

    const received = await RecommendationUseCase.received(reader, {}, when)

    expect(received.map((item) => item.book.title)).toEqual(['Projet', 'Silo'] as never)
    // Recommendations, friendships, library, wishes, editions awaited, stories known; the sender's profile and
    // the reader's `users/{reader}` library-version read on a cold cache
    // (shared with `languageOfReader` on GraphQL requests).
    expect(fake.queryReads - before.queries).toBe(6)
    expect(fake.docReads - before.docs).toBe(2)
  })

  test('are no longer put forward once an edition is awaited from the "+ Ajouter"', async () => {
    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)
    await RecommendationUseCase.recommend(marc, BookId('Silo'), [reader], 'fr', when)
    fake.seed('awaited-editions', 'reader--projet', {
      id: 'reader--projet',
      userId: reader,
      watchKey: 'projet--andy-weir--audiobook--fr',
      source: { title: 'Projet', authors: ['Andy Weir'], ownerId: marc, bookId: 'Projet' },
      format: 'audiobook',
      language: 'fr',
      awaitedAt: when,
    })

    const received = await RecommendationUseCase.received(reader, { putForward: true }, when)

    expect(received.map((item) => item.book.title)).toEqual(['Silo'] as never)
  })

  test('are no longer put forward once awaited under another title, unlike another volume', async () => {
    const release = (title: string) => {
      const key = `${title.toLowerCase()}--andy-weir--audiobook--fr`
      fake.seed('releases', key, {
        key,
        title,
        author: 'Andy Weir',
        format: 'audiobook',
        language: 'fr',
        checkedAt: when,
        found: { title: 'Un titre de magasin', asin: 'B0ABCDEFGH' },
      })
      return key
    }
    const recommended = (title: string, volume: number) => {
      release(title)
      fake.seed('books', title, {
        ...(fake.data('books', title) as object),
        series: { name: 'Saga', volume },
      })
      return RecommendationUseCase.recommend(marc, BookId(title), [reader], 'fr', when)
    }
    await recommended('Projet', 1)
    await recommended('Silo', 2)
    fake.seed('awaited-editions', 'reader--original', {
      id: 'reader--original',
      userId: reader,
      watchKey: release('Original'),
      source: {
        title: 'Original',
        authors: ['Andy Weir'],
        ownerId: reader,
        language: 'en',
        series: { name: 'Saga', volume: 1 },
      },
      format: 'audiobook',
      language: 'fr',
      awaitedAt: when,
    })

    const received = await RecommendationUseCase.received(reader, { putForward: true }, when)

    expect(received.map((item) => item.book.title)).toEqual(['Silo'] as never)
  })

  test('leave once the sender is no longer a friend', async () => {
    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)
    fake.seed('friendships', 'marc--reader', { id: 'marc--reader', userIds: [], since: when })

    expect(await RecommendationUseCase.received(reader, {}, when)).toEqual([])
  })

  test('hits the cross-request versioned cache on subsequent requests and invalidates on new send', async () => {
    await RecommendationUseCase.recommend(marc, BookId('Projet'), [reader], 'fr', when)
    await RecommendationUseCase.recommend(marc, BookId('Silo'), [reader], 'fr', when)
    // First request populates the recommendations cache alongside library/wishes/awaited.
    startFakeRequest()
    await RecommendationUseCase.received(reader, {}, when)

    // Second request hits the versioned cache (only friendships query remains, 0 recommendations scan).
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads, queried: fake.queriedDocs }
    const warm = await RecommendationUseCase.received(reader, {}, when)
    expect(warm.map((item) => item.book.title)).toEqual(['Projet', 'Silo'] as never)
    expect(fake.queryReads - before.queries).toBe(1)
    expect(fake.queriedDocs - before.queried).toBe(1)
    expect(fake.docReads - before.docs).toBe(2)

    // Sending another recommendation stamps `userCollectionVersions.recommendations` and invalidates.
    fake.seed('books', 'Dune', {
      id: 'Dune',
      userId: marc,
      title: 'Dune',
      authors: ['Frank Herbert'],
      format: 'book',
      media: ['print'],
      subgenres: [],
      narrators: [],
      status: 'read',
      hidden: false,
      addedAt: when,
    })
    await RecommendationUseCase.recommend(marc, BookId('Dune'), [reader], 'fr', when)
    startFakeRequest()
    const refreshed = await RecommendationUseCase.received(reader, {}, when)
    expect(refreshed.map((item) => String(item.book.title)).sort()).toEqual([
      'Dune',
      'Projet',
      'Silo',
    ])
  })
})
