import { chunk } from 'lodash-es'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'
import { foldedText } from '~/utils/slug'

// Firestore batches accept at most 500 operations.
const BATCH_SIZE = 400

/** Stamps every book a reader was told about with the folded name of whoever
 *  recommended it, which the influencer page queries on by equality. A book
 *  written before the field existed would otherwise be missing from the page
 *  until it was written again.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const booksCarryTheirRecommenderKey: Migration = {
  version: MigrationVersion(85),
  name: MigrationName('books-carry-their-recommender-key'),
  migrate: async ({ db }) => {
    const books = await db.collection('books').get()
    const changes = books.docs.flatMap((doc) => {
      const book = doc.data()
      const name = book.recommendation?.recommenderName
      if (typeof name !== 'string') return []
      const recommenderKey = foldedText(name.replace(/\s+/gu, ' ').trim())
      if (recommenderKey === '' || book.recommenderKey === recommenderKey) return []
      return [{ ref: doc.ref, recommenderKey }]
    })
    for (const slice of chunk(changes, BATCH_SIZE)) {
      const batch = db.batch()
      for (const { ref, recommenderKey } of slice) batch.update(ref, { recommenderKey })
      await batch.commit()
    }
    return { ok: true, transformed: changes.length }
  },
}
