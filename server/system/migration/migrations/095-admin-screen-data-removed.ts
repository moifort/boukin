import { FieldValue } from 'firebase-admin/firestore'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

// Firestore batches accept at most 500 operations.
const BATCH_SIZE = 400

/** Removes what only the admin screen read, now that it is gone: the daily
 *  metrics projection (`admin-metrics`), the month's AI counters (`ai-usage`,
 *  one document a month) and the `admin` flag set by hand on a profile.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const adminScreenDataRemoved: Migration = {
  version: MigrationVersion(95),
  name: MigrationName('admin-screen-data-removed'),
  migrate: async ({ db }) => {
    const [metrics, usages, admins] = await Promise.all([
      db.collection('admin-metrics').get(),
      db.collection('ai-usage').get(),
      db.collection('users').where('admin', 'in', [true, false]).get(),
    ])
    const writes: ((batch: FirebaseFirestore.WriteBatch) => void)[] = [
      ...[...metrics.docs, ...usages.docs].map(
        (doc) => (batch: FirebaseFirestore.WriteBatch) => batch.delete(doc.ref),
      ),
      ...admins.docs.map(
        (doc) => (batch: FirebaseFirestore.WriteBatch) =>
          batch.update(doc.ref, { admin: FieldValue.delete() }),
      ),
    ]
    for (let start = 0; start < writes.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const write of writes.slice(start, start + BATCH_SIZE)) write(batch)
      await batch.commit()
    }
    return { ok: true, transformed: writes.length }
  },
}
