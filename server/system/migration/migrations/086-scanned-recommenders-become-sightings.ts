import { chunk } from 'lodash-es'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'
import { foldedText } from '~/utils/slug'

// Firestore batches accept at most 500 operations.
const BATCH_SIZE = 400

const keyOf = (name: string) => foldedText(name.replace(/\s+/gu, ' ').trim())
const documentKeyOf = (key: string) => key.replaceAll(/[/~]/gu, '-')
const dateOf = (value: unknown): Date | undefined => {
  if (value instanceof Date) return value
  const date = (value as { toDate?: () => Date } | undefined)?.toDate?.()
  return date instanceof Date ? date : undefined
}

/** Records an influencer sighting for every account a reader scanned a post of
 *  before sightings existed: the recommender of a book or a wish that came
 *  from a scan. Without it, those accounts have no page lookup on the web and
 *  are missing from the Library's « Influenceurs » list. The network was not
 *  read then, so `platforms` stays empty; the web lookup finds it. An account
 *  already sighted is left as it is.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const scannedRecommendersBecomeSightings: Migration = {
  version: MigrationVersion(86),
  name: MigrationName('scanned-recommenders-become-sightings'),
  migrate: async ({ db }) => {
    const [books, wishes, sightings] = await Promise.all([
      db.collection('books').where('origin.kind', '==', 'scan').get(),
      db.collection('wishes').where('origin.kind', '==', 'scan').get(),
      db.collection('influencer-sightings').get(),
    ])
    const known = new Set(sightings.docs.map((doc) => doc.id))
    const found = new Map<
      string,
      { userId: string; key: string; handle: string; lastSeenAt: Date }
    >()
    const meet = (userId: unknown, name: unknown, at: Date | undefined) => {
      if (typeof userId !== 'string' || typeof name !== 'string') return
      const handle = name.replace(/\s+/gu, ' ').trim()
      const key = keyOf(handle)
      if (key === '') return
      const id = `${userId}~${documentKeyOf(key)}`
      if (known.has(id)) return
      const seenAt = at ?? new Date(0)
      const previous = found.get(id)
      if (!previous || previous.lastSeenAt < seenAt)
        found.set(id, { userId, key, handle, lastSeenAt: seenAt })
    }
    for (const doc of books.docs) {
      const book = doc.data()
      meet(book.userId, book.recommendation?.recommenderName, dateOf(book.addedAt))
    }
    for (const doc of wishes.docs) {
      const wish = doc.data()
      meet(wish.userId, wish.origin?.label, dateOf(wish.wishedAt))
    }
    const created = [...found.entries()]
    for (const slice of chunk(created, BATCH_SIZE)) {
      const batch = db.batch()
      for (const [id, sighting] of slice)
        batch.set(db.collection('influencer-sightings').doc(id), { ...sighting, platforms: [] })
      await batch.commit()
    }
    return { ok: true, transformed: created.length }
  },
}
