import type { TimeZone } from '~/domain/analytics/types'
import { AnalyticsUseCase } from '~/domain/analytics/use-case'
import { AuthorQuery } from '~/domain/author/query'
import type { AuthorKey, PortraitUrl } from '~/domain/author/types'
import type { EditionOffer } from '~/domain/awaited-edition/types'
import { AwaitedEditionUseCase, type AwaitOutcome } from '~/domain/awaited-edition/use-case'
import {
  coverSourcesOf,
  isLikedBook,
  isLovedBook,
  isOnShelf,
  lastAddedOf,
  lastDroppedOf,
  lastFinishedOf,
  likedDateOf,
  outsideHeartedSagas,
  seriesRatingsOf,
  SHELF_STATUSES,
  shelfDateOf,
  shelfKeyOf,
  shelfKeysOf,
  shelfOrder,
  shelfPageOf,
  shelvedOf,
} from '~/domain/book/business-rules'
import { BookQuery } from '~/domain/book/query'
import type {
  Book,
  BookFormat,
  BookId,
  BookLanguage,
  BookMedium,
  BookView,
  Genre,
  ReadingStatus,
  ShelfBook,
  StarRating,
  TaggedSubgenre,
} from '~/domain/book/types'
import { BookUseCase } from '~/domain/book/use-case'
import type { ReleaseFormat } from '~/domain/discovery/types'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import {
  type FriendPick,
  friendPicksOf,
  friendSagaStateOf,
  inReadingOrder,
  invitationAlertOf,
  mergedRail,
  mostRecentOf,
  newestFavoritesFirst,
  opinionsOf,
  railByTurns,
  railDates,
  recentHeartsOf,
  subgenreOf,
} from '~/domain/friendship/business-rules'
import { FriendshipCommand } from '~/domain/friendship/command'
import { FriendshipQuery } from '~/domain/friendship/query'
import type {
  BlockedReader,
  Friend,
  FriendBookOpinions,
  FriendOfFriend,
  FriendOpinion,
  ReceivedInvitation,
} from '~/domain/friendship/types'
import { KnownStoryQuery } from '~/domain/known-story/query'
import { NotificationUseCase } from '~/domain/notification/use-case'
import { ReleaseQuery } from '~/domain/release/query'
import type { ReleaseView } from '~/domain/release/types'
import type { DescribeRefusal } from '~/domain/release/use-case'
import { SeriesOpinionQuery } from '~/domain/series-opinion/query'
import { type FollowedSaga, followedSagasOf, genreOf } from '~/domain/series/business-rules'
import type { SagaKey, SeriesId, SeriesName, SeriesState } from '~/domain/series/types'
import type { Language } from '~/domain/shared/language'
import { Count, PersonName } from '~/domain/shared/primitives'
import { lovedFirst, lovedRankOf } from '~/domain/shared/rating'
import type { AuthorName, Count as CountValue, UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import type { Avatar } from '~/domain/user/types'
import { newestFirst, sharedWishOf } from '~/domain/wish/business-rules'
import { WishQuery } from '~/domain/wish/query'
import type { Wish, WishId } from '~/domain/wish/types'
import { WishUseCase } from '~/domain/wish/use-case'
import { createLogger } from '~/system/logger'

const logger = createLogger('friendship')

/** Who somebody is to another reader: a first name, and the hero or colour they
 *  wear. A photo is never carried: it is theirs. */
const faceOf = (userId: UserId, profile?: { firstName: string; avatar?: Avatar }) => ({
  userId,
  firstName: profile?.firstName,
  ...(profile?.avatar && profile.avatar.kind !== 'photo' ? { avatar: profile.avatar } : {}),
})

/** How many of a shelf a profile shows. A friend's profile is a glance at what
 *  they are reading, not a second library to browse: a pile of four hundred
 *  would take a page of its own, and the point of the screen is the handful at
 *  the top of it. */
const SHELF_SHOWN = 30
/** How many books a preview rail carries, every friend together. */
const FRIENDS_RAIL_SHOWN = 20
/** How many books « Ils ont aimé » carries, matching Découvrir's rail. */
const FRIENDS_LIKED_SHOWN = 10

/** One saga a friend is reading, as their own books describe it.
 *
 *  Taken from the books and nothing else. The catalogue is never exposed here:
 *  it is a shared document about the world, and what a friend is entitled to see
 *  is what somebody chose to put on their shelf. So this says "four volumes of
 *  Dune", never "four of fourteen". */
export type FriendSaga = {
  id: string
  /** The edition, for the reader's own shelf to open it on its page. */
  seriesId: SeriesId
  /** The saga, whatever the language. */
  saga: SagaKey
  name: SeriesName
  author?: AuthorName
  language?: BookLanguage
  ownedCount: CountValue
  /** Hearted by its owner. A hearted saga stands for its volumes among the
   *  favourites, which then do not list them again one by one. */
  favorite: boolean
  /** When its owner hearted it. Absent on a saga not hearted, and on a heart
   *  given before the date was kept. */
  favoritedAt?: Date
  /** Its owner's stars for the saga as a whole. Absent on a saga not rated. */
  rating?: StarRating
  genre?: Genre
  subgenre?: TaggedSubgenre
  /** Its volumes on the shelf, in reading order, for a strip of covers.
   *  Carried by a hearted saga and by the sagas of the book in progress
   *  touched last, of the last book finished and of the last book hearted —
   *  the recent activity draws those — and empty on any other: each cover is
   *  a signed URL. On a
   *  page of their sagas, every saga carries them. */
  volumes: FriendBook[]
  /** The latest day one of its volumes was shelved on: what their sagas are
   *  ordered and cut into months by, as the reader's own Series tab. */
  shelvedAt: Date
  /** Where they stand on it, read off their own volumes. */
  state: Exclude<SeriesState, 'unfollowed'>
}

/** A book on a friend's shelf, with whether the reader already owns the
 *  story — the "Chez vous" badge, matched on the shelf key the imports use. */
export type FriendBook = BookView & { inLibrary: boolean }

/** A friend's shelf, as the profile screen draws it — and the reader's own,
 *  drawn the same way, so what they are shown of it is what their friends see. */
export type FriendProfile = {
  userId: UserId
  firstName?: string
  reading: FriendBook[]
  pile: FriendBook[]
  /** The hearted books a hearted saga does not already stand for. */
  favorites: FriendBook[]
  sagas: FriendSaga[]
  /** The book they finished most recently, when one carries its date. */
  lastFinished?: FriendBook
  /** The books they finished, the most recent first, those with a date only. */
  finished: FriendBook[]
  /** The book they dropped most recently. */
  lastDropped?: FriendBook
  /** The book they shelved most recently. */
  lastAdded?: FriendBook
  /** How many books their library shows — every one they share, the
   *  dropped ones aside, as the reader's own Library tab. */
  bookCount: CountValue
  /** How many books they finished since January 1st, as the friends list
   *  counts them. */
  readThisYear: CountValue
}

/** The friends' page: each rail every chosen friend's books together, the
 *  most recent first, with whose each book is. */
export type FriendsShelf = {
  reading: FriendsShelfEntry[]
  favorites: FriendsShelfEntry[]
  /** Hearted or given four stars or more. */
  liked: FriendsShelfEntry[]
  finished: FriendsShelfEntry[]
  pile: FriendsShelfEntry[]
}
export type FriendsShelfEntry = { friendId: UserId; friendName?: string; book: FriendBook }

/** A heart one friend gave lately, as the dashboard shows it: a saga or a
 *  book, whose, and when. */
export type FriendFavorite = {
  friendId: UserId
  friendName?: string
  favoritedAt: Date
  book?: FriendBook
  /** Carries its first volume only, as the cover its tile draws. */
  saga?: FriendSaga
}

/** How far back a friend's heart is still news on the dashboard: the window
 *  the recent activity of a profile keeps. */
const FAVORITES_RECENT_MS = 30 * 24 * 60 * 60 * 1000

/** How many of them the dashboard shows. */
const FAVORITES_SHOWN = 12

/** A friend's books are judged on their own heart and stars alone: no saga
 *  lends a volume its verdict, since no cover of theirs draws one. */
const NO_SAGA_VERDICT: ReadonlyMap<SagaKey, { favorite?: boolean }> = new Map()

/** A friend who loves something, by first name. */
export type FriendLover = { userId: UserId; firstName?: string }

/** Something the reader's friends love, as Découvrir shows it: who loves it,
 *  the newest heart first, and whether enough of them do to flame it. */
export type FriendLoved<Item> = Omit<FriendPick<Item>, 'friendIds'> & { friends: FriendLover[] }

/** An author the friends' hearts name, with their face when the author
 *  catalogue has one. */
export type LovedAuthor = { key: AuthorKey; name: AuthorName; portraitUrl?: PortraitUrl }

/** What the reader's friends love and the reader does not hold: the books,
 *  the sagas — each carrying its first volume, as the cover its tile draws —
 *  and the authors. */
export type FriendRecommendations = {
  books: FriendLoved<FriendBook>[]
  sagas: FriendLoved<FriendSaga>[]
  authors: FriendLoved<LovedAuthor>[]
}

/** Whether a friend's book can be taken as an audiobook: Audible sells it in
 *  its language, sells none, or could not be asked — in which case the reader
 *  is left to decide, as before anybody asked. */
type AudioAvailability = 'available' | 'unavailable' | 'unknown'

/** How many of each Découvrir shows. */
const RECOMMENDATIONS_SHOWN = 20

/** One page of a friend's library or of their sagas, and whether more follow. */
export type FriendLibraryPage = { books: FriendBook[]; hasMore: boolean }
export type FriendSagaPage = { sagas: FriendSaga[]; hasMore: boolean }

/** The statuses a book copied from a friend may land in: on the pile, or
 *  straight among the books read, for a reader who had already read it. */
type CopiedStatus = Extract<ReadingStatus, 'to-read' | 'read'>

export namespace FriendshipUseCase {
  /** The reader's friends, named. One scan of the friendships and one batched
   *  read of the profiles behind them — never a read per row. */
  export const friends = async (userId: UserId): Promise<Friend[]> => {
    const friendships = await FriendshipQuery.all(userId)
    const others = friendships.map((friendship) => ({
      friendship,
      userId: friendship.userIds.find((member) => member !== userId),
    }))
    const ids = others.flatMap((entry) => (entry.userId ? [entry.userId] : []))
    const [profiles, shelves] = await Promise.all([
      UserQuery.profilesOf(ids),
      AnalyticsUseCase.sharedShelves(ids),
    ])
    return others
      .flatMap((entry) =>
        entry.userId
          ? [
              {
                userId: entry.userId,
                firstName: profiles.get(entry.userId)?.firstName,
                ...(profiles.get(entry.userId)?.avatar?.kind === 'photo'
                  ? {}
                  : { avatar: profiles.get(entry.userId)?.avatar }),
                since: entry.friendship.since,
                shelf: shelves.get(entry.userId),
              },
            ]
          : [],
      )
      .sort((left, right) => (left.firstName ?? '').localeCompare(right.firstName ?? ''))
  }

  /** The people a friend shares with, the reader aside: the reader's own
   *  friends among them first, then the others, each group by first name, the
   *  others marked when an invitation of the reader's to them still stands.
   *  Answers `'not-friends'` for anybody the reader is not friends with. */
  export const friendsOfFriend = async (
    userId: UserId,
    friendId: UserId,
    now = new Date(),
  ): Promise<FriendOfFriend[] | 'not-friends'> => {
    const [mine, theirs, invited] = await Promise.all([
      FriendshipQuery.friendsOf(userId),
      FriendshipQuery.friendsOf(friendId),
      FriendshipQuery.invitedBy(userId, now),
    ])
    if (!mine.includes(friendId)) return 'not-friends'
    const others = theirs.filter((id) => id !== userId)
    const profiles = await UserQuery.profilesOf(others)
    return others
      .map((id) => {
        const mutual = mine.includes(id)
        return {
          ...faceOf(id, profiles.get(id)),
          mutual,
          invited: !mutual && invited.includes(id),
        }
      })
      .sort(
        (left, right) =>
          Number(right.mutual) - Number(left.mutual) ||
          (left.firstName ?? '').localeCompare(right.firstName ?? ''),
      )
  }

  /** Invite somebody a friend shares with, by a push in their language.
   *
   *  The invitation is theirs alone. Asking again for the same person sends it
   *  again, once a day at most; sooner, or when they refused it lately or
   *  blocked the reader, nothing leaves and the answer is still `'sent'`.
   *  Answers `'not-friends'` when the friend is not the reader's, `'not-found'`
   *  when the person is not the friend's, and `'already-friends'` for the
   *  reader's own friend or the reader. */
  export const inviteFriendOfFriend = async (
    userId: UserId,
    friendId: UserId,
    personId: UserId,
    language: Language,
    now = new Date(),
  ): Promise<'sent' | 'not-friends' | 'not-found' | 'already-friends'> => {
    const [mine, theirs] = await Promise.all([
      FriendshipQuery.friendsOf(userId),
      FriendshipQuery.friendsOf(friendId),
    ])
    if (!mine.includes(friendId)) return 'not-friends'
    if (personId === userId || mine.includes(personId)) return 'already-friends'
    if (!theirs.includes(personId)) return 'not-found'
    const sending = await FriendshipCommand.sendTo(userId, personId, friendId, now)
    if (sending === 'already-friends') return 'already-friends'
    if (sending.outcome === 'quiet') return 'sent'
    const { invitation } = sending
    const [names, languages] = await Promise.all([
      UserQuery.namesOf([userId, friendId]),
      UserQuery.languagesOf([personId]),
    ])
    try {
      await NotificationUseCase.notify(personId, {
        kind: 'invitation',
        ...invitationAlertOf(
          languages.get(personId) ?? language,
          names.get(userId),
          names.get(friendId),
        ),
        link: `shiori://invite/${invitation.code}`,
      })
    } catch (error) {
      // The invitation stands: the push is how it travels, and a failed one is
      // logged rather than undone, the reader free to send the link instead.
      logger.warn('invitation push failed', { error, to: personId })
    }
    return 'sent'
  }

  /** The invitations waiting for the reader's answer, the latest first, each
   *  with who sent it and the friend they share while that friend is still the
   *  reader's. */
  export const receivedInvitations = async (
    userId: UserId,
    now = new Date(),
  ): Promise<ReceivedInvitation[]> => {
    const waiting = await FriendshipQuery.awaitingAnswerOf(userId, now)
    if (waiting.length === 0) return []
    const mine = await FriendshipQuery.friendsOf(userId)
    const shared = waiting
      .map((invitation) => invitation.sharedFriendId)
      .filter((id) => mine.includes(id))
    const profiles = await UserQuery.profilesOf([
      ...new Set([...waiting.map((invitation) => invitation.userId), ...shared]),
    ])
    return waiting.map((invitation) => ({
      code: invitation.code,
      ...faceOf(invitation.userId, profiles.get(invitation.userId)),
      sharedFriendName: shared.includes(invitation.sharedFriendId)
        ? profiles.get(invitation.sharedFriendId)?.firstName
        : undefined,
      sentAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
    }))
  }

  /** Whom the reader blocked, the latest first. */
  export const blockedReaders = async (userId: UserId): Promise<BlockedReader[]> => {
    const blocked = await FriendshipQuery.blocksOf(userId)
    if (blocked.length === 0) return []
    const profiles = await UserQuery.profilesOf(blocked.map((block) => block.blockedId))
    return blocked.map(({ blockedId, since }) => ({
      ...faceOf(blockedId, profiles.get(blockedId)),
      since,
    }))
  }

  /** One friend's statistics page, worked out from the books they share only.
   *  Answers `'not-friends'` for anybody the reader is not friends with, as
   *  `profile` does, so a stranger cannot tell a refusal from no account. */
  export const statistics = async (
    userId: UserId,
    friendId: UserId,
    timeZone: TimeZone,
  ): Promise<Awaited<ReturnType<typeof AnalyticsUseCase.sharedStatistics>> | 'not-friends'> => {
    if (!(await FriendshipQuery.areFriends(userId, friendId))) return 'not-friends'
    return AnalyticsUseCase.sharedStatistics(friendId, timeZone)
  }

  /** What one friend is reading.
   *
   *  Answers `'not-friends'` for anybody the reader is not friends with, which
   *  is also the answer for an id that names nobody: a stranger must not be able
   *  to tell an account that refused them from one that does not exist.
   *
   *  A book marked "do not share" is absent from every one of these lists; the
   *  books that are here carry what their owner wrote of them. */
  export const profile = async (
    userId: UserId,
    friendId: UserId,
  ): Promise<FriendProfile | 'not-friends'> => {
    if (!(await FriendshipQuery.areFriends(userId, friendId))) return 'not-friends'
    const [owned, shelf] = await Promise.all([
      BookQuery.shelfKeys(userId),
      sharedShelfOf(friendId, SHELF_SHOWN),
    ])
    return marked(shelf, (book) => ownsStory(owned, book))
  }

  /** The friends' page: what the chosen friends are reading, have liked, have
   *  finished and mean to read, each rail their books together, the most
   *  recent first. The reading carousel asks for all books in progress. With
   *  several friends shown, `liked` fills by turns across friends up to ten
   *  books (ordered newest first) so the rail fills even with few friends
   *  without crowding anyone out; the other preview rails show one book per
   *  friend.
   *  No friend chosen means every friend. An id that is not a
   *  friend is left out, so a stranger's shelf never comes through.
   *
   *  Reads each chosen friend's shared books and saga opinions once, their
   *  names in one batch, and no paid call. Only the books the rails keep have
   *  their covers signed: a friend's sagas, counts and other lists, which the
   *  friend's own profile shows, are neither built nor signed here. */
  export const friendsShelf = async (
    userId: UserId,
    friendIds: readonly UserId[] = [],
    allReading = false,
  ): Promise<FriendsShelf> => {
    const everyone = await FriendshipQuery.friendsOf(userId)
    const chosen =
      friendIds.length === 0 ? everyone : everyone.filter((id) => friendIds.includes(id))
    if (chosen.length === 0)
      return { reading: [], favorites: [], liked: [], finished: [], pile: [] }
    const readingLimit = allReading ? Number.POSITIVE_INFINITY : FRIENDS_RAIL_SHOWN
    const [owned, names, shelves] = await Promise.all([
      BookQuery.shelfKeys(userId),
      UserQuery.namesOf(chosen),
      Promise.all(
        chosen.map((friendId) => sharedRailsOf(friendId, FRIENDS_RAIL_SHOWN, readingLimit)),
      ),
    ])
    const rail = (
      list: (shelf: SharedRails) => ShelfBook[],
      dateOf: (book: ShelfBook) => Date | undefined,
      limit = FRIENDS_RAIL_SHOWN,
    ) =>
      mergedRail(
        shelves.map((shelf) => ({ friendId: shelf.userId, books: list(shelf) })),
        dateOf,
        limit,
      )
    // Several friends shown: one book each on reading, finished and pile so no
    // friend fills them; `liked` takes turns across friends up to ten books,
    // ordered newest first, matching Découvrir's rail.
    const oneEach = shelves.length > 1
    const railOf = (
      list: (shelf: SharedRails) => ShelfBook[],
      dateOf: (book: ShelfBook) => Date | undefined,
    ) => rail((shelf) => (oneEach ? mostRecentOf(list(shelf), dateOf) : list(shelf)), dateOf)
    const rails = {
      reading: allReading
        ? rail((shelf) => shelf.reading, railDates.reading, readingLimit)
        : railOf((shelf) => shelf.reading, railDates.reading),
      favorites: railOf((shelf) => shelf.favorites, railDates.favorites),
      liked: railByTurns(
        shelves.map((shelf) => ({ friendId: shelf.userId, books: shelf.liked })),
        railDates.liked,
        FRIENDS_LIKED_SHOWN,
      ),
      finished: railOf((shelf) => shelf.finished, railDates.finished),
      pile: railOf((shelf) => shelf.pile, railDates.pile),
    }
    // A book on two rails — in progress and hearted — is signed once.
    const kept = [
      ...new Map(
        Object.values(rails).flatMap((entries) => entries.map(({ book }) => [book.id, book])),
      ).values(),
    ]
    const signed = new Map((await withEditionCovers(kept)).map((book) => [book.id, book] as const))
    const entriesOf = (entries: readonly { friendId: UserId; book: ShelfBook }[]) =>
      entries.map(({ friendId, book }): FriendsShelfEntry => {
        const view = signed.get(book.id) ?? book
        return {
          friendId,
          friendName: names.get(friendId),
          book: { ...view, inLibrary: ownsStory(owned, view) },
        }
      })
    return {
      reading: entriesOf(rails.reading),
      favorites: entriesOf(rails.favorites),
      liked: entriesOf(rails.liked),
      finished: entriesOf(rails.finished),
      pile: entriesOf(rails.pile),
    }
  }

  /** The reader's own shelf exactly as a friend sees it: the books marked "do
   *  not share" left out, a hearted saga standing for its volumes. Uncut, since
   *  it is the reader's to read through and to send on in full. */
  export const ownShelf = async (userId: UserId): Promise<FriendProfile> =>
    marked(await sharedShelfOf(userId), () => true)

  /** What each friend who keeps the same story said of it, for the foot of
   *  the reader's own page: their stars, heart and note, the oldest first, as
   *  a conversation reads. A friend who said nothing of it — no stars, no
   *  heart, no note — is not among them, nor a copy marked "do not share".
   *
   *  Read cost: the reader's book (one document), their friendships (one
   *  query), the friends' copies of that exact title (one query per thirty
   *  friends, reading only the copies found), and the profiles of the friends
   *  who said something (one batched read) — never a friend's whole library. */
  export const opinionsOn = async (userId: UserId, bookId: BookId): Promise<FriendOpinion[]> => {
    const [story, friendIds] = await Promise.all([
      BookQuery.storyOf(userId, bookId),
      FriendshipQuery.friendsOf(userId),
    ])
    if (!story) return []
    return signedOpinionsOf(await BookQuery.sharedCopiesOf(friendIds, story))
  }

  /** The same conversation under a friend's book: what every friend who keeps
   *  the story said of it, that friend among them, and the reader's own note
   *  when they keep it too, with its day, to set it among them. Nothing for a
   *  stranger's book or a copy marked "do not share".
   *
   *  Read cost: the friend's book (one document), the reader's friendships
   *  (one query), the copies of that exact title the friends and the reader
   *  keep (one query per thirty readers), and the profiles of the friends who
   *  said something (one batched read). */
  export const opinionsOnFriendBook = async (
    userId: UserId,
    friendId: UserId,
    bookId: BookId,
  ): Promise<FriendBookOpinions> => {
    const [story, friendIds] = await Promise.all([
      BookQuery.sharedStoryOf(friendId, bookId),
      FriendshipQuery.friendsOf(userId),
    ])
    if (!story || !friendIds.includes(friendId)) return { opinions: [] }
    const copies = await BookQuery.sharedCopiesOf([...friendIds, userId], story, userId)
    const mine = copies
      .filter((copy) => copy.userId === userId && copy.note !== undefined)
      .map((copy) => ({
        note: copy.note,
        notedAt: copy.notedAt ?? copy.finishedAt ?? copy.addedAt,
      }))
      .toSorted((a, b) => b.notedAt.getTime() - a.notedAt.getTime())[0]
    const opinions = await signedOpinionsOf(copies.filter((copy) => copy.userId !== userId))
    return { opinions, ...mine }
  }

  /** One book of a friend's shelf, for the read-only page a row opens. Null
   *  for a stranger's book, a book that does not exist and a book marked "do
   *  not share" alike. The reader's own shelf opens the same page, previewing
   *  what their friends are shown. */
  export const book = async (
    userId: UserId,
    friendId: UserId,
    bookId: BookId,
  ): Promise<FriendBook | undefined> => {
    if (!(await canRead(userId, friendId))) return undefined
    const [book, owned] = await Promise.all([
      BookQuery.sharedById(friendId, bookId),
      BookQuery.shelfKeys(userId),
    ])
    if (!book) return undefined
    const [drawn] = await withEditionCoversOver([book])
    return { ...(drawn ?? book), inLibrary: ownsStory(owned, book) }
  }

  /** A friend's wishlist — or the reader's own, previewed — the latest wished
   *  first, each wish without whom or what it came from. Undefined for a
   *  stranger. A story they said since that they know is wished for no more, here
   *  as on their own list. One friendship read, then one read per wish (500 at
   *  most) and per story known. */
  export const wishes = async (viewerId: UserId, ownerId: UserId): Promise<Wish[] | undefined> => {
    if (!(await canRead(viewerId, ownerId))) return undefined
    const [wishes, known] = await Promise.all([
      WishQuery.byUser(ownerId),
      KnownStoryQuery.standIns(ownerId),
    ])
    const answered = shelfKeysOf(known)
    return newestFirst(wishes)
      .filter((wish) => !answered.has(shelfKeyOf(wish.title, wish.authors[0])))
      .map(sharedWishOf)
  }

  /** One of a friend's wishes described for its page, as the reader's own
   *  are: the shared release, kept for every reader. Not found for a
   *  stranger, or a wish not on the friend's list. */
  export const describeWish = async (
    viewerId: UserId,
    ownerId: UserId,
    id: WishId,
    appLanguage: Language,
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    if (!(await canRead(viewerId, ownerId))) return 'not-found'
    return WishUseCase.describe(viewerId, id, appLanguage, new Date(), ownerId)
  }

  /** One page of a friend's library — or of the reader's own, previewed —
   *  as their own Library tab draws it: newest first on the day each book was
   *  shelved, the dropped books left out unless asked for, the ones marked "do
   *  not share" never. `loved` keeps their "Coups de cœur" by the floor the
   *  reader's own holds (`isLovedBook`), `liked` what the "Ils ont aimé" rail
   *  stands for, hearted or four stars and more: both on the friend's own
   *  verdict alone, as their covers draw it, never their saga's stars, and
   *  whatever the status. `format` keeps one format alone, as the pills over
   *  the reader's own "Livres" do. Null for a stranger. */
  export const libraryPage = async (
    viewerId: UserId,
    ownerId: UserId,
    page: { limit: number; after?: BookId },
    view: { status?: ReadingStatus; loved?: boolean; liked?: boolean; format?: BookFormat },
  ): Promise<FriendLibraryPage | undefined> => {
    if (!(await canRead(viewerId, ownerId))) return undefined
    const [books, owned] = await Promise.all([
      BookQuery.shared(ownerId),
      BookQuery.shelfKeys(viewerId),
    ])
    const statuses = view.status
      ? [view.status]
      : view.loved || view.liked
        ? undefined
        : // All but the dropped books, which have their own filter — the
          // reader's own Library tab does the same.
          SHELF_STATUSES
    const kept = books.filter(
      (book) =>
        (!statuses || statuses.includes(book.status)) &&
        (!view.format || book.format === view.format) &&
        (!view.loved || isLovedBook(book, NO_SAGA_VERDICT)) &&
        (!view.liked || isLikedBook(book)),
    )
    const { books: shown, hasMore } = shelfPageOf(shelvedOf(kept), page.limit, page.after)
    const signed = await withEditionCovers(shown)
    return {
      books: signed.map((book) => ({ ...book, inLibrary: ownsStory(owned, book) })),
      hasMore,
    }
  }

  /** One page of a friend's sagas — or of the reader's own, previewed — as
   *  their own Series tab draws them: the saga shelved last first, each with
   *  every volume on the shelf as a cover — or, `loved`, the sagas they
   *  hearted or rated, hearts first and then five stars down to one. `after`
   *  is the id of the last saga of the previous page. Null for a stranger. */
  export const sagaPage = async (
    viewerId: UserId,
    ownerId: UserId,
    page: { limit: number; after?: string },
    view: { state?: SeriesState; loved?: boolean } = {},
  ): Promise<FriendSagaPage | undefined> => {
    if (!(await canRead(viewerId, ownerId))) return undefined
    const [books, favoriteSagas, ratings, owned] = await Promise.all([
      BookQuery.shared(ownerId),
      favoriteSagasOf(ownerId),
      sagaRatingsOf(ownerId),
      BookQuery.shelfKeys(viewerId),
    ])
    const newestFirst = (left: FollowedSaga<Book>, right: FollowedSaga<Book>) =>
      sagaShelvedAt(right).getTime() - sagaShelvedAt(left).getTime() ||
      left.name.localeCompare(right.name)
    const kept = followedSagasOf(books).filter(
      (saga) => !view.state || friendSagaStateOf(saga.books) === view.state,
    )
    const sagas = (
      view.loved
        ? lovedFirst(
            kept,
            (saga) =>
              lovedRankOf({
                favorite: favoriteSagas.has(saga.saga),
                rating: ratings.get(saga.saga),
              }),
            newestFirst,
          )
        : kept.sort(newestFirst)
    ).map((saga) => ({ saga, id: saga.id as string }))
    const start = page.after ? sagas.findIndex(({ id }) => id === page.after) + 1 : 0
    const shown = sagas.slice(start, start + page.limit)
    const volumes = await Promise.all(
      shown.map(({ saga }) => withEditionCovers(inReadingOrder(saga.books))),
    )
    return {
      sagas: shown.map(({ saga }, index) =>
        friendSagaOf(
          saga,
          favoriteSagas,
          ratings,
          (volumes[index] ?? []).map((book) => ({ ...book, inLibrary: ownsStory(owned, book) })),
        ),
      ),
      hasMore: start + page.limit < sagas.length,
    }
  }

  /** One saga of a friend's shelf — or of the reader's own, previewed — with
   *  every volume of it they share, in reading order: what the saga screen
   *  draws against its catalogue when opened from their shelf, so the ring
   *  and the volumes read as theirs. Only the edition named, when one is.
   *  Null for a stranger, and for a saga they share no volume of. Whether the
   *  viewer owns each story is judged on their own volumes of the saga, not
   *  their whole library: the screen does not draw it. */
  export const saga = async (
    viewerId: UserId,
    ownerId: UserId,
    sagaKey: SagaKey,
    edition?: BookLanguage,
  ): Promise<FriendSaga | undefined> => {
    if (!(await canRead(viewerId, ownerId))) return undefined
    const [held, opinion, viewerVolumes] = await Promise.all([
      BookQuery.sharedInSaga(ownerId, sagaKey),
      SeriesOpinionQuery.of(ownerId, sagaKey),
      BookQuery.bySaga(viewerId, sagaKey),
    ])
    const [saga] = followedSagasOf(
      edition ? held.filter((book) => book.language === edition) : held,
    )
    if (!saga) return undefined
    const owned = shelfKeysOf(viewerVolumes)
    const favorites = new Map<SagaKey, Date | undefined>(
      opinion?.favorite ? [[sagaKey, opinion.favoritedAt]] : [],
    )
    const ratings = seriesRatingsOf(opinion ? [opinion] : [])
    const volumes = await withEditionCovers(inReadingOrder(saga.books))
    return friendSagaOf(
      saga,
      favorites,
      ratings,
      volumes.map((book) => ({ ...book, inLibrary: ownsStory(owned, book) })),
    )
  }

  /** Each friend's last heart of the last thirty days, a saga or a book,
   *  the newest first: the news from the people the reader shares with. Read
   *  off each friend's projection of their hearts, one batched read, and the
   *  reader's own library for the "Chez vous" badge; only the covers drawn are
   *  signed, a saga's first volume standing for it. A book marked "do not
   *  share" is never among them. */
  export const recentFavorites = async (
    userId: UserId,
    now = new Date(),
  ): Promise<FriendFavorite[]> => {
    const friendIds = await FriendshipQuery.friendsOf(userId)
    if (friendIds.length === 0) return []
    const [names, owned, shelves] = await Promise.all([
      UserQuery.namesOf(friendIds),
      BookQuery.shelfKeys(userId),
      heartShelvesOf(friendIds, now),
    ])
    const hearts = recentHeartsOf(
      shelves,
      new Date(now.getTime() - FAVORITES_RECENT_MS),
      FAVORITES_SHOWN,
    )
    const byFriend = new Map(shelves.map((shelf) => [shelf.friendId, shelf]))
    const mark = markedBy((book) => ownsStory(owned, book))
    return Promise.all(
      hearts.map(async ({ friendId, favoritedAt, book, saga }): Promise<FriendFavorite> => {
        const whose = { friendId, friendName: names.get(friendId), favoritedAt }
        if (book) {
          const [signed] = mark(await withEditionCovers([book]))
          return { ...whose, ...(signed ? { book: signed } : {}) }
        }
        const first = inReadingOrder(saga.books).slice(0, 1)
        return {
          ...whose,
          saga: friendSagaOf(
            saga,
            byFriend.get(friendId)?.favoriteSagas ?? new Map(),
            byFriend.get(friendId)?.ratings ?? new Map(),
            mark(await withEditionCovers(first)),
          ),
        }
      }),
    )
  }

  /** What the reader's friends love that the reader does not hold, for
   *  Découvrir: the books and sagas they hearted and the authors of both, the
   *  newest heart first. Held is judged on the story, whatever the format. Read
   *  off each friend's projection of their hearts, one batched read, and the
   *  reader's own library; only the covers drawn are signed, and the faces are
   *  one batched read of the author catalogue. A book marked "do not share" is
   *  never among them. */
  export const recommendations = async (
    userId: UserId,
    now = new Date(),
  ): Promise<FriendRecommendations> => {
    const friendIds = await FriendshipQuery.friendsOf(userId)
    if (friendIds.length === 0) return { books: [], sagas: [], authors: [] }
    const [names, held, known, shelves] = await Promise.all([
      UserQuery.namesOf(friendIds),
      BookQuery.shelf(userId),
      KnownStoryQuery.standIns(userId),
      heartShelvesOf(friendIds, now),
    ])
    const picks = friendPicksOf(shelves, held, known, RECOMMENDATIONS_SHOWN)
    const byFriend = new Map(shelves.map((shelf) => [shelf.friendId, shelf]))
    const loved = <Item, Shown>(pick: FriendPick<Item>, item: Shown): FriendLoved<Shown> => {
      const { friendIds, ...rest } = pick
      return {
        ...rest,
        item,
        friends: friendIds.map((id) => ({ userId: id, firstName: names.get(id) })),
      }
    }
    const unowned = markedBy(() => false)
    const [books, sagas, portraits] = await Promise.all([
      withEditionCovers(picks.books.map((pick) => pick.item)),
      Promise.all(
        picks.sagas.map((pick) => withEditionCovers(inReadingOrder(pick.item.books).slice(0, 1))),
      ),
      AuthorQuery.portraitsOf(picks.authors.map((pick) => pick.item.key)),
    ])
    const shownBooks = unowned(books)
    return {
      books: picks.books.flatMap((pick, index) => {
        const book = shownBooks[index]
        return book ? [loved(pick, book)] : []
      }),
      sagas: picks.sagas.map((pick, index) => {
        const shelf = byFriend.get(pick.friendId)
        return loved(
          pick,
          friendSagaOf(
            pick.item,
            shelf?.favoriteSagas ?? new Map(),
            shelf?.ratings ?? new Map(),
            unowned(sagas[index] ?? []),
          ),
        )
      }),
      authors: picks.authors.map((pick) => {
        const portraitUrl = portraits.get(pick.item.key)
        return loved(pick, { ...pick.item, ...(portraitUrl ? { portraitUrl } : {}) })
      }),
    }
  }

  /** Whether the reader may take a friend's book as an audiobook: a
   *  recording is, and a printed book is when Audible sells it in its
   *  language under the same title and author. Null for a stranger's book, a
   *  book that does not exist and a book marked "do not share" alike. */
  export const audio = async (
    userId: UserId,
    friendId: UserId,
    bookId: BookId,
  ): Promise<AudioAvailability | undefined> => {
    const source = await book(userId, friendId, bookId)
    if (!source) return undefined
    if (source.format === 'audiobook') return 'available'
    if (!source.language) return 'unknown'
    const recording = await DiscoveryUseCase.audioEditionOf(
      source.title,
      source.authors[0],
      source.language,
    )
    return recording === 'unreachable'
      ? 'unknown'
      : recording === 'unknown'
        ? 'unavailable'
        : 'available'
  }

  /** What the page of a friend's book offers to await: its edition in the
   *  app's language, translated or recorded — and, for a printed book already
   *  in that language, its recording.
   *  Null for a stranger's book, a book that does not exist and a book marked
   *  "do not share" alike. */
  export const editionOffer = async (
    userId: UserId,
    friendId: UserId,
    bookId: BookId,
    appLanguage: Language,
  ): Promise<EditionOffer | undefined> => {
    const source = await book(userId, friendId, bookId)
    if (!source) return undefined
    return AwaitedEditionUseCase.offerFor(userId, source, friendId, appLanguage)
  }

  /** Await a friend's book in the app's language, in one format. */
  export const awaitEdition = async (
    userId: UserId,
    friendId: UserId,
    bookId: BookId,
    format: ReleaseFormat,
    appLanguage: Language,
  ): Promise<AwaitOutcome> => {
    const source = await book(userId, friendId, bookId)
    if (!source) return 'not-found'
    return AwaitedEditionUseCase.awaitBook(userId, source, friendId, format, appLanguage)
  }

  /** Put a friend's book on the reader's own shelf.
   *
   *  Only the friend and the book are named: the record is re-read here and
   *  its catalogue facts copied, never taken from the client, as the imports
   *  do. What the friend made of it stays theirs — no status, rating, heart,
   *  note, nor their cover photo, which lives under their account. The copy
   *  remembers who it came from as its recommendation, which the reader can
   *  correct afterwards like any other.
   *
   *  `format` is how the reader takes the story in, which need not be how the
   *  friend does: a reader who never listens takes a friend's recording as a
   *  book. Across that line the facts of the other object are dropped — a
   *  running time and narrators say nothing of a printed book, a page count
   *  nothing of a recording, and each has its own house — and the volume moves
   *  to the saga of its format. A printed book taken heard takes its narrators,
   *  running time, house and cover from the recording Audible sells, when it
   *  sells one.
   *
   *  `hidden` catalogues the copy not shared from its first write, so none of
   *  the reader's own friends sees it in between. */
  export const copyBook = async (
    userId: UserId,
    friendId: UserId,
    bookId: BookId,
    status: CopiedStatus,
    format?: BookFormat,
    media?: BookMedium[],
    hidden = false,
  ): Promise<Book | 'not-found' | 'already-owned'> => {
    const source = await book(userId, friendId, bookId)
    if (!source) return 'not-found'
    if (source.inLibrary) return 'already-owned'
    const taken = format ?? source.format
    const heard = taken === 'audiobook'
    const sameMedium = heard === (source.format === 'audiobook')
    // A printed book taken heard is described by the recording Audible sells,
    // when it sells one: who reads it, how long it runs, its square cover.
    const [names, found] = await Promise.all([
      UserQuery.namesOf([friendId]),
      heard && !sameMedium && source.language
        ? DiscoveryUseCase.audioEditionOf(source.title, source.authors[0], source.language)
        : undefined,
    ])
    const firstName = names.get(friendId)
    const recording = typeof found === 'object' ? found : undefined
    return BookUseCase.add(userId, {
      title: source.title,
      authors: source.authors,
      format: taken,
      // Held the way the friend holds it, unless the reader said otherwise.
      media: media ?? (taken === source.format ? source.media : undefined),
      publisher: sameMedium ? source.publisher : recording?.publisher,
      firstPublishedIn: source.firstPublishedIn,
      synopsis: source.synopsis,
      genre: source.genre,
      subgenres: source.subgenres,
      pageCount: sameMedium ? source.pageCount : undefined,
      durationMinutes: sameMedium ? source.durationMinutes : recording?.durationMinutes,
      narrators: sameMedium ? source.narrators : (recording?.narrators ?? []),
      isbn13: source.isbn13,
      language: source.language,
      series: source.series,
      // The cover the friend's page draws (`coverSourcesOf`): the one they chose
      // included, so the copy shows what the reader saw on their shelf.
      publishedCoverUrl: recording?.coverUrl ?? coverSourcesOf(source).publishedCoverUrl,
      status,
      hidden,
      recommendation: firstName ? { recommenderName: PersonName(firstName) } : undefined,
      origin: {
        kind: 'friend',
        ...(firstName ? { friendName: PersonName(firstName) } : {}),
      },
    })
  }
}

/** One opinion per friend who said something of the copies — stars, heart
 *  or note — signed with their first name and avatar (never a photo), the
 *  oldest first, as a conversation reads. */
const signedOpinionsOf = async (copies: readonly ShelfBook[]): Promise<FriendOpinion[]> => {
  const said = copies.filter(
    (copy) => copy.rating !== undefined || copy.favorite === true || copy.note !== undefined,
  )
  if (said.length === 0) return []
  const profiles = await UserQuery.profilesOf([...new Set(said.map((copy) => copy.userId))])
  return opinionsOf(said)
    .map((opinion) => {
      const profile = profiles.get(opinion.userId)
      return {
        ...opinion,
        firstName: profile?.firstName,
        ...(profile?.avatar?.kind === 'photo' ? {} : { avatar: profile?.avatar }),
      }
    })
    .sort((left, right) => left.saidAt.getTime() - right.saidAt.getTime())
}

/** Whether `viewerId` may read `ownerId`'s shelf: a friend's, or their own,
 *  previewed as their friends see it. */
const canRead = async (viewerId: UserId, ownerId: UserId): Promise<boolean> =>
  viewerId === ownerId || (await FriendshipQuery.areFriends(viewerId, ownerId))

/** The latest day one of a saga's volumes was shelved on. */
const sagaShelvedAt = (saga: FollowedSaga<Book>): Date =>
  new Date(Math.max(...saga.books.map((book) => shelfDateOf(book).getTime())))

/** A saga as a friend sees it, with the volumes signed for it, if any. */
const friendSagaOf = (
  saga: FollowedSaga<Book>,
  favoriteSagas: ReadonlyMap<SagaKey, Date | undefined>,
  ratings: ReadonlyMap<SagaKey, StarRating>,
  volumes: FriendBook[],
): FriendSaga => {
  const genre = genreOf(saga.books)
  return {
    id: saga.id,
    seriesId: saga.id,
    saga: saga.saga,
    name: saga.name,
    author: saga.author,
    language: saga.language,
    ownedCount: Count(saga.books.length),
    favorite: favoriteSagas.has(saga.saga),
    favoritedAt: favoriteSagas.get(saga.saga),
    rating: ratings.get(saga.saga),
    genre,
    subgenre: subgenreOf(saga.books, genre),
    volumes,
    shelvedAt: sagaShelvedAt(saga),
    state: friendSagaStateOf(saga.books),
  }
}

/** Each friend's hearts as the feeds' rules read a shelf, in the order of
 *  `friendIds`: the books a heart draws, their sagas, the sagas hearted and
 *  their stars. One batched read of the projections, never their libraries. */
const heartShelvesOf = async (friendIds: readonly UserId[], now: Date) => {
  const projections = await AnalyticsUseCase.sharedHearts(friendIds, now)
  return friendIds.map((friendId) => {
    const hearts = projections.get(friendId)
    const books = hearts?.books ?? []
    return {
      friendId,
      books,
      sagas: followedSagasOf(books),
      favoriteSagas: new Map<SagaKey, Date | undefined>(
        (hearts?.favoriteSagas ?? []).map(({ saga, favoritedAt }) => [saga, favoritedAt]),
      ),
      ratings: new Map<SagaKey, StarRating>(
        (hearts?.sagaRatings ?? []).map(({ saga, rating }) => [saga, rating]),
      ),
    }
  })
}

/** The hearted sagas of a shelf, with the day of each heart. */
const favoriteSagasOf = async (ownerId: UserId): Promise<Map<SagaKey, Date | undefined>> =>
  new Map(
    (await SeriesOpinionQuery.all(ownerId))
      .filter((opinion) => opinion.favorite)
      .map((opinion) => [opinion.seriesId, opinion.favoritedAt]),
  )

/** The stars a shelf's owner gave their sagas. The opinions are scanned once
 *  per request, whichever of this and the hearts asks first. */
const sagaRatingsOf = async (ownerId: UserId): Promise<Map<SagaKey, StarRating>> =>
  seriesRatingsOf(await SeriesOpinionQuery.all(ownerId))

/** One reader's shared rails, unsigned: what they are reading, in the
 *  order of their own dashboard and Library tab, so the book their friends see
 *  in progress is the one they see first themselves; their pile, newest first;
 *  their hearts outside a hearted saga; the books they liked, a hearted saga's
 *  volumes among them since no card of the friends' page stands for it, latest
 *  verdict first; their finished books, latest first. At most `shown` per list,
 *  with a separate limit for books in progress. */
const railsOf = (
  books: readonly ShelfBook[],
  favoriteSagaIds: ReadonlySet<SagaKey>,
  shown: number,
  readingLimit: number,
) => ({
  reading: books
    .filter((book) => book.status === 'reading')
    .sort(shelfOrder)
    .slice(0, readingLimit),
  pile: books
    .filter((book) => book.status === 'to-read')
    .sort((left, right) => right.addedAt.getTime() - left.addedAt.getTime())
    .slice(0, shown),
  favorites: newestFavoritesFirst(
    books.filter((book) => book.favorite === true && outsideHeartedSagas(book, favoriteSagaIds)),
  ).slice(0, shown),
  liked: books
    .filter(isLikedBook)
    .sort((left, right) => likedDateOf(right).getTime() - likedDateOf(left).getTime())
    .slice(0, shown),
  finished: books
    .filter((book) => book.status === 'read' && book.finishedAt !== undefined)
    .sort((left, right) => (right.finishedAt?.getTime() ?? 0) - (left.finishedAt?.getTime() ?? 0))
    .slice(0, shown),
})

type SharedRails = { userId: UserId } & ReturnType<typeof railsOf>

/** The rails alone of one reader's shared shelf, for the friends' page: their
 *  books and saga hearts, nothing else read, no cover signed. */
const sharedRailsOf = async (
  ownerId: UserId,
  shown: number,
  readingLimit: number,
): Promise<SharedRails> => {
  const [books, favoriteSagas] = await Promise.all([
    BookQuery.shared(ownerId),
    favoriteSagasOf(ownerId),
  ])
  return {
    userId: ownerId,
    ...railsOf(books, new Set(favoriteSagas.keys()), shown, readingLimit),
  }
}

/** One reader's shelf as it is shared: what they are reading, most recently
 *  active first; their pile, newest first; their hearts; their sagas. At most
 *  `shown` per list, with a separate limit for books in progress. Whether the viewer owns each
 *  book is left to `marked`, so the two reads can run side by side. */
const sharedShelfOf = async (
  ownerId: UserId,
  shown = Number.POSITIVE_INFINITY,
  readingLimit = shown,
): Promise<FriendProfile> => {
  const [books, favoriteSagas, ratings, names, figures] = await Promise.all([
    BookQuery.shared(ownerId),
    favoriteSagasOf(ownerId),
    sagaRatingsOf(ownerId),
    UserQuery.namesOf([ownerId]),
    AnalyticsUseCase.sharedShelves([ownerId]),
  ])
  const favoriteSagaIds = new Set(favoriteSagas.keys())
  const {
    reading,
    pile,
    favorites,
    finished: finishedList,
  } = railsOf(books, favoriteSagaIds, shown, readingLimit)
  const finished = lastFinishedOf(books)
  const dropped = lastDroppedOf(books)
  const added = lastAddedOf(books)
  // The sagas drawn with their covers: the favourites, and those of the
  // books the recent activity leads with — the one in progress, the last
  // finished, the last hearted.
  const drawnSagaIds = new Set(
    [
      ...favoriteSagaIds,
      reading[0]?.series?.saga,
      finished?.series?.saga,
      favorites[0]?.series?.saga,
    ].filter((id): id is SagaKey => id !== undefined),
  )

  const sagas = followedSagasOf(books)
  const [
    signedReading,
    signedPile,
    signedFavorites,
    signedVolumes,
    signedFinished,
    signedDropped,
    signedAdded,
    signedFinishedList,
  ] = await Promise.all([
    withEditionCovers(reading),
    withEditionCovers(pile),
    withEditionCovers(favorites),
    Promise.all(
      sagas.map((saga) =>
        drawnSagaIds.has(saga.saga)
          ? withEditionCovers(inReadingOrder(saga.books))
          : Promise.resolve([]),
      ),
    ),
    withEditionCovers(finished ? [finished] : []),
    withEditionCovers(dropped ? [dropped] : []),
    withEditionCovers(added ? [added] : []),
    withEditionCovers(finishedList),
  ])
  const unmarked = markedBy(() => false)

  return {
    userId: ownerId,
    firstName: names.get(ownerId),
    reading: unmarked(signedReading),
    pile: unmarked(signedPile),
    favorites: unmarked(signedFavorites),
    lastFinished: unmarked(signedFinished)[0],
    lastDropped: unmarked(signedDropped)[0],
    lastAdded: unmarked(signedAdded)[0],
    finished: unmarked(signedFinishedList),
    sagas: sagas.map((saga, index) =>
      friendSagaOf(saga, favoriteSagas, ratings, unmarked(signedVolumes[index] ?? [])),
    ),
    bookCount: Count(books.filter(isOnShelf).length),
    readThisYear: Count(figures.get(ownerId)?.readThisYear ?? 0),
  }
}

/** A friend's books signed as their owner draws them, then drawn with the
 *  cover a reader picked for their edition, when one was: that cover is every
 *  reader's, while the owner's own record keeps theirs. */
const withEditionCovers = async (books: readonly Book[]): Promise<BookView[]> =>
  withEditionCoversOver(await BookQuery.withSignedCovers(books))

const withEditionCoversOver = async (books: readonly BookView[]): Promise<BookView[]> => {
  const picked = await ReleaseQuery.editionCoversOf(books)
  return books.map((book) => {
    const coverUrl = picked.get(book.id)
    return coverUrl ? { ...book, coverUrl } : book
  })
}

/** Each book saying whether the viewer already owns its story. */
const markedBy =
  (inLibrary: (book: BookView) => boolean) =>
  (books: readonly BookView[]): FriendBook[] =>
    books.map((book) => ({ ...book, inLibrary: inLibrary(book) }))

/** The shelf with each book saying whether the viewer already owns it. */
const marked = (shelf: FriendProfile, inLibrary: (book: BookView) => boolean): FriendProfile => {
  const mark = markedBy(inLibrary)
  return {
    ...shelf,
    reading: mark(shelf.reading),
    pile: mark(shelf.pile),
    favorites: mark(shelf.favorites),
    lastFinished: shelf.lastFinished && mark([shelf.lastFinished])[0],
    lastDropped: shelf.lastDropped && mark([shelf.lastDropped])[0],
    lastAdded: shelf.lastAdded && mark([shelf.lastAdded])[0],
    finished: mark(shelf.finished),
    sagas: shelf.sagas.map((saga) => ({ ...saga, volumes: mark(saga.volumes) })),
  }
}

const ownsStory = (owned: ReadonlySet<string>, book: Pick<Book, 'title' | 'authors'>): boolean =>
  owned.has(shelfKeyOf(book.title, book.authors[0]))
