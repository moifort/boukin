import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { CoverUrl } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

let serves = true
mock.module('~/domain/book/infrastructure/published-cover', () => ({
  shelfCoverOf: async () => undefined,
  publishedCoverOf: async () => undefined,
  isCoverGone: async () => false,
  isImageAt: async () => serves,
  isbnCoversOf: async () => ({ amazon: 'https://m.media-amazon.com/images/I/p.jpg' }),
  otherEditionCoversOf: async () => [],
}))

const { ReleaseUseCase } = await import('~/domain/release/use-case')
const { ReleaseCommand } = await import('~/domain/release/command')
const { ReleaseQuery } = await import('~/domain/release/query')
const { releaseKeyOf } = await import('~/domain/release/business-rules')
const { BookUseCase } = await import('~/domain/book/use-case')
const { WishUseCase } = await import('~/domain/wish/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const bob = 'bob' as UserId
const alice = 'alice' as UserId
const picked = 'https://covers.example/piranesi-picked.jpg' as CoverUrl
const key = releaseKeyOf('Piranesi', 'Susanna Clarke', 'book', 'fr')

const release = () =>
  ReleaseCommand.saveWatch({
    key,
    title: BookTitle('Piranesi'),
    author: AuthorName('Susanna Clarke'),
    originalLanguage: 'en',
    format: 'book',
    language: 'fr',
    checkedAt: new Date('2026-11-01'),
    found: { isbn13: '9782355841058', coverUrl: 'https://covers.example/found.jpg' } as never,
  })

beforeEach(() => {
  resetFakeFirestore()
  serves = true
})

describe('a cover picked for a book nobody here holds', () => {
  test('is kept on its shared release, and logged with who picked it', async () => {
    await release()

    expect(await ReleaseUseCase.chooseCover(bob, key, picked)).toBe('chosen')

    expect((await ReleaseQuery.byKeys([key])).get(key)?.chosenCover?.url).toBe(picked)
    const log = (await fakeDb().collection('catalogue-corrections').get()).docs.map((doc) =>
      doc.data(),
    )
    expect(log).toMatchObject([
      { userId: bob, catalogue: 'release', documentId: key, field: 'cover', after: picked },
    ])
  })

  test('survives the next look on the web', async () => {
    await release()
    await ReleaseUseCase.chooseCover(bob, key, picked)

    await release()

    expect((await ReleaseQuery.byKeys([key])).get(key)?.chosenCover?.url).toBe(picked)
  })

  test('is refused when the address serves no image, and nothing is written', async () => {
    await release()
    serves = false

    expect(await ReleaseUseCase.chooseCover(bob, key, picked)).toBe('not-an-image')
    expect((await ReleaseQuery.byKeys([key])).get(key)?.chosenCover).toBeUndefined()
  })

  test('is refused for a release never described nor watched', async () => {
    expect(await ReleaseUseCase.chooseCover(bob, key, picked)).toBe('not-found')
  })

  test('is offered among the choices, the cover drawn first', async () => {
    await release()
    const drawn = 'https://covers.example/found.jpg' as CoverUrl

    const choices = await ReleaseUseCase.coverChoices(key, drawn)

    expect(choices).toEqual([
      { source: 'web', url: drawn, current: true },
      {
        source: 'amazon',
        url: 'https://m.media-amazon.com/images/I/p.jpg' as CoverUrl,
        current: false,
      },
    ])
  })

  test('is drawn on every reader’s wish for it', async () => {
    await release()
    await ReleaseUseCase.chooseCover(alice, key, picked)
    await WishUseCase.wish(
      bob,
      {
        title: BookTitle('Piranesi'),
        authors: [AuthorName('Susanna Clarke')],
        format: 'book',
        language: 'fr',
        coverUrl: 'https://covers.example/found.jpg' as CoverUrl,
      },
      { kind: 'discovery' },
    )

    const [wish] = await WishUseCase.wishes(bob, 'fr')

    expect(wish?.coverUrl).toBe(picked)
  })

  test('follows the book onto a reader’s shelf', async () => {
    await release()
    await ReleaseUseCase.chooseCover(alice, key, picked)

    const book = await BookUseCase.add(bob, {
      title: BookTitle('Piranesi'),
      authors: [AuthorName('Susanna Clarke')],
      language: 'fr',
      publishedCoverUrl: 'https://covers.example/found.jpg' as CoverUrl,
    })

    expect(book.chosenCover).toEqual({ source: 'url', url: picked })
  })
})

describe('a cover picked on a page the shared catalogue never saw', () => {
  const edition = {
    title: BookTitle('Piranesi'),
    author: AuthorName('Susanna Clarke'),
    format: 'book' as const,
    language: 'fr' as const,
  }

  test('opens the edition’s release, bare, under the key every list converges on', async () => {
    expect(await ReleaseUseCase.editionOf(edition)).toBe(key)

    expect(await ReleaseUseCase.chooseCover(bob, key, picked)).toBe('chosen')
    expect((await ReleaseQuery.byKeys([key])).get(key)).toMatchObject({
      title: 'Piranesi',
      format: 'book',
      language: 'fr',
      chosenCover: { url: picked },
    })
  })

  test('leaves a release already kept as it is', async () => {
    await release()
    await ReleaseUseCase.chooseCover(alice, key, picked)

    await ReleaseUseCase.editionOf(edition)

    const kept = (await ReleaseQuery.byKeys([key])).get(key)
    expect(kept?.chosenCover?.url).toBe(picked)
    expect(kept?.originalLanguage).toBe('en')
  })

  test('on a copy of the library, is also its edition’s, for every reader', async () => {
    const book = await BookUseCase.add(bob, {
      title: BookTitle('Piranesi'),
      authors: [AuthorName('Susanna Clarke')],
      language: 'fr',
    })

    await BookUseCase.chooseCover(bob, book.id, { source: 'url', url: picked })

    expect((await ReleaseQuery.byKeys([key])).get(key)?.chosenCover?.url).toBe(picked)
    const added = await BookUseCase.add(alice, {
      title: BookTitle('Piranesi'),
      authors: [AuthorName('Susanna Clarke')],
      language: 'fr',
    })
    expect(added.chosenCover).toEqual({ source: 'url', url: picked })
  })
})

describe('chosen covers index read budget', () => {
  test('backfills once from releases and reads one document for fifty editions', async () => {
    const fake = resetFakeFirestore()
    fake.seed('releases', key, {
      key,
      title: 'Piranesi',
      author: 'Susanna Clarke',
      originalLanguage: 'en',
      format: 'book',
      language: 'fr',
      chosenCover: { url: picked, chosenAt: new Date('2026-12-01') },
    })
    const keys = [key, ...Array.from({ length: 49 }, (_, i) => `other-${i}--author--book--fr`)]

    // First call lazily backfills `chosen-covers/current` from the filtered releases query.
    startFakeRequest()
    const first = await ReleaseQuery.chosenCoversOf(keys)
    expect(first.get(key)).toBe(picked)
    expect(first.size).toBe(1)

    // Subsequent requests read only the single index document (1 docRead, 0 queries)
    // regardless of how many editions are checked across the request.
    startFakeRequest()
    const readsBefore = { docReads: fake.docReads, queryReads: fake.queryReads }
    const again = await ReleaseQuery.chosenCoversOf(keys)
    const secondInSameRequest = await ReleaseQuery.chosenCoversOf([keys[0], keys[10], keys[49]])
    expect(again.get(key)).toBe(picked)
    expect(secondInSameRequest.get(key)).toBe(picked)
    expect(fake.docReads - readsBefore.docReads).toBe(1)
    expect(fake.queryReads - readsBefore.queryReads).toBe(0)

    // Picking a new cover updates the index atomically and becomes visible immediately.
    const secondKey = releaseKeyOf('Dune', 'Frank Herbert', 'book', 'fr')
    const secondPicked = 'https://covers.example/dune-picked.jpg' as CoverUrl
    await ReleaseCommand.saveWatch({
      key: secondKey,
      title: BookTitle('Dune'),
      author: AuthorName('Frank Herbert'),
      originalLanguage: 'en',
      format: 'book',
      language: 'fr',
      checkedAt: new Date('2026-12-01'),
    })
    expect(await ReleaseUseCase.chooseCover(bob, secondKey, secondPicked)).toBe('chosen')

    startFakeRequest()
    const readsAfter = { docReads: fake.docReads, queryReads: fake.queryReads }
    const updated = await ReleaseQuery.chosenCoversOf([key, secondKey, ...keys.slice(1)])
    expect(updated.get(key)).toBe(picked)
    expect(updated.get(secondKey)).toBe(secondPicked)
    expect(fake.docReads - readsAfter.docReads).toBe(1)
    expect(fake.queryReads - readsAfter.queryReads).toBe(0)
  })

  test('sparseByKeys skips absent releases via release-keys/current and registers new writes atomically', async () => {
    const fake = resetFakeFirestore()
    fake.seed('releases', key, {
      key,
      title: 'Piranesi',
      author: 'Susanna Clarke',
      originalLanguage: 'en',
      format: 'book',
      language: 'fr',
    })
    const keys = [key, ...Array.from({ length: 49 }, (_, i) => `absent-${i}--author--book--fr`)]

    // First call lazily backfills `release-keys/current`.
    startFakeRequest()
    const first = await ReleaseQuery.sparseByKeys(keys)
    expect(first.size).toBe(1)
    expect(first.get(key)?.title).toBe(BookTitle('Piranesi'))

    // Steady-state sparse lookup over 50 keys reads 1 index doc + 1 existing release (not 50).
    startFakeRequest()
    const readsBefore = { docReads: fake.docReads, queryReads: fake.queryReads }
    const again = await ReleaseQuery.sparseByKeys(keys)
    expect(again.size).toBe(1)
    expect(fake.docReads - readsBefore.docReads).toBe(2)
    expect(fake.queryReads - readsBefore.queryReads).toBe(0)

    // Saving a new release registers its key in `release-keys/current` atomically.
    const secondKey = releaseKeyOf('Dune', 'Frank Herbert', 'book', 'fr')
    await ReleaseCommand.saveWatch({
      key: secondKey,
      title: BookTitle('Dune'),
      author: AuthorName('Frank Herbert'),
      originalLanguage: 'en',
      format: 'book',
      language: 'fr',
      checkedAt: new Date('2026-12-01'),
    })

    startFakeRequest()
    const readsAfter = { docReads: fake.docReads, queryReads: fake.queryReads }
    const updated = await ReleaseQuery.sparseByKeys([key, secondKey, ...keys.slice(1)])
    expect(updated.size).toBe(2)
    expect(updated.get(secondKey)?.title).toBe(BookTitle('Dune'))
    // 1 index doc + 2 existing releases (49 absent keys skipped).
    expect(fake.docReads - readsAfter.docReads).toBe(3)
    expect(fake.queryReads - readsAfter.queryReads).toBe(0)
  })

  test('new releases kept side by side share the index write, and every one shows', async () => {
    const fake = resetFakeFirestore()
    startFakeRequest()
    // Builds `release-keys/current`.
    await ReleaseQuery.sparseByKeys(['absent-1', 'absent-2'])
    const identities = Array.from({ length: 8 }, (_, index) => ({
      key: releaseKeyOf(`Tome ${index}`, 'Frank Herbert', 'book', 'fr'),
      title: BookTitle(`Tome ${index}`),
      author: AuthorName('Frank Herbert'),
      originalLanguage: 'en' as const,
      format: 'book' as const,
      language: 'fr' as const,
    }))
    const before = fake.transactions.length

    await Promise.all(identities.map((identity) => ReleaseCommand.keep(identity)))

    const indexWrites = fake.transactions
      .slice(before)
      .flat()
      .filter((write) => write.ref.collectionPath === 'release-keys')
    expect(indexWrites.length).toBeGreaterThan(0)
    expect(indexWrites.length).toBeLessThanOrEqual(2)
    startFakeRequest()
    const shown = await ReleaseQuery.sparseByKeys(identities.map((identity) => identity.key))
    expect(shown.size).toBe(8)

    // One already kept never reads the index.
    startFakeRequest()
    const readsBefore = fake.docReads
    await ReleaseCommand.keep(identities[0])
    expect(fake.docReads - readsBefore).toBe(1)
  })
})
