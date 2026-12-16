import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-069')

/** When the narrator watch started reading Audible's catalogue instead of a
 *  grounded web search. */
const AUDIBLE_SINCE = new Date('2026-12-16T10:29:00Z')
const LONG_AGO = new Date(0)

/** Marks due every narrator watch last looked up by the web search, so the
 *  next hourly pass reads it again off Audible's catalogue rather than a week
 *  after that search. The search found one recording where Audible lists
 *  dozens. One read per watch, a write only on a watch checked before the
 *  switch, nothing removed, no model call: the Audible lookups are free. */
export const narratorsReadOffAudible: Migration = {
  version: MigrationVersion(69),
  name: MigrationName('narrators-read-off-audible'),
  migrate: async ({ db }) => {
    let transformed = 0
    for (const doc of (await db.collection('narrator-watches').get()).docs) {
      const checkedAt = doc.data().checkedAt as Date | { toDate(): Date } | undefined
      const at = checkedAt instanceof Date ? checkedAt : checkedAt?.toDate()
      if (!at || at.getTime() <= LONG_AGO.getTime() || at >= AUDIBLE_SINCE) continue
      await doc.ref.update({ checkedAt: LONG_AGO })
      transformed += 1
    }
    logger.info('narrator watches made due', { transformed })
    return { ok: true, transformed }
  },
}
