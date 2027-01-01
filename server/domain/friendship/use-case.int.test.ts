import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { ReaderBlock, SentInvitation } from '~/domain/friendship/types'
import type { UserId } from '~/domain/shared/types'
import type { WishId } from '~/domain/wish/types'
import {
  fakeDb,
  type FakeFirestore,
  inConcurrentFakeRequests,
  resetFakeFirestore,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
const signed: string[] = []
mock.module('~/system/object-store', () => ({
  objectStore: () => ({
    downloadUrl: async (path: string) => {
      signed.push(path)
      return 'https://fake.store/cover'
    },
  }),
}))

const pushed: { title: string; body: string; link?: string }[] = []
mock.module('~/system/apns', () => ({
  Apns: {
    send: async (_device: unknown, message: { title: string; body: string; link?: string }) => {
      pushed.push(message)
      return 'sent'
    },
  },
}))

const { FriendshipCommand } = await import('~/domain/friendship/command')
const { FriendshipQuery } = await import('~/domain/friendship/query')
const { FriendshipUseCase } = await import('~/domain/friendship/use-case')
const { KnownStoryCommand } = await import('~/domain/known-story/command')
const { NotificationCommand } = await import('~/domain/notification/command')
const { DeviceToken } = await import('~/domain/notification/primitives')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader' as UserId
const friend = 'friend' as UserId
const now = new Date('2026-10-15T16:00:00Z')
const yesterday = new Date('2026-10-14T16:00:00Z')
let fake: FakeFirestore
let shelved = 0

const shelve = (owner: UserId, title: string, favorite = false) => {
  shelved += 1
  fake.seed('books', `book-${shelved}`, {
    id: `book-${shelved}`,
    userId: owner,
    title,
    authors: ['Dan Simmons'],
    format: 'book',
    media: ['print'],
    genre: 'science-fiction',
    subgenres: [],
    narrators: [],
    language: 'fr',
    status: 'read',
    hidden: false,
    addedAt: yesterday,
    ...(favorite ? { favorite: true, favoritedAt: yesterday } : {}),
  })
}

beforeEach(() => {
  fake = resetFakeFirestore()
  shelved = 0
  fake.seed('friendships', 'friend--reader', {
    id: 'friend--reader',
    userIds: [friend, reader],
    since: yesterday,
  })
  fake.seed('users', friend, { userId: friend, firstName: 'Camille' })
  fake.seed('chosen-covers', 'current', { entries: '{}', updatedAt: yesterday })
  shelve(reader, 'Hypérion')
  shelve(reader, 'La Chute d’Hypérion')
  shelve(friend, 'Endymion', true)
  shelve(friend, 'L’Éveil d’Endymion')
  shelve(friend, 'Ilium')
})

describe('the friends’ hearts, asked for together', () => {
  /** The dashboard's news and Découvrir's shelf, each as its own request.
   *  Each scans the friendships and the reader's library — one document and
   *  two —, the shelf their known stories too, and reads the friend's projection of their hearts; the first one
   *  finds none and builds it from the friend's shelf and saga opinions —
   *  three documents and none. */
  const favorites = () => FriendshipUseCase.recentFavorites(reader, now)
  const recommendations = () => FriendshipUseCase.recommendations(reader, now)
  const reads = () => ({ queries: fake.queryReads, docs: fake.queriedDocs })

  test('one after the other, only the first reads the friend’s library', async () => {
    const before = reads()

    const [hearts] = await inConcurrentFakeRequests([favorites])
    await inConcurrentFakeRequests([recommendations])

    expect(hearts).toHaveLength(1)
    expect(fake.queryReads - before.queries).toBe(2 + 2 + 3)
    expect(fake.queriedDocs - before.docs).toBe(1 + 2 + 3 + (1 + 2))
  })

  test('once built, neither reads the friend’s library', async () => {
    await inConcurrentFakeRequests([favorites])
    const before = reads()

    await inConcurrentFakeRequests([favorites])
    await inConcurrentFakeRequests([recommendations])

    // `favorites` hits the cached `names` tier (1 friendships query);
    // `recommendations` upgrades to the shelf tier once (friendships + library).
    expect(fake.queryReads - before.queries).toBe(1 + 3)
    expect(fake.queriedDocs - before.docs).toBe(1 + (1 + 2))
  })

  test('sent together, they read each library once between them', async () => {
    fake.answerQueriesAfter(10)
    const before = reads()

    await inConcurrentFakeRequests<unknown>([recommendations, favorites])

    expect(fake.queryReads - before.queries).toBe(5)
    expect(fake.queriedDocs - before.docs).toBe(1 + 2 + 3)
  })

  /** The news asks only the names of the reader's books, the shelf the books
   *  themselves: asked first, the names cannot wait on a read not yet begun,
   *  and are read beside it — two of the reader's documents more, a seventh of
   *  their weight. */
  test('sent together, the names asked first are read beside the library', async () => {
    fake.answerQueriesAfter(10)
    const before = reads()

    await inConcurrentFakeRequests<unknown>([favorites, recommendations])

    expect(fake.queryReads - before.queries).toBe(6)
    expect(fake.queriedDocs - before.docs).toBe(1 + 2 + 3 + 2)
  })
})

describe('the book in progress on the reader’s shelf', () => {
  const seedReading = (id: string, title: string, dates: Record<string, Date>) =>
    fake.seed('books', id, {
      id,
      userId: reader,
      title,
      authors: ['Donato Carrisi'],
      format: 'audiobook',
      media: [],
      subgenres: [],
      narrators: [],
      language: 'fr',
      status: 'reading',
      hidden: false,
      addedAt: yesterday,
      ...dates,
    })

  // The recording listened to leads, though the other one's status was put
  // right later — as on the reader's own dashboard.
  test('is the one last listened to, not the one last marked started', async () => {
    seedReading('listened', 'Le Chuchoteur', {
      startedAt: new Date('2026-10-01T20:00:00Z'),
      listenedAt: new Date('2026-10-15T12:00:00Z'),
      updatedAt: new Date('2026-10-15T12:00:00Z'),
    })
    seedReading('put-right', 'Interférence Système', {
      startedAt: new Date('2026-10-15T15:00:00Z'),
      listenedAt: new Date('2026-10-02T20:00:00Z'),
      updatedAt: new Date('2026-10-15T15:00:00Z'),
      statusChangedAt: new Date('2026-10-15T15:00:00Z'),
    })

    const shelf = await FriendshipUseCase.ownShelf(reader)

    expect(shelf.reading.map((book) => String(book.title))).toEqual([
      'Le Chuchoteur',
      'Interférence Système',
    ])
  })
})

describe('a friend’s book taken onto the reader’s shelf', () => {
  test('takes the cover the friend’s page draws, the one they chose included', async () => {
    fake.seed('books', 'chosen', {
      id: 'chosen',
      userId: friend,
      title: 'Fondation',
      authors: ['Isaac Asimov'],
      format: 'book',
      media: ['print'],
      subgenres: [],
      narrators: [],
      language: 'fr',
      status: 'read',
      hidden: false,
      addedAt: yesterday,
      publishedCoverUrl: 'https://covers.example/published.jpg',
      chosenCover: { source: 'url', url: 'https://covers.example/chosen.jpg' },
    })

    const copy = await FriendshipUseCase.copyBook(reader, friend, 'chosen' as never, 'to-read')

    expect(copy).toMatchObject({ publishedCoverUrl: 'https://covers.example/chosen.jpg' })
  })
})

describe('a friend’s wishlist', () => {
  const wish = (owner: UserId, title: string, wishedAt: Date, origin: object) =>
    fake.seed('wishes', `${owner}--${title}`, {
      id: `${owner}--${title}`,
      userId: owner,
      title,
      authors: ['Dan Simmons'],
      format: 'book',
      origin,
      wishedAt,
    })

  test('lists the latest wished first, by kind of origin alone', async () => {
    wish(friend, 'Olympos', yesterday, { kind: 'friend', label: 'Hugo', friendId: 'hugo' })
    wish(friend, 'Carrion Comfort', now, { kind: 'award', label: 'Prix Bram Stoker' })
    wish(reader, 'Drood', now, { kind: 'scan' })

    const wishes = await FriendshipUseCase.wishes(reader, friend)

    expect(wishes?.map((wish) => String(wish.title))).toEqual(['Carrion Comfort', 'Olympos'])
    expect(wishes?.map((wish) => wish.origin)).toEqual([{ kind: 'award' }, { kind: 'friend' }])
  })

  test('leaves out what the friend told known since', async () => {
    wish(friend, 'Olympos', yesterday, { kind: 'scan' })
    wish(friend, 'Carrion Comfort', now, { kind: 'scan' })
    await KnownStoryCommand.tell(
      friend,
      { title: BookTitle('Olympos'), authors: [AuthorName('Dan Simmons')] },
      'read',
      undefined,
      now,
    )

    const wishes = await FriendshipUseCase.wishes(reader, friend)

    expect(wishes?.map((wish) => String(wish.title))).toEqual(['Carrion Comfort'])
  })

  test('never says who recommended a book to the friend', async () => {
    wish(friend, 'Olympos', now, { kind: 'scan', label: 'Altharic' })
    const id = `${friend}--Olympos`
    fake.seed('wishes', id, {
      ...fake.data('wishes', id),
      recommendation: { recommenderName: 'Marie', comment: 'Lis-le.' },
    })

    const wishes = await FriendshipUseCase.wishes(reader, friend)

    expect(wishes).toHaveLength(1)
    expect(wishes?.[0]).not.toHaveProperty('recommendation')
    expect(wishes?.[0]?.origin).toEqual({ kind: 'scan' })
  })

  test('is nobody’s business but a friend’s', async () => {
    wish(friend, 'Olympos', yesterday, { kind: 'scan' })

    expect(await FriendshipUseCase.wishes('stranger' as UserId, friend)).toBeUndefined()
  })
})

describe('a friend’s wish described for its page', () => {
  test('is nobody’s business but a friend’s', async () => {
    fake.seed('wishes', 'olympos', {
      id: 'olympos',
      userId: friend,
      title: 'Olympos',
      authors: ['Dan Simmons'],
      format: 'book',
      origin: { kind: 'scan' },
      wishedAt: now,
    })

    expect(
      await FriendshipUseCase.describeWish('stranger' as UserId, friend, 'olympos' as WishId, 'fr'),
    ).toBe('not-found')
  })

  test('is not found off the friend’s list', async () => {
    fake.seed('wishes', 'drood', {
      id: 'drood',
      userId: reader,
      title: 'Drood',
      authors: ['Dan Simmons'],
      format: 'book',
      origin: { kind: 'scan' },
      wishedAt: now,
    })

    expect(await FriendshipUseCase.describeWish(reader, friend, 'drood' as WishId, 'fr')).toBe(
      'not-found',
    )
  })
})

describe('a friend’s friends', () => {
  const third = 'third' as UserId
  const stranger = 'stranger' as UserId
  const befriend = (one: UserId, other: UserId) =>
    fake.seed('friendships', `${one}--${other}`, {
      id: `${one}--${other}`,
      userIds: [one, other],
      since: yesterday,
    })

  test('the reader’s own friends first, then the others, each with the id to reach them by', async () => {
    befriend(friend, third)
    befriend(friend, stranger)
    befriend(reader, third)
    fake.seed('users', third, {
      userId: third,
      firstName: 'Zoé',
      avatar: { kind: 'hero', hero: 'alice' },
    })
    fake.seed('users', stranger, {
      userId: stranger,
      firstName: 'Alex',
      avatar: { kind: 'photo', url: 'https://x' },
    })

    const people = await FriendshipUseCase.friendsOfFriend(reader, friend)

    expect(people).toEqual([
      {
        userId: third,
        firstName: 'Zoé',
        avatar: { kind: 'hero', hero: 'alice' },
        mutual: true,
        invited: false,
      },
      { userId: stranger, firstName: 'Alex', mutual: false, invited: false },
    ])
  })

  test('a stranger’s friends are refused', async () => {
    befriend(stranger, third)
    expect(await FriendshipUseCase.friendsOfFriend(reader, stranger)).toBe('not-friends')
  })
})

describe('inviting a friend’s friend', () => {
  const margaux = 'margaux' as UserId
  const stranger = 'stranger' as UserId
  const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000)
  const invite = (person: UserId, at = now) =>
    FriendshipUseCase.inviteFriendOfFriend(reader, friend, person, 'fr', at)
  const sentTo = (person: UserId) =>
    fake.snapshot('sent-invitations').get(`reader~${person}`) as SentInvitation | undefined
  const invitedBy = (userId: UserId, at: Date) => FriendshipQuery.invitedBy(userId, at)

  beforeEach(async () => {
    pushed.length = 0
    fake.seed('friendships', 'friend--margaux', {
      id: 'friend--margaux',
      userIds: [friend, margaux],
      since: yesterday,
    })
    fake.seed('users', reader, { userId: reader, firstName: 'Alix' })
    fake.seed('users', margaux, { userId: margaux, firstName: 'Margaux', language: 'en' })
    await NotificationCommand.registerDevice(margaux, DeviceToken('ab'.repeat(32)), 'production')
  })

  test('pushes the reader’s invitation once, in the recipient’s language, opening it', async () => {
    expect(await FriendshipUseCase.inviteFriendOfFriend(reader, friend, margaux, 'fr', now)).toBe(
      'sent',
    )
    expect(await FriendshipUseCase.inviteFriendOfFriend(reader, friend, margaux, 'fr', now)).toBe(
      'sent',
    )

    expect(pushed).toHaveLength(1)
    expect(pushed[0].title).toBe('Alix')
    expect(pushed[0].body).toBe('Let’s share our libraries. We both know Camille.')
    expect(pushed[0].link).toMatch(/^shiori:\/\/invite\/[A-Z0-9]{8}$/)
    const people = await FriendshipUseCase.friendsOfFriend(reader, friend, now)
    expect(people).toContainEqual(expect.objectContaining({ userId: margaux, invited: true }))
  })

  test('pushes it again to the same person once a day has passed, never sooner', async () => {
    const later = new Date(now.getTime() + 23 * 3_600_000)
    const nextDay = new Date(now.getTime() + 24 * 3_600_000)

    expect(await invite(margaux, now)).toBe('sent')
    expect(await invite(margaux, later)).toBe('sent')
    expect(pushed).toHaveLength(1)
    expect(await invite(margaux, nextDay)).toBe('sent')

    expect(pushed).toHaveLength(2)
    expect(pushed[1].link).toBe(pushed[0].link)
    expect(sentTo(margaux)?.pushedAt).toEqual(nextDay)
  })

  test('keeps both people invited at once, and pushes one asked twice at once only once', async () => {
    fake.seed('friendships', 'friend--stranger', {
      id: 'friend--stranger',
      userIds: [friend, stranger],
      since: yesterday,
    })

    await Promise.all([invite(margaux), invite(margaux), invite(stranger)])

    expect(pushed).toHaveLength(1)
    expect(sentTo(margaux)?.code).not.toBe(sentTo(stranger)?.code)
  })

  test('one person taking theirs up leaves the others’ waiting, and the link whole', async () => {
    fake.seed('friendships', 'friend--stranger', {
      id: 'friend--stranger',
      userIds: [friend, stranger],
      since: yesterday,
    })
    const link = await FriendshipCommand.invite(reader, now)
    await invite(margaux)
    await invite(stranger)

    await FriendshipCommand.accept(margaux, sentTo(margaux)?.code ?? '', now)

    expect(await FriendshipUseCase.receivedInvitations(margaux, now)).toEqual([])
    expect(await FriendshipUseCase.receivedInvitations(stranger, now)).toHaveLength(1)
    expect((await FriendshipCommand.invite(reader, now)).code).toBe(link.code)
  })

  test('opens for the person it was sent to alone', async () => {
    await invite(margaux)

    expect(await FriendshipCommand.accept(stranger, sentTo(margaux)?.code ?? '', now)).toBe(
      'not-found',
    )
    expect(await FriendshipUseCase.receivedInvitations(margaux, now)).toHaveLength(1)
  })

  test('waits for an answer, naming who sent it and the friend they share, for a week', async () => {
    await invite(margaux)

    const waiting = await FriendshipUseCase.receivedInvitations(margaux, now)
    expect(waiting).toMatchObject([
      { userId: reader, firstName: 'Alix', sharedFriendName: 'Camille' },
    ])
    expect(waiting[0].expiresAt).toEqual(inDays(7))
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(7))).toEqual([])
    expect(await FriendshipCommand.accept(margaux, waiting[0].code, inDays(7))).toBe('expired')
  })

  test('no longer names a shared friend who is not the recipient’s any more', async () => {
    await invite(margaux)
    await FriendshipCommand.remove(margaux, friend)

    const [waiting] = await FriendshipUseCase.receivedInvitations(margaux, now)
    expect(waiting.userId).toBe(reader)
    expect(waiting.sharedFriendName).toBeUndefined()
  })

  test('refused, it is gone and the sender quiet for thirty days, without being told', async () => {
    await invite(margaux)
    expect(await FriendshipCommand.refuse(margaux, reader, now)).toBe('refused')

    expect(await FriendshipUseCase.receivedInvitations(margaux, now)).toEqual([])
    expect(await invitedBy(reader, now)).toEqual([margaux])
    // Lapsed for the sender, who sends another: it says sent, nothing arrives.
    expect(await invitedBy(reader, inDays(8))).toEqual([])
    expect(await invite(margaux, inDays(29))).toBe('sent')
    expect(pushed).toHaveLength(1)
    expect(await invitedBy(reader, inDays(29))).toEqual([margaux])
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(29))).toEqual([])
    // The quiet one does not appear by itself once the month is over.
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(31))).toEqual([])

    expect(await invite(margaux, inDays(31))).toBe('sent')
    expect(pushed).toHaveLength(2)
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(31))).toHaveLength(1)
  })

  test('a blocked sender is never heard again, nor told', async () => {
    await invite(margaux)
    expect(await FriendshipCommand.block(margaux, reader, now)).toBe('blocked')

    expect(await FriendshipUseCase.receivedInvitations(margaux, now)).toEqual([])
    expect(await invite(margaux, inDays(60))).toBe('sent')
    expect(pushed).toHaveLength(1)
    expect(await invitedBy(reader, inDays(60))).toEqual([margaux])
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(60))).toEqual([])
    expect(await FriendshipUseCase.blockedReaders(margaux)).toEqual([
      { userId: reader, firstName: 'Alix', since: now },
    ])
  })

  test('no link opens a library between a reader and the one they blocked', async () => {
    await invite(margaux)
    await FriendshipCommand.block(margaux, reader, now)
    const theirs = await FriendshipCommand.invite(reader, now)
    const mine = await FriendshipCommand.invite(margaux, now)

    expect(await FriendshipCommand.accept(margaux, theirs.code, now)).toBe('not-found')
    expect(await FriendshipCommand.accept(reader, mine.code, now)).toBe('not-found')
    expect(await FriendshipQuery.areFriends(reader, margaux)).toBe(false)
  })

  test('unblocked, they can invite again at once, what they sent meanwhile forgotten', async () => {
    await invite(margaux)
    await FriendshipCommand.block(margaux, reader, now)
    await invite(margaux, inDays(2))
    await FriendshipCommand.unblock(margaux, reader)

    expect(await FriendshipUseCase.blockedReaders(margaux)).toEqual([])
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(2))).toEqual([])
    expect(await invite(margaux, inDays(2))).toBe('sent')
    expect(pushed).toHaveLength(2)
    expect(await FriendshipUseCase.receivedInvitations(margaux, inDays(2))).toHaveLength(1)
  })

  test('inviting somebody blocked lifts the block, so they can take it up', async () => {
    await invite(margaux)
    await FriendshipCommand.block(margaux, reader, now)

    await FriendshipUseCase.inviteFriendOfFriend(margaux, friend, reader, 'fr', now)

    const [waiting] = await FriendshipUseCase.receivedInvitations(reader, now)
    expect(await FriendshipCommand.accept(reader, waiting.code, now)).toMatchObject({
      userIds: [margaux, reader],
    })
  })

  test('two invitations that cross end together with the first taken up', async () => {
    await invite(margaux)
    await FriendshipUseCase.inviteFriendOfFriend(margaux, friend, reader, 'fr', now)

    await FriendshipCommand.accept(margaux, sentTo(margaux)?.code ?? '', now)

    expect(fake.snapshot('sent-invitations').size).toBe(0)
  })

  test('a friendship made meanwhile is seen where the invitation is stored', async () => {
    fake.seed('friendships', 'margaux--reader', {
      id: 'margaux--reader',
      userIds: [margaux, reader],
      since: now,
    })
    expect(await FriendshipCommand.sendTo(reader, margaux, friend, now)).toBe('already-friends')
    expect(sentTo(margaux)).toBeUndefined()
  })

  test('refuses and blocks nobody who never invited the reader', async () => {
    expect(await FriendshipCommand.refuse(margaux, reader, now)).toBe('not-found')
    expect(await FriendshipCommand.block(margaux, reader, now)).toBe('not-found')
    expect(fake.snapshot('reader-blocks').size).toBe(0)
  })

  test('an account deleted takes what it sent, received, blocked, and was blocked by', async () => {
    const block = (userId: UserId, blockedId: UserId): ReaderBlock => ({
      userId,
      blockedId,
      since: now,
    })
    await invite(margaux)
    await FriendshipUseCase.inviteFriendOfFriend(margaux, friend, reader, 'fr', now)
    fake.seed('reader-blocks', 'reader~stranger', block(reader, stranger))
    fake.seed('reader-blocks', 'stranger~reader', block(stranger, reader))
    fake.seed('reader-blocks', 'stranger~margaux', block(stranger, margaux))

    await FriendshipCommand.deleteAllForUser(reader)

    expect(fake.snapshot('sent-invitations').size).toBe(0)
    expect([...fake.snapshot('reader-blocks').keys()]).toEqual(['stranger~margaux'])
  })

  test('costs one query when nothing waits, the cost of every opening of the app', async () => {
    const before = { docs: fake.docReads, queries: fake.queryReads }
    await FriendshipUseCase.receivedInvitations(margaux, now)
    expect(fake.docReads - before.docs).toBe(0)
    expect(fake.queryReads - before.queries).toBe(1)
  })

  test('refuses a stranger’s friends, a stranger, and the reader’s own friend', async () => {
    fake.seed('friendships', 'margaux--stranger', {
      id: 'margaux--stranger',
      userIds: [margaux, stranger],
      since: yesterday,
    })
    expect(await FriendshipUseCase.inviteFriendOfFriend(reader, margaux, stranger, 'fr', now)).toBe(
      'not-friends',
    )
    expect(await FriendshipUseCase.inviteFriendOfFriend(reader, friend, stranger, 'fr', now)).toBe(
      'not-found',
    )
    expect(await FriendshipUseCase.inviteFriendOfFriend(reader, friend, reader, 'fr', now)).toBe(
      'already-friends',
    )
    expect(pushed).toEqual([])
  })
})

describe('the friends’ page', () => {
  const saga = 'hyperion--dan-simmons'
  const volume = (id: string, number: number, fields: Record<string, unknown> = {}) =>
    fake.seed('books', id, {
      id,
      userId: friend,
      title: `Hypérion ${number}`,
      authors: ['Dan Simmons'],
      format: 'book',
      media: ['print'],
      genre: 'science-fiction',
      subgenres: [],
      narrators: [],
      language: 'fr',
      status: 'read',
      finishedAt: new Date(yesterday.getTime() - number * 86_400_000),
      hidden: false,
      addedAt: yesterday,
      coverPath: `covers/${id}.jpg`,
      series: { id: `${saga}~fr`, saga, name: 'Hypérion', volume: number, kind: 'main' },
      ...fields,
    })

  beforeEach(() => {
    signed.length = 0
    fake.seed('users', friend, { userId: friend, firstName: 'Camille' })
    fake.seed('chosen-covers', 'current', { entries: '{}', updatedAt: yesterday })
    fake.seed('series-opinions', `${friend}~${saga}`, {
      userId: friend,
      seriesId: saga,
      favorite: true,
    })
    volume('v1', 1)
    volume('v2', 2)
    volume('v3', 3, { status: 'reading', startedAt: yesterday, finishedAt: undefined })
    volume('v4', 4, { status: 'to-read', finishedAt: undefined })
    volume('v5', 5, { finishedAt: undefined })
  })

  test('signs the covers its rails show, once each, and none of a hearted saga’s other volumes', async () => {
    const shelf = await FriendshipUseCase.friendsShelf(reader)

    expect(shelf.reading.map(({ book }) => String(book.id))).toEqual(['v3'])
    expect(shelf.finished.map(({ book }) => String(book.id))).toEqual(['v1', 'v2'])
    expect(shelf.pile.map(({ book }) => String(book.id))).toEqual(['v4'])
    expect(shelf.reading[0]?.friendName).toBe('Camille')
    expect(String(shelf.reading[0]?.book.coverUrl)).toBe('https://fake.store/cover')
    expect([...signed].sort()).toEqual([
      'covers/v1.jpg',
      'covers/v2.jpg',
      'covers/v3.jpg',
      'covers/v4.jpg',
    ])
  })

  // The saga hearted stands on no card of the page: its volumes liked are drawn.
  test('draws the volumes liked of a hearted saga', async () => {
    volume('v1', 1, { rating: 4, ratedAt: now })
    volume('v2', 2, { rating: 3, ratedAt: now })
    volume('v5', 5, { finishedAt: undefined, favorite: true, rating: 5, favoritedAt: yesterday })
    const [docs, queries] = [fake.docReads, fake.queryReads]
    const shelf = await FriendshipUseCase.friendsShelf(reader, [friend])

    // `book-3` is the friend's hearted book outside the saga, seeded above.
    expect(shelf.liked.map(({ book }) => String(book.id))).toEqual(['book-3', 'v5', 'v1'])
    expect(shelf.favorites.map(({ book }) => String(book.id))).toEqual(['book-3'])
    // The friend's profile (shared between name, library version, and series
    // opinions), the reader's library version, and the single shared
    // chosen-covers index (down from 4 doc reads); four scans.
    expect([fake.docReads - docs, fake.queryReads - queries]).toEqual([3, 4])
  })

  // Several friends: `liked` takes turns across them so the rail fills without
  // adding a single Firestore scan beyond reading each friend's shelf once.
  test('fills liked by turns across friends within the same scan budget', async () => {
    const second = 'second-friend' as UserId
    const yesterdayLater = new Date(yesterday.getTime() + 3_600_000)
    const twoDaysAgo = new Date(yesterday.getTime() - 86_400_000)
    const threeDaysAgo = new Date(yesterday.getTime() - 2 * 86_400_000)
    fake.seed('friendships', `${reader}--${second}`, {
      id: `${reader}--${second}`,
      userIds: [reader, second],
      since: yesterday,
    })
    fake.seed('users', second, { userId: second, firstName: 'Léo' })
    volume('v1', 1, { rating: 4, ratedAt: now, finishedAt: now })
    volume('v5', 5, { favorite: true, favoritedAt: twoDaysAgo, finishedAt: twoDaysAgo })
    fake.seed('books', 'leo-1', {
      id: 'leo-1',
      userId: second,
      title: 'Silo',
      authors: ['Hugh Howey'],
      format: 'book',
      media: ['print'],
      genre: 'science-fiction',
      subgenres: [],
      narrators: [],
      language: 'fr',
      status: 'read',
      rating: 4.5,
      ratedAt: yesterdayLater,
      finishedAt: yesterdayLater,
      hidden: false,
      addedAt: yesterdayLater,
      coverPath: 'covers/leo-1.jpg',
    })
    fake.seed('books', 'leo-2', {
      id: 'leo-2',
      userId: second,
      title: 'Piranesi',
      authors: ['Susanna Clarke'],
      format: 'book',
      media: ['print'],
      genre: 'fantasy',
      subgenres: [],
      narrators: [],
      language: 'fr',
      status: 'read',
      rating: 4,
      ratedAt: threeDaysAgo,
      finishedAt: threeDaysAgo,
      hidden: false,
      addedAt: threeDaysAgo,
      coverPath: 'covers/leo-2.jpg',
    })
    const [docs, queries] = [fake.docReads, fake.queryReads]
    const shelf = await FriendshipUseCase.friendsShelf(reader)

    // All five fit under the ten-book cap, ordered newest first:
    // v1 (now), leo-1 (yesterday + 1h), book-3 (yesterday), v5 (twoDaysAgo), leo-2 (threeDaysAgo).
    expect(shelf.liked.map(({ friendId, book }) => `${friendId}:${book.id}`)).toEqual([
      `${friend}:v1`,
      `${second}:leo-1`,
      `${friend}:book-3`,
      `${friend}:v5`,
      `${second}:leo-2`,
    ])
    // 1 friendships scan + 1 reader shelf scan + 2×(shared books + series opinions).
    expect(fake.queryReads - queries).toBe(6)
    // 2 friend profiles (shared between names, library versions, and series
    // opinions) + reader's library version + 1 chosen-covers index (down from 6).
    expect(fake.docReads - docs).toBe(4)
  })

  test('reads nothing of a friend when none is chosen', async () => {
    const before = fake.queryReads
    const shelf = await FriendshipUseCase.friendsShelf(reader, ['stranger' as UserId])

    expect(shelf).toEqual({ reading: [], favorites: [], liked: [], finished: [], pile: [] })
    expect(fake.queryReads - before).toBe(1)
    expect(signed).toEqual([])
  })
})
