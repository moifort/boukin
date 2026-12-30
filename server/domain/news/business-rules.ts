import type { SharedActivityKind, SharedFavorite } from '~/domain/analytics/types'
import { authorKeyOf } from '~/domain/author/primitives'
import type { AuthorKey } from '~/domain/author/types'
import { releaseShownOf } from '~/domain/awaited-edition/business-rules'
import type { AwaitedEditionView } from '~/domain/awaited-edition/types'
import { drawnFormatOf, shelfKeyOf } from '~/domain/book/business-rules'
import type { Book, BookFormat } from '~/domain/book/types'
import { announcerOf, todayOf, volumeShownOf } from '~/domain/discovery/business-rules'
import type {
  AuthorDiscovery,
  Discovery,
  FoundWork,
  NarratorWatch,
  ReleaseFormat,
  ShownVolume,
  YearSagaVolume,
  YearVolumeSeries,
} from '~/domain/discovery/types'
import type { Friend } from '~/domain/friendship/types'
import type { FeedEvent, FeedEventKind, NarratorNews, UpcomingRelease } from '~/domain/news/types'
import { isPutForward } from '~/domain/recommendation/business-rules'
import type { ReceivedRecommendation } from '~/domain/recommendation/types'
import { releaseViewOf } from '~/domain/release/business-rules'
import type { ReleaseOverlay } from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'
import { dayMinus } from '~/domain/shared/release-date'
import { slugify } from '~/utils/slug'

const KINDS: Partial<Record<SharedActivityKind, FeedEventKind>> = {
  reading: 'started',
  read: 'finished',
  hearted: 'loved',
}

const storyOf = ({ book }: { book: SharedFavorite }): string =>
  shelfKeyOf(book.title, book.authors[0])

/** A friend as an event names them. */
const namedIn = (friend: Friend): FeedEvent['friend'] => ({
  userId: friend.userId,
  firstName: friend.firstName,
  ...(friend.avatar ? { avatar: friend.avatar } : {}),
})

/** Every friend's recent moves worth telling, newest first, a book in progress
 *  on the day it was started, not the last day it was read. The books a friend
 *  keeps to themselves never reached their shared shelf, so none is here.
 *
 *  `held` holds the shelf keys of the stories the reader already has. */
export const feedEventsOf = (
  friends: readonly Friend[],
  held: ReadonlySet<string>,
): FeedEvent[] => {
  const startedBy = new Map<string, Set<string>>()
  for (const friend of friends)
    for (const activity of friend.shelf?.recentActivity ?? []) {
      if (activity.kind !== 'reading') continue
      const readers = startedBy.get(storyOf(activity)) ?? new Set<string>()
      readers.add(friend.userId)
      startedBy.set(storyOf(activity), readers)
    }
  return friends
    .flatMap((friend) =>
      (friend.shelf?.recentActivity ?? []).flatMap((activity): FeedEvent[] => {
        const kind = KINDS[activity.kind]
        if (!kind) return []
        const story = storyOf(activity)
        return [
          {
            id: `${friend.userId}~${kind}~${activity.book.id}`,
            kind,
            at: activity.startedAt ?? activity.at,
            friend: namedIn(friend),
            book: activity.book,
            ...(activity.rating ? { rating: activity.rating } : {}),
            alsoStartedBy:
              kind === 'started'
                ? [...(startedBy.get(story) ?? [])].filter((id) => id !== friend.userId).length
                : 0,
            inLibrary: held.has(story),
          },
        ]
      }),
    )
    .filter(
      (event, _index, events) =>
        // A finish the friend also hearted is told once, as the heart.
        event.kind !== 'finished' ||
        !events.some((other) => other.kind === 'loved' && other.id === loved(event)),
    )
    .sort(newestFirst)
}

/** What the friends liked that the reader does not hold, hearted or given four
 *  stars or more, the latest verdict first, `limit` at most. A heart is told as
 *  `loved`, stars alone as the finish that carries them.
 *
 *  A story several friends liked is told once, by the latest of them. No
 *  friend fills the rail: each one's latest comes in before anyone's second,
 *  so a shelf rated in one evening does not push the others out of sight. */
export const likedEventsOf = (
  friends: readonly Friend[],
  held: ReadonlySet<string>,
  limit: number,
): FeedEvent[] => {
  const told = new Set(held)
  const drawn = new Map<string, number>()
  return friends
    .flatMap((friend) =>
      (friend.shelf?.liked ?? []).map((liked) => {
        const kind: FeedEventKind = liked.hearted ? 'loved' : 'finished'
        const event: FeedEvent = {
          id: `${friend.userId}~${kind}~${liked.book.id}`,
          kind,
          at: liked.at,
          friend: namedIn(friend),
          book: liked.book,
          ...(liked.rating ? { rating: liked.rating } : {}),
          alsoStartedBy: 0,
          inLibrary: false,
        }
        return event
      }),
    )
    .sort(newestFirst)
    .filter((event) => {
      const story = storyOf(event)
      if (told.has(story)) return false
      told.add(story)
      return true
    })
    .map((event) => {
      const turn = drawn.get(event.friend.userId) ?? 0
      drawn.set(event.friend.userId, turn + 1)
      return { event, turn }
    })
    .sort((left, right) => left.turn - right.turn || newestFirst(left.event, right.event))
    .slice(0, limit)
    .map(({ event }) => event)
    .sort(newestFirst)
}

/** The books friends recommended to the reader, as feed events at the moment
 *  they were sent: told to the reader alone, whatever became of them since. */
export const recommendedEventsOf = (
  received: readonly ReceivedRecommendation[],
  now: Date,
): FeedEvent[] =>
  received.map((item) => ({
    id: `${item.fromUserId}~recommended~${item.book.id}`,
    kind: 'recommended',
    at: item.sentAt,
    friend: item.from,
    book: item.book,
    alsoStartedBy: 0,
    inLibrary: item.inLibrary,
    putForward: isPutForward(item, now),
  }))

/** Two lists of events, each newest first, as one. */
export const mergedFeed = (left: readonly FeedEvent[], right: readonly FeedEvent[]): FeedEvent[] =>
  [...left, ...right].sort(newestFirst)

const loved = (event: FeedEvent): string => event.id.replace('~finished~', '~loved~')

const newestFirst = (left: FeedEvent, right: FeedEvent): number =>
  right.at.getTime() - left.at.getTime() || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0)

/** The cursor of the event a page ended on: its instant, then its id. */
const cursorOf = (event: FeedEvent): string => `${event.at.getTime()}|${event.id}`

/** One page of the feed after a cursor. A cursor that does not parse restarts
 *  from the top, as the other cursors of the API do. */
export const feedPageOf = (
  events: readonly FeedEvent[],
  limit: number,
  after?: string,
): { events: FeedEvent[]; nextCursor?: string } => {
  const separator = after?.indexOf('|') ?? -1
  const instant = after && separator > 0 ? Number(after.slice(0, separator)) : Number.NaN
  const id = after && separator > 0 ? after.slice(separator + 1) : ''
  const rest = Number.isNaN(instant)
    ? events
    : events.filter(
        (event) =>
          event.at.getTime() < instant || (event.at.getTime() === instant && event.id > id),
      )
  const page = rest.slice(0, limit)
  const last = page.at(-1)
  return {
    events: page,
    ...(rest.length > limit && last ? { nextCursor: cursorOf(last) } : {}),
  }
}

// MARK: - Upcoming releases

const sagaRelease = (
  series: YearVolumeSeries,
  volume: ShownVolume,
  format: ReleaseFormat,
  today: string,
): UpcomingRelease => ({
  id: `saga~${series.saga}~${volume.number}~${format}`,
  source: 'saga',
  format: format === 'audiobook' ? 'audiobook' : sagaFormatOf(series.books),
  title: volume.title,
  authors: series.author ? [series.author] : [],
  ...(volume.date ? { date: volume.date } : {}),
  ...(volume.coverUrl ? { coverUrl: volume.coverUrl } : {}),
  series: { name: series.name, volume: volume.number },
  ...(series.opinion?.rating ? { sagaRating: series.opinion.rating } : {}),
  sagaFavorite: series.opinion?.favorite === true,
  ...(series.language ? { language: series.language } : {}),
  shown: volumeShownOf(volume, today),
})

/** A saga is one kind of object: one volume known as drawn tells for all, the
 *  others most often being a Kindle import that could not tell. */
const sagaFormatOf = (books: readonly Pick<Book, 'format'>[]): BookFormat =>
  books.map(({ format }) => drawnFormatOf(format)).find((format) => format !== undefined) ?? 'book'

/** What an author mostly writes, for a work the web did not say the format of:
 *  a novelist's one comic does not make their next book a comic. */
const authorFormatOf = (books: readonly Pick<Book, 'format'>[]): BookFormat => {
  const counts = new Map<BookFormat, number>()
  for (const { format } of books)
    if (format !== 'audiobook') counts.set(format, (counts.get(format) ?? 0) + 1)
  return [...counts].sort(([, left], [, right]) => right - left)[0]?.[0] ?? 'book'
}

/** One work of an author's row, under the id it keeps from announced to out,
 *  in the format of the watch that found it: its date is that edition's. A
 *  recording often comes out years after its book, which its day would
 *  otherwise announce as new. */
const authorWorkRelease = (
  row: AuthorDiscovery,
  work: FoundWork,
  format: ReleaseFormat,
): UpcomingRelease => ({
  id: `author~${row.author.key}~${slugify(work.title)}~${format}`,
  source: 'author' as const,
  format: format === 'audiobook' ? 'audiobook' : (work.format ?? authorFormatOf(row.author.books)),
  title: work.title,
  authors: [row.author.name],
  ...(work.date ? { date: work.date } : {}),
  ...(work.coverUrl ? { coverUrl: work.coverUrl } : {}),
  ...(work.narrators ? { narrators: work.narrators } : {}),
  ...(work.seriesName ? { series: { name: work.seriesName, volume: work.volume } } : {}),
  author: {
    key: row.author.key,
    name: row.author.name,
    favorite: row.author.favorite === true,
    ...(row.author.portraitUrl ? { portraitUrl: row.author.portraitUrl } : {}),
  },
  sagaFavorite: false,
  ...(row.language ? { language: row.language } : {}),
})

const writtenKeyOf = (row: AuthorDiscovery, work: FoundWork) =>
  `${row.author.key}~${slugify(work.title)}`

/** The works the authors' book watches found, announced or just out: a
 *  recording of one of them is not told apart from its book. */
const writtenWorksOf = (
  pages: readonly { format: ReleaseFormat; rows: readonly AuthorDiscovery[] }[],
): ReadonlySet<string> =>
  new Set(
    pages
      .filter(({ format }) => format === 'book')
      .flatMap(({ rows }) => rows)
      .flatMap((row) =>
        [...(row.next ? [row.next] : []), ...row.recent].map((work) => writtenKeyOf(row, work)),
      ),
  )

/** The works of an author's row told as their news, in the row's format. */
const authorWorksToldOf = (
  row: AuthorDiscovery,
  works: readonly FoundWork[],
  format: ReleaseFormat,
  written: ReadonlySet<string>,
): UpcomingRelease[] =>
  works
    .filter((work) => format === 'book' || !written.has(writtenKeyOf(row, work)))
    .map((work) => authorWorkRelease(row, work, format))

const authorRelease = (
  row: AuthorDiscovery,
  format: ReleaseFormat,
  written: ReadonlySet<string>,
): UpcomingRelease[] => {
  const announcer = row.next && announcerOf(row.next, format)
  const works = authorWorksToldOf(row, row.next ? [row.next] : [], format, written).map((work) => ({
    ...work,
    ...(announcer ? { announcer } : {}),
  }))
  const awaited = row.awaited.flatMap((view): UpcomingRelease[] =>
    view.state === 'announced' ? [awaitedRelease(view, format)] : [],
  )
  return [...works, ...awaited]
}

const awaitedRelease = (view: AwaitedEditionView, format: ReleaseFormat): UpcomingRelease => ({
  id: `awaited~${view.id}`,
  source: 'awaited',
  format: format === 'audiobook' ? 'audiobook' : (view.source.drawnFormat ?? 'book'),
  title: view.found?.title ?? view.source.title,
  authors: view.source.authors,
  ...(view.found?.date ? { date: view.found.date } : {}),
  ...((view.found?.coverUrl ?? view.source.coverUrl)
    ? { coverUrl: view.found?.coverUrl ?? view.source.coverUrl }
    : {}),
  ...(view.source.series ? { series: view.source.series } : {}),
  sagaFavorite: false,
  language: view.language,
  shown: releaseShownOf(view),
})

/** What is announced across the release watches, one entry per story and
 *  format, the soonest first and the undated last. A story announced both by
 *  its author's watch and by the reader's wait for it is listed once, the saga
 *  winning over the author and the author over the wait. `awaited` holds the
 *  editions the reader still waits for: only the ones something announced are
 *  listed, an undated one closing the list; a wait nothing announced yet stays
 *  on the reader's wishes. */
export const upcomingOf = (
  discoveries: readonly { format: ReleaseFormat; discovery: Discovery }[],
  narrated: readonly UpcomingRelease[] = [],
  awaited: readonly AwaitedEditionView[] = [],
  today: string = todayOf(new Date()),
): UpcomingRelease[] => {
  const written = writtenWorksOf(
    discoveries.map(({ format, discovery }) => ({ format, rows: discovery.authors })),
  )
  const all = [
    ...discoveries.flatMap(({ format, discovery }) => [
      ...discovery.sagas.flatMap((row) =>
        row.next ? [sagaRelease(row.series, row.next, format, today)] : [],
      ),
      ...discovery.authors.flatMap((row) => authorRelease(row, format, written)),
    ]),
    // After the authors' rows, which already list the waits they announce:
    // what is left are the announced waits of authors the reader does not hold.
    ...awaited.flatMap((view) =>
      view.state === 'announced' ? [awaitedRelease(view, view.format)] : [],
    ),
    // Last, so a recording the sagas, the authors or the reader's own waits
    // already announce is listed as they have it.
    ...narrated,
  ]
  const seen = new Set<string>()
  return all
    .filter((release) => {
      const key = `${release.format}~${slugify(release.title ?? release.id)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort(soonestFirst)
}

/** Each release marked with whether the reader hearted one of its authors —
 *  the author its watch names, or any author it credits, folded to a key —
 *  so a saga's volume or an awaited edition of a hearted author counts as
 *  theirs too. The author a watch names takes the reader's heart as it stands
 *  now, not the one a projection kept. */
export const withFavoriteAuthorsOf = (
  releases: readonly UpcomingRelease[],
  hearted: ReadonlySet<AuthorKey>,
): UpcomingRelease[] =>
  releases.map((release) => {
    const favoriteAuthor =
      (release.author !== undefined && hearted.has(release.author.key)) ||
      release.authors.some((name) => hearted.has(authorKeyOf(name)))
    return {
      ...release,
      favoriteAuthor,
      ...(release.author
        ? { author: { ...release.author, favorite: hearted.has(release.author.key) } }
        : {}),
    }
  })

/** Each release a page opens on — a saga's volume, an awaited edition — as
 *  that page shows it, so its cover in a list is the one its page draws: a
 *  cover only the page's description found included. `kept` holds the shared
 *  releases under their keys. */
export const withReleaseViewsOf = (
  releases: readonly UpcomingRelease[],
  kept: ReadonlyMap<string, ReleaseOverlay>,
  appLanguage: Language,
  now: Date,
): UpcomingRelease[] =>
  releases.map((release) =>
    release.shown
      ? {
          ...release,
          release: releaseViewOf(release.shown, kept.get(release.shown.key), appLanguage, now),
        }
      : release,
  )

/** The keys of the shared releases a list's entries are kept under. */
export const releaseKeysOf = (releases: readonly UpcomingRelease[]): string[] => [
  ...new Set(releases.flatMap(({ shown }) => (shown ? [shown.key] : []))),
]

/** `YYYY`, `YYYY-MM` and `YYYY-MM-DD` compare as text; a year or a month sorts
 *  before the days it contains. */
const soonestFirst = (left: UpcomingRelease, right: UpcomingRelease): number => {
  if (left.date === undefined || right.date === undefined)
    return left.date === right.date ? 0 : left.date === undefined ? 1 : -1
  return left.date < right.date ? -1 : left.date > right.date ? 1 : 0
}

/** What came out since the start of the year, the newest first: the volumes of
 *  the sagas followed, the awaited editions out in that year, and the works
 *  out that year of the authors the reader hearted — the ones the morning
 *  alert tells, which must still be there once tapped. A work already listed
 *  as a volume or an edition is listed once. */
export const yearReleasesOf = (
  volumes: readonly YearSagaVolume[],
  awaited: readonly AwaitedEditionView[],
  today: string,
  authors: readonly { format: ReleaseFormat; rows: readonly AuthorDiscovery[] }[] = [],
): UpcomingRelease[] => {
  const year = today.slice(0, 4)
  const listed = [
    ...volumes.map(({ series, volume, format }) => sagaRelease(series, volume, format, today)),
    ...awaited
      .filter(
        (view) =>
          view.state === 'available' &&
          view.found?.date !== undefined &&
          view.found.date.length >= 7 &&
          view.found.date.startsWith(year),
      )
      .map((view) => awaitedRelease(view, view.format)),
  ]
  const written = writtenWorksOf(authors)
  const works = authors.flatMap(({ format, rows }) =>
    rows
      .filter((row) => row.author.favorite === true)
      .flatMap((row) =>
        authorWorksToldOf(
          row,
          row.recent.filter((work) => work.date?.startsWith(year)),
          format,
          written,
        ),
      ),
  )
  const seen = new Set<string>()
  return [...listed, ...works]
    .filter((release) => {
      const key = `${release.format}~${slugify(release.title ?? release.id)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((left, right) => soonestFirst(right, left))
}

/** How long an awaited edition out stays on Actualités' wish list rail. */
const WISHLIST_RECENT_DAYS = 30

/** What Actualités' wish list rail shows of the editions the reader awaits,
 *  in three groups: the ones announced for a date still to come, the soonest
 *  first; the ones out in the last thirty days, the newest first; then the
 *  ones already out when the reader asked for them in the last thirty days,
 *  found by the watch at once (a book already on Audible), the latest asked
 *  first. An edition with no date — nothing found yet, or found undated — and
 *  one out longer ago are left out. */
export const wishlistReleasesOf = (
  awaited: readonly AwaitedEditionView[],
  today: string,
): UpcomingRelease[] => {
  const since = dayMinus(today, WISHLIST_RECENT_DAYS)
  const dated = (view: AwaitedEditionView) => view.found?.date
  const ahead = awaited
    .filter((view) => view.state === 'announced' && dated(view) !== undefined)
    .map((view) => awaitedRelease(view, view.format))
    .sort(soonestFirst)
  const outLately = awaited.filter((view) => {
    const date = dated(view)
    return view.state === 'available' && date !== undefined && dayOf(date) >= since
  })
  const foundAtOnce = awaited
    .filter((view) => {
      const date = dated(view)
      const asked = todayOf(view.awaitedAt)
      return (
        view.state === 'available' &&
        date !== undefined &&
        dayOf(date) < since &&
        dayOf(date) <= asked &&
        asked >= since
      )
    })
    .sort((left, right) => right.awaitedAt.getTime() - left.awaitedAt.getTime())
  return [
    ...ahead,
    ...outLately
      .map((view) => awaitedRelease(view, view.format))
      .sort((l, r) => soonestFirst(r, l)),
    ...foundAtOnce.map((view) => awaitedRelease(view, view.format)),
  ]
}

// MARK: - Narrators

/** How long a recording stays news after it came out. */
const NARRATOR_NEWS_DAYS = 365

const dayOf = (date: string): string =>
  date.length === 10 ? date : date.length === 7 ? `${date}-01` : `${date}-01-01`

/** The recordings the narrators the reader follows lent their voice to, that
 *  the reader does not hold: the ones out in the last year are the activity's
 *  news, the ones still to come the calendar's. Dated works only — a
 *  recording with no date is neither news nor a release. `held` holds the shelf
 *  keys of the stories the reader already has. */
export const narratedWorksOf = (
  watches: readonly NarratorWatch[],
  held: ReadonlySet<string>,
  today: string,
): { recent: NarratorNews[]; upcoming: UpcomingRelease[] } => {
  const since = dayMinus(today, NARRATOR_NEWS_DAYS)
  const recent: NarratorNews[] = []
  const upcoming: UpcomingRelease[] = []
  for (const watch of watches)
    for (const work of watch.works) {
      if (!work.date || held.has(shelfKeyOf(work.title, work.authors[0]))) continue
      const day = dayOf(work.date)
      const announcer = announcerOf(work, 'audiobook')
      if (day > today)
        upcoming.push({
          id: `narrator~${watch.narratorKey}~${slugify(work.title)}`,
          source: 'narrator',
          format: 'audiobook',
          title: work.title,
          authors: work.authors,
          date: work.date,
          ...(work.coverUrl ? { coverUrl: work.coverUrl } : {}),
          narrator: watch.name,
          ...(work.narrators ? { narrators: work.narrators } : {}),
          sagaFavorite: false,
          language: watch.language,
          ...(announcer ? { announcer } : {}),
        })
      else if (day >= since)
        recent.push({
          id: `${watch.narratorKey}~${slugify(work.title)}`,
          narratorKey: watch.narratorKey,
          narrator: watch.name,
          ...(work.narrators ? { narrators: work.narrators } : {}),
          title: work.title,
          authors: work.authors,
          date: work.date,
          ...(work.coverUrl ? { coverUrl: work.coverUrl } : {}),
          ...(work.asin ? { asin: work.asin } : {}),
          language: watch.language,
        })
    }
  return { recent: recent.sort((a, b) => (a.date < b.date ? 1 : -1)), upcoming }
}
