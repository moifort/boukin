import { FieldValue } from 'firebase-admin/firestore'
import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-074')

/** Firestore takes at most 500 writes in one batch. */
const BATCH_SIZE = 400

/** An author's works now live in one bibliography per reading language. The
 *  single `series` and `books` stored before were titled in whichever language
 *  the first reader opened the page in, which no field recorded, and covered
 *  by the original edition: they are dropped, and each language's bibliography
 *  is asked for the first time a reader of it opens the page. The face, the
 *  facts and the readers' corrections are kept. */
export const authorBibliographiesByLanguage: Migration = {
  version: MigrationVersion(74),
  name: MigrationName('author-bibliographies-by-language'),
  migrate: async ({ db }) => {
    const stale = (await db.collection('authors').get()).docs.filter((doc) => {
      const data = doc.data()
      return 'series' in data || 'books' in data
    })
    for (let start = 0; start < stale.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const doc of stale.slice(start, start + BATCH_SIZE))
        batch.update(doc.ref, { series: FieldValue.delete(), books: FieldValue.delete() })
      await batch.commit()
    }
    logger.info('single-language bibliographies dropped', { authors: stale.length })
    return { ok: true, transformed: stale.length }
  },
}
