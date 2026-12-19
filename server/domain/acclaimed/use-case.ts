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
import { readChart } from '~/domain/acclaimed/infrastructure/amazon-chart'
import { AcclaimedQuery } from '~/domain/acclaimed/query'
import type { AcclaimedKey, AcclaimedView } from '~/domain/acclaimed/types'
import { BookQuery } from '~/domain/book/query'
import type { ReleaseFormat } from '~/domain/discovery/types'
import type { ReleaseIdentity, ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('acclaimed')

const isSameMonth = (a: Date, b: Date) =>
  a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth()

/** A pause between two chart pages, so the pass reads like one person
 *  browsing rather than a burst Amazon turns away. */
const PAUSE_BETWEEN_CHARTS_MS = 1500

export namespace AcclaimedUseCase {
  /** Découvrir's « Populaires »: what the store charts of the genres the reader
   *  reads most acclaim, in the app's language, that they neither keep nor
   *  turned down — one genre after the other. Empty for a reader with no genre
   *  read enough. One read of the library, one of the dismissals, one per
   *  chart. */
  export const rail = async (userId: UserId, appLanguage: Language): Promise<AcclaimedView[]> => {
    const [books, dismissed] = await Promise.all([
      BookQuery.shelf(userId),
      AcclaimedQuery.dismissedKeys(userId),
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
      books,
      dismissed,
      appLanguage,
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

  /** The daily pass: reads each store chart not yet read this month and keeps
   *  what it acclaims, so every chart is read once a month. No model call: two
   *  pages of Amazon a chart, fourteen charts. A chart Amazon turns away keeps
   *  what it held, and is asked again the next day. */
  export const watchCharts = async (
    now = new Date(),
    pauseMs = PAUSE_BETWEEN_CHARTS_MS,
  ): Promise<{ read: number; failed: number }> => {
    let read = 0
    let failed = 0
    // A chart read this month stands; one Amazon turned away is asked again
    // the next day, so a captcha costs a day rather than a month.
    const kept = await AcclaimedQuery.chartsByIds(STORE_CHARTS.map((chart) => chart.id))
    const readThisMonth = new Set(
      kept.filter((chart) => isSameMonth(chart.readAt, now)).map((chart) => chart.id),
    )
    const due = STORE_CHARTS.filter((chart) => !readThisMonth.has(chart.id))
    for (const [index, chart] of due.entries()) {
      if (index > 0 && pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs))
      const charted = await readChart(chart)
      if (charted === 'unreachable') {
        failed += 1
        logger.warn('store chart not read', { chart: chart.id })
        continue
      }
      const books = acclaimedOf(chart, charted)
      await AcclaimedCommand.saveChart({
        id: chart.id,
        language: chart.language,
        genres: [...chart.genres],
        books,
        readAt: now,
      })
      read += 1
      logger.info('store chart read', {
        chart: chart.id,
        listed: charted.length,
        kept: books.length,
      })
    }
    return { read, failed }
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
