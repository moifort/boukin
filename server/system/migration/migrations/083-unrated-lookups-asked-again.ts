import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-083')

const BATCH_SIZE = 400

/** Deletes every shared `public-ratings` lookup that holds no rating, so the
 *  next page that shows the book asks the stores again — now with the main
 *  title too when the whole one carries a subtitle, which they found nothing
 *  for. A lookup that holds a rating stays. Store search pages only: no model
 *  call, nothing billed. A second run deletes nothing. */
export const unratedLookupsAskedAgain: Migration = {
  version: MigrationVersion(83),
  name: MigrationName('unrated-lookups-asked-again'),
  migrate: async ({ db }) => {
    const unrated = (await db.collection('public-ratings').get()).docs.filter(
      (doc) => !doc.data().rating,
    )
    for (let start = 0; start < unrated.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const doc of unrated.slice(start, start + BATCH_SIZE)) batch.delete(doc.ref)
      await batch.commit()
    }
    logger.info('unrated lookups deleted', { count: unrated.length })
    return { ok: true, transformed: unrated.length }
  },
}
