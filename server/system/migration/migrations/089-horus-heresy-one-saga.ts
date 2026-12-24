import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const KEPT = 'horus-heresy--dan-abnett--audio'
const DUPLICATE = 'horus-heresy--graham-mcneill--audio'

/** The Horus Heresy, heard, in one saga rather than one per author.
 *
 *  A saga's key holds the author of the volume it was built from, and this one
 *  changes hands from a volume to the next: "L'Ascension d'Horus" is Dan
 *  Abnett's, "Les Faux Dieux" Graham McNeill's. The second joins the first, whose
 *  catalogue lists the whole saga, for the readers who hold both. As when a
 *  reader merges two sagas, the kept one's opinion stands and the duplicate's
 *  goes; the shared documents stay. A second run writes nothing.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const horusHeresyOneSaga: Migration = {
  version: MigrationVersion(89),
  name: MigrationName('horus-heresy-one-saga'),
  migrate: async ({ db }) => {
    const volumesOf = async (saga: string) =>
      (await db.collection('books').where('series.saga', '==', saga).get()).docs
    const [kept, duplicates] = await Promise.all([volumesOf(KEPT), volumesOf(DUPLICATE)])
    const holders = new Set(kept.map((doc) => doc.data().userId))
    const moving = duplicates.filter((doc) => holders.has(doc.data().userId))
    const readers = new Set<string>(moving.map((doc) => doc.data().userId))

    const batch = db.batch()
    for (const doc of moving) {
      const { series } = doc.data()
      batch.update(doc.ref, {
        series: { ...series, saga: KEPT, id: String(series.id).replace(DUPLICATE, KEPT) },
      })
    }
    for (const userId of readers)
      batch.delete(db.collection('series-opinions').doc(`${userId}~${DUPLICATE}`))
    if (moving.length > 0) await batch.commit()
    for (const userId of readers) await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed: moving.length }
  },
}
