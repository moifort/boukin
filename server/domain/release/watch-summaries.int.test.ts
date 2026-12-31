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
const { AwaitedEditionId } = await import('~/domain/awaited-edition/primitives')
const { AwaitedEditionUseCase } = await import('~/domain/awaited-edition/use-case')
const { ReleaseCommand } = await import('~/domain/release/command')
const { ReleaseQuery } = await import('~/domain/release/query')
const { UserCommand } = await import('~/domain/user/command')
const { AuthorName, BookTitle, PersonName } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
const NOW = new Date('2026-12-27T10:00:00.000Z')
const FOUND_AT = new Date('2026-12-20T08:00:00.000Z')

let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const awaitedOf = (index: number): AwaitedEdition => {
  const watchKey = `title-${index}--author--audiobook--fr`
  return {
    id: AwaitedEditionId(`${reader}--${watchKey}`),
    userId: reader,
    format: 'audiobook',
    language: 'fr',
    watchKey,
    awaitedAt: NOW,
    source: {
      ownerId: reader,
      title: BookTitle(`Title ${index}`),
      authors: [AuthorName('Author')],
      language: 'en',
    },
  }
}

describe('the compact edition-watches summary index', () => {
  test('cuts release reads for 100 awaited editions from 100 document reads to 1 index read (-99%)', async () => {
    await UserCommand.completeOnboarding(reader, PersonName('Alix'), 'fr')
    const count = 100
    for (let i = 0; i < count; i += 1) {
      const edition = awaitedOf(i)
      fake.seed('awaited-editions', edition.id, edition)
      fake.seed('releases', edition.watchKey, {
        key: edition.watchKey,
        title: `Title ${i}`,
        author: 'Author',
        originalLanguage: 'en',
        format: 'audiobook',
        language: 'fr',
        checkedAt: NOW,
        ...(i < 20
          ? {
              found: { title: `Titre ${i}`, date: '2027-06-01' },
              foundAt: FOUND_AT,
            }
          : {}),
      })
    }

    // Warm the awaited-editions cache and backfill `edition-watches/current` once.
    startFakeRequest()
    const first = await AwaitedEditionUseCase.everyAwaited(reader, NOW)
    expect(first).toHaveLength(count)
    expect(first.filter((v) => v.state === 'announced')).toHaveLength(20)
    expect(first.filter((v) => v.state === 'unannounced')).toHaveLength(80)

    // Steady-state request: 1 profile doc + 1 `edition-watches/current` doc (instead of 100 releases).
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads, queriedDocs: fake.queriedDocs }
    const again = await AwaitedEditionUseCase.everyAwaited(reader, NOW)
    expect(again).toEqual(first)
    expect(fake.queryReads - before.queries).toBe(0)
    expect(fake.queriedDocs - before.queriedDocs).toBe(0)
    // 1 users/{reader} + 1 edition-watches/current (+ 1 books shelf check via cache/query if found)
    expect(fake.docReads - before.docs).toBeLessThanOrEqual(3)
  })

  test('coalesces concurrent saveWatch updates into fewer writes on edition-watches/current', async () => {
    // Backfill empty index first so saveWatch updates it.
    startFakeRequest()
    expect((await ReleaseQuery.watchSummaries(['a', 'b'])).size).toBe(0)

    const writesBefore = fake.writesTo('edition-watches', 'current')
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        ReleaseCommand.saveWatch({
          key: `concurrent-${i}--author--book--fr`,
          title: BookTitle(`Concurrent ${i}`),
          author: AuthorName('Author'),
          originalLanguage: 'en',
          format: 'book',
          language: 'fr',
          checkedAt: NOW,
          found: { title: BookTitle(`Tome ${i}`), date: '2027-05-01' as never },
          foundAt: FOUND_AT,
        }),
      ),
    )

    expect(fake.writesTo('edition-watches', 'current') - writesBefore).toBeLessThanOrEqual(4)

    startFakeRequest()
    const keys = Array.from({ length: 8 }, (_, i) => `concurrent-${i}--author--book--fr`)
    const summaries = await ReleaseQuery.watchSummaries(keys)
    expect(summaries.size).toBe(8)
    for (const key of keys) {
      const summary = summaries.get(key)
      expect(summary?.checkedAt).toEqual(NOW)
      expect(summary?.foundAt).toEqual(FOUND_AT)
      expect(String(summary?.found?.date)).toBe('2027-05-01')
    }
  })

  test('bypasses the index for a single uncached key so single-edition lookups pay 1 read', async () => {
    const edition = awaitedOf(1)
    await AwaitedEditionCommand.save(edition)
    await ReleaseCommand.saveWatch({
      key: edition.watchKey,
      title: edition.source.title,
      author: edition.source.authors[0],
      originalLanguage: 'en',
      format: 'audiobook',
      language: 'fr',
      checkedAt: NOW,
    })

    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }
    const result = await ReleaseQuery.watchSummaries([edition.watchKey])
    expect(result.get(edition.watchKey)?.checkedAt).toEqual(NOW)
    expect(fake.docReads - before.docs).toBe(1)
    expect(fake.queryReads - before.queries).toBe(0)
    expect(fake.data('edition-watches', 'current')).toBeNull()
  })

  test('falls back transparently to direct release reads when the index overflows', async () => {
    fake.seed('edition-watches', 'current', { overflow: true, updatedAt: NOW })
    await ReleaseCommand.saveWatch({
      key: 'overflow-1--a--book--fr',
      title: BookTitle('Overflow 1'),
      originalLanguage: 'en',
      format: 'book',
      language: 'fr',
      checkedAt: NOW,
    })
    await ReleaseCommand.saveWatch({
      key: 'overflow-2--a--book--fr',
      title: BookTitle('Overflow 2'),
      originalLanguage: 'en',
      format: 'book',
      language: 'fr',
      checkedAt: NOW,
    })

    startFakeRequest()
    const result = await ReleaseQuery.watchSummaries([
      'overflow-1--a--book--fr',
      'overflow-2--a--book--fr',
    ])
    expect(result.size).toBe(2)
    expect(result.get('overflow-1--a--book--fr')?.checkedAt).toEqual(NOW)
  })
})
