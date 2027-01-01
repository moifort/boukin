import { AuthorQuery } from '~/domain/author/query'
import type { AuthorKey, ShelvedAuthor } from '~/domain/author/types'
import { AuthorUseCase } from '~/domain/author/use-case'
import { awaitedByAuthorOf, viewOf } from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import type { AwaitedEditionView } from '~/domain/awaited-edition/types'
import { titlesKeptOf } from '~/domain/book/business-rules'
import { BookQuery } from '~/domain/book/query'
import {
  type Book,
  type BookLanguage,
  type CoverUrl,
  DEFAULT_BOOK_LANGUAGE,
} from '~/domain/book/types'
import {
  alertDaysOf,
  alertOf,
  type Announcement,
  answeredVolumesOf,
  authorReleasesOf,
  authorWatchKeyOf,
  authorWatchOnAudible,
  catalogueVolumeOf,
  catalogueVolumesOf,
  digestOf,
  dueAlertsOf,
  dueAuthorWatches,
  dueNarratorWatches,
  dueWatches,
  dueWorkAlertsOf,
  followedKeysOf,
  followingOnly,
  formatOf,
  inAnnouncementOrder,
  inDiscoveryOrder,
  isDiscoverable,
  isFollowedAuthor,
  isProjectionFresh,
  isRecordingSoldElsewhere,
  isVolumeKnown,
  likelyLanguageOf,
  looksLeftToday,
  mayBeBehindOf,
  missingVolumesOf,
  narratorWatchKeyOf,
  narratorWatchOnAudible,
  newAnnouncementsOf,
  newWorkAnnouncementsOf,
  nextPassStateOf,
  NO_WORK_CONTEXT,
  passStateUnchanged,
  possiblyUnwatchedOf,
  projectionOpenedAt,
  projectionsToRefreshOf,
  readerIsStale,
  readersFollowingOf,
  recentReleasesOf,
  releaseFormatOf,
  releasesOf,
  sagasByAuthorOf,
  sagasToListOnAudible,
  sagaWatchOnAudible,
  sagaWatchWithoutOtherSellers,
  shownVolumeOf,
  staleKeysOf,
  todayOf,
  volumeCoverFoundOf,
  volumeIdentityOf,
  volumeShownOf,
  watchedAuthorsOf,
  watchedNarratorsOf,
  watchedSagasOf,
  watchKeyOf,
  withHeartedAuthorsOf,
  workAlertOf,
  type WorkContext,
  yearVolumesOf,
} from '~/domain/discovery/business-rules'
import { DiscoveryCommand } from '~/domain/discovery/command'
import {
  audibleEditionOf,
  audibleProductTitled,
} from '~/domain/discovery/infrastructure/audible-catalogue'
import { DiscoveryQuery } from '~/domain/discovery/query'
import type {
  AudibleRecording,
  AuthorDiscovery,
  AuthorReleases,
  AuthorWatch,
  Discovery,
  DiscoveryPassState,
  DiscoveryProjection,
  DiscoveryProjectionState,
  DiscoveryReader,
  FoundVolume,
  FoundWork,
  ReleaseDescription,
  ReleaseFormat,
  ReleaseSeed,
  SagaDiscovery,
  SagaReleases,
  SagaWatch,
  ShownVolume,
  WatchedAuthor,
  WatchedNarrator,
  WatchedSaga,
  YearSagaVolume,
  YearVolumeSeries,
} from '~/domain/discovery/types'
import {
  CALLS_AT_ONCE,
  confirmedByTitle,
  confirmedOnAmazon,
  confirmedOnAudible,
  listedOnAudible,
  lookUpAll,
  lookUpAllAuthors,
  lookUpAllNarrators,
  withCover,
  withoutAsin,
  withSeller as withSellerOf,
} from '~/domain/discovery/web-lookups'
import { EntitlementQuery } from '~/domain/entitlement/query'
import { type StandIn, standInsBy, toldKnownSince } from '~/domain/known-story/business-rules'
import { KnownStoryQuery } from '~/domain/known-story/query'
import { shelvedNarratorsOf } from '~/domain/narrator/business-rules'
import { NarratorQuery } from '~/domain/narrator/query'
import { NotificationUseCase } from '~/domain/notification/use-case'
import { listedCoverOf, offeredWorkOf, releaseKeyOf } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import type { ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import type { ScanResult } from '~/domain/scan/types'
import { type ScanOutcome, ScanUseCase } from '~/domain/scan/use-case'
import { SeriesOpinionQuery } from '~/domain/series-opinion/query'
import { SeriesCommand } from '~/domain/series/command'
import { SeriesQuery } from '~/domain/series/query'
import type { SagaKey, VolumeNumber } from '~/domain/series/types'
import { type FollowedSeries, SeriesUseCase } from '~/domain/series/use-case'
import type { Language } from '~/domain/shared/language'
import type { AuthorName, BookTitle, UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { createLogger } from '~/system/logger'
import { memoizedPerRequest, withRequestCacheScope } from '~/system/request-cache'
import { slugify } from '~/utils/slug'

const logger = createLogger('discovery')

/** How many sagas one Audible sync lists from Audible: a few seconds of a
 *  reader's sync, and a large library imported long ago is listed over a few
 *  nights rather than in one. */
const MAX_LISTED_PER_SYNC = 20

/** Two thirds of the function's 180s ceiling, as the Audible sync keeps: the
 *  budget is checked between steps, so a run overshoots by one step. */
const SCHEDULED_BUDGET_MS = 120_000

/** What a first look at the tab may spend before answering: the app waits
 *  behind a loader, and the request must live through it. */
const ON_DEMAND_BUDGET_MS = 90_000

export namespace DiscoveryUseCase {
  /** The recording Audible sells of a book in its language, by its title and
   *  first author: `unknown` when there is none, `unreachable` when Audible
   *  could not be asked. */
  export const audioEditionOf = (
    title: BookTitle,
    author: AuthorName | undefined,
    language: BookLanguage,
  ): Promise<AudibleRecording | 'unknown' | 'unreachable'> =>
    audibleEditionOf(title, author, language)

  /** The recording Audible sells of a book in its language, found by its
   *  title and an author, with its ASIN, release day and cover: free, and
   *  what confirms a recording the web search missed or named without its
   *  ASIN. The first reading out, or the one of that narrator. `unknown` when
   *  there is none, `unreachable` when Audible could not be asked. */
  export const recordingTitled = (
    title: string,
    author: string,
    language: BookLanguage,
    narrator?: string,
  ) => audibleProductTitled(title, author, language, { narrator })

  /** The recording a reader of the book may buy: the whole one, else its first
   *  part when Audible sells it in several, unless the title is its saga's
   *  (`isWholeTitle` false), whose "1" is another volume. Never one only
   *  announced on `today`. Free. */
  export const recordingToBuy = (
    title: string,
    author: string,
    language: BookLanguage,
    isWholeTitle: boolean,
    today: string,
  ) => audibleProductTitled(title, author, language, { orFirstPart: isWholeTitle, outOn: today })

  /** An author's recording a watch named without its ASIN, as Audible sells it
   *  under that title, kept on the watch once found. As the watch names it when
   *  Audible sells none or could not be asked. Free. */
  export const authorRecordingOnAudible = async (
    work: FoundWork,
    watch: Pick<AuthorWatch, 'authorKey' | 'name' | 'language'>,
  ): Promise<FoundWork> => {
    if (work.asin) return work
    const confirmed = await confirmedByTitle(work, watch.name, watch.language)
    if (!confirmed.asin) return work
    try {
      await DiscoveryCommand.confirmRecording(
        authorWatchKeyOf({ ...watch, format: 'audiobook' }),
        confirmed,
      )
    } catch (error) {
      logger.warn('recording not kept on its watch', { error, asin: confirmed.asin })
    }
    return confirmed
  }

  /** A recording the web named, kept as the release watches keep theirs: its
   *  ASIN only once Audible's catalogue answers for it, with Audible's release
   *  day and cover. */
  export const confirmedRecording = <
    Found extends Pick<
      FoundVolume,
      'asin' | 'title' | 'date' | 'coverUrl' | 'publisher' | 'narrators'
    >,
  >(
    found: Found,
    known: Found | undefined,
    language: BookLanguage,
  ): Promise<Found> => confirmedOnAudible(found, known, language)

  /** An edition the web named with where it is ordered, sought as the release
   *  watches seek theirs. */
  export const withSeller = withSellerOf

  /** A printed edition the web named, kept as the release watches keep theirs:
   *  dated as Amazon dates its ISBN, an ISBN Amazon does not know dropped, and
   *  given its publisher's cover. */
  export const confirmedPrinting = async <
    Found extends Pick<FoundVolume, 'asin' | 'isbn13' | 'title' | 'date' | 'coverUrl'>,
  >(
    found: Found,
    known: Found | undefined,
    language: BookLanguage,
  ): Promise<Found> => withCover(await confirmedOnAmazon(withoutAsin(found), language), known)

  /** The tab as the reader opens it: every saga they follow in that format
   *  with a volume announced they do not hold or one just out, and every
   *  author they hold in that format with a work announced or just out outside
   *  those sagas, as the shared watches know them, and how many were never
   *  looked up. An author the reader awaits an edition of in that format,
   *  announced or out, is on the Authors shelf with it, even one they hold
   *  only in the other. Opening it tells the hourly pass at once which sagas
   *  and authors the reader follows now, and in which language to write to
   *  them. */
  export const discover = async (
    userId: UserId,
    language: Language,
    format: ReleaseFormat,
    now = new Date(),
  ): Promise<Discovery> => (await discoverProjected(userId, language, format, now)).discovery

  /** Same as `discover`, also returning the projection's `yearVolumes` when
   *  stored, so Actualités' year counts reuse the fresh projection instead of
   *  re-reading every followed catalogue and watch. */
  export const discoverProjected = async (
    userId: UserId,
    language: Language,
    format: ReleaseFormat,
    now = new Date(),
  ): Promise<{ discovery: Discovery; yearVolumes?: YearSagaVolume[] }> => {
    const [projection, change, hearted] = await Promise.all([
      DiscoveryQuery.projection(userId, format),
      DiscoveryQuery.libraryChange(userId),
      AuthorQuery.favoriteKeys(userId),
    ])
    if (projection && isProjectionFresh(projection, change, language, todayOf(now))) {
      await recordOpening(projection, now)
      return {
        discovery: withHeartsOf(projection.discovery, hearted),
        ...(projection.yearVolumes !== undefined ? { yearVolumes: projection.yearVolumes } : {}),
      }
    }
    const built = await projectDiscovery(
      userId,
      language,
      format,
      now,
      now,
      undefined,
      change?.changedAt,
    )
    return { discovery: withHeartsOf(built.discovery, hearted), yearVolumes: built.yearVolumes }
  }

  /** What came out since the start of the year for the reader: the volumes of
   *  the sagas they follow, and the editions they await that are out. Read off
   *  the fresh Découvrir projections when they carry `yearVolumes` (no extra
   *  catalogue or watch reads), falling back to reading the sagas and watches
   *  only for projections written before `yearVolumes` existed. */
  export const yearReleases = async (
    userId: UserId,
    now = new Date(),
    projected?: readonly { yearVolumes?: YearSagaVolume[] }[],
  ): Promise<{ volumes: YearSagaVolume[]; awaited: AwaitedEditionView[]; today: string }> => {
    const today = todayOf(now)
    if (
      projected &&
      projected.length > 0 &&
      projected.every(({ yearVolumes }) => yearVolumes !== undefined)
    ) {
      return {
        volumes: projected.flatMap(({ yearVolumes }) => yearVolumes ?? []),
        awaited: await awaitedOf(userId, now),
        today,
      }
    }
    const [followed, awaited, audibleOnly] = await Promise.all([
      SeriesUseCase.followed(userId),
      awaitedOf(userId, now),
      UserQuery.isAudibleOnly(userId),
    ])
    const watches = await DiscoveryQuery.watches(watchedSagasOf(followed).map(watchKeyOf))
    const volumes = followed.filter(isDiscoverable).flatMap((series) => {
      const watch = watches.get(watchKeyOf({ seriesId: series.saga, language: series.language }))
      if (!watch) return []
      const format = formatOf(series.saga)
      return yearVolumesOf(watch, series.catalogue, today)
        .filter(
          (volume) =>
            !audibleOnly || format !== 'audiobook' || !isRecordingSoldElsewhere(volume, today),
        )
        .map((volume) => ({ series, volume: shownVolumeOf(watch, volume), format }))
    })
    return { volumes, awaited, today }
  }

  /** The first look at the tab: every saga, then every author, the reader
   *  follows in that format that was never looked up is looked up now, a few
   *  side by side, rather than on the next hourly pass — within a budget the
   *  request lives through; whatever is left goes to the hourly pass. Answers
   *  the tab. */
  export const lookUpUnwatched = async (
    userId: UserId,
    language: Language,
    format: ReleaseFormat,
    now = new Date(),
    budgetMs = ON_DEMAND_BUDGET_MS,
    startedAt = Date.now(),
  ): Promise<Discovery> => {
    const [library, awaited] = await Promise.all([libraryOf(userId), awaitedOf(userId, now)])
    await rememberReader(userId, library, language, now)
    const { watches, authorWatches } = await watchesOf(library, format)
    const overBudget = () => Date.now() - startedAt > budgetMs
    const unwatched = library.sagas.filter(
      (saga) => formatOf(saga.seriesId) === format && !watches.has(watchKeyOf(saga)),
    )
    await lookUpAll(unwatched, watches, now, overBudget)
    const unwatchedAuthors = library.authors.filter(
      (author) => author.format === format && !authorWatches.has(authorWatchKeyOf(author)),
    )
    await lookUpAllAuthors(unwatchedAuthors, authorWatches, now, overBudget)
    const { discovery, yearVolumes } = await discoveryOf(
      library,
      watches,
      authorWatches,
      awaited,
      format,
      now,
    )
    await keepProjection({
      userId,
      format,
      language,
      day: todayOf(now),
      builtAt: now,
      openedAt: now,
      discovery,
      yearVolumes,
    })
    return discovery
  }

  /** What the saga screen shows under its introduction: the next volume
   *  announced the reader does not hold, in the edition they opened. Nothing
   *  for an edition nobody looked up yet. */
  export const sagaReleases = async (
    userId: UserId,
    sagaKey: SagaKey,
    language: BookLanguage,
    now = new Date(),
  ): Promise<SagaReleases> => {
    const [books, watches, catalogue] = await Promise.all([
      BookQuery.bySaga(userId, sagaKey),
      DiscoveryQuery.watches([watchKeyOf({ seriesId: sagaKey, language })]),
      SeriesQuery.byId({ saga: sagaKey, language }),
    ])
    return releasesOf(
      books.filter((book) => book.language === language),
      watches.get(watchKeyOf({ seriesId: sagaKey, language })),
      catalogue,
      todayOf(now),
    )
  }

  /** A saga screen opened on an edition nobody looked up yet: it is looked up
   *  now, one grounded call, and its section answered. An edition already
   *  looked up is answered as it stands. A saga with neither a volume held
   *  nor a catalogue has no name to search the web with. */
  export const lookUpSaga = async (
    userId: UserId,
    sagaKey: SagaKey,
    language: BookLanguage,
    now = new Date(),
  ): Promise<SagaReleases> => {
    const key = watchKeyOf({ seriesId: sagaKey, language })
    const [books, watches, catalogue] = await Promise.all([
      BookQuery.bySaga(userId, sagaKey),
      DiscoveryQuery.watches([key]),
      SeriesQuery.byId({ saga: sagaKey, language }),
    ])
    const held = books.filter((book) => book.language === language)
    const lookingUp = !watches.has(key)
    if (lookingUp) {
      const name = held[0]?.series?.name ?? catalogue?.name
      const author = held[0]?.authors[0] ?? catalogue?.author
      const asin = held.find((book) => book.audibleAsin)?.audibleAsin
      if (name)
        await lookUpAll(
          [
            {
              seriesId: sagaKey,
              language,
              name,
              ...(author ? { author } : {}),
              ...(asin ? { asin } : {}),
            },
          ],
          watches,
          now,
          () => false,
        )
    }
    // The catalogue as the lookup left it, the dates it found written in.
    const written =
      lookingUp && watches.has(key)
        ? await SeriesQuery.byId({ saga: sagaKey, language })
        : catalogue
    return releasesOf(held, watches.get(key), written, todayOf(now))
  }

  /** The sagas an Audible sync holds recordings of, listed straight from
   *  Audible's own listing of each series: every volume, with its release day
   *  and cover, written into the watch and into the saga's catalogue, so the
   *  saga screen draws the covers of the volumes the reader does not hold
   *  without waiting for the hourly pass. A few calls to Audible's public
   *  catalogue per saga, and no grounded one.
   *
   *  Each saga is asked once (`sagasToListOnAudible`), the ones never looked up
   *  first, `MAX_LISTED_PER_SYNC` at a time: a library imported long ago is
   *  listed over a few nights. A saga Audible files under no series keeps its
   *  watch as it stands, marked as asked; one Audible could not be asked about
   *  is asked on the next sync. Never throws: covers are no reason to fail a
   *  sync. */
  export const listOnAudible = async (
    sagas: readonly WatchedSaga[],
    now = new Date(),
  ): Promise<{ listed: number; left: number }> => {
    if (sagas.length === 0) return { listed: 0, left: 0 }
    try {
      const watches = await DiscoveryQuery.watches(sagas.map(watchKeyOf))
      const due = sagasToListOnAudible(sagas, watches)
      let listed = 0
      for (
        let start = 0;
        start < Math.min(due.length, MAX_LISTED_PER_SYNC);
        start += CALLS_AT_ONCE
      ) {
        const end = Math.min(start + CALLS_AT_ONCE, MAX_LISTED_PER_SYNC)
        const asked = await Promise.all(
          due.slice(start, end).map(async (saga) => {
            try {
              return await listedOnAudible(saga, watches.get(watchKeyOf(saga)), now)
            } catch (error) {
              logger.warn('Audible series listing failed', { error, saga: watchKeyOf(saga) })
              return undefined
            }
          }),
        )
        // One after the other, as the hourly pass writes them.
        for (const watch of asked) {
          if (!watch) continue
          listed += 1
          try {
            await SeriesCommand.recordReleases(
              watch.seriesId,
              watch.language,
              catalogueVolumesOf(watch),
            )
          } catch (error) {
            logger.warn('release dates not recorded', { error, saga: watch.key })
          }
        }
      }
      return { listed, left: Math.max(0, due.length - MAX_LISTED_PER_SYNC) }
    } catch (error) {
      logger.warn('Audible series listing failed', { error })
      return { listed: 0, left: 0 }
    }
  }

  /** What the author's page shows under its heading: the soonest work
   *  announced and the ones out in the last three months, in that format,
   *  outside the sagas the reader holds, and the editions of theirs the
   *  reader awaits in it that are announced or out — as the Authors shelf of
   *  the tab shows them. No work found for an author the reader holds nothing
   *  of in that format, nor one never looked up: the hourly pass will. */
  export const authorReleases = async (
    userId: UserId,
    authorKey: AuthorKey,
    format: ReleaseFormat,
    now = new Date(),
  ): Promise<AuthorReleases> => {
    const [authors, awaitedViews, known] = await Promise.all([
      AuthorUseCase.shelvedAuthors(userId),
      awaitedOf(userId, now),
      KnownStoryQuery.standIns(userId),
    ])
    const shelved = authors.find((author) => author.key === authorKey)
    if (!shelved) return { recent: [], awaited: [] }
    const awaited = awaitedByAuthorOf(awaitedViews, format, shelved.books).get(authorKey) ?? []
    const watched = watchedAuthorsOf([shelved]).find((author) => author.format === format)
    if (!watched) return { recent: [], awaited }
    const key = authorWatchKeyOf(watched)
    const [watches, sagas, audibleOnly] = await Promise.all([
      DiscoveryQuery.authorWatches([key]),
      SeriesUseCase.followedAmong(userId, new Set(shelved.seriesIds)),
      UserQuery.isAudibleOnly(userId),
    ])
    const watch = watches.get(key)
    const today = todayOf(now)
    const sagaNames = new Set([
      ...sagas.map((series) => slugify(series.name)),
      ...shelved.books.flatMap((book) => (book.series ? [slugify(book.series.name)] : [])),
    ])
    const releases = authorReleasesOf(
      shelved.books,
      sagaNames,
      watch && audibleOnly ? authorWatchOnAudible(watch, today) : watch,
      today,
      new Set([...titlesOf(awaited), ...knownTitlesOf(known, shelved.name)]),
    )
    const [row] = await withListedCovers(
      [{ ...releases, author: shelved, language: watched.language }],
      format,
    )
    return { ...(row.next ? { next: row.next } : {}), recent: row.recent, awaited }
  }

  /** Describe one volume of a saga for its page, as its release: the volume as
   *  its saga's watch announced it, or else as the saga's catalogue lists it in
   *  that edition — what a scan's review offers for a volume the reader lacks,
   *  which no watch may announce. `not-found` for a volume neither holds. */
  export const describeVolume = async (
    userId: UserId,
    { saga, language, number }: { saga: SagaKey; language: BookLanguage; number: VolumeNumber },
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    const key = watchKeyOf({ seriesId: saga, language })
    const watch = (await DiscoveryQuery.watches([key])).get(key)
    const volume = watch?.volumes.find((found) => found.number === number)
    // The catalogue is read only when the watch has nothing of the volume.
    const catalogue = watch && volume ? undefined : await SeriesQuery.byId({ saga, language })
    const shown =
      watch && volume
        ? shownVolumeOf(watch, volume)
        : catalogue && catalogueVolumeOf(catalogue, language, number)
    if (!shown) return 'not-found'
    const view = await ReleaseUseCase.describeShown(
      userId,
      volumeIdentityOf(shown),
      volumeShownOf(shown, todayOf(now)),
      appLanguage,
      now,
    )
    if (typeof view === 'string' || 'failed' in view) return view
    await recordVolumeCover(userId, shown, view, catalogue === undefined)
    return view
  }

  /** Write the cover a volume's page draws into its saga's catalogue, when the
   *  catalogue draws another or none: the series screen and every saga strip
   *  read the catalogue, not the release, and would keep the stand-in the page
   *  just replaced (2026-12-12, Mona Lisa disjoncte). Shared, as the catalogue
   *  is: one reader's opening draws it for every reader of that edition. Costs
   *  no lookup — the cover was found by the description — and nothing once the
   *  catalogue holds it. A failed write leaves the page as it was answered.
   *
   *  When `shown` came from the watch (`fromWatch`), the catalogue was not read:
   *  it is read only when a described cover would be written, so a cover the
   *  catalogue already holds is kept (audit, 2026-12-13). */
  const recordVolumeCover = async (
    userId: UserId,
    shown: ShownVolume,
    view: ReleaseView,
    fromWatch: boolean,
  ): Promise<void> => {
    const candidate = volumeCoverFoundOf(shown, view)
    if (!candidate) return
    try {
      const catalogueCoverUrl =
        fromWatch && !view.chosenCoverUrl
          ? await catalogueCoverOf(shown.saga.seriesId, shown.saga.language, shown.number)
          : undefined
      const coverUrl = volumeCoverFoundOf(shown, view, catalogueCoverUrl)
      if (!coverUrl) return
      await SeriesCommand.recordReleases(shown.saga.seriesId, shown.saga.language, [
        { volume: shown.number, title: shown.title, coverUrl },
      ])
      // The reader's tab draws the volume with it at their next opening.
      await DiscoveryCommand.recordLibraryChange([userId])
    } catch (error) {
      logger.warn('volume cover not recorded', { error, saga: shown.saga.seriesId })
    }
  }

  /** The cover a saga's catalogue draws for one volume in one edition. */
  const catalogueCoverOf = async (
    saga: SagaKey,
    language: BookLanguage,
    number: VolumeNumber,
  ): Promise<CoverUrl | undefined> => {
    const catalogue = await SeriesQuery.byId({ saga, language })
    return catalogue ? catalogueVolumeOf(catalogue, language, number)?.coverUrl : undefined
  }

  /** Describe a book Découvrir shows — a saga's volume, an edition awaited,
   *  an award winner — for its page, as a scan describes a book: the grounded
   *  model fills in its summary, genre, pages and publisher, and Audible its
   *  narrators and running time for a recording. Kept for every reader who
   *  opens the same book in the same language, so the call is paid once; a
   *  reader whose allowance is used up is refused one nobody described yet,
   *  and keeps the plain page.
   *
   *  Deprecated, and unlike `describeReleaseOf` it takes the book as the app
   *  names it, so any title and author can be sent: the call it makes spends
   *  one scan of the caller's allowance, as a typed title's lookup does, or a
   *  script could buy grounded calls outside the quota. A kept description is
   *  still free. */
  export const describeRelease = async (
    userId: UserId,
    seed: ReleaseSeed,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseDescription | Exclude<ScanOutcome, ScanResult>> => {
    const format = releaseFormatOf(seed.format)
    const language = seed.language ?? appLanguage
    const told = await ReleaseUseCase.describeTelling(
      userId,
      {
        key: releaseKeyOf(seed.title, seed.authors[0], format, language),
        title: seed.title,
        ...(seed.authors[0] ? { author: seed.authors[0] } : {}),
        originalLanguage: language,
        ...(seed.series
          ? {
              series: {
                name: seed.series.name,
                ...(seed.series.volume !== undefined ? { volume: seed.series.volume } : {}),
              },
            }
          : {}),
        format,
        language,
      },
      seed,
      appLanguage,
      now,
      // The caller pays for its search once searches are paid.
      ScanUseCase.lookUpEdition,
    )
    if (typeof told === 'string' || 'failed' in told) return told
    const kept = told.release.descriptions?.[appLanguage]
    if (!kept) throw new Error('A release just described holds no description')
    return kept.description
  }

  /** The hourly pass. First every reader whose sagas and authors were last
   *  worked out a day ago has their library read again, and every reader whose
   *  account is gone forgotten; then every saga anybody follows that is due —
   *  two weeks old with news, two months quiet, or held further than its last
   *  look found — is looked up on the web, the ones never looked up first, and
   *  what was found written into its catalogue; then every author, the same
   *  way. No more than `MAX_LOOKS_PER_DAY` in a day, and all stop when the
   *  budget is spent; whatever is not reached goes first next time. */
  export const watchDueSagas = async (
    now = new Date(),
    budgetMs = SCHEDULED_BUDGET_MS,
    startedAt = Date.now(),
  ): Promise<{
    synced: number
    watched: number
    failed: number
    deferred: number
    /** The readers following a saga or an author looked up: their tab changed. */
    changedReaders: UserId[]
  }> => {
    const overBudget = () => Date.now() - startedAt > budgetMs
    const [languages, stored, subscribers] = await Promise.all([
      UserQuery.allLanguages(),
      DiscoveryQuery.allReaders(),
      EntitlementQuery.subscribers(now),
    ])
    const userIds = [...languages.keys()]
    const readers = new Map(await withoutAccountsGone(stored, userIds))
    let synced = 0
    let failed = 0
    for (const userId of userIds) {
      if (overBudget()) break
      // Subscribers only: a lapsed account's sagas are not looked up for it, its reader
      // kept as it was for the day it subscribes again.
      if (!subscribers.has(userId)) continue
      const reader = readers.get(userId)
      if (!readerIsStale(reader, now)) continue
      try {
        const library = await withRequestCacheScope(() => libraryOf(userId, reader))
        // The account's language; a profile older than it that has not launched the
        // app since is written to as its last look at the tab said, else as its
        // library reads.
        const language =
          languages.get(userId) ?? reader?.language ?? likelyLanguageOf(library.sagas)
        readers.set(userId, await rememberReader(userId, library, language, now, true))
        synced += 1
      } catch (error) {
        failed += 1
        logger.warn('discovery reader sync failed', { error, userId })
      }
    }
    const pass = await watchesForThePass(
      [...readers.values()].filter((reader) => subscribers.has(reader.userId)),
      now,
    )
    const { watches, authorWatches, narratorWatches } = pass
    // The lookups replace the watches they write in these maps: what differs
    // from this copy afterwards is what changed.
    const sagasBefore = new Map(watches)
    const authorsBefore = new Map(authorWatches)
    // The day's model looks are shared: sagas first, then authors, whatever
    // is left waiting for the next day. Narrators are read off Audible's
    // catalogue, free: they take none of them.
    const left = looksLeftToday([...watches.values(), ...authorWatches.values()], now)
    const dueSagas = dueWatches(pass.readers, watches, now)
    const sagas = await lookUpAll(dueSagas.slice(0, left), watches, now, overBudget)
    const dueAuthors = dueAuthorWatches(pass.readers, authorWatches, now)
    const authorsLeft = Math.max(0, left - Math.min(left, dueSagas.length))
    // The credit the sagas found spent is spent for the authors too: they wait
    // for next hour, as on a spent budget.
    const authors = await lookUpAllAuthors(
      dueAuthors.slice(0, authorsLeft),
      authorWatches,
      now,
      sagas.refused ? () => true : overBudget,
    )
    const narrators = await lookUpAllNarrators(
      dueNarratorWatches(pass.readers, narratorWatches, now),
      narratorWatches,
      now,
      overBudget,
    )
    const capped =
      Math.max(0, dueSagas.length - left) + Math.max(0, dueAuthors.length - authorsLeft)
    // Best effort: without it, the next pass reads every watch followed.
    const next = pass.stateAfter()
    if (!passStateUnchanged(pass.stateBefore, next))
      await DiscoveryCommand.savePassState(next).catch((error) =>
        logger.warn('discovery pass state not saved', { error }),
      )
    const changedOf = <T>(after: ReadonlyMap<string, T>, before: ReadonlyMap<string, T>) =>
      new Set([...after].filter(([key, watch]) => before.get(key) !== watch).map(([key]) => key))
    return {
      synced,
      watched: sagas.watched + authors.watched + narrators.watched,
      failed: failed + sagas.failed + authors.failed + narrators.failed,
      deferred: sagas.deferred + authors.deferred + narrators.deferred + capped,
      changedReaders: readersFollowingOf(
        pass.readers,
        changedOf(watches, sagasBefore),
        changedOf(authorWatches, authorsBefore),
      ),
    }
  }

  /** The hourly pass's last step: the projections of the readers whose tab
   *  changed are marked stale, then every stale projection of a reader who
   *  opened the tab lately is worked out again, the new day's included, so
   *  their next opening reads it at once. What the budget leaves is worked out
   *  at the opening. */
  export const refreshProjections = async (
    changedReaders: readonly UserId[],
    now = new Date(),
    budgetMs = SCHEDULED_BUDGET_MS,
    startedAt = Date.now(),
  ): Promise<{ refreshed: number; failed: number; deferred: number }> => {
    // Dated like the rewrites below, which start no earlier: they make it fresh.
    if (changedReaders.length > 0) await DiscoveryCommand.recordLibraryChange(changedReaders, now)
    const states = await DiscoveryQuery.projectionStates()
    const changes = await DiscoveryQuery.libraryChanges(states.map((state) => state.userId))
    const due = projectionsToRefreshOf(states, changes, now)
    const byReader = Map.groupBy(due, (state) => state.userId)
    let refreshed = 0
    let failed = 0
    let visited = 0
    for (const [userId, readerStates] of byReader) {
      if (Date.now() - startedAt > budgetMs)
        return { refreshed, failed, deferred: due.length - visited }
      let deferred: number | undefined
      await withRequestCacheScope(async () => {
        const contexts = new Map<Language, Promise<ReaderContext>>()
        for (const state of readerStates) {
          if (Date.now() - startedAt > budgetMs) {
            deferred = due.length - visited
            return
          }
          visited += 1
          try {
            let shared = contexts.get(state.language)
            if (!shared) {
              shared = readerContextOf(userId, state.language, now)
              contexts.set(state.language, shared)
            }
            // The pass's own rewrite is no opening: the reader's last one stands.
            await projectDiscovery(
              userId,
              state.language,
              state.format,
              now,
              projectionOpenedAt(state),
              await shared,
            )
            refreshed += 1
          } catch (error) {
            failed += 1
            logger.warn('discovery projection not refreshed', { error, userId })
          }
        }
      })
      if (deferred !== undefined) return { refreshed, failed, deferred }
    }
    return { refreshed, failed, deferred: 0 }
  }

  /** One reader's stale projections worked out again, when they opened the tab
   *  lately: what the task queued by their last change runs, so their next
   *  opening reads the tab at once. `superseded` when the library changed since
   *  `quietSince`: that change queued a task of its own. */
  export const refreshReader = async (
    userId: UserId,
    quietSince: Date,
    now = new Date(),
  ): Promise<{ refreshed: number } | 'superseded'> => {
    const [states, change] = await Promise.all([
      DiscoveryQuery.projectionStatesOf(userId),
      DiscoveryQuery.libraryChange(userId),
    ])
    if (change && change.changedAt.getTime() >= quietSince.getTime()) return 'superseded'
    const changes = new Map(change ? [[userId, change]] : [])
    const due = projectionsToRefreshOf(states, changes, now)
    const contexts = new Map<Language, ReaderContext>()
    for (const state of due) {
      let shared = contexts.get(state.language)
      if (!shared) {
        shared = await readerContextOf(userId, state.language, now)
        contexts.set(state.language, shared)
      }
      await projectDiscovery(
        userId,
        state.language,
        state.format,
        now,
        projectionOpenedAt(state),
        shared,
      )
    }
    return { refreshed: due.length }
  }

  /** The morning pass: every volume that came out, pushed to the readers who
   *  follow its saga, and every work out by an author they hold and hearted or read by a
   *  narrator they follow, once. No model is called; the hourly pass already
   *  knows the dates. A reader's books are read only when one of their
   *  authors or narrators has something out. */
  export const sendAlertsToEveryReader = async (now = new Date()): Promise<{ readers: number }> => {
    const today = todayOf(now)
    // Only the watches with something out in the two weeks of grace: an
    // alert can be due for no other. Read before the readers, at no cost
    // when nothing came out.
    const [watches, authorWatches, narratorWatches] = await DiscoveryQuery.watchesReleasedOn(
      alertDaysOf(today),
    )
    if (watches.size + authorWatches.size + narratorWatches.size === 0) return { readers: 0 }
    const readers = await subscribingReaders(now)
    // For the readers who want Audible alone: a recording sold elsewhere is
    // left unsettled, so the look that finds it on Audible brings its alert.
    const every = { sagas: watches, authors: authorWatches, narrators: narratorWatches }
    const onAudible = {
      sagas: eachWatch(watches, (watch) => sagaWatchOnAudible(watch, today)),
      authors: eachWatch(authorWatches, (watch) => authorWatchOnAudible(watch, today)),
      narrators: eachWatch(narratorWatches, (watch) => narratorWatchOnAudible(watch, today)),
    }
    let reached = 0
    for (const reader of readers) {
      const sold = reader.audibleOnly ? onAudible : every
      try {
        const out = dueAlertsOf(reader, sold.sagas, today)
        const told =
          out.length === 0
            ? []
            : await withRequestCacheScope(() => KnownStoryQuery.standIns(reader.userId))
        const volumes = out.filter((alert) => !isVolumeKnown(alert, told))
        const unread = dueWorkAlertsOf(reader, sold.authors, sold.narrators, NO_WORK_CONTEXT, today)
        const works =
          unread.length === 0
            ? []
            : await withRequestCacheScope(async () => {
                // In a scope of its own, as the digest reads it: the reader's
                // library is not kept in memory until the pass ends.
                const [context, hearted] = await Promise.all([
                  workContextOf(reader.userId, now),
                  AuthorQuery.favoriteKeys(reader.userId),
                ])
                return dueWorkAlertsOf(
                  withHeartedAuthorsOf(reader, hearted),
                  sold.authors,
                  sold.narrators,
                  context,
                  today,
                )
              })
        // A volume or a work left out by what the reader holds, knows or awaits,
        // or by an author they did not heart, is settled unheard: left due, it read their
        // whole shelf again every morning of its two weeks of grace.
        const kept = new Set([...volumes, ...works].map(({ key }) => key))
        const passedOver = [...out, ...unread].flatMap(({ key }) => (kept.has(key) ? [] : [key]))
        const due = [
          ...volumes.map((alert) => ({ key: alert.key, ...alertOf(alert, reader.language) })),
          ...works.map((release) => ({
            key: release.key,
            ...workAlertOf(release, reader.language),
          })),
        ]
        if (due.length === 0) {
          if (passedOver.length > 0) await DiscoveryCommand.markNotified(reader.userId, passedOver)
          continue
        }
        // A release no device heard stays due: the reader may register one
        // before its two weeks are up.
        const settled: string[] = [...passedOver]
        for (const { key, title, body } of due) {
          const delivery = await NotificationUseCase.notify(reader.userId, {
            kind: 'translation',
            title,
            body,
            // Tapped, it opens the home, whose hero leads with what came out.
            link: 'shiori://home',
          })
          if (delivery !== 'undelivered') settled.push(key)
        }
        if (settled.length === 0) continue
        await DiscoveryCommand.markNotified(reader.userId, settled)
        if (settled.length > passedOver.length) reached += 1
      } catch (error) {
        logger.warn('release alerts failed', { error, userId: reader.userId })
      }
    }
    return { readers: reached }
  }

  /** The Sunday digest: one notification per reader naming the volumes newly
   *  announced for a known date in the sagas they follow, the ones they hold
   *  left out, each named once. No model is called; each reader's library is
   *  read to know what they hold. A reader with nothing new hears nothing. */
  export const sendDigestToEveryReader = async (now = new Date()): Promise<{ readers: number }> => {
    const readers = await subscribingReaders(now)
    const [watches, authorWatches, narratorWatches] = await everyWatchOf(readers)
    const today = todayOf(now)
    let reached = 0
    for (const reader of readers) {
      try {
        const announced = new Set(reader.announced ?? [])
        const [followed, context, editions, hearted, told] = await withRequestCacheScope(() =>
          Promise.all([
            SeriesUseCase.followed(reader.userId),
            workContextOf(reader.userId, now),
            announcedEditionsOf(reader.userId, now),
            AuthorQuery.favoriteKeys(reader.userId),
            KnownStoryQuery.standIns(reader.userId),
          ]),
        )
        const due = inAnnouncementOrder([
          ...newAnnouncementsOf(followed, watches, announced, today, told),
          // Named only for an author Actualités shows them under.
          ...newWorkAnnouncementsOf(
            withHeartedAuthorsOf(reader, hearted),
            authorWatches,
            narratorWatches,
            context,
            announced,
            today,
          ),
          ...editions.filter(({ key }) => !announced.has(key)),
        ])
        // Nothing new this week: no notification.
        if (due.length === 0) continue
        const delivery = await NotificationUseCase.notify(reader.userId, {
          kind: 'digest',
          ...digestOf(due, reader.language, today),
          link: 'shiori://discover',
        })
        // Named to no device, the volumes wait for next Sunday's digest.
        if (delivery === 'undelivered') continue
        await DiscoveryCommand.markAnnounced(
          reader.userId,
          due.map((announcement) => announcement.key),
        )
        reached += 1
      } catch (error) {
        logger.warn('release digest failed', { error, userId: reader.userId })
      }
    }
    return { readers: reached }
  }
}

// MARK: - The parts of a pass

/** Every watch the readers' alerts and digests are worked out from: their
 *  sagas', their authors' and their narrators', each in one getAll. */
const everyWatchOf = (readers: readonly DiscoveryReader[]) =>
  Promise.all([
    DiscoveryQuery.watches(readers.flatMap((reader) => reader.sagas.map(watchKeyOf))),
    DiscoveryQuery.authorWatches(
      readers.flatMap((reader) => (reader.authors ?? []).map(authorWatchKeyOf)),
    ),
    DiscoveryQuery.narratorWatches(
      readers.flatMap((reader) => (reader.narrators ?? []).map(narratorWatchKeyOf)),
    ),
  ])

/** What a reader holds, knows and awaits, folded, to tell a work they care for from
 *  one named by another alert. */
const workContextOf = async (userId: UserId, now: Date): Promise<WorkContext> => {
  const [books, awaited, known] = await Promise.all([
    BookQuery.shelf(userId),
    awaitedOf(userId, now),
    KnownStoryQuery.standIns(userId),
  ])
  // A story known is, in either format.
  const titlesIn = (format: ReleaseFormat) =>
    new Set(
      [...books.filter((book) => releaseFormatOf(book.format) === format), ...known].map((book) =>
        slugify(book.title),
      ),
    )
  return {
    sagaNames: new Set(books.flatMap((book) => (book.series ? [slugify(book.series.name)] : []))),
    heldTitles: { book: titlesIn('book'), audiobook: titlesIn('audiobook') },
    awaitedTitles: new Set(
      awaited.flatMap((view) => [
        slugify(view.source.title),
        ...(view.found ? [slugify(view.found.title)] : []),
      ]),
    ),
  }
}

/** The editions the reader awaits that are announced for a known date and
 *  still to come, as the digest names them. */
const announcedEditionsOf = async (userId: UserId, now: Date): Promise<Announcement[]> =>
  (await awaitedOf(userId, now)).flatMap((view): Announcement[] => {
    const date = view.found?.date
    if (view.state !== 'announced' || !date) return []
    const author = view.source.authors[0]
    return [
      {
        key: `edition--${view.watchKey}`,
        date,
        kind: 'edition',
        title: view.found?.title ?? view.source.title,
        ...(author ? { author } : {}),
      },
    ]
  })

/** What the tab is worked out from: the reader's sagas and authors, and which
 *  of them are watched. */
type Library = {
  followed: FollowedSeries[]
  shelved: ShelvedAuthor<Book>[]
  sagas: WatchedSaga[]
  authors: WatchedAuthor[]
  narrators: WatchedNarrator[]
  known: DiscoveryReader | undefined
  /** Whether the reader wants a recording said out only once Audible sells it. */
  audibleOnly: boolean
  /** The stories they know without a book, left out of what is offered. */
  knownStories: StandIn[]
}

type ReaderContext = { library: Library; awaited: AwaitedEditionView[] }

/** The reader's library, awaited editions and remembered watch list, loaded
 *  once across all stale formats refreshed for that reader in a pass. */
const readerContextOf = async (
  userId: UserId,
  language: Language,
  now: Date,
): Promise<ReaderContext> => {
  const [library, awaited] = await Promise.all([libraryOf(userId), awaitedOf(userId, now)])
  const remembered = await rememberReader(userId, library, language, now)
  return { library: { ...library, known: remembered }, awaited }
}

/** The tab in one format worked out from the library and the watches, and
 *  kept as the reader's projection for the next openings, with when the reader
 *  last opened the tab. */
const projectDiscovery = async (
  userId: UserId,
  language: Language,
  format: ReleaseFormat,
  now: Date,
  openedAt: Date,
  shared?: ReaderContext,
  changedAt?: Date,
): Promise<{ discovery: Discovery; yearVolumes: YearSagaVolume[] }> => {
  // `now` is taken before the first read: a change made while the tab is
  // worked out leaves the projection stale.
  const { library, awaited } =
    shared ??
    (await memoizedPerRequest(
      `discovery:reader-context:${userId}:${language}:${todayOf(now)}:${changedAt?.getTime() ?? ''}`,
      () => readerContextOf(userId, language, now),
    ))
  const { watches, authorWatches } = await watchesOf(library, format)
  const { discovery, yearVolumes } = await discoveryOf(
    library,
    watches,
    authorWatches,
    awaited,
    format,
    now,
  )
  await keepProjection({
    userId,
    format,
    language,
    day: todayOf(now),
    builtAt: now,
    openedAt,
    discovery,
    yearVolumes,
  })
  return { discovery, yearVolumes }
}

/** The reader opened the tab off a fresh projection: noted once a day, so the
 *  hourly pass keeps rewriting it while they come back, and opening the tab
 *  every few minutes does not cost a write each time. Best effort: an opening
 *  not noted only lets the projection age out sooner. */
const recordOpening = async (projection: DiscoveryProjectionState, now: Date) => {
  if (projection.openedAt && todayOf(projection.openedAt) === todayOf(now)) return
  try {
    await DiscoveryCommand.recordProjectionOpened(projection.userId, projection.format, now)
  } catch (error) {
    logger.warn('discovery projection opening not recorded', {
      error,
      userId: projection.userId,
    })
  }
}

/** Best effort: a projection not kept is worked out again at the next opening. */
const keepProjection = async (projection: DiscoveryProjection) => {
  try {
    const kept = await DiscoveryCommand.saveProjection(projection)
    if (!kept)
      logger.warn('discovery projection too large to keep', {
        userId: projection.userId,
        format: projection.format,
      })
  } catch (error) {
    logger.warn('discovery projection not kept', { error, userId: projection.userId })
  }
}

/** The authors' rows with the reader's hearts as they stand now: a heart is
 *  given or taken back without touching the library, so a projection never
 *  holds it — every reader of the tab, Actualités' favourite authors among
 *  them, takes it from here. */
const withHeartsOf = (discovery: Discovery, hearted: ReadonlySet<AuthorKey>): Discovery => ({
  ...discovery,
  authors: discovery.authors.map((row) => ({
    ...row,
    author: { ...row.author, favorite: hearted.has(row.author.key) },
  })),
})

/** The reader's sagas and authors, and what the passes know of them. The
 *  library is read once, shared by the sagas and the authors. */
const libraryOf = async (userId: UserId, known?: DiscoveryReader): Promise<Library> => {
  const [
    followed,
    shelved,
    reader,
    books,
    opinions,
    hearted,
    heartedNarrators,
    audibleOnly,
    knownStories,
  ] = await Promise.all([
    SeriesUseCase.followed(userId),
    AuthorUseCase.shelvedAuthors(userId),
    known ? Promise.resolve(known) : DiscoveryQuery.reader(userId),
    BookQuery.shelf(userId),
    SeriesOpinionQuery.all(userId),
    AuthorQuery.favoriteKeys(userId),
    NarratorQuery.favoriteKeys(userId),
    UserQuery.isAudibleOnly(userId),
    KnownStoryQuery.standIns(userId),
  ])
  return {
    audibleOnly,
    knownStories,
    followed,
    shelved,
    sagas: watchedSagasOf(followed),
    authors: watchedAuthorsOf(
      shelved.filter((author) => isFollowedAuthor(author, hearted)),
      new Set(followed.filter(({ state }) => state === 'unfollowed').map(({ id }) => id)),
    ),
    narrators: watchedNarratorsOf(shelvedNarratorsOf(books, opinions), heartedNarrators),
    known: reader,
  }
}

/** The watches the tab needs in one format: its sagas' and its authors', the
 *  other format's left unread — each in one getAll. */
const watchesOf = async (library: Library, format: ReleaseFormat) => {
  const [watches, authorWatches] = await Promise.all([
    DiscoveryQuery.watches(
      library.sagas.filter((saga) => formatOf(saga.seriesId) === format).map(watchKeyOf),
    ),
    DiscoveryQuery.authorWatches(
      library.authors.filter((author) => author.format === format).map(authorWatchKeyOf),
    ),
  ])
  return { watches, authorWatches }
}

/** The editions the reader awaits, as the app draws them: the Authors shelf
 *  and an author's page add the ones announced or out to the works the web
 *  found. */
const awaitedOf = async (userId: UserId, now: Date): Promise<AwaitedEditionView[]> => {
  const [awaited, known] = await Promise.all([
    AwaitedEditionQuery.byUser(userId),
    KnownStoryQuery.byUser(userId),
  ])
  const [releases, audibleOnly] = await Promise.all([
    ReleaseQuery.watchSummaries(awaited.map((edition) => edition.watchKey)),
    UserQuery.isAudibleOnly(userId),
  ])
  const today = todayOf(now)
  return AwaitedEditionQuery.named(
    userId,
    awaited
      .map((edition) => viewOf(edition, releases.get(edition.watchKey), today, audibleOnly))
      .filter(
        ({ source, found, awaitedAt }) =>
          !toldKnownSince([source.title, found?.title], source.authors[0], awaitedAt, known),
      ),
  )
}

/** The folded titles of editions awaited: a work the author's watch found
 *  under the same title is the same book, drawn once. */
const titlesOf = (awaited: readonly AwaitedEditionView[]): Set<string> =>
  new Set(awaited.map((view) => slugify(view.found?.title ?? view.source.title)))

/** The folded titles of an author's stories the reader knows without a book. */
const knownTitlesOf = (known: readonly StandIn[], author: string): string[] =>
  standInsBy(known, author).flatMap(titlesKeptOf).map(slugify)

/** The tab in one format out of the reader's library and the watches. */
const discoveryOf = async (
  library: Library,
  watches: ReadonlyMap<string, SagaWatch>,
  authorWatches: ReadonlyMap<string, AuthorWatch>,
  awaited: readonly AwaitedEditionView[],
  format: ReleaseFormat,
  now: Date,
): Promise<{ discovery: Discovery; yearVolumes: YearSagaVolume[] }> => {
  const today = todayOf(now)
  // A recording sold elsewhere alone is left out for a reader who wants Audible alone.
  const isSold = (volume: Pick<FoundVolume, 'asin' | 'date'>) =>
    !library.audibleOnly || format !== 'audiobook' || !isRecordingSoldElsewhere(volume, today)
  let unwatched = 0
  let followedCount = 0
  const yearVolumes: YearSagaVolume[] = []
  const rows = library.followed.flatMap((series): SagaDiscovery[] => {
    if (!isDiscoverable(series)) return []
    if (formatOf(series.saga) !== format) return []
    followedCount += 1
    const known = watches.get(watchKeyOf({ seriesId: series.saga, language: series.language }))
    const watch = known && library.audibleOnly ? sagaWatchWithoutOtherSellers(known) : known
    if (watch) {
      const outThisYear = yearVolumesOf(watch, series.catalogue, today).filter(isSold)
      if (outThisYear.length > 0) {
        const summary: YearVolumeSeries = {
          saga: series.saga,
          name: series.name,
          ...(series.author ? { author: series.author } : {}),
          ...(series.language ? { language: series.language } : {}),
          opinion: series.opinion,
          books: series.books.map(({ format: bookFormat }) => ({ format: bookFormat })),
        }
        for (const volume of outThisYear)
          yearVolumes.push({ series: summary, volume: shownVolumeOf(watch, volume), format })
      }
    }
    const answered = answeredVolumesOf(series, watch, library.knownStories)
    const releases = releasesOf(answered, watch, series.catalogue, today)
    if (!releases.watched) unwatched += 1
    const recent = recentReleasesOf(answered, watch, series.catalogue, today).filter(isSold)
    if (!releases.next && recent.length === 0) return []
    // The catalogue keeps volumes Audible's own listing dropped from the watch:
    // on Audible alone, only the ones the watch has there are missing.
    const onAudible = new Set(
      watch?.volumes.filter((volume) => volume.asin).map((volume) => volume.number),
    )
    const missing = missingVolumesOf(answered, watch, series.catalogue, today).filter(
      (number) => !library.audibleOnly || format !== 'audiobook' || onAudible.has(number),
    )
    return [{ ...releases, series, missing, recent }]
  })
  const sagas = inDiscoveryOrder(rows)
  const sagaTitles = new Set(
    [...watches.values()]
      .filter((watch) => formatOf(watch.seriesId) === format)
      .flatMap((watch) => watch.volumes.map((volume) => slugify(volume.title))),
  )
  const authors = await authorRowsOf(
    library,
    authorWatches,
    awaited,
    sagas,
    sagaTitles,
    format,
    today,
  )
  return {
    discovery: {
      sagas,
      authors: authors.rows,
      unwatched: unwatched + authors.unwatched,
      followed: followedCount + authors.followed,
    },
    yearVolumes,
  }
}

/** The Authors shelf in one format: every author the reader holds in it with
 *  a work announced or just out, outside any saga they hold — read or heard,
 *  followed or set aside — and every author they hold with an edition awaited
 *  in it announced or out, in the tab's order, with their portraits. */
const authorRowsOf = async (
  library: Library,
  watches: ReadonlyMap<string, AuthorWatch>,
  awaitedViews: readonly AwaitedEditionView[],
  sagaRows: readonly SagaDiscovery[],
  sagaTitles: ReadonlySet<string>,
  format: ReleaseFormat,
  today: string,
): Promise<{ rows: AuthorDiscovery[]; unwatched: number; followed: number }> => {
  const shelved = new Map(library.shelved.map((author) => [author.key, author]))
  const sagaNames = new Set([
    ...library.followed.map((series) => slugify(series.name)),
    ...library.shelved.flatMap((author) =>
      author.books.flatMap((book) => (book.series ? [slugify(book.series.name)] : [])),
    ),
  ])
  const awaitedBy = awaitedByAuthorOf(
    awaitedViews,
    format,
    library.shelved.flatMap((author) => author.books),
  )
  const sagasBy = sagasByAuthorOf(sagaRows)
  const watched = library.authors.filter((author) => author.format === format)
  let unwatched = 0
  const rows = watched.flatMap((watchedAuthor): AuthorDiscovery[] => {
    const known = watches.get(authorWatchKeyOf(watchedAuthor))
    const watch = known && library.audibleOnly ? authorWatchOnAudible(known, today) : known
    const author = shelved.get(watchedAuthor.authorKey)
    const awaited = awaitedBy.get(watchedAuthor.authorKey) ?? []
    const sagas = sagasBy.get(watchedAuthor.authorKey) ?? []
    if (!watch) unwatched += 1
    if (!author) return []
    const releases = authorReleasesOf(
      author.books,
      sagaNames,
      watch,
      today,
      new Set([
        ...titlesOf(awaited),
        ...sagaTitles,
        ...knownTitlesOf(library.knownStories, author.name),
      ]),
    )
    const quiet = !releases.next && releases.recent.length === 0
    if (quiet && awaited.length === 0 && sagas.length === 0) return []
    return [{ ...releases, awaited, sagas, author, language: watchedAuthor.language }]
  })
  // An author held only in the other format is on the shelf for what the
  // reader awaits of them in this one.
  const watchedKeys = new Set(watched.map((author) => author.authorKey))
  for (const [key, awaited] of awaitedBy) {
    const author = shelved.get(key)
    if (author && !watchedKeys.has(key)) {
      rows.push({ recent: [], awaited, sagas: sagasBy.get(key) ?? [], author })
    }
  }
  // An author with nothing dated of their own — an edition awaited, a volume
  // of a saga — closes the shelf.
  const dated = inDiscoveryOrder(rows)
  const ordered = await withListedCovers(
    [...dated, ...rows.filter((row) => !dated.includes(row))],
    format,
  )
  const portrayed = await AuthorUseCase.withPortraits(ordered.map((row) => row.author))
  return {
    rows: ordered.map((row, index) => ({ ...row, author: portrayed[index] ?? row.author })),
    unwatched,
    followed: watched.length,
  }
}

/** The authors' works drawn with the cover their page draws (`listedCoverOf`),
 *  off the shared releases that page keeps them in and the authors'
 *  bibliographies it starts from: one getAll each, and none for no work. A
 *  recording no source has a cover for is drawn with its book's. */
const withListedCovers = async <
  Row extends Pick<AuthorReleases, 'next' | 'recent'> & {
    author: Pick<ShelvedAuthor<Book>, 'key' | 'name'>
    language?: BookLanguage
  },
>(
  rows: Row[],
  format: ReleaseFormat,
): Promise<Row[]> => {
  const worked = rows.filter((row) => row.language && (row.next || row.recent.length > 0))
  if (worked.length === 0) return rows
  const keyOf = (row: Row, work: FoundWork, edition: ReleaseFormat) =>
    releaseKeyOf(work.title, row.author.name, edition, row.language ?? DEFAULT_BOOK_LANGUAGE)
  const editions = [...new Set<ReleaseFormat>([format, 'book'])]
  const keys = worked.flatMap((row) =>
    [...(row.next ? [row.next] : []), ...row.recent].flatMap((work) =>
      editions.map((edition) => keyOf(row, work, edition)),
    ),
  )
  const uniqueKeys = [...new Set(keys)]
  const [overlays, summaries, catalogues] = await Promise.all([
    ReleaseQuery.viewOverlays(uniqueKeys),
    ReleaseQuery.watchSummaries(uniqueKeys),
    AuthorQuery.byKeys(worked.map((row) => row.author.key)),
  ])
  const releaseOf = (key: string) => {
    const overlay = overlays.get(key)
    const summary = summaries.get(key)
    if (!overlay && !summary) return undefined
    return {
      ...(overlay?.chosenCover ? { chosenCover: overlay.chosenCover } : {}),
      ...(overlay?.descriptions ? { descriptions: overlay.descriptions } : {}),
      ...(summary?.found ? { found: summary.found } : {}),
    }
  }
  const authors = new Map(catalogues.map((author) => [author.key, author]))
  const covered = (row: Row, work: FoundWork): FoundWork => {
    const author = authors.get(row.author.key)
    const bibliography = Object.entries(author?.bibliographies ?? {}).find(
      ([language]) => language === row.language,
    )?.[1]
    const recorded =
      format === 'audiobook'
        ? listedCoverOf(releaseOf(keyOf(row, work, format)), work.coverUrl, {
            language: row.language,
          })
        : undefined
    const coverUrl =
      recorded ??
      listedCoverOf(releaseOf(keyOf(row, work, 'book')), work.coverUrl, {
        listed: bibliography && offeredWorkOf(bibliography, work.title),
        language: row.language,
      })
    return coverUrl ? { ...work, coverUrl } : work
  }
  return rows.map((row) =>
    worked.includes(row)
      ? {
          ...row,
          ...(row.next ? { next: covered(row, row.next) } : {}),
          recent: row.recent.map((work) => covered(row, work)),
        }
      : row,
  )
}

/** The watches the hourly pass decides on, read by what can be due rather than
 *  whole: the ones looked up in the last day (for `looksLeftToday`), the
 *  followed keys whose recorded `checkedAt` is missing or past its watch
 *  interval, the followed keys that may have no watch, and the sagas a reader
 *  may hold further on than a fresh watch. Unfollowed stale watches are never
 *  scanned. Any other followed key has a watch fresher than its interval that
 *  no reader outgrew, looked up more than a day ago: due for no look and
 *  outside today's count. The readers handed to the due rules follow only the
 *  keys read, so the looks made, their order and the day's count are the ones
 *  a pass reading every watch makes. */
const watchesForThePass = async (everyone: readonly DiscoveryReader[], now: Date) => {
  const followed = followedKeysOf(everyone)
  const dayAgo = new Date(now.getTime() - 86_400_000)
  const [state, sagaRecent, authorRecent] = await Promise.all([
    DiscoveryQuery.passState(),
    DiscoveryQuery.watchesCheckedSince(dayAgo),
    DiscoveryQuery.authorWatchesCheckedSince(dayAgo),
  ])
  const unwatched = possiblyUnwatchedOf(followed, state)
  const stale = staleKeysOf(followed, state, now)
  const [sagas, authors, narrators] = await Promise.all([
    withTheRestRead(
      sagaRecent,
      followed.sagas,
      [...unwatched.sagas, ...stale.sagas, ...mayBeBehindOf(everyone, state, now)],
      DiscoveryQuery.watches,
    ),
    withTheRestRead(
      authorRecent,
      followed.authors,
      [...unwatched.authors, ...stale.authors],
      DiscoveryQuery.authorWatches,
    ),
    withTheRestRead(
      [],
      followed.narrators,
      [...unwatched.narrators, ...stale.narrators],
      DiscoveryQuery.narratorWatches,
    ),
  ])
  return {
    watches: sagas.watches,
    authorWatches: authors.watches,
    narratorWatches: narrators.watches,
    readers: followingOnly(everyone, {
      sagas: sagas.keys,
      authors: authors.keys,
      narrators: narrators.keys,
    }),
    /** What the last pass left: the state not written again when unchanged. */
    stateBefore: state,
    /** What to leave for the next pass, once this one's looks are written. */
    stateAfter: (): DiscoveryPassState =>
      nextPassStateOf({
        before: state,
        followed,
        readers: everyone,
        watches: sagas.watches,
        authorWatches: authors.watches,
        narratorWatches: narrators.watches,
        now,
      }),
  }
}

/** The followed watches among the rows queried, with the keys still to read
 *  read by key; and every key now known, watch or none. */
const withTheRestRead = async <W extends { key: string }>(
  rows: readonly W[],
  followed: readonly string[],
  toRead: readonly string[],
  read: (keys: readonly string[]) => Promise<Map<string, W>>,
): Promise<{ watches: Map<string, W>; keys: Set<string> }> => {
  const following = new Set(followed)
  const watches = new Map(
    rows.filter((watch) => following.has(watch.key)).map((watch) => [watch.key, watch]),
  )
  const missing = [...new Set(toRead)].filter((key) => following.has(key) && !watches.has(key))
  for (const [key, watch] of await read(missing)) watches.set(key, watch)
  return { watches, keys: new Set([...watches.keys(), ...missing]) }
}

/** The readers the alerts go to: subscribers only, there being no free plan. */
const subscribingReaders = async (
  now: Date,
): Promise<(DiscoveryReader & { audibleOnly: boolean })[]> => {
  const [readers, subscribers] = await Promise.all([
    DiscoveryQuery.allReaders(),
    EntitlementQuery.subscribers(now),
  ])
  const subscribing = readers.filter((reader) => subscribers.has(reader.userId))
  // Written to in the language their account holds today, one getAll for the
  // pass: the one their last look at the tab left stands in for an account
  // that holds none yet.
  const choices = await UserQuery.alertChoicesOf(subscribing.map((reader) => reader.userId))
  return subscribing.map((reader) => {
    const choice = choices.get(reader.userId)
    return {
      ...reader,
      language: choice?.language ?? reader.language,
      audibleOnly: choice?.audibleOnly ?? false,
    }
  })
}

/** The watches as one kind of reader is told them, under the same keys. */
const eachWatch = <Watch>(watches: ReadonlyMap<string, Watch>, told: (watch: Watch) => Watch) =>
  new Map([...watches].map(([key, watch]) => [key, told(watch)]))

/** The readers whose account still exists, by id; the others are forgotten. A
 *  pass that read an account just before it was deleted writes its reader back
 *  after the deletion erased it, and the reader's sagas would then be looked
 *  up every two weeks for nobody. One that cannot be forgotten now is next hour. */
const withoutAccountsGone = async (
  stored: readonly DiscoveryReader[],
  userIds: readonly UserId[],
): Promise<[UserId, DiscoveryReader][]> => {
  const accounts = new Set(userIds)
  const gone = stored.filter((reader) => !accounts.has(reader.userId))
  await Promise.all(
    gone.map(async ({ userId }) => {
      try {
        await DiscoveryCommand.deleteForUser(userId)
      } catch (error) {
        logger.warn('reader of a deleted account not forgotten', { error, userId })
      }
    }),
  )
  return stored
    .filter((reader) => accounts.has(reader.userId))
    .map((reader) => [reader.userId, reader])
}

/** Keep what the passes need to know of a reader, writing only when it moved:
 *  opening the tab every few minutes must not cost a write each time. */
const rememberReader = async (
  userId: UserId,
  { sagas, authors, narrators, known }: Pick<Library, 'sagas' | 'authors' | 'narrators' | 'known'>,
  language: Language,
  now: Date,
  force = false,
): Promise<DiscoveryReader> => {
  const unchanged =
    known !== undefined &&
    known.language === language &&
    JSON.stringify(known.sagas) === JSON.stringify(sagas) &&
    JSON.stringify(known.authors ?? []) === JSON.stringify(authors) &&
    JSON.stringify(known.narrators ?? []) === JSON.stringify(narrators) &&
    !readerIsStale(known, now)
  if (unchanged && !force) return known
  return DiscoveryCommand.rememberLibrary(
    { userId, language, sagas, authors, narrators, syncedAt: now },
    known,
  )
}
