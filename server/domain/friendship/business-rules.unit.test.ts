import { describe, expect, test } from 'bun:test'
import { Subgenre } from '~/domain/book/primitives'
import {
  awaitsAnswer,
  friendPicksOf,
  friendSagaStateOf,
  inReadingOrder,
  invitationAlertOf,
  isLovedByMany,
  mergedRail,
  mostRecentOf,
  newestFavoritesFirst,
  picksPerFriend,
  railByTurns,
  railDates,
  recentHeartsOf,
  sendingOf,
  subgenreOf,
} from '~/domain/friendship/business-rules'
import type { InvitationCode, SentInvitation } from '~/domain/friendship/types'
import { SagaKey, seriesIdOf, SeriesName, VolumeNumber } from '~/domain/series/primitives'
import { AuthorName, BookTitle } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'

const day = (n: number) => new Date(Date.UTC(2026, 8, n))

describe('friendSagaStateOf', () => {
  test('reads not started, complete or in progress off the volumes on the shelf', () => {
    expect(friendSagaStateOf([{ status: 'to-read' }, { status: 'to-read' }])).toBe('not-started')
    expect(friendSagaStateOf([{ status: 'read' }, { status: 'read' }])).toBe('complete')
    expect(friendSagaStateOf([{ status: 'read' }, { status: 'to-read' }])).toBe('in-progress')
    expect(friendSagaStateOf([{ status: 'reading' }])).toBe('in-progress')
  })
})

describe('newestFavoritesFirst', () => {
  test('puts the most recently hearted first', () => {
    const favorites = [
      { title: 'old', addedAt: day(1), favoritedAt: day(2) },
      { title: 'new', addedAt: day(1), favoritedAt: day(8) },
    ]
    expect(newestFavoritesFirst(favorites).map(({ title }) => title)).toEqual(['new', 'old'])
  })

  // A heart given while cataloguing a book read years ago is not the latest.
  test('ranks a heart given after the finish on the finish day', () => {
    const favorites = [
      { title: 'read long ago', addedAt: day(1), finishedAt: day(1), favoritedAt: day(9) },
      { title: 'just finished', addedAt: day(1), finishedAt: day(8), favoritedAt: day(8) },
    ]
    expect(newestFavoritesFirst(favorites).map(({ title }) => title)).toEqual([
      'just finished',
      'read long ago',
    ])
  })

  // A heart given before the date was kept is older than any dated heart.
  test('ranks an undated heart on the book last activity, after a dated one', () => {
    const favorites = [
      { title: 'undated', addedAt: day(1), updatedAt: day(5) },
      { title: 'dated', addedAt: day(1), favoritedAt: day(9) },
      { title: 'older undated', addedAt: day(1), updatedAt: day(3) },
    ]
    expect(newestFavoritesFirst(favorites).map(({ title }) => title)).toEqual([
      'dated',
      'undated',
      'older undated',
    ])
  })
})

describe('subgenreOf', () => {
  const tagged = (label: string) => ({ label: Subgenre(label), language: 'fr' as const })

  test('reads the subgenre off a volume of the saga genre', () => {
    const books = [
      { genre: 'fantasy' as const, subgenres: [tagged('Urban fantasy')] },
      { genre: 'science-fiction' as const, subgenres: [tagged('Space opera')] },
    ]

    expect(subgenreOf(books, 'science-fiction')?.label).toBe(Subgenre('Space opera'))
  })

  test('says nothing when no volume of that genre has a subgenre', () => {
    expect(subgenreOf([{ genre: 'fantasy' as const, subgenres: [] }], 'fantasy')).toBeUndefined()
  })
})

describe('inReadingOrder', () => {
  const volume = (title: string, number: number | undefined, kind: 'main' | 'novella') => ({
    title,
    series: {
      id: seriesIdOf(SagaKey('dune--frank-herbert')),
      saga: SagaKey('dune--frank-herbert'),
      name: SeriesName('Dune'),
      volume: number === undefined ? undefined : VolumeNumber(number),
      kind,
    },
  })

  test('puts main volumes first by number, the rest after, whatever order the shelf holds them in', () => {
    const volumes = [
      volume('Les Enfants de Dune', 3, 'main'),
      volume('Une nouvelle', 1, 'novella'),
      volume('Sans numéro', undefined, 'main'),
      volume('Dune', 1, 'main'),
    ]

    expect(inReadingOrder(volumes).map((book) => book.title)).toEqual([
      'Dune',
      'Les Enfants de Dune',
      'Sans numéro',
      'Une nouvelle',
    ])
  })
})

describe('recentHeartsOf', () => {
  const alice = 'alice' as UserId
  const bob = 'bob' as UserId
  const dune = SagaKey('dune')
  const saga = (id: typeof dune) => ({ saga: id })
  const book = (title: string, favoritedAt?: Date, seriesId?: typeof dune) => ({
    title,
    favorite: true,
    favoritedAt,
    series: seriesId
      ? {
          id: seriesIdOf(seriesId),
          saga: seriesId,
          name: SeriesName('Dune'),
          volume: VolumeNumber(1),
          kind: 'main' as const,
        }
      : undefined,
  })

  test("keeps each friend's last heart, saga or book, the newest first, up to the limit", () => {
    const hearts = recentHeartsOf(
      [
        {
          friendId: alice,
          books: [book('Hypérion', day(10)), book('Vagabond', day(20))],
          sagas: [],
          favoriteSagas: new Map(),
        },
        {
          friendId: bob,
          books: [],
          sagas: [saga(dune)],
          favoriteSagas: new Map([[dune, day(15)]]),
        },
      ],
      day(1),
      2,
    )

    expect(hearts.map((heart) => heart.book?.title ?? heart.saga?.saga)).toEqual([
      'Vagabond',
      'dune',
    ])
    expect(hearts[1]?.friendId).toBe(bob)
  })

  // A friend who hearted a whole series in one evening is one tile, not ten.
  test('shows one heart per friend, the last one they gave', () => {
    const hearts = recentHeartsOf(
      [
        {
          friendId: alice,
          books: [book('Hypérion', day(10)), book('Vagabond', day(20))],
          sagas: [saga(dune)],
          favoriteSagas: new Map([[dune, day(15)]]),
        },
      ],
      day(1),
      10,
    )

    expect(hearts.map((heart) => heart.book?.title ?? heart.saga?.saga)).toEqual(['Vagabond'])
  })

  // A heart given before the window, or before its date was kept, is not news.
  test('leaves out the hearts older than the window and the undated ones', () => {
    const hearts = recentHeartsOf(
      [
        {
          friendId: alice,
          books: [book('Old', day(2)), book('Undated'), book('New', day(9))],
          sagas: [saga(dune)],
          favoriteSagas: new Map([[dune, undefined]]),
        },
      ],
      day(5),
      10,
    )

    expect(hearts.map((heart) => heart.book?.title)).toEqual(['New'])
  })

  // The hearted saga stands for its volumes, as on the friend's profile; and a
  // saga held in two languages is one heart.
  test('names a hearted saga once and none of its volumes', () => {
    const hearts = recentHeartsOf(
      [
        {
          friendId: alice,
          books: [book('Dune', day(9), dune)],
          sagas: [saga(dune), saga(dune)],
          favoriteSagas: new Map([[dune, day(8)]]),
        },
      ],
      day(1),
      10,
    )

    expect(hearts).toEqual([{ friendId: alice, favoritedAt: day(8), saga: saga(dune) }])
  })
})

describe('isLovedByMany', () => {
  // One heart is a friend's taste, however few friends the reader has.
  test('needs two friends at least, then a third of them', () => {
    expect(isLovedByMany(1, 1)).toBe(false)
    expect(isLovedByMany(1, 2)).toBe(false)
    expect(isLovedByMany(2, 2)).toBe(true)
    expect(isLovedByMany(2, 6)).toBe(true)
    expect(isLovedByMany(3, 10)).toBe(false)
    expect(isLovedByMany(4, 10)).toBe(true)
    expect(isLovedByMany(9, 30)).toBe(false)
    expect(isLovedByMany(10, 30)).toBe(true)
  })
})

describe('friendPicksOf', () => {
  const alice = 'alice' as UserId
  const bob = 'bob' as UserId
  const carol = 'carol' as UserId
  const dune = SagaKey('dune--frank-herbert')
  const duneHeard = SagaKey('dune--frank-herbert--audio')
  const book = (
    title: string,
    author: string,
    options: { favoritedAt?: Date; favorite?: boolean; seriesId?: typeof dune } = {},
  ) => ({
    title: BookTitle(title),
    authors: [AuthorName(author)],
    favorite: options.favorite ?? true,
    favoritedAt: options.favoritedAt,
    addedAt: day(1),
    series: options.seriesId
      ? {
          id: seriesIdOf(options.seriesId),
          saga: options.seriesId,
          name: SeriesName('Dune'),
          volume: VolumeNumber(1),
          kind: 'main' as const,
        }
      : undefined,
  })
  const shelf = (
    friendId: UserId,
    books: ReturnType<typeof book>[],
    favoriteSagas: [typeof dune, Date | undefined][] = [],
  ) => ({
    friendId,
    books,
    sagas: favoriteSagas.map(([id]) => ({
      saga: id,
      books: books.filter((entry) => entry.series?.saga === id),
    })),
    favoriteSagas: new Map(favoriteSagas),
  })

  test('lists the hearted books the newest heart first, up to the limit', () => {
    const picks = friendPicksOf(
      [
        shelf(alice, [
          book('Hypérion', 'Dan Simmons', { favoritedAt: day(10) }),
          book('Vagabond', 'Inoue', { favoritedAt: day(20) }),
          book('Not hearted', 'Nobody', { favorite: false }),
        ]),
        shelf(bob, [book('Fondation', 'Asimov', { favoritedAt: day(15) })]),
      ],
      [],
      [],
      2,
    )

    expect(picks.books.map((pick) => String(pick.item.title))).toEqual(['Vagabond', 'Fondation'])
    expect(picks.books[1]?.friendId).toBe(bob)
  })

  test('leaves out a hearted book named as the series whose first volume is held', () => {
    const hearted = [shelf(alice, [book('Dune', 'Frank Herbert', { favoritedAt: day(10) })])]
    const held = [book('Dune, première partie', 'Frank Herbert', { seriesId: dune })]
    expect(friendPicksOf(hearted, held, [], 2).books).toEqual([])
    expect(friendPicksOf(hearted, [], [], 2).books).toHaveLength(1)
  })

  test('leaves out a book the reader knows without one, never its author', () => {
    const hearted = [shelf(alice, [book('Silo', 'Hugh Howey', { favoritedAt: day(10) })])]
    const known = [{ title: BookTitle('Silo'), authors: [AuthorName('Hugh Howey')] }]

    const picks = friendPicksOf(hearted, [], known, 2)

    expect(picks.books).toEqual([])
    expect(picks.authors).toHaveLength(1)
  })

  // The story counts, not the format: the reader holding it heard need not
  // be told a friend loved it on paper.
  test('leaves out the stories, sagas and authors the reader holds in any format', () => {
    const picks = friendPicksOf(
      [
        shelf(
          alice,
          [
            book('Hypérion', 'Dan Simmons', { favoritedAt: day(10) }),
            book('Dune', 'Frank Herbert', { favoritedAt: day(12), seriesId: dune }),
          ],
          [[dune, day(12)]],
        ),
      ],
      [
        { title: BookTitle('Hyperion'), authors: [AuthorName('Dan Simmons')] },
        {
          title: BookTitle('Le Messie de Dune'),
          authors: [AuthorName('Frank Herbert')],
          series: {
            id: seriesIdOf(duneHeard),
            saga: duneHeard,
            name: SeriesName('Dune'),
            volume: VolumeNumber(2),
            kind: 'main',
          },
        },
      ],
      [],
      10,
    )

    // The first volume is a story of its own the reader lacks.
    expect(picks.books.map((pick) => String(pick.item.title))).toEqual(['Dune'])
    expect(picks.sagas).toEqual([])
    expect(picks.authors).toEqual([])
  })

  test('folds a thing several friends love, the copy hearted last standing for it', () => {
    const picks = friendPicksOf(
      [
        shelf(alice, [book('Hypérion', 'Dan Simmons', { favoritedAt: day(10) })]),
        shelf(bob, [book('Hyperion', 'Dan Simmons', { favoritedAt: day(18) })]),
        shelf(carol, []),
      ],
      [],
      [],
      10,
    )

    expect(picks.books).toHaveLength(1)
    expect(picks.books[0]?.friendId).toBe(bob)
    expect(picks.books[0]?.friendIds).toEqual([bob, alice])
    expect(picks.books[0]?.lovedByMany).toBe(true)
    expect(picks.authors.map((pick) => [String(pick.item.name), pick.friendIds])).toEqual([
      ['Dan Simmons', [bob, alice]],
    ])
  })

  // A saga read by one friend and heard by another is one story.
  test('folds a saga hearted read and heard into one, and names its authors', () => {
    const picks = friendPicksOf(
      [
        shelf(
          alice,
          [book('Dune', 'Frank Herbert', { favorite: false, seriesId: dune })],
          [[dune, day(5)]],
        ),
        shelf(
          bob,
          [book('Dune', 'Frank Herbert', { favorite: false, seriesId: duneHeard })],
          [[duneHeard, day(7)]],
        ),
        shelf(carol, []),
        shelf('dave' as UserId, []),
        shelf('erin' as UserId, []),
        shelf('fred' as UserId, []),
        shelf('gus' as UserId, []),
      ],
      [],
      [],
      10,
    )

    expect(picks.sagas.map((pick) => [pick.item.saga, pick.friendIds])).toEqual([
      [duneHeard, [bob, alice]],
    ])
    expect(picks.sagas[0]?.lovedByMany).toBe(false)
    expect(picks.books).toEqual([])
    expect(picks.authors.map((pick) => String(pick.item.name))).toEqual(['Frank Herbert'])
  })

  test('shows two picks per friend at most, so one busy friend does not fill the shelf', () => {
    const picks = friendPicksOf(
      [
        shelf(alice, [
          book('One', 'A', { favoritedAt: day(30) }),
          book('Two', 'B', { favoritedAt: day(29) }),
          book('Three', 'C', { favoritedAt: day(28) }),
        ]),
        shelf(bob, [book('Four', 'D', { favoritedAt: day(10) })]),
      ],
      [],
      [],
      10,
    )

    expect(picks.books.map((pick) => String(pick.item.title))).toEqual(['One', 'Two', 'Four'])
    expect(picks.authors.map((pick) => String(pick.item.name))).toEqual(['A', 'B', 'D'])
  })

  test('shows one pick per friend past five friends', () => {
    const friends = ['alice', 'bob', 'carol', 'dave', 'erin', 'fred'] as UserId[]
    const picks = friendPicksOf(
      friends.map((friendId, index) =>
        shelf(friendId, [
          book(`${friendId} new`, `${friendId} A`, { favoritedAt: day(40 - index) }),
          book(`${friendId} old`, `${friendId} B`, { favoritedAt: day(20 - index) }),
        ]),
      ),
      [],
      [],
      20,
    )

    expect(picks.books.map((pick) => String(pick.item.title))).toEqual(
      friends.map((friendId) => `${friendId} new`),
    )
  })

  test('picksPerFriend', () => {
    expect(picksPerFriend(1)).toBe(2)
    expect(picksPerFriend(5)).toBe(2)
    expect(picksPerFriend(6)).toBe(1)
  })

  test('ranks an undated heart on the last activity of what it is on', () => {
    const picks = friendPicksOf(
      [
        shelf(alice, [
          book('Undated', 'Nobody'),
          book('Dated', 'Somebody', { favoritedAt: day(3) }),
        ]),
      ],
      [],
      [],
      10,
    )

    expect(picks.books.map((pick) => String(pick.item.title))).toEqual(['Dated', 'Undated'])
  })
})

describe('mergedRail', () => {
  const book = (title: string, addedAt: Date) => ({
    title,
    status: 'to-read' as const,
    addedAt,
    updatedAt: addedAt,
    statusChangedAt: addedAt,
  })

  test("orders every friend's books by date alone, never friend by friend", () => {
    const rail = mergedRail(
      [
        { friendId: 'alice' as UserId, books: [book('A1', day(5)), book('A2', day(1))] },
        { friendId: 'carol' as UserId, books: [book('C1', day(3))] },
      ],
      railDates.pile,
      10,
    )

    expect(rail.map(({ friendId, book }) => `${friendId}:${book.title}`)).toEqual([
      'alice:A1',
      'carol:C1',
      'alice:A2',
    ])
  })

  test('keeps the most recent books when there are more than shown', () => {
    const rail = mergedRail(
      [{ friendId: 'alice' as UserId, books: [book('Old', day(1)), book('New', day(9))] }],
      railDates.pile,
      1,
    )

    expect(rail.map(({ book }) => book.title)).toEqual(['New'])
  })
})

describe('railByTurns', () => {
  const liked = (title: string, ratedAt: Date) => ({
    title,
    status: 'read' as const,
    addedAt: day(0),
    ratedAt,
  })

  test('orders the kept books newest first while keeping every friend in the cut', () => {
    const rail = railByTurns(
      [
        {
          friendId: 'alice' as UserId,
          books: [liked('A-old', day(20)), liked('A-new', day(25)), liked('A-mid', day(22))],
        },
        {
          friendId: 'bob' as UserId,
          books: [liked('B-new', day(18)), liked('B-old', day(10))],
        },
        {
          friendId: 'carol' as UserId,
          books: [liked('C-only', day(5))],
        },
      ],
      railDates.liked,
      10,
    )

    expect(rail.map(({ friendId, book }) => `${friendId}:${book.title}`)).toEqual([
      'alice:A-new',
      'alice:A-mid',
      'alice:A-old',
      'bob:B-new',
      'bob:B-old',
      'carol:C-only',
    ])
  })

  test('never lets a friend who rated a shelf in one evening crowd the others out', () => {
    const spree = Array.from({ length: 12 }, (_, index) => liked(`A${index + 1}`, day(10 + index)))
    const rail = railByTurns(
      [
        { friendId: 'alice' as UserId, books: spree },
        { friendId: 'carol' as UserId, books: [liked('C-older', day(2))] },
      ],
      railDates.liked,
      10,
    )

    expect(rail).toHaveLength(10)
    expect(rail[0]).toMatchObject({ friendId: 'alice', book: { title: 'A12' } })
    expect(rail.at(-1)).toMatchObject({ friendId: 'carol', book: { title: 'C-older' } })
  })

  test('stops at the limit, keeping the most recent friends first', () => {
    const rail = railByTurns(
      [
        { friendId: 'alice' as UserId, books: [liked('A1', day(10)), liked('A2', day(9))] },
        { friendId: 'bob' as UserId, books: [liked('B1', day(20)), liked('B2', day(19))] },
        { friendId: 'carol' as UserId, books: [liked('C1', day(15))] },
      ],
      railDates.liked,
      2,
    )

    expect(rail.map(({ friendId, book }) => `${friendId}:${book.title}`)).toEqual([
      'bob:B1',
      'carol:C1',
    ])
  })

  test('ignores empty shelves and orders a lone friend newest first', () => {
    const rail = railByTurns(
      [
        { friendId: 'empty' as UserId, books: [] },
        { friendId: 'alice' as UserId, books: [liked('Old', day(1)), liked('New', day(9))] },
      ],
      railDates.liked,
      5,
    )

    expect(rail.map(({ friendId, book }) => `${friendId}:${book.title}`)).toEqual([
      'alice:New',
      'alice:Old',
    ])
  })
})

describe('mostRecentOf', () => {
  const reading = (title: string, startedAt: Date) => ({
    title,
    status: 'reading' as const,
    addedAt: day(0),
    startedAt,
  })

  test('keeps only the book last touched', () => {
    const latest = mostRecentOf(
      [reading('Older', day(2)), reading('Latest', day(7)), reading('Middle', day(4))],
      railDates.reading,
    )

    expect(latest.map(({ title }) => title)).toEqual(['Latest'])
  })

  test('keeps nothing of an empty list', () => {
    expect(mostRecentOf([], railDates.reading)).toEqual([])
  })
})

describe('railDates.reading', () => {
  test('orders books in progress by the day they were started, not last read', () => {
    const rail = mergedRail(
      [
        {
          friendId: 'lamia' as UserId,
          books: [
            {
              title: 'Started long ago, read today',
              status: 'reading' as const,
              addedAt: day(0),
              startedAt: day(1),
              currentPageAt: day(20),
            },
          ],
        },
        {
          friendId: 'guillaume' as UserId,
          books: [
            {
              title: 'Started recently',
              status: 'reading' as const,
              addedAt: day(0),
              startedAt: day(10),
              currentPageAt: day(11),
            },
          ],
        },
      ],
      railDates.reading,
      10,
    )

    expect(rail.map(({ book }) => book.title)).toEqual([
      'Started recently',
      'Started long ago, read today',
    ])
  })
})

describe('sending an invitation to one person', () => {
  const now = day(20)
  const DAY_MS = 86_400_000
  const before = (ms: number) => new Date(now.getTime() - ms)
  const invitation = (over: Partial<SentInvitation> = {}): SentInvitation => ({
    code: 'STANDING' as InvitationCode,
    userId: 'alix' as UserId,
    to: 'camille' as UserId,
    sharedFriendId: 'paul' as UserId,
    createdAt: before(2 * DAY_MS),
    expiresAt: new Date(now.getTime() + 5 * DAY_MS),
    pushedAt: before(2 * DAY_MS),
    ...over,
  })
  const fresh = invitation({
    code: 'FRESH' as InvitationCode,
    sharedFriendId: 'lea' as UserId,
    createdAt: now,
    pushedAt: undefined,
  })

  test('sends a first one', () => {
    expect(sendingOf(undefined, false, fresh, now)).toEqual({
      outcome: 'sent',
      invitation: { ...fresh, pushedAt: now },
    })
  })

  test('sends the standing one again a day later, through the friend named this time', () => {
    const standing = invitation({ pushedAt: before(DAY_MS) })
    expect(sendingOf(standing, false, fresh, now)).toEqual({
      outcome: 'sent',
      invitation: { ...standing, sharedFriendId: fresh.sharedFriendId, pushedAt: now },
    })
  })

  test('stays quiet before the day has passed', () => {
    const standing = invitation({ pushedAt: before(DAY_MS - 1) })
    expect(sendingOf(standing, false, fresh, now)).toEqual({
      outcome: 'quiet',
      invitation: standing,
    })
  })

  test('sends a fresh one the moment the former lapses', () => {
    const lapsed = invitation({ expiresAt: now })
    expect(sendingOf(lapsed, false, fresh, now).invitation.code).toBe(fresh.code)
  })

  test('stays quiet for thirty days after a refusal, then sends a fresh one', () => {
    const refused = (ms: number) => invitation({ expiresAt: day(1), refusedAt: before(ms) })
    const quiet = sendingOf(refused(30 * DAY_MS - 1), false, fresh, now)
    expect(quiet.outcome).toBe('quiet')
    expect(quiet.invitation.refusedAt).toEqual(before(30 * DAY_MS - 1))
    const sent = sendingOf(refused(30 * DAY_MS), false, fresh, now)
    expect(sent).toEqual({ outcome: 'sent', invitation: { ...fresh, pushedAt: now } })
  })

  test('stores one already refused for a blocked sender', () => {
    expect(sendingOf(undefined, true, fresh, now)).toEqual({
      outcome: 'quiet',
      invitation: { ...fresh, refusedAt: now },
    })
  })

  test('waits for an answer until it lapses or is refused', () => {
    expect(awaitsAnswer(invitation(), now)).toBe(true)
    expect(awaitsAnswer(invitation({ expiresAt: now }), now)).toBe(false)
    expect(awaitsAnswer(invitation({ refusedAt: now }), now)).toBe(false)
  })
})

describe('the push of an invitation', () => {
  test('names the friend they share, in the recipient’s language', () => {
    expect(invitationAlertOf('fr', 'Sophie', 'Marie')).toEqual({
      title: 'Sophie',
      body: 'Je t’invite à partager nos bibliothèques. Nous avons Marie en commun.',
    })
    expect(invitationAlertOf('de', undefined, 'Marie')).toEqual({
      title: 'Jemand',
      body: 'Lass uns unsere Bibliotheken teilen. Wir kennen beide Marie.',
    })
    expect(invitationAlertOf('es', 'Sophie', undefined).body).toBe(
      'Te invito a compartir nuestras bibliotecas.',
    )
    for (const language of ['it', 'pt'] as const)
      expect(invitationAlertOf(language, 'Sophie', 'Marie').body).toContain('Marie')
  })
})
