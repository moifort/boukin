import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import {
  completionOf,
  type StoredBook,
} from '~/system/migration/migrations/056-incomplete-books-completed'
import { factsKeyOf } from '~/system/migration/migrations/056-incomplete-books-completed.data'
import { corrected } from '~/system/migration/migrations/065-catalogues-corrected'
import { writeFacesFoundByHand } from '~/system/migration/migrations/070-portraits-found-by-hand'
import {
  AUTHOR_PORTRAITS,
  BOOK_FACTS,
  CATALOGUE_ADDITIONS,
  COMPANIONS,
  RATINGS,
  READ_AT,
  REPORT_ANSWERS,
} from '~/system/migration/migrations/107-books-caught-up-2026-12-30.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import { writeRatingsFound } from '~/system/migration/ratings-found'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-107')

/** Firestore takes at most 500 writes in one batch. */
const BATCH_SIZE = 400

type FiledBook = StoredBook & {
  isbn13?: string
  series?: { id?: string; kind?: string; volume?: unknown }
}

type StoredReport = {
  problem?: string
  status?: string
  reportedAt?: Date | { toDate: () => Date }
  book?: { title?: string; authors?: string[] }
}

const dateOf = (value: StoredReport['reportedAt']): Date | undefined =>
  value instanceof Date ? value : value?.toDate?.()

/** The book's place in its saga when it is one to move beside the spine. */
const besideTheSpine = ({ series, isbn13 }: FiledBook) =>
  series?.kind === 'main' &&
  series.volume === undefined &&
  COMPANIONS.some((companion) => companion.seriesId === series.id && companion.isbn13 === isbn13)
    ? { series: { ...series, kind: 'companion' } }
    : {}

const fillCatalogues = async (db: FirebaseFirestore.Firestore) => {
  let transformed = 0
  for (const [id, correction] of Object.entries(CATALOGUE_ADDITIONS)) {
    const ref = db.collection('series').doc(id)
    const volumes = (await ref.get()).data()?.volumes
    if (!Array.isArray(volumes)) continue
    const next = corrected(volumes, correction, new Set())
    if (next.length === volumes.length) continue
    await ref.update({ volumes: next })
    logger.info('catalogue corrected', { seriesId: id })
    transformed++
  }
  return transformed
}

const answerReports = async (db: FirebaseFirestore.Firestore) => {
  const readAt = new Date(READ_AT)
  let transformed = 0
  for (const doc of (await db.collection('data-reports').get()).docs) {
    const { status, problem, book, ...report } = doc.data() as StoredReport
    const reportedAt = dateOf(report.reportedAt)
    if (status !== 'open' || !reportedAt || reportedAt > readAt) continue
    const answer = REPORT_ANSWERS.find(
      (candidate) =>
        candidate.problem === problem &&
        candidate.title === book?.title &&
        candidate.authors.join('|') === book.authors?.join('|'),
    )
    if (!answer) continue
    await doc.ref.update({
      status: answer.status,
      verdict: answer.verdict,
      handledAt: new Date(),
    })
    logger.info('data report answered', { status: answer.status })
    transformed++
  }
  return transformed
}

/** The data catch-up of 2026-12-30, from the reviewed facts of its data module,
 *  keyed by work, name and ISBN, never by reader or record: missing
 *  bibliographic fields, authors' faces and a public rating, written only where
 *  there is none; and the readers' reports it answers, one of which moves a
 *  collected edition beside the spine of its saga while it still sits on it. A
 *  second run writes nothing. No model call, nothing billed. */
export const booksCaughtUpOnDecember30: Migration = {
  version: MigrationVersion(107),
  name: MigrationName('books-caught-up-2026-12-30'),
  migrate: async ({ db }) => {
    const languages = new Map(
      (await db.collection('users').get()).docs.map((doc) => [
        doc.ref.id,
        String((doc.data() as { language?: string }).language ?? 'fr'),
      ]),
    )
    const writes: { ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }[] = []
    const touched = new Set<string>()
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as FiledBook
      if (typeof book.title !== 'string') continue
      const facts =
        BOOK_FACTS[factsKeyOf(book.title, book.authors ?? [], book.language, book.format)]
      const data = {
        ...(facts && completionOf(book, facts, languages.get(String(book.userId)) ?? 'fr')),
        ...besideTheSpine(book),
      }
      if (Object.keys(data).length === 0) continue
      writes.push({ ref: doc.ref, data })
      if (book.userId) touched.add(book.userId)
      // One line per book, so a wrong value can be found and undone: the
      // values themselves are the data module's, keyed by work.
      logger.info('book completed', { bookId: doc.ref.id, fields: Object.keys(data) })
    }
    for (let start = 0; start < writes.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const { ref, data } of writes.slice(start, start + BATCH_SIZE)) batch.update(ref, data)
      await batch.commit()
    }
    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    const faces = await writeFacesFoundByHand([], AUTHOR_PORTRAITS)
    const ratings = await writeRatingsFound(db, RATINGS)
    logger.info('faces and ratings written', { faces, ratings })
    const catalogues = await fillCatalogues(db)
    // Last, so a report is closed only once what it asked for is written.
    const reports = await answerReports(db)
    return { ok: true, transformed: writes.length + faces + ratings + catalogues + reports }
  },
}
