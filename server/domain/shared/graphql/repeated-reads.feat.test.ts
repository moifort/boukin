import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type DefinitionNode,
  type FragmentDefinitionNode,
  graphql,
  Kind,
  type OperationDefinitionNode,
  parse,
  print,
  visit,
} from 'graphql'
import type { UserId } from '~/domain/shared/types'
import {
  type FakeFirestore,
  fakeDb,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))
mock.module('~/domain/suggestion/infrastructure/claude', () => ({
  isConfigured: () => true,
  ask: async () => '[]',
}))
mock.module('~/domain/suggestion/infrastructure/catalogue', () => ({ coverOf: async () => null }))

const { schema } = await import('~/domain/shared/graphql/schema')
const { BookUseCase } = await import('~/domain/book/use-case')
const { WishUseCase } = await import('~/domain/wish/use-case')
const { SeriesName, VolumeNumber, seriesKeyOf } = await import('~/domain/series/primitives')
const { AuthorName, BookTitle, StarRating } = await import('~/domain/shared/primitives')

// The app's own operations, read from the iOS sources, so the budgets below
// are the exact ones the installed app pays rather than queries written for the
// test.
const features = join(import.meta.dir, '../../../../ios/Shiori/Features')
const definitions: DefinitionNode[] = readdirSync(features).flatMap((feature) => {
  const folder = join(features, feature, 'GraphQL')
  try {
    return readdirSync(folder)
      .filter((file) => file.endsWith('.graphql'))
      .flatMap((file) => parse(readFileSync(join(folder, file), 'utf8')).definitions)
  } catch {
    return []
  }
})
const fragments = new Map(
  definitions
    .filter((node): node is FragmentDefinitionNode => node.kind === Kind.FRAGMENT_DEFINITION)
    .map((node) => [node.name.value, node]),
)
const operations = new Map(
  definitions
    .filter((node): node is OperationDefinitionNode => node.kind === Kind.OPERATION_DEFINITION)
    .map((node) => [node.name?.value ?? '', node]),
)

const documentOf = (name: string): string => {
  const operation = operations.get(name)
  if (!operation) throw new Error(`No operation ${name} in the iOS sources`)
  const needed = new Map<string, FragmentDefinitionNode>()
  const collect = (node: OperationDefinitionNode | FragmentDefinitionNode) =>
    visit(node, {
      FragmentSpread: ({ name: { value } }) => {
        const fragment = fragments.get(value)
        if (!fragment || needed.has(value)) return
        needed.set(value, fragment)
        collect(fragment)
      },
    })
  collect(operation)
  return [operation, ...needed.values()].map(print).join('\n')
}

const reader = 'reader' as UserId
const french = { node: { req: { headers: { 'accept-language': 'fr-FR' } } } }

let fake: FakeFirestore

type Measurement = {
  docReads: number
  queryReads: number
  queriedDocs: number
  billed: number
  data: unknown
}

/** Execute one operation in a fresh HTTP request context and return its split
 *  Firestore read counts alongside its GraphQL payload. */
const measure = async (
  name: string,
  variableValues: Record<string, unknown> = {},
): Promise<Measurement> => {
  startFakeRequest()
  const before = {
    docReads: fake.docReads,
    queryReads: fake.queryReads,
    queriedDocs: fake.queriedDocs,
  }
  const result = await graphql({
    schema,
    source: documentOf(name),
    variableValues,
    contextValue: { event: french, userId: reader },
  })
  expect(result.errors).toBeUndefined()
  const docReads = fake.docReads - before.docReads
  const queryReads = fake.queryReads - before.queryReads
  const queriedDocs = fake.queriedDocs - before.queriedDocs
  return { docReads, queryReads, queriedDocs, billed: docReads + queriedDocs, data: result.data }
}

beforeEach(async () => {
  fake = resetFakeFirestore()
  // The monthly pass has written the index of the store charts, as in production:
  // « Populaires » reads it once, to complete itself from other genres.
  fake.seed('acclaimed-charts-index', 'fr', { updatedAt: new Date() })
  // Twelve sagas of five volumes, a third of them recordings, and forty
  // standalone novels: 100 books matching the production baseline.
  for (let saga = 0; saga < 12; saga++) {
    const format = saga % 3 === 0 ? 'audiobook' : 'book'
    const author = `Author ${saga % 6}`
    for (let volume = 1; volume <= 5; volume++) {
      const key = seriesKeyOf(`Saga ${saga}`, author, format)
      const added = await BookUseCase.add(reader, {
        title: BookTitle(`Saga ${saga}, volume ${volume}`),
        authors: [AuthorName(author)],
        status: volume < 3 ? 'read' : 'to-read',
        language: 'fr',
        format,
        series: {
          saga: key,
          name: SeriesName(`Saga ${saga}`),
          volume: VolumeNumber(volume),
          kind: 'main',
        },
      })
      if (volume === 1 && typeof added === 'object' && 'id' in added)
        await BookUseCase.rate(reader, added.id, StarRating(5))
    }
  }
  for (let novel = 0; novel < 40; novel++)
    await BookUseCase.add(reader, {
      title: BookTitle(`Novel ${novel}`),
      authors: [AuthorName(`Novelist ${novel % 10}`)],
      status: 'read',
      language: 'fr',
    })
})

describe('re-opening the most frequent screens', () => {
  test('NewsOpening skips the library scan on a second request and answers identically', async () => {
    const first = await measure('NewsOpening', { limit: 20 })
    const again = await measure('NewsOpening', { limit: 20 })

    expect(again.data).toEqual(first.data)
    expect(again.queriedDocs).toBe(0)
    // Includes the reader's hearted authors, once a request, for the releases'
    // `favoriteAuthor`; serves the dismissals and the awaited editions from the
    // warm cache, and reads the year's saga volumes off the Découvrir projections instead
    // of re-reading every catalogue and watch.
    // The opinions, hearted authors/narrators, award dismissals and received
    // recommendations now hit the cross-request user collection cache validated
    // via `users/{reader}` (only friendships remains).
    expect(again.queryReads).toBe(1)
    // One read of the compact `author-portraits/current` index replaces the
    // twelve per-author portrait reads; one the index of releases known,
    // one the index of the store charts.
    expect(again.docReads).toBe(9)
  })

  test('LibraryShelves skips the library scan on a second request and answers identically', async () => {
    const first = await measure('LibraryShelves')
    const again = await measure('LibraryShelves')

    expect(again.data).toEqual(first.data)
    expect(again.queriedDocs).toBe(0)
    // Only the influencers count() aggregation remains; opinions, hearted
    // authors and hearted narrators hit the cross-request cache, author
    // portraits come from `author-portraits/current`, and series catalogues
    // come from `series-index/current` (1 doc read instead of 12).
    expect(again.queryReads).toBe(1)
    expect(again.docReads).toBe(3)
  })

  test('LibraryShelves with the lists to share adds the wishes, the awaited editions and their releases alone', async () => {
    await WishUseCase.wish(
      reader,
      { title: BookTitle('Piranesi'), authors: [AuthorName('Susanna Clarke')], format: 'book' },
      { kind: 'discovery' },
    )
    const { AwaitedEditionCommand } = await import('~/domain/awaited-edition/command')
    const { AwaitedEditionId } = await import('~/domain/awaited-edition/primitives')
    await AwaitedEditionCommand.save({
      id: AwaitedEditionId('awaited'),
      userId: reader,
      format: 'book',
      language: 'fr',
      watchKey: 'awaited',
      awaitedAt: new Date('2026-01-10T00:00:00.000Z'),
      source: {
        ownerId: reader,
        title: BookTitle('Awaited'),
        authors: [AuthorName('Brandon Sanderson')],
        language: 'en',
      },
    })
    fake.seed('releases', 'awaited', {
      key: 'awaited',
      title: 'Awaited',
      originalLanguage: 'en',
      language: 'fr',
      format: 'book',
      checkedAt: new Date('2026-01-10T00:00:00.000Z'),
      found: { title: 'Attendu', date: '2026-01-05', coverUrl: 'https://covers.test/a.jpg' },
    })
    const first = await measure('LibraryShelves', { withShareLists: true })
    const again = await measure('LibraryShelves', { withShareLists: true })

    expect(first.data).toMatchObject({ shareLists: [{ kind: 'GIFT_IDEAS', count: 2 }, {}, {}] })
    expect(again.data).toEqual(first.data)
    // Awaited editions and wishes both hit the warm cache on the second request.
    expect(again.queriedDocs).toBe(0)
    // Only the influencers count() aggregation remains; opinions, hearts,
    // wishes and awaited editions all hit the cross-request cache.
    expect(again.queryReads).toBe(1)
    // Two more documents, the wish's release and the edition's.
    expect(again.docReads).toBe(5)
  })

  test('MySeriesPage skips the library scan on a second request and answers identically', async () => {
    const first = await measure('MySeriesPage', { limit: 30 })
    const again = await measure('MySeriesPage', { limit: 30 })

    expect(again.data).toEqual(first.data)
    expect(again.queriedDocs).toBe(0)
    expect(again.queryReads).toBe(0)
    // 1 `users/{reader}` + 1 `series-index/current` (down from 12 catalogues) + 12 saga watches.
    expect(again.docReads).toBe(14)
  })

  test('LibrarySearchIndex skips the library scan on a second request and answers identically', async () => {
    const first = await measure('LibrarySearchIndex')
    const again = await measure('LibrarySearchIndex')

    expect(again.data).toEqual(first.data)
    expect(again.queriedDocs).toBe(0)
    // Series opinions hit the cross-request cache validated by `users/{reader}`.
    expect(again.queryReads).toBe(0)
    expect(again.docReads).toBe(1)
  })

  test('HomeOpening skips the library scan on a second request and answers identically', async () => {
    const first = await measure('HomeOpening', { timeZone: 'Europe/Paris' })
    const again = await measure('HomeOpening', { timeZone: 'Europe/Paris' })

    expect(again.data).toEqual(first.data)
    expect(again.queriedDocs).toBe(0)
    // With no monthly queue yet (and a rated book already on the shelf), the
    // opinion scan is skipped, and the dismissals, wishes and awaited editions
    // come from the warm cache. The friendships and the count of accounts met remain, which
    // the hero's prompts ask until they are turned down.
    expect(again.queryReads).toBe(2)
    // One of them the index of the store charts.
    expect(again.docReads).toBe(6)
  })

  test('the five target screens together stay well under half of the 608-read baseline', async () => {
    const targets: [string, Record<string, unknown>][] = [
      ['NewsOpening', { limit: 20 }],
      ['LibraryShelves', {}],
      ['MySeriesPage', { limit: 30 }],
      ['LibrarySearchIndex', {}],
      ['HomeOpening', { timeZone: 'Europe/Paris' }],
    ]
    let billedAgain = 0
    for (const [name, vars] of targets) {
      const first = await measure(name, vars)
      const again = await measure(name, vars)
      expect(again.data).toEqual(first.data)
      expect(again.queriedDocs).toBe(0)
      billedAgain += again.billed
    }
    // Baseline was 608 (130 + 125 + 124 + 124 + 105); target is <= 304.
    expect(billedAgain).toBeLessThanOrEqual(75)
    expect(billedAgain).toBeLessThanOrEqual(304)
  })

  test('HomeReleases and LibraryPage read series opinions in one scan rather than per book', async () => {
    // Seed a watch for each saga so fresh projections return author & saga rows
    // whose books resolve `seriesRating`.
    const { watchKeyOf } = await import('~/domain/discovery/business-rules')
    for (let saga = 0; saga < 12; saga++) {
      const format = saga % 3 === 0 ? 'audiobook' : 'book'
      const author = `Author ${saga % 6}`
      const key = seriesKeyOf(`Saga ${saga}`, author, format)
      const watchKey = watchKeyOf({ seriesId: key, language: 'fr' })
      fake.seed('saga-watches', watchKey, {
        key: watchKey,
        seriesId: key,
        name: `Saga ${saga}`,
        author,
        language: 'fr',
        checkedAt: new Date(),
        volumes: [{ number: 6, title: `Saga ${saga}, volume 6`, date: '2027-02-01' }],
      })
    }
    const firstHome = await measure('HomeReleases')
    const warmHome = await measure('HomeReleases')
    expect(warmHome.data).toEqual(firstHome.data)
    // Before: 24+ unbatched series-opinions doc.get() calls + 12 absent release
    // reads + 5 metadata reads. After: 1 series-opinions queryRead, 0 opinion
    // docReads, and 1 release-keys index read instead of 12 absent releases.
    expect(warmHome.docReads).toBeLessThanOrEqual(6)
    expect(warmHome.queryReads).toBeLessThanOrEqual(4)

    // Ask enough read books to reach the 24 read saga volumes behind the 40
    // standalone novels so `seriesRating` actually runs across all twelve sagas.
    const readPage = await measure('LibraryPage', { status: 'READ', limit: 80 })
    // Both the library page and series opinions hit their warm cross-request
    // caches validated against the single `users/{reader}` read (0 book queries).
    expect(readPage.docReads).toBe(1)
    expect(readPage.queryReads).toBe(0)
    expect(readPage.queriedDocs).toBe(0)
  })

  test('DiscoverSides and MyAuthorsPage also skip the library scan on a second request', async () => {
    const firstSides = await measure('DiscoverSides', { withAwards: true, awardsFormat: 'BOOK' })
    const againSides = await measure('DiscoverSides', { withAwards: true, awardsFormat: 'BOOK' })
    expect(againSides.data).toEqual(firstSides.data)
    expect(againSides.queriedDocs).toBe(0)
    expect(againSides.queryReads).toBe(1)
    expect(againSides.docReads).toBe(1)

    const firstAuthors = await measure('MyAuthorsPage', { limit: 30 })
    const againAuthors = await measure('MyAuthorsPage', { limit: 30 })
    expect(againAuthors.data).toEqual(firstAuthors.data)
    expect(againAuthors.queriedDocs).toBe(0)
    expect(againAuthors.queryReads).toBe(0)
    expect(againAuthors.docReads).toBe(1)
  })

  test('HomeReleases with 50 awaited editions reads release-summaries once instead of 50 releases', async () => {
    const { AwaitedEditionCommand } = await import('~/domain/awaited-edition/command')
    const { awaitedIdOf, editionWatchKeyOf } = await import(
      '~/domain/awaited-edition/business-rules'
    )
    const now = new Date('2026-12-28T12:00:00Z')
    for (let i = 0; i < 50; i += 1) {
      const source = {
        ownerId: reader,
        title: BookTitle(`Awaited Novel ${i}`),
        authors: [AuthorName(`Awaited Author ${i % 10}`)],
        language: 'en' as const,
      }
      const watchKey = editionWatchKeyOf(source, 'book', 'fr')
      fake.seed('releases', watchKey, {
        key: watchKey,
        title: source.title,
        author: source.authors[0],
        originalLanguage: 'en',
        format: 'book',
        language: 'fr',
        checkedAt: now,
        found: { title: `Roman attendu ${i}`, date: '2027-03-01' },
        ...(i % 2 === 0
          ? {
              translation: {
                lookedUpAt: now,
                edition: { title: `Traduction attendue ${i}` },
              },
            }
          : {}),
      })
      await AwaitedEditionCommand.save({
        id: awaitedIdOf(reader, watchKey),
        userId: reader,
        format: 'book',
        language: 'fr',
        source,
        watchKey,
        awaitedAt: now,
      })
    }

    const first = await measure('HomeReleases')
    const warm = await measure('HomeReleases')
    expect(warm.data).toEqual(first.data)
    expect(
      (warm.data as { awaitedBooks: unknown[] }).awaitedBooks.length,
    ).toBe(50)
    // Before: 50+ individual `releases` docReads inside `releaseViewFor` on every HomeReleases.
    // After: 1 `release-summaries/current` docRead shared by `viewsFor` + all 50 `releaseViewFor` calls.
    expect(warm.docReads).toBeLessThanOrEqual(7)
  })
})
