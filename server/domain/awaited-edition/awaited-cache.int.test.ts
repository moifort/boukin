import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { AwaitedEdition } from '~/domain/awaited-edition/types'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { AwaitedEditionCommand } = await import('~/domain/awaited-edition/command')
const { AwaitedEditionQuery } = await import('~/domain/awaited-edition/query')
const {
  MAX_CACHED_AWAITED_READERS,
  SNAPSHOT_FROM_AWAITED,
  cachedAwaitedReaderCount,
  clearAwaitedCache,
  peekCachedAwaited,
  storeCachedAwaited,
} = await import('~/domain/awaited-edition/infrastructure/awaited-cache')
const { AwaitedEditionId } = await import('~/domain/awaited-edition/primitives')
const { UserCommand } = await import('~/domain/user/command')
const { UserQuery } = await import('~/domain/user/query')
const { AuthorName, BookTitle, PersonName } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
const NOW = new Date('2026-12-27T10:00:00.000Z')
const LATER = new Date('2026-12-27T12:00:00.000Z')

let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const editionOf = (userId: UserId, index: number): AwaitedEdition => {
  const watchKey = `book-${index}--author--audiobook--fr`
  return {
    id: AwaitedEditionId(`${userId}--${watchKey}`),
    userId,
    format: 'audiobook',
    language: 'fr',
    watchKey,
    awaitedAt: NOW,
    source: {
      ownerId: userId,
      title: BookTitle(`Book ${index}`),
      authors: [AuthorName('Author')],
      language: 'en',
    },
  }
}

const flushMicrotasks = async () => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve()
}

describe('the cross-request awaited-editions cache and snapshot', () => {
  test('serves warm requests with 0 collection queries and shares the users/{userId} read', async () => {
    await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
    await AwaitedEditionCommand.save(editionOf(reader, 1))
    await AwaitedEditionCommand.save(editionOf(reader, 2))

    // First request populates the warm cache.
    startFakeRequest()
    const first = await AwaitedEditionQuery.byUser(reader)
    expect(first).toHaveLength(2)

    // Second request: reading the profile + awaited editions pays 1 user doc read, 0 queries.
    startFakeRequest()
    const before = {
      docs: fake.docReads,
      queries: fake.queryReads,
      queriedDocs: fake.queriedDocs,
    }
    const [profile, second] = await Promise.all([
      UserQuery.me(reader),
      AwaitedEditionQuery.byUser(reader),
    ])
    expect(profile.firstName).toBe(PersonName('Alix'))
    expect(second).toEqual(first)
    expect(fake.queryReads - before.queries).toBe(0)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
    expect(fake.docReads - before.docs).toBe(1)
  })

  test('cuts cold-start reads for 100 awaited editions from 100 queried docs to 1 snapshot doc', async () => {
    await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
    const count = 100
    for (let i = 0; i < count; i += 1) {
      const edition = editionOf(reader, i)
      fake.seed('awaited-editions', edition.id, edition)
    }

    // First cold read on an existing reader (no awaitedVersion yet) scans and lazily
    // initializes awaitedVersion + awaited-snapshots/{reader}.
    startFakeRequest()
    const beforeColdScan = { queries: fake.queryReads, queriedDocs: fake.queriedDocs }
    const scanned = await AwaitedEditionQuery.byUser(reader)
    expect(scanned).toHaveLength(count)
    expect(fake.queryReads - beforeColdScan.queries).toBe(1)
    expect(fake.queriedDocs - beforeColdScan.queriedDocs).toBe(count)
    await flushMicrotasks()

    // Simulate a fresh cold Cloud Run instance.
    clearAwaitedCache()
    startFakeRequest()
    await UserQuery.me(reader)
    const beforeColdSnapshot = {
      docs: fake.docReads,
      queries: fake.queryReads,
      queriedDocs: fake.queriedDocs,
    }
    const fromSnapshot = await AwaitedEditionQuery.byUser(reader)
    expect(fromSnapshot).toHaveLength(count)
    expect(fromSnapshot[0]?.awaitedAt).toBeInstanceOf(Date)
    expect(fromSnapshot[0]?.awaitedAt.getTime()).toBe(NOW.getTime())
    expect(fake.queryReads - beforeColdSnapshot.queries).toBe(0)
    expect(fake.queriedDocs - beforeColdSnapshot.queriedDocs).toBe(0)
    expect(fake.docReads - beforeColdSnapshot.docs).toBe(1)
  })

  test('invalidates another instance immediately on save, markNotified, and remove', async () => {
    await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
    const first = editionOf(reader, 1)
    await AwaitedEditionCommand.save(first)

    startFakeRequest()
    const initial = await AwaitedEditionQuery.byUser(reader)
    expect(initial).toHaveLength(1)
    const staleVersion = peekCachedAwaited(reader)?.version

    // Simulate another instance saving a second edition while instance B keeps stale cache.
    const second = editionOf(reader, 2)
    await AwaitedEditionCommand.save(second)
    storeCachedAwaited(reader, staleVersion, initial)

    startFakeRequest()
    const afterSave = await AwaitedEditionQuery.byUser(reader)
    expect(afterSave).toHaveLength(2)
    const afterSaveVersion = peekCachedAwaited(reader)?.version

    // Another instance marks one notified.
    await AwaitedEditionCommand.markNotified(first, LATER)
    storeCachedAwaited(reader, afterSaveVersion, afterSave)

    startFakeRequest()
    const afterNotify = await AwaitedEditionQuery.byUser(reader)
    expect(afterNotify.find((e) => e.id === first.id)?.notifiedAt?.getTime()).toBe(LATER.getTime())
    const afterNotifyVersion = peekCachedAwaited(reader)?.version

    // Another instance removes one edition.
    await AwaitedEditionCommand.remove(reader, [second.id])
    storeCachedAwaited(reader, afterNotifyVersion, afterNotify)

    startFakeRequest()
    const afterRemove = await AwaitedEditionQuery.byUser(reader)
    expect(afterRemove.map((e) => e.id)).toEqual([first.id])
  })

  test('removes the snapshot and clears cache on deleteAllForUser', async () => {
    await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
    for (let i = 0; i < SNAPSHOT_FROM_AWAITED; i += 1) {
      await AwaitedEditionCommand.save(editionOf(reader, i))
    }

    startFakeRequest()
    await AwaitedEditionQuery.byUser(reader)
    await flushMicrotasks()
    expect(fake.data('awaited-snapshots', reader)).toBeDefined()

    await AwaitedEditionCommand.deleteAllForUser(reader)
    expect(fake.data('awaited-snapshots', reader)).toBeNull()

    startFakeRequest()
    expect(await AwaitedEditionQuery.byUser(reader)).toEqual([])
  })

  test('falls back to a scan when a snapshot is unreadable', async () => {
    await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
    for (let i = 0; i < SNAPSHOT_FROM_AWAITED; i += 1) {
      await AwaitedEditionCommand.save(editionOf(reader, i))
    }

    startFakeRequest()
    await AwaitedEditionQuery.byUser(reader)
    await flushMicrotasks()

    const version = (fake.data('users', reader) as { awaitedVersion?: string })?.awaitedVersion
    fake.seed('awaited-snapshots', reader, { userId: reader, version, rows: 'not-gzip-base64' })

    clearAwaitedCache()
    startFakeRequest()
    await UserQuery.me(reader)
    const recovered = await AwaitedEditionQuery.byUser(reader)
    expect(recovered).toHaveLength(SNAPSHOT_FROM_AWAITED)
  })

  test('returns deep clones so caller mutations never poison the warm cache', async () => {
    await AwaitedEditionCommand.save(editionOf(reader, 1))

    startFakeRequest()
    const first = await AwaitedEditionQuery.byUser(reader)
    first[0]?.source.authors.push(AuthorName('Mutated'))

    startFakeRequest()
    const second = await AwaitedEditionQuery.byUser(reader)
    expect(second[0]?.source.authors).toEqual([AuthorName('Author')])
  })

  test('bounds the warm cache to MAX_CACHED_AWAITED_READERS', async () => {
    for (let i = 0; i < MAX_CACHED_AWAITED_READERS + 5; i += 1) {
      const id = `u-${i}` as UserId
      startFakeRequest()
      await AwaitedEditionQuery.byUser(id)
    }
    expect(cachedAwaitedReaderCount()).toBe(MAX_CACHED_AWAITED_READERS)
  })
})
