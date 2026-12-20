import { createLogger } from '~/system/logger'
import {
  FOUND_RATINGS,
  READ_AT,
  REPORT_ANSWERS,
} from '~/system/migration/migrations/082-reported-ratings-and-links.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-082')

type StoredLookup = { rating?: unknown; unreachable?: unknown }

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

/** Answers the readers' reports of 2026-12-20. Writes the public ratings a
 *  report proved missing; drops every other lookup kept as « no rating », since
 *  an Amazon page that listed nothing was kept so for good — the next page that
 *  shows the book asks again; closes the reports it answered. A second run
 *  writes nothing. */
export const reportedRatingsAndLinks: Migration = {
  version: MigrationVersion(82),
  name: MigrationName('reported-ratings-and-links'),
  migrate: async ({ db }) => {
    let transformed = 0
    for (const doc of (await db.collection('public-ratings').get()).docs) {
      const lookup = doc.data() as StoredLookup
      if (lookup.rating || lookup.unreachable) continue
      const found = FOUND_RATINGS[doc.ref.id]
      if (found) {
        await doc.ref.update({ rating: found })
        logger.info('public rating found', { key: doc.ref.id })
      } else {
        await doc.ref.delete()
      }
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
    return { ok: true, transformed }
  },
}
