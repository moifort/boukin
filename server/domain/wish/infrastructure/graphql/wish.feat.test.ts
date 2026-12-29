import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({
    downloadUrl: async () => 'https://fake.store/cover',
    removeByPrefix: async () => undefined,
  }),
}))
mock.module('~/system/identity', () => ({
  deleteAuthUser: async () => undefined,
}))

const { schema } = await import('~/domain/shared/graphql/schema')
const { BookUseCase } = await import('~/domain/book/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const alice = 'alice' as UserId
const bob = 'bob' as UserId

let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const as = (userId: UserId) => (source: string, variableValues?: Record<string, unknown>) =>
  graphql({ schema, source, contextValue: { event: {}, userId }, variableValues })

const WISH = 'id title authors format origin originLabel friendId coverUrl genre'

const piranesi = {
  title: 'Piranesi',
  authors: ['Susanna Clarke'],
  format: 'BOOK',
  language: 'EN',
  coverUrl: 'https://covers.example/piranesi.jpg',
}

const wishBook = (userId: UserId, book = piranesi, origin = 'DISCOVERY', label?: string) =>
  as(userId)(
    `mutation ($book: WishedBookInput!, $origin: WishOrigin!, $label: String) {
      wishBook(book: $book, origin: $origin, originLabel: $label) { ${WISH} }
    }`,
    { book, origin, label },
  )

const wishlist = async (userId: UserId) => {
  const result = await as(userId)(`{ wishlist { wishes { ${WISH} } awaited { id } } }`)
  expect(result.errors).toBeUndefined()
  return (result.data as { wishlist: { wishes: { title: string; origin: string }[] } }).wishlist
}

const shelve = (userId: UserId, title: string, author: string) =>
  BookUseCase.add(userId, {
    title: BookTitle(title),
    authors: [AuthorName(author)],
    status: 'to-read',
    language: 'en',
    format: 'book',
  })

/** Alice invites, Bob accepts. */
const befriend = async () => {
  const invitation = await as(alice)('mutation { inviteFriend { code } }')
  const { code } = (invitation.data as { inviteFriend: { code: string } }).inviteFriend
  await as(bob)(
    'mutation Accept($code: String!) { acceptFriendInvitation(code: $code) { userId } }',
    { code },
  )
}

describe('wishing for a book', () => {
  test('keeps a discovery on the wishlist with where it came from', async () => {
    const wished = await wishBook(bob)
    expect(wished.errors).toBeUndefined()

    expect((await wishlist(bob)).wishes).toEqual([
      expect.objectContaining({ title: 'Piranesi', origin: 'DISCOVERY', originLabel: null }),
    ])
  })

  test('keeps the genre the page gave it, for the list to be narrowed by', async () => {
    await wishBook(bob, { ...piranesi, genre: 'FANTASY' } as typeof piranesi)

    expect((await wishlist(bob)).wishes).toEqual([
      expect.objectContaining({ title: 'Piranesi', genre: 'FANTASY' }),
    ])
  })

  test('turns the one wish of a story to the format wished again, credited to where it came from then', async () => {
    await wishBook(bob, piranesi, 'DISCOVERY')
    const again = await wishBook(bob, { ...piranesi, format: 'AUDIOBOOK' }, 'AWARD', 'Hugo')

    expect(again.data).toEqual({
      wishBook: expect.objectContaining({ origin: 'AWARD', format: 'AUDIOBOOK' }),
    })
    expect((await wishlist(bob)).wishes).toHaveLength(1)
  })

  test('says the network a shared screenshot came from, for a scan alone', async () => {
    const wishFrom = (origin: string) =>
      as(bob)(
        `mutation ($book: WishedBookInput!) {
          wishBook(book: $book, origin: ${origin}, sharedOn: OTHER) { origin sharedOn }
        }`,
        { book: piranesi },
      )

    expect((await wishFrom('SCAN')).data).toEqual({
      wishBook: { origin: 'SCAN', sharedOn: 'OTHER' },
    })
    // Read back by its reader, and never told to a friend.
    await befriend()
    const readBack = await as(bob)('{ wishlist { wishes { origin sharedOn } } }')
    expect(readBack.data).toEqual({ wishlist: { wishes: [{ origin: 'SCAN', sharedOn: 'OTHER' }] } })
    const seenByAlice = await as(alice)(
      'query ($userId: UserId!) { friendWishes(userId: $userId) { origin sharedOn } }',
      { userId: bob },
    )
    expect(seenByAlice.errors).toBeUndefined()
    expect(seenByAlice.data).toEqual({ friendWishes: [{ origin: 'SCAN', sharedOn: null }] })

    expect((await wishFrom('DISCOVERY')).data).toEqual({
      wishBook: { origin: 'DISCOVERY', sharedOn: null },
    })
  })

  test('refuses a story the library holds', async () => {
    await shelve(bob, 'Piranesi', 'Susanna Clarke')

    const wished = await wishBook(bob)

    expect(wished.errors?.[0]?.extensions?.code).toBe('ALREADY_IN_LIBRARY')
  })

  test('refuses the friend origin, which goes through wishFriendBook', async () => {
    const wished = await wishBook(bob, piranesi, 'FRIEND')

    expect(wished.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  test('lets the wish go once the library holds the story', async () => {
    await wishBook(bob)
    await shelve(bob, 'Piranesi', 'Susanna Clarke')

    expect((await wishlist(bob)).wishes).toEqual([])
    expect(fake.snapshot('wishes').size).toBe(0)
  })

  test('records who recommended it, and only on the reader’s own', async () => {
    const wished = await wishBook(bob)
    const { id } = (wished.data as { wishBook: { id: string } }).wishBook
    const recommend = `mutation ($id: WishId!, $recommendation: RecommendationInput) {
      setWishRecommendation(id: $id, recommendation: $recommendation) {
        recommendation { recommenderName comment }
      }
    }`
    const recommendation = { recommenderName: 'Marie', comment: 'Lis-le.' }

    const refused = await as(alice)(recommend, { id, recommendation })
    expect(refused.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
    expect((await as(bob)(recommend, { id, recommendation })).data).toEqual({
      setWishRecommendation: { recommendation },
    })
    await befriend()
    const seenByAlice = await as(alice)(
      `query ($userId: UserId!) {
        friendWishes(userId: $userId) { title originLabel recommendation { recommenderName comment } }
      }`,
      { userId: bob },
    )
    expect(seenByAlice.errors).toBeUndefined()
    expect(seenByAlice.data).toEqual({
      friendWishes: [{ title: 'Piranesi', originLabel: null, recommendation: null }],
    })
    expect((await as(bob)(recommend, { id, recommendation: null })).data).toEqual({
      setWishRecommendation: { recommendation: null },
    })
  })

  test('takes the name and the words typed before wishing', async () => {
    const recommendation = { recommenderName: 'Marie', comment: 'Lis-le.' }
    const result = await as(bob)(
      `mutation ($recommendation: RecommendationInput) {
        wishBook(book: { title: "Silo", format: BOOK }, origin: SCAN, originLabel: "  ", recommendation: $recommendation) {
          originLabel recommendation { recommenderName comment }
        }
      }`,
      { recommendation },
    )
    expect(result.data).toEqual({ wishBook: { originLabel: 'Marie', recommendation } })
  })

  test('drops a wish, and only the reader’s own', async () => {
    const wished = await wishBook(bob)
    const { id } = (wished.data as { wishBook: { id: string } }).wishBook
    const remove = 'mutation ($id: WishId!) { removeWish(id: $id) }'

    expect((await as(alice)(remove, { id })).data).toEqual({ removeWish: false })
    expect((await as(bob)(remove, { id })).data).toEqual({ removeWish: true })
    expect((await wishlist(bob)).wishes).toEqual([])
  })
})

describe('the latest wishes', () => {
  const titled = (title: string) => ({ ...piranesi, title })
  const latest = async (userId: UserId, first?: number) => {
    const result = await as(userId)(
      'query ($first: Int) { latestWishes(first: $first) { count wishes { title } } }',
      { first },
    )
    expect(result.errors).toBeUndefined()
    return (result.data as { latestWishes: { count: number; wishes: { title: string }[] } })
      .latestWishes
  }

  test('shows the first ones and counts the whole list, reading a release only for those shown', async () => {
    for (const title of ['Piranesi', 'Klara', 'Ubik']) await wishBook(alice, titled(title))
    const before = fake.docReads
    const glimpse = await latest(alice, 2)
    expect(glimpse.count).toBe(3)
    expect(glimpse.wishes).toHaveLength(2)
    expect(fake.docReads - before).toBeLessThanOrEqual(2)
  })

  test('leaves out and does not count a story the library holds', async () => {
    await wishBook(alice, titled('Piranesi'))
    await wishBook(alice, titled('Klara'))
    await shelve(alice, 'Klara', 'Susanna Clarke')
    expect(await latest(alice)).toEqual({ count: 1, wishes: [{ title: 'Piranesi' }] })
  })

  test('is empty for a reader who wished for nothing', async () => {
    expect(await latest(bob)).toEqual({ count: 0, wishes: [] })
  })
})

describe('wishing for a friend’s book', () => {
  test('re-reads the book and names the friend, never their photo', async () => {
    await befriend()
    fake.seed('users', alice, { userId: alice, firstName: 'Alice' })
    const book = await BookUseCase.add(alice, {
      title: BookTitle('Le Grand Méchant Renard'),
      authors: [AuthorName('Benjamin Renner')],
      status: 'read',
      language: 'fr',
      format: 'bande-dessinee',
      genre: 'humor',
    })

    const wished = await as(bob)(
      `mutation ($userId: UserId!, $bookId: BookId!) { wishFriendBook(userId: $userId, bookId: $bookId) { ${WISH} } }`,
      { userId: alice, bookId: book.id },
    )

    expect(wished.errors).toBeUndefined()
    expect(wished.data).toEqual({
      wishFriendBook: expect.objectContaining({
        title: 'Le Grand Méchant Renard',
        origin: 'FRIEND',
        originLabel: 'Alice',
        friendId: alice,
        coverUrl: null,
        genre: 'HUMOR',
      }),
    })
  })

  test('refuses a stranger’s book', async () => {
    const book = await shelve(alice, 'Piranesi', 'Susanna Clarke')

    const wished = await as(bob)(
      `mutation ($userId: UserId!, $bookId: BookId!) { wishFriendBook(userId: $userId, bookId: $bookId) { id } }`,
      { userId: alice, bookId: book.id },
    )

    expect(wished.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
  })
})

describe('deleting an account', () => {
  test('takes its wishes with it', async () => {
    await wishBook(bob)

    await as(bob)('mutation { deleteAccount }')

    expect(fake.snapshot('wishes').size).toBe(0)
  })
})

describe('what is kept of a book a scan proposes', () => {
  const holdings = async (userId: UserId, title: string, author: string) => {
    const result = await as(userId)(
      `query ($title: BookTitle!, $author: AuthorName!) {
        draftHoldings(title: $title, author: $author) {
          ownedCopy { title status } wish { title } awaited { title }
        }
      }`,
      { title, author },
    )
    expect(result.errors).toBeUndefined()
    return result.data?.draftHoldings
  }

  test('is the copy on the shelf, and no wish any more', async () => {
    await wishBook(alice)
    await shelve(alice, 'Piranesi', 'Susanna Clarke')

    expect(await holdings(alice, 'Piranesi', 'Susanna Clarke')).toEqual({
      ownedCopy: { title: 'Piranesi', status: 'TO_READ' },
      wish: null,
      awaited: [],
    })
  })

  test('is the wish for that book alone', async () => {
    await wishBook(alice)
    await wishBook(alice, { ...piranesi, title: 'Station Eleven' })

    expect(await holdings(alice, 'Piranesi', 'Susanna Clarke')).toEqual({
      ownedCopy: null,
      wish: { title: 'Piranesi' },
      awaited: [],
    })
  })

  test('knows the copy by its ISBN under another title, and since when', async () => {
    // Seeded, not added: adding a book with an ISBN looks its cover up on the network.
    fake.seed('books', 'piranesi', {
      id: 'piranesi',
      userId: alice,
      title: 'Piranesi',
      authors: ['Susanna Clarke'],
      isbn13: '9781526622426',
      format: 'book',
      media: ['print'],
      subgenres: [],
      narrators: [],
      language: 'en',
      status: 'to-read',
      hidden: false,
      addedAt: new Date('2026-11-20T09:00:00Z'),
    })

    const result = await as(alice)(
      `{ draftHoldings(title: "Piranèse", author: "Susanna Clarke", isbn13: "9781526622426") {
        ownedCopy { title addedAt finishedAt }
      } }`,
    )

    expect(result.errors).toBeUndefined()
    expect(result.data?.draftHoldings).toEqual({
      ownedCopy: { title: 'Piranesi', addedAt: expect.any(String), finishedAt: null },
    })
  })

  test('costs the same reads however long the wishlist', async () => {
    const readsOf = async () => {
      const before = { docs: fake.docReads, queries: fake.queryReads }
      await holdings(alice, 'Piranesi', 'Susanna Clarke')
      return { docs: fake.docReads - before.docs, queries: fake.queryReads - before.queries }
    }
    await wishBook(alice)
    await readsOf()
    const short = await readsOf()
    for (const title of ['One', 'Two', 'Three', 'Four']) {
      await wishBook(alice, { ...piranesi, title })
    }

    expect(await readsOf()).toEqual(short)
  })

  test('is nothing of another reader’s', async () => {
    await wishBook(alice)
    await shelve(alice, 'Station Eleven', 'Emily St. John Mandel')

    const nothing = { ownedCopy: null, wish: null, awaited: [] }
    expect(await holdings(bob, 'Piranesi', 'Susanna Clarke')).toEqual(nothing)
    expect(await holdings(bob, 'Station Eleven', 'Emily St. John Mandel')).toEqual(nothing)
  })
})
