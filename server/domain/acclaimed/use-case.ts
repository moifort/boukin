import {
  acclaimedOf,
  chartsFor,
  railOf,
  readGenresOf,
  releaseShownOf,
  STORE_CHARTS,
  watchKeyOf,
} from '~/domain/acclaimed/business-rules'
import { AcclaimedCommand } from '~/domain/acclaimed/command'
import { forgetSessions, readChart } from '~/domain/acclaimed/infrastructure/amazon-chart'
import { AcclaimedQuery } from '~/domain/acclaimed/query'
import type { AcclaimedKey, AcclaimedView, StoreChart } from '~/domain/acclaimed/types'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import { AwardQuery } from '~/domain/award/query'
import { BookQuery } from '~/domain/book/query'
import type { ReleaseFormat } from '~/domain/discovery/types'
import type { ReleaseIdentity, ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { SuggestionQuery } from '~/domain/suggestion/query'
import { WishQuery } from '~/domain/wish/query'
import { createLogger } from '~/system/logger'

const logger = createLogger('acclaimed')

/** How a chart is read: raised whenever its parsing changes what it keeps, so
 *  a run forced the same month reads again the charts an older one kept. */
const CHART_READING = 2

const isSameMonth = (a: Date, b: Date) =>
  a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth()

/** A pause between two charts, so the pass reads like one person browsing
 *  rather than a burst Amazon turns away: this long, up to twice as long. */
const PAUSE_BETWEEN_CHARTS_MS = 1500

/** How long the charts Amazon turned away wait before they are asked once
 *  more, with a fresh session. The whole pass stays within the scheduler's
 *  three minutes. */
const PAUSE_BEFORE_RETRY_MS = 20_000

const pause = (ms: number) =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve()

export namespace AcclaimedUseCase {
  /** Découvrir's « Populaires »: what the store charts of the genres the reader
   *  reads most acclaim, in the app's language, that they neither keep nor
   *  turned down — one genre after the other. Empty for a reader with no genre
   *  read enough. One read of the library, one of the dismissals, one per
   *  chart. */
  export const rail = async (userId: UserId, appLanguage: Language): Promise<AcclaimedView[]> => {
    // A book turned down anywhere in Découvrir is turned down here too: a
    // month's discovery by its title and author, a prize winner by its key,
    // which names the book as this rail's does.
    const [books, dismissed, wishes, awaited, discoveriesDismissed, prizesDismissed] =
      await Promise.all([
        BookQuery.shelf(userId),
        AcclaimedQuery.dismissedKeys(userId),
        WishQuery.byUser(userId),
        AwaitedEditionQuery.byUser(userId),
        SuggestionQuery.dismissals(userId),
        AwardQuery.dismissedKeys(userId),
      ])
    const picked = chartsFor(readGenresOf(books), appLanguage)
    if (picked.length === 0) return []
    const charts = new Map(
      (await AcclaimedQuery.chartsByIds(picked.map(({ chart }) => chart.id))).map((chart) => [
        chart.id,
        chart,
      ]),
    )
    return railOf(
      picked.flatMap(({ chart, genre }) => {
        const kept = charts.get(chart.id)
        return kept ? [{ chart: kept, genre }] : []
      }),
      [...books, ...wishes, ...discoveriesDismissed],
      new Set<string>([...dismissed, ...prizesDismissed]),
      appLanguage,
      new Set(awaited.map((edition) => edition.watchKey)),
    )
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
    const ofLanguage = STORE_CHARTS.filter((chart) => chart.language === appLanguage)
    const charts = await AcclaimedQuery.chartsByIds(ofLanguage.map((chart) => chart.id))
    for (const chart of charts) {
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
   *  month and keeps what it acclaims. No model call: two pages of Amazon a
   *  chart, fourteen charts. A chart Amazon turns away is asked once more
   *  before the pass ends, then keeps what it held; a pass forced again the
   *  same month asks only those. */
  export const watchCharts = async (
    now = new Date(),
    pauseMs = PAUSE_BETWEEN_CHARTS_MS,
  ): Promise<{ read: number; failed: number }> => {
    const kept = await AcclaimedQuery.chartsByIds(STORE_CHARTS.map((chart) => chart.id))
    const readThisMonth = new Set(
      kept
        .filter((chart) => isSameMonth(chart.readAt, now) && chart.reading === CHART_READING)
        .map((chart) => chart.id),
    )
    const due = STORE_CHARTS.filter((chart) => !readThisMonth.has(chart.id))
    forgetSessions()
    const turnedAway = await readCharts(due, now, pauseMs)
    let failed = turnedAway
    if (turnedAway.length > 0) {
      await pause(pauseMs > 0 ? PAUSE_BEFORE_RETRY_MS : 0)
      forgetSessions()
      failed = await readCharts(turnedAway, now, pauseMs)
    }
    for (const chart of failed) logger.warn('store chart not read', { chart: chart.id })
    return { read: due.length - failed.length, failed: failed.length }
  }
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

/** Reads these charts one after the other and keeps what each acclaims; the
 *  ones Amazon turned away. */
const readCharts = async (
  charts: readonly StoreChart[],
  now: Date,
  pauseMs: number,
): Promise<StoreChart[]> => {
  const turnedAway: StoreChart[] = []
  for (const [index, chart] of charts.entries()) {
    if (index > 0) await pause(pauseMs * (1 + Math.random()))
    const charted = await readChart(chart)
    if (charted === 'unreachable') {
      turnedAway.push(chart)
      continue
    }
    const books = acclaimedOf(chart, charted)
    await AcclaimedCommand.saveChart({
      id: chart.id,
      language: chart.language,
      genres: [...chart.genres],
      books,
      readAt: now,
      reading: CHART_READING,
    })
    logger.info('store chart read', { chart: chart.id, listed: charted.length, kept: books.length })
  }
  return turnedAway
}
