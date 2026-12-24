import type { DocumentData, Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

/** The mention in a saga's key: at the end of the name, before the author. */
const MENTION_IN_KEY = /-french-edition(?=--)/

const bare = (key: string) => key.replace(MENTION_IN_KEY, '')

const isMarked = (value: unknown): value is string =>
  typeof value === 'string' && MENTION_IN_KEY.test(value)

const listOf = (value: unknown): DocumentData[] => (Array.isArray(value) ? value : [])

/** The lists of keys that hold a marked one, rewritten bare. */
const bareLists = (data: DocumentData, fields: readonly string[]) =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const keys = listOf(data[field])
      if (!keys.some(isMarked)) return []
      return [[field, [...new Set(keys.map((key) => (isMarked(key) ? bare(key) : key)))]]]
    }),
  )

/** The collections whose documents are filed under a saga's key, with the
 *  fields that repeat it. */
const FILED_UNDER_SAGA = [
  { collection: 'series', fields: ['id', 'saga'] },
  { collection: 'saga-watches', fields: ['key', 'seriesId'] },
  { collection: 'series-opinions', fields: ['seriesId'] },
] as const

/** Move one document to its bare key, in a transaction. One already filed
 *  there is what a later import built: it stands. */
const moved = (
  db: Firestore,
  legacy: QueryDocumentSnapshot,
  collection: string,
  fields: readonly string[],
) =>
  db.runTransaction(async (tx) => {
    const target = db.collection(collection).doc(bare(legacy.ref.id))
    const [still, current] = [await tx.get(legacy.ref), await tx.get(target)]
    const data = still.data()
    if (!data) return false
    if (!current.exists) {
      const renamed = fields.flatMap((field) =>
        isMarked(data[field]) ? [[field, bare(data[field])]] : [],
      )
      tx.set(target, { ...data, ...Object.fromEntries(renamed) })
    }
    tx.delete(legacy.ref)
    return true
  })

/** Files the French recordings' sagas under the key an import builds today,
 *  "solo-leveling--chugong--audio" for "solo-leveling-french-edition--…": the
 *  next volume bought would otherwise have opened a second saga of the same
 *  name. The catalogue, the release watch and the reader's opinion move with
 *  the books, and what the release watch remembers of each reader is rewritten,
 *  so nothing is looked up or announced again. A second run writes nothing.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const sagaKeysWithoutEditionMention: Migration = {
  version: MigrationVersion(88),
  name: MigrationName('saga-keys-without-edition-mention'),
  migrate: async ({ db }) => {
    let transformed = 0
    for (const { collection, fields } of FILED_UNDER_SAGA)
      for (const doc of (await db.collection(collection).get()).docs)
        if (isMarked(doc.ref.id) && (await moved(db, doc, collection, fields))) transformed++

    const touched = new Set<string>()
    for (const doc of (await db.collection('books').get()).docs) {
      const { series, userId } = doc.data()
      if (!isMarked(series?.saga) && !isMarked(series?.id)) continue
      await doc.ref.update({
        series: {
          ...series,
          ...(isMarked(series.id) ? { id: bare(series.id) } : {}),
          ...(isMarked(series.saga) ? { saga: bare(series.saga) } : {}),
        },
      })
      if (userId) touched.add(userId)
      transformed++
    }

    for (const doc of (await db.collection('discovery-readers').get()).docs) {
      const data = doc.data()
      const renamed = {
        ...(listOf(data.sagas).some((saga) => isMarked(saga.seriesId))
          ? {
              sagas: listOf(data.sagas).map((saga) =>
                isMarked(saga.seriesId) ? { ...saga, seriesId: bare(saga.seriesId) } : saga,
              ),
            }
          : {}),
        ...bareLists(data, ['notified', 'announced']),
      }
      if (Object.keys(renamed).length === 0) continue
      await doc.ref.update(renamed)
      transformed++
    }
    for (const doc of (await db.collection('discovery-pass').get()).docs) {
      const { followed } = doc.data()
      const renamed = bareLists(followed ?? {}, ['sagas'])
      if (Object.keys(renamed).length === 0) continue
      await doc.ref.update({ followed: { ...followed, ...renamed } })
      transformed++
    }

    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed }
  },
}
