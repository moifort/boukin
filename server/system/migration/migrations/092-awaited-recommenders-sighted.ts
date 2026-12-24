import { chunk } from 'lodash-es'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'
import { foldedText } from '~/utils/slug'

// Firestore batches accept at most 500 operations.
const BATCH_SIZE = 400

const READER = 'e3622ZmIwCard6wyiVyAaWXGfSY2'

/** Two editions this reader awaits whose scan named the account that posted
 *  the screenshot, before awaiting kept it: the scan cache still says who. */
const NAMES_LOST = [
  {
    id: `${READER}--cite-des-permutants--greg-egan--audiobook--fr`,
    recommenderName: 'Altharic',
    scannedAt: new Date('2026-12-22T19:54:41.411Z'),
  },
  {
    id: `${READER}--malice--john-gwynne--audiobook--fr`,
    recommenderName: 'CULTURYTHM',
    scannedAt: new Date('2026-12-21T22:22:17.892Z'),
  },
]

/** The account migration 90 sighted under a handle the reader misspelt: their
 *  scans all read « Alicebruns ». */
const MISSPELT = { key: 'alicebrun', rightKey: 'alicebruns' }

const nameOf = (value: string) => value.replace(/\s+/gu, ' ').trim()
const keyOf = (name: string) => foldedText(nameOf(name))
const documentKeyOf = (key: string) => key.replaceAll(/[/~]/gu, '-')
const dateOf = (value: unknown): Date => {
  if (value instanceof Date) return value
  const date = (value as { toDate?: () => Date } | undefined)?.toDate?.()
  return date instanceof Date ? date : new Date(0)
}

type Sighting = {
  userId: string
  key: string
  handle: string
  platforms: string[]
  lastSeenAt: Date
}

/** Sights the accounts named on an edition awaited from a scan, which
 *  migration 86 looked for on the books and the wishes alone: without a
 *  sighting they are missing from the « Influenceurs » list. An account
 *  already sighted only has its last sight moved forward. On the way, gives
 *  two editions of one reader the account their scan named, and files under
 *  its real handle the one migration 90 misspelt.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const awaitedRecommendersSighted: Migration = {
  version: MigrationVersion(92),
  name: MigrationName('awaited-recommenders-sighted'),
  migrate: async ({ db }) => {
    const sightings = db.collection('influencer-sightings')
    const favorites = db.collection('influencer-favorites')
    const misspeltId = `${READER}~${MISSPELT.key}`
    const rightId = `${READER}~${MISSPELT.rightKey}`
    const [editions, sighted, misspeltHeart] = await Promise.all([
      db.collection('awaited-editions').get(),
      sightings.get(),
      favorites.doc(misspeltId).get(),
    ])
    const known = new Map(sighted.docs.map((doc) => [doc.id, doc.data()]))
    const writes: ((batch: FirebaseFirestore.WriteBatch) => void)[] = []
    const met = new Map<string, Sighting>()
    const meet = (userId: string, name: string, at: Date) => {
      const handle = nameOf(name)
      const key = keyOf(handle)
      if (key === '') return
      const id = `${userId}~${documentKeyOf(key)}`
      const previous = met.get(id)
      if (previous && previous.lastSeenAt >= at) return
      met.set(id, { userId, key, handle, platforms: [], lastSeenAt: at })
    }

    for (const doc of editions.docs) {
      const { userId, source, awaitedAt } = doc.data()
      const lost = NAMES_LOST.find((edition) => edition.id === doc.id)
      if (lost && !source?.recommenderName) {
        // As the edition awaited again from its scan is credited: to the
        // account, no longer to the friend whose shelf it was first seen on.
        const { bookId: _bookId, coverPath: _coverPath, ...kept } = source
        writes.push((batch) =>
          batch.update(doc.ref, {
            source: { ...kept, ownerId: READER, recommenderName: lost.recommenderName },
            origin: 'scan',
          }),
        )
        meet(READER, lost.recommenderName, lost.scannedAt)
      } else if (typeof source?.recommenderName === 'string' && source.ownerId === userId)
        meet(userId, source.recommenderName, dateOf(awaitedAt))
    }

    const misspelt = known.get(misspeltId)
    const right = met.get(rightId)
    if (misspelt && right) {
      right.platforms = misspelt.platforms ?? []
      writes.push((batch) => batch.delete(sightings.doc(misspeltId)))
      if (misspeltHeart.exists)
        writes.push((batch) => {
          batch.set(favorites.doc(rightId), { ...misspeltHeart.data(), key: MISSPELT.rightKey })
          batch.delete(favorites.doc(misspeltId))
        })
    }

    for (const [id, sighting] of met) {
      const before = known.get(id)
      if (!before) writes.push((batch) => batch.set(sightings.doc(id), sighting))
      else if (dateOf(before.lastSeenAt) < sighting.lastSeenAt)
        writes.push((batch) => batch.update(sightings.doc(id), { lastSeenAt: sighting.lastSeenAt }))
    }

    for (const slice of chunk(writes, BATCH_SIZE / 2)) {
      const batch = db.batch()
      for (const write of slice) write(batch)
      await batch.commit()
    }
    return { ok: true, transformed: writes.length }
  },
}
