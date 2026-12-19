import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { BookId, CoverUrl } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))
mock.module('~/domain/book/infrastructure/published-cover', () => ({
  shelfCoverOf: async () => undefined,
  publishedCoverOf: async () => undefined,
  isCoverGone: async () => false,
  isImageAt: async () => true,
  isbnCoversOf: async () => ({}),
  otherEditionCoversOf: async () => [],
}))

const { FriendshipUseCase } = await import('~/domain/friendship/use-case')
const { ReleaseUseCase } = await import('~/domain/release/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader' as UserId
const vincent = 'vincent' as UserId
const since = new Date('2026-09-01T10:00:00Z')
const theirs = 'https://covers.example/vincent.jpg' as CoverUrl
const picked = 'https://covers.example/picked.jpg' as CoverUrl
let fake: FakeFirestore
let wolf: BookId

beforeEach(() => {
  fake = resetFakeFirestore()
  const ids = [vincent, reader].toSorted()
  fake.seed('friendships', ids.join('--'), { id: ids.join('--'), userIds: ids, since })
  fake.seed('users', vincent, { userId: vincent, firstName: 'Vincent' })
  fake.seed('users', reader, { userId: reader, firstName: 'Thibaut' })
  wolf = 'wolf' as BookId
  fake.seed('books', wolf, {
    id: wolf,
    userId: vincent,
    title: 'L’Heure du loup',
    authors: ['Robert McCammon'],
    format: 'book',
    media: ['print'],
    subgenres: [],
    narrators: [],
    language: 'fr',
    status: 'reading',
    startedAt: since,
    hidden: false,
    addedAt: since,
    chosenCover: { source: 'url', url: theirs },
  })
})

// The page of a friend's book picks its edition's cover (`releaseOfEdition`,
// then `chooseReleaseCover`): every reader is drawn it from then on, the page
// as the shelf that opens it, while the friend's own record keeps theirs.
const pick = async () => {
  const key = await ReleaseUseCase.editionOf({
    title: BookTitle('L’Heure du loup'),
    author: AuthorName('Robert McCammon'),
    format: 'book',
    language: 'fr',
  })
  expect(await ReleaseUseCase.chooseCover(reader, key, picked)).toBe('chosen')
}

describe('a cover picked on a friend’s book', () => {
  test('is drawn on the book’s page', async () => {
    expect((await FriendshipUseCase.book(reader, vincent, wolf))?.coverUrl).toBe(theirs)

    await pick()

    expect((await FriendshipUseCase.book(reader, vincent, wolf))?.coverUrl).toBe(picked)
  })

  test('is drawn on the friend’s page and on the friends’ shelf that open it', async () => {
    await pick()

    const profile = await FriendshipUseCase.profile(reader, vincent)
    const shelf = await FriendshipUseCase.friendsShelf(reader, [], true)

    expect(profile === 'not-friends' ? [] : profile.reading.map((book) => book.coverUrl)).toEqual([
      picked,
    ])
    expect(shelf.reading.map((entry) => entry.book.coverUrl)).toEqual([picked])
  })

  test('leaves the friend’s own record as it was', async () => {
    await pick()

    expect((await fakeDb().collection('books').doc(wolf).get()).data()?.chosenCover).toEqual({
      source: 'url',
      url: theirs,
    })
  })
})
