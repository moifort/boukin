import { releaseDaysOf } from '~/domain/discovery/business-rules'
import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-068')

/** The watches and where their dates sit: a saga's in its volumes, an author's
 *  and a narrator's in their works. */
const COLLECTIONS = [
  { name: 'saga-watches', field: 'volumes' },
  { name: 'author-watches', field: 'works' },
  { name: 'narrator-watches', field: 'works' },
] as const

/** Writes `releaseDays` on every saga, author and narrator watch stored before
 *  the field existed. The morning alerts now ask for the watches with a
 *  release in their two weeks of grace by that field, instead of reading every
 *  watch followed (some 800 documents a morning on 2026-12-14); a watch
 *  without it would never bring an alert until its next lookup rewrote it. One
 *  read per watch, a write only where the field is missing or stale, nothing
 *  removed, no model call. */
export const watchesDatedForAlerts: Migration = {
  version: MigrationVersion(68),
  name: MigrationName('watches-dated-for-alerts'),
  migrate: async ({ db }) => {
    let transformed = 0
    for (const { name, field } of COLLECTIONS) {
      for (const doc of (await db.collection(name).get()).docs) {
        const data = doc.data()
        const entries = Array.isArray(data[field]) ? (data[field] as { date?: string }[]) : []
        const releaseDays = releaseDaysOf(entries.map((entry) => entry.date))
        const stored = data.releaseDays as string[] | undefined
        if (stored && stored.join() === releaseDays.join()) continue
        await doc.ref.update({ releaseDays })
        transformed += 1
      }
      logger.info('watches dated', { collection: name, transformed })
    }
    return { ok: true, transformed }
  },
}
