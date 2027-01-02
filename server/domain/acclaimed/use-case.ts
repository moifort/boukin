import {
  acclaimedOf,
  BOOKS_PER_CHART,
  byReadersThenAcclaim,
  chartsFor,
  filledRail,
  fillersFor,
  RAIL_SIZE,
  railOf,
  ratedByReaders,
  readGenresOf,
  releaseShownOf,
  STORE_CHARTS,
  watchKeyOf,
} from '~/domain/acclaimed/business-rules'
import { AcclaimedCommand } from '~/domain/acclaimed/command'
import {
  readAudiblePage,
  readChart,
  readVolume,
} from '~/domain/acclaimed/infrastructure/store-chart'
import { AcclaimedQuery } from '~/domain/acclaimed/query'
import type {
  AcclaimedBook,
  AcclaimedCandidate,
  AcclaimedKey,
  AcclaimedView,
  ChartedBook,
  ChartLanguage,
  StoreChart,
} from '~/domain/acclaimed/types'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import { AwardQuery } from '~/domain/award/query'
import { BookQuery } from '~/domain/book/query'
import type { Book, Genre } from '~/domain/book/types'
import type { ReleaseFormat } from '~/domain/discovery/types'
import { KnownStoryQuery } from '~/domain/known-story/query'
import { PublicRatingUseCase } from '~/domain/public-rating/use-case'
import type { ReleaseIdentity, ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { SuggestionQuery } from '~/domain/suggestion/query'
import { WishQuery } from '~/domain/wish/query'
import { createLogger } from '~/system/logger'
import { eachWithAtMostInFlight } from '~/utils/concurrency'

const logger = createLogger('acclaimed')

/** How a chart is read: raised whenever its source or parsing changes what it
 *  keeps, so a run forced the same month reads again the charts an older one
 *  kept. */
const CHART_READING = 5

const isSameMonth = (a: Date, b: Date) =>
  a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth()

/** Charts fetched side by side: structured JSON APIs (Apple Books + Audible)
 *  answer them all in a few seconds with no scraping pauses. */
const CHARTS_IN_FLIGHT = 6

/** Volume lookups side by side within one chart. */
const LOOKUPS_IN_FLIGHT = 4

/** Volume lookups left unanswered before Audible is taken to have stopped
 *  answering: one alone leaves its book as the chart lists it, but a chart told
 *  no volume keeps every sequel, and waiting on each would outlast the pass. */
const MAX_LOOKUPS_UNANSWERED = 3

/** Votes asked side by side within one chart: Goodreads' search pages, so
 *  `CHARTS_IN_FLIGHT` times as many at once. */
const RATINGS_IN_FLIGHT = 3

/** How many pages of Audible's best-sellers a chart short of a rail
 *  (`RAIL_SIZE`) is read down to: the French history one holds nearly none on
 *  its first page, half of it podcasts. No further than a rail: the lower the
 *  page, the looser the genre. */
const AUDIBLE_PAGES = 4

/** Brief pause before retrying any chart that failed transiently. */
const PAUSE_BEFORE_RETRY_MS = 1_000

const pause = (ms: number) =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve()

export namespace AcclaimedUseCase {
  /** Découvrir's « Populaires »: what the store charts of the genres the reader
   *  reads most acclaim, in the app's language, that they neither keep nor
   *  turned down — one genre after the other. Short of ten, or for a reader with
   *  no genre read enough, other genres drawn for the month complete it. Empty
   *  for a language no chart is read in, without a read. */
  export const rail = async (
    userId: UserId,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AcclaimedView[]> => {
    if (!STORE_CHARTS.some((chart) => chart.language === appLanguage)) return []
    const books = await BookQuery.shelf(userId)
    const own = chartsFor(readGenresOf(books), appLanguage)
    return offeredOf(
      userId,
      books,
      own,
      appLanguage,
      RAIL_SIZE,
      fillersFor(userId, own, appLanguage, now),
    )
  }

  /** What the store chart of one genre acclaims, whether or not the reader
   *  reads it: every book of it they neither keep nor turned down. Empty for a
   *  genre no chart answers for, without a read. */
  export const ofGenre = async (
    userId: UserId,
    genre: Genre,
    appLanguage: Language,
  ): Promise<AcclaimedView[]> => {
    const own = chartsFor([genre], appLanguage)
    return own.length === 0
      ? []
      : offeredOf(userId, await BookQuery.shelf(userId), own, appLanguage, BOOKS_PER_CHART)
  }

  /** Describe one acclaimed book for its page, as its release: `not-found`
   *  for a book no chart of the app's language acclaims now. */
  export const describe = async (
    userId: UserId,
    key: string,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    for (const chart of await AcclaimedQuery.chartsIn(appLanguage)) {
      const book = chart.books.find((one) => one.key === key && one.format === format)
      if (!book) continue
      const genre = chart.genres[0]
      if (!genre) continue
      const view: AcclaimedView = {
        book,
        genre,
        language: appLanguage,
        watchKey: watchKeyOf(book, appLanguage),
      }
      return ReleaseUseCase.describeShown(
        userId,
        identityOf(view),
        releaseShownOf(view),
        appLanguage,
        now,
      )
    }
    return 'not-found'
  }

  /** "Pas intéressé" on an acclaimed book: gone from the rail. */
  export const dismiss = (userId: UserId, key: AcclaimedKey) =>
    AcclaimedCommand.dismiss(userId, key)

  /** The eye pressed again: the book is listed again. */
  export const reconsider = (userId: UserId, key: AcclaimedKey) =>
    AcclaimedCommand.reconsider(userId, key)

  /** The monthly pass, on the 1st: reads each store chart not yet read this
   *  month in parallel from Apple Books and Audible and keeps what it acclaims.
   *  No model call: about 490 free requests to the stores, most of
   *  them asking which volume of its series an Apple book is, then the votes of
   *  each book once for good, off the lookup its page reads. A chart one of
   *  its stores did not answer for is read again once before the pass ends,
   *  then keeps what it held, or takes what the other store lists when it held
   *  nothing; a pass forced again the same month asks only those. */
  export const watchCharts = async (
    now = new Date(),
    retryPauseMs = PAUSE_BEFORE_RETRY_MS,
  ): Promise<{ read: number; failed: number }> => {
    const kept = await AcclaimedQuery.chartsDirectByIds(STORE_CHARTS.map((chart) => chart.id))
    const readThisMonth = new Set(
      kept
        .filter((chart) => isSameMonth(chart.readAt, now) && chart.reading === CHART_READING)
        .map((chart) => chart.id),
    )
    const due = STORE_CHARTS.filter((chart) => !readThisMonth.has(chart.id))
    const turnedAway = await readCharts(due, now)
    let failed = turnedAway
    if (turnedAway.length > 0) {
      await pause(retryPauseMs)
      const held = new Set(kept.filter(({ books }) => books.length > 0).map(({ id }) => id))
      const neverHeld = turnedAway.map(({ id }) => id).filter((id) => !held.has(id))
      failed = await readCharts(turnedAway, now, new Set(neverHeld))
    }
    for (const chart of failed) logger.warn('store chart not read', { chart: chart.id })
    return { read: due.length - failed.length, failed: failed.length }
  }
}

/** What these charts acclaim and the reader does not hold, `size` at most, the
 *  `fillers` read only when the picked ones leave room. Five queries of what
 *  they set aside, one read a chart, one of the index the fillers come from, and
 *  one of the releases when they await another book of an author charted. */
const offeredOf = async (
  userId: UserId,
  books: readonly Book[],
  picked: readonly { chart: StoreChart; genre: Genre }[],
  appLanguage: Language,
  size: number,
  fillers: readonly { chart: StoreChart; genre: Genre }[] = [],
): Promise<AcclaimedView[]> => {
  // A book turned down anywhere in Découvrir is turned down here too: a
  // month's discovery by its title and author, a prize winner by its key,
  // which names the book as this rail's does.
  const [dismissed, wishes, awaited, discoveriesDismissed, prizesDismissed, known] =
    await Promise.all([
      AcclaimedQuery.dismissedKeys(userId),
      WishQuery.byUser(userId),
      AwaitedEditionQuery.byUser(userId),
      SuggestionQuery.dismissals(userId),
      AwardQuery.dismissedKeys(userId),
      KnownStoryQuery.standIns(userId),
      // Kept for the request: `keptOf` finds them read.
      AcclaimedQuery.chartsByIds(picked.map(({ chart }) => chart.id)),
    ])
  const shelf = [...books, ...wishes, ...discoveriesDismissed, ...known]
  const turnedDown = [...dismissed, ...prizesDismissed]
  const keptOf = async (asked: readonly { chart: StoreChart; genre: Genre }[]) => {
    const kept = new Map(
      (await AcclaimedQuery.chartsByIds(asked.map(({ chart }) => chart.id))).map((chart) => [
        chart.id,
        chart,
      ]),
    )
    const shown = asked.flatMap(({ chart, genre }) => {
      const found = kept.get(chart.id)
      return found ? [{ chart: found, genre }] : []
    })
    const awaitedByKey = await AwaitedEditionQuery.byWatchKey(
      awaited,
      shown.flatMap(({ chart }) => chart.books),
    )
    return { shown, awaitedKeys: new Set(awaitedByKey.keys()) }
  }
  const own = await keptOf(picked)
  const rail = railOf(
    own.shown,
    shelf,
    new Set<string>(turnedDown),
    appLanguage,
    own.awaitedKeys,
    size,
  )
  if (rail.length >= size || fillers.length === 0) return rail
  const others = await keptOf(fillers)
  return filledRail(
    rail,
    others.shown,
    (charts, room, shown) =>
      railOf(
        charts,
        shelf,
        new Set<string>([...turnedDown, ...shown]),
        appLanguage,
        others.awaitedKeys,
        room,
      ),
    size,
  )
}

/** The book an acclaimed release is of, as its watch names it. */
const identityOf = (view: AcclaimedView): ReleaseIdentity => ({
  key: view.watchKey,
  title: view.book.title,
  ...(view.book.authors[0] ? { author: view.book.authors[0] } : {}),
  originalLanguage: view.book.language,
  format: view.book.format,
  language: view.language,
})

/** Reads these charts concurrently and keeps what each acclaims; returns the
 *  ones a store did not answer for, kept all the same when in `keptInPart`,
 *  with no `reading`: the next pass asks them again, this month included. */
const readCharts = async (
  charts: readonly StoreChart[],
  now: Date,
  keptInPart: ReadonlySet<string> = new Set(),
): Promise<StoreChart[]> => {
  const turnedAway: StoreChart[] = []
  await eachWithAtMostInFlight(charts, CHARTS_IN_FLIGHT, async (chart) => {
    const listed = await readChart(chart)
    const isKeptInPart = keptInPart.has(chart.id) && listed.books.length > 0
    if (!listed.isWhole && !isKeptInPart) {
      turnedAway.push(chart)
      return
    }
    const told = await booksOf(chart, listed.books, now)
    const isWhole = listed.isWhole && told.isWhole
    if (!isWhole) turnedAway.push(chart)
    if (!isWhole && !isKeptInPart) return
    await AcclaimedCommand.saveChart({
      id: chart.id,
      language: chart.language,
      genres: [...chart.genres],
      books: told.books,
      readAt: now,
      ...(isWhole ? { reading: CHART_READING } : {}),
    })
    logger.info('store chart read', {
      chart: chart.id,
      listed: listed.books.length,
      kept: told.books.length,
      isWhole,
    })
  })
  return turnedAway
}

/** What a chart acclaims of what its stores list: Apple's books told their
 *  volume first, then further down Audible's best-sellers while the chart is
 *  short, each with its readers' votes, the best rated first. Not whole once
 *  Audible or the sites that count the votes stop answering, which ends it
 *  there. */
const booksOf = async (
  chart: StoreChart,
  listed: readonly ChartedBook[],
  now: Date,
): Promise<{ books: AcclaimedBook[]; isWhole: boolean }> => {
  const charted = [...listed]
  let unanswered = 0
  await eachWithAtMostInFlight([...listed.entries()], LOOKUPS_IN_FLIGHT, async ([index, book]) => {
    if (book.source !== 'apple' || acclaimedOf(chart, [book]).length === 0) return
    if (unanswered >= MAX_LOOKUPS_UNANSWERED) return
    const seriesSequence = await readVolume(chart, book)
    if (seriesSequence === 'unreachable') unanswered += 1
    else if (seriesSequence !== undefined) charted[index] = { ...book, seriesSequence }
  })
  let rated = await popularOf(acclaimedOf(chart, charted), chart.language, now)
  if (unanswered >= MAX_LOOKUPS_UNANSWERED) return { ...rated, isWhole: false }
  for (
    let page = 1;
    page < AUDIBLE_PAGES && rated.isWhole && rated.books.length < RAIL_SIZE;
    page += 1
  ) {
    const further = await readAudiblePage(chart, page)
    if (further === 'unreachable') return { ...rated, isWhole: false }
    charted.push(...further)
    rated = await popularOf(acclaimedOf(chart, charted), chart.language, now)
  }
  return rated
}

/** The candidates enough readers voted for, under those readers' rating, the
 *  best first. Not whole, and given up there, once over a third of the lookups
 *  met no answer: a book or two no site could be asked about are left out, a
 *  silent site would empty the chart. */
const popularOf = async (
  candidates: readonly AcclaimedCandidate[],
  language: ChartLanguage,
  now: Date,
): Promise<{ books: AcclaimedBook[]; isWhole: boolean }> => {
  const books: AcclaimedBook[] = []
  let unanswered = 0
  const isSilent = () => unanswered * 3 > candidates.length
  await eachWithAtMostInFlight(candidates, RATINGS_IN_FLIGHT, async (candidate) => {
    if (isSilent()) return
    const lookup = await PublicRatingUseCase.lookupOf(
      {
        title: candidate.title,
        ...(candidate.authors[0] ? { author: candidate.authors[0] } : {}),
        language: candidate.language,
      },
      now,
      true,
    )
    const book = ratedByReaders(candidate, lookup.rating)
    if (book) books.push(book)
    else if (lookup.unreachable) unanswered += 1
  })
  return {
    books: books.sort((a, b) => byReadersThenAcclaim(a, b, language)).slice(0, BOOKS_PER_CHART),
    isWhole: !isSilent(),
  }
}
