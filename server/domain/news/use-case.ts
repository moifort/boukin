import { AuthorQuery } from '~/domain/author/query'
import { AuthorUseCase } from '~/domain/author/use-case'
import { isHeld, releaseOnAudible } from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { coverSourcesOf, shelfKeysOf, storiesKeptBy } from '~/domain/book/business-rules'
import { BookQuery } from '~/domain/book/query'
import { type Book, type BookFormat, DEFAULT_BOOK_LANGUAGE } from '~/domain/book/types'
import {
  narratorWatchKeyOf,
  narratorWatchOnAudible,
  todayOf,
} from '~/domain/discovery/business-rules'
import { DiscoveryQuery } from '~/domain/discovery/query'
import { RELEASE_FORMATS } from '~/domain/discovery/types'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import { FriendshipUseCase } from '~/domain/friendship/use-case'
import { KnownStoryQuery } from '~/domain/known-story/query'
import { NarratorQuery } from '~/domain/narrator/query'
import { NarratorUseCase } from '~/domain/narrator/use-case'
import {
  feedEventsOf,
  feedPageOf,
  likedEventsOf,
  mergedFeed,
  narratedWorksOf,
  recommendedEventsOf,
  releaseKeysOf,
  upcomingOf,
  wishlistReleasesOf,
  withFavoriteAuthorsOf,
  withReleaseViewsOf,
  yearReleasesOf,
} from '~/domain/news/business-rules'
import type {
  FeedEvent,
  FeedPage,
  MissingFavorites,
  NarratorNews,
  PeopleToHeart,
  UpcomingRelease,
} from '~/domain/news/types'
import { RecommendationUseCase } from '~/domain/recommendation/use-case'
import { releaseKeyOf } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { memoizedPerRequest } from '~/system/request-cache'

/** How many covers « Ils ont aimé » shows. */
const LIKED_SHOWN = 10

/** How many authors, or narrators, a card offers to heart: a rail to scroll
 *  through, not the whole list, which the Library holds. */
const PEOPLE_TO_HEART = 12

export namespace NewsUseCase {
  /** One page of what the reader's friends did lately, newest first: the
   *  friends' shared shelves read once each, the books they recommended to the
   *  reader, and the reader's own library for the "already yours" mark. */
  export const feed = async (
    userId: UserId,
    limit: number,
    after?: string,
    now = new Date(),
  ): Promise<FeedPage> => {
    const [friends, library, received] = await Promise.all([
      friendsOf(userId),
      BookQuery.shelf(userId),
      RecommendationUseCase.received(userId, {}, now),
    ])
    return feedPageOf(
      mergedFeed(feedEventsOf(friends, shelfKeysOf(library)), recommendedEventsOf(received, now)),
      limit,
      after,
    )
  }

  /** The books the reader's friends liked that the reader does not hold. The
   *  same reads as the feed, shared with it within one request. */
  export const friendsLiked = async (userId: UserId): Promise<FeedEvent[]> => {
    const [friends, library, known] = await Promise.all([
      friendsOf(userId),
      BookQuery.shelf(userId),
      KnownStoryQuery.standIns(userId),
    ])
    return likedEventsOf(friends, storiesKeptBy([...library, ...known]), LIKED_SHOWN)
  }

  /** Everything announced across the sagas the reader follows, the authors they
   *  hold and the editions they await once announced, optionally in one format. Read off the
   *  release watches the scheduled passes keep: no web lookup happens here. */
  export const upcoming = async (
    userId: UserId,
    language: Language,
    format?: BookFormat,
    now = new Date(),
  ): Promise<UpcomingRelease[]> => {
    const discoveries = await discoveriesOf(userId, language, now)
    const [{ upcoming: narrated }, awaited, library] = await Promise.all([
      narratedOf(userId, now),
      AwaitedEditionUseCase.everyAwaited(userId, now),
      BookQuery.shelf(userId),
    ])
    const waiting = awaited.filter(
      (view) => view.state !== 'available' && !isHeld(view, view.found, library),
    )
    const all = upcomingOf(discoveries, narrated, waiting, todayOf(now))
    const releases = format ? all.filter((release) => release.format === format) : all
    return withReleaseViews(releases, userId, language, now)
  }

  /** What came out since the start of the year, for the year's counts. */
  export const yearReleases = async (
    userId: UserId,
    language: Language,
    now = new Date(),
  ): Promise<UpcomingRelease[]> => {
    const discoveries = await discoveriesOf(userId, language, now)
    const { volumes, awaited, today } = await DiscoveryUseCase.yearReleases(
      userId,
      now,
      discoveries,
    )
    const authors = discoveries.map(({ format, discovery }) => ({
      format,
      rows: discovery.authors,
    }))
    return withReleaseViews(yearReleasesOf(volumes, awaited, today, authors), userId, language, now)
  }

  /** What Actualités' wish list rail shows of the editions the reader awaits:
   *  the ones still to come, then the ones out lately, then the ones already
   *  out when asked for lately (`wishlistReleasesOf`). A story the library
   *  holds is left out. Read off the release watches: no web lookup. */
  export const wishlistReleases = async (
    userId: UserId,
    language: Language,
    now = new Date(),
  ): Promise<UpcomingRelease[]> => {
    const [awaited, library] = await Promise.all([
      AwaitedEditionUseCase.everyAwaited(userId, now),
      BookQuery.shelf(userId),
    ])
    const wanted = awaited.filter((view) => !isHeld(view, view.found, library))
    return withReleaseViews(wishlistReleasesOf(wanted, todayOf(now)), userId, language, now)
  }

  /** The recordings the narrators the reader hearted lent their voice to
   *  in the last year, the newest first. Read off the shared narrator watches the
   *  quarterly pass keeps: no web lookup happens here. */
  export const narratorNews = async (userId: UserId, now = new Date()): Promise<NarratorNews[]> => {
    const recent = (await narratedOf(userId, now)).recent
    // The cover a reader picked on a recording's page is its edition's, for
    // every reader, under the key that page names it by (`releaseOfEdition`).
    const keyOf = (news: NarratorNews) =>
      releaseKeyOf(news.title, news.authors[0], 'audiobook', news.language ?? DEFAULT_BOOK_LANGUAGE)
    const picked = await ReleaseQuery.chosenCoversOf(recent.map(keyOf))
    return recent.map((news) => {
      const coverUrl = picked.get(keyOf(news))
      return coverUrl ? { ...news, coverUrl } : news
    })
  }

  /** Whom to offer a heart, among the authors and the narrators the library
   *  holds: nobody of a kind that has one already, and the library is read only
   *  while a heart is missing. */
  export const missingFavorites = async (userId: UserId): Promise<MissingFavorites> => {
    const [authors, narrators] = await Promise.all([
      AuthorQuery.favoriteKeys(userId),
      NarratorQuery.favoriteKeys(userId),
    ])
    const [authorsToHeart, narratorsToHeart] = await Promise.all([
      authors.size > 0 ? [] : AuthorUseCase.mostHeld(userId, PEOPLE_TO_HEART),
      narrators.size > 0 ? [] : NarratorUseCase.mostHeld(userId, PEOPLE_TO_HEART),
    ])
    const [ofAuthors, ofNarrators] = await Promise.all([
      withCardCover(authorsToHeart),
      withCardCover(narratorsToHeart),
    ])
    return { authors: ofAuthors, narrators: ofNarrators }
  }
}

/** These people with the cover their card is coloured by, the only one signed:
 *  selecting everybody's books would sign the covers of half a library. */
const withCardCover = async <Person extends { books: readonly Book[] }>(
  people: Person[],
): Promise<PeopleToHeart<Person>> => {
  const books = people.flatMap((person) => person.books)
  const covered = books.find((book) => {
    const { coverPath, publishedCoverUrl } = coverSourcesOf(book)
    return coverPath !== undefined || publishedCoverUrl !== undefined
  })
  if (!covered) return { people }
  const [signed] = await BookQuery.withSignedCovers([covered])
  return { people, coverUrl: signed?.coverUrl }
}

/** The reader's friends and their shared shelves, read once a request: the
 *  feed and the books they liked are both drawn from them, in the one opening
 *  request, and a shelf out of date is rebuilt once for the two. */
const friendsOf = (userId: UserId) =>
  memoizedPerRequest(`news-friends:${userId}`, () => FriendshipUseCase.friends(userId))

/** The shared releases the entries are kept under, in one getAll — the ones
 *  the awaited editions already read this request come from its cache — and
 *  the reader's hearted authors, in one query, so each entry says whether it
 *  is a favourite author's. */
/** The Découvrir tab in both formats, read once a request: what is announced
 *  and what came out are both drawn from it, in the one opening request. */
const discoveriesOf = (userId: UserId, language: Language, now: Date) =>
  memoizedPerRequest(`news-discoveries:${userId}:${language}:${todayOf(now)}`, () =>
    Promise.all(
      RELEASE_FORMATS.map(async (format) => ({
        format,
        ...(await DiscoveryUseCase.discoverProjected(userId, language, format, now)),
      })),
    ),
  )

const withReleaseViews = async (
  releases: UpcomingRelease[],
  userId: UserId,
  language: Language,
  now: Date,
): Promise<UpcomingRelease[]> => {
  const [kept, hearted, audibleOnly] = await Promise.all([
    ReleaseQuery.viewOverlays(releaseKeysOf(releases)),
    AuthorQuery.favoriteKeys(userId),
    UserQuery.isAudibleOnly(userId),
  ])
  const viewed = withReleaseViewsOf(withFavoriteAuthorsOf(releases, hearted), kept, language, now)
  if (!audibleOnly) return viewed
  // As the page each entry opens is shown to them (`releaseViewFor`).
  return viewed.map((entry) =>
    entry.release ? { ...entry, release: releaseOnAudible(entry.release, todayOf(now)) } : entry,
  )
}

const narratedOf = async (userId: UserId, now: Date) => {
  const [reader, hearted] = await Promise.all([
    DiscoveryQuery.reader(userId),
    NarratorQuery.favoriteKeys(userId),
  ])
  const keys = (reader?.narrators ?? [])
    .filter((narrator) => hearted.has(narrator.narratorKey))
    .map(narratorWatchKeyOf)
  if (keys.length === 0) return { upcoming: [], recent: [] }
  const watches = await DiscoveryQuery.narratorWatches(keys)
  if (watches.size === 0 || [...watches.values()].every((watch) => watch.works.length === 0))
    return { upcoming: [], recent: [] }
  const today = todayOf(now)
  const [library, audibleOnly, known] = await Promise.all([
    BookQuery.shelf(userId),
    UserQuery.isAudibleOnly(userId),
    KnownStoryQuery.standIns(userId),
  ])
  const narrated = [...watches.values()]
  return narratedWorksOf(
    audibleOnly ? narrated.map((watch) => narratorWatchOnAudible(watch, today)) : narrated,
    storiesKeptBy([...library, ...known]),
    today,
  )
}
