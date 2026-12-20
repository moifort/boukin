import { AnalyticsCommand } from '~/domain/analytics/command'
import { VolumeNumber } from '~/domain/series/primitives'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import {
  READ_AT,
  REPORT_ANSWERS,
  VOLUME_CORRECTIONS,
} from '~/system/migration/migrations/081-primal-hunter-volume-corrected.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-081')

type StoredBook = {
  userId?: string
  audibleAsin?: string
  series?: { id?: string; volume?: unknown }
}

type StoredReport = {
  problem?: string
  status?: string
  reportedAt?: Date | { toDate: () => Date }
  book?: { title?: string; authors?: string[] }
}

const dateOf = (value: StoredReport['reportedAt']): Date | undefined =>
  value instanceof Date ? value : value?.toDate?.()

const sameAuthors = (a: string[] | undefined, b: string[]) =>
  !!a && a.length === b.length && a.every((author, index) => author === b[index])

/** Answers the readers' reports of 2026-12-20: puts the recording a report
 *  proved misfiled back at its volume — compare-and-set, so a volume a reader
 *  changed since stays theirs — and closes the reports it answered. A second
 *  run writes nothing. */
export const primalHunterVolumeCorrected: Migration = {
  version: MigrationVersion(81),
  name: MigrationName('primal-hunter-volume-corrected'),
  migrate: async ({ db }) => {
    const touched = new Set<string>()
    let transformed = 0
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      const correction = VOLUME_CORRECTIONS.find(
        (candidate) =>
          candidate.seriesId === book.series?.id && candidate.audibleAsin === book.audibleAsin,
      )
      if (!correction || book.series?.volume !== correction.from) continue
      await doc.ref.update({ series: { ...book.series, volume: VolumeNumber(correction.to) } })
      logger.info('book completed', { bookId: doc.ref.id, fields: ['series.volume'] })
      if (book.userId) touched.add(book.userId)
      transformed++
    }

    const readAt = new Date(READ_AT)
    for (const doc of (await db.collection('data-reports').get()).docs) {
      const report = doc.data() as StoredReport
      if (report.status !== 'open') continue
      const reportedAt = dateOf(report.reportedAt)
      if (!reportedAt || reportedAt > readAt) continue
      const answer = REPORT_ANSWERS.find(
        (candidate) =>
          candidate.problem === report.problem &&
          candidate.title === report.book?.title &&
          sameAuthors(report.book?.authors, candidate.authors),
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

    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed }
  },
}
