import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const READER = 'e3622ZmIwCard6wyiVyAaWXGfSY2'
const ACCOUNTS = [
  { handle: 'Altharic', key: 'altharic' },
  { handle: 'alicebrun', key: 'alicebrun' },
]

/** Two TikTok accounts one reader follows, from before scans recorded where a
 *  recommendation came from: Altharic is named on a book of theirs, alicebrun
 *  on none, and nothing said either was an account, so migration 86 left them
 *  out. The reader says both come from TikTok; this sights them there, for that
 *  reader alone, dated from the latest book naming the account, or from now.
 *  A name typed by hand cannot be told from a friend's, so no other reader is
 *  touched. A sighting already there is left as it is.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const tiktokAccountsSighted: Migration = {
  version: MigrationVersion(90),
  name: MigrationName('tiktok-accounts-sighted'),
  migrate: async ({ db }) => {
    const sightings = db.collection('influencer-sightings')
    const [existing, books] = await Promise.all([
      Promise.all(ACCOUNTS.map(({ key }) => sightings.doc(`${READER}~${key}`).get())),
      db.collection('books').where('userId', '==', READER).get(),
    ])
    const dateOf = (value: unknown): Date | undefined => {
      if (value instanceof Date) return value
      const date = (value as { toDate?: () => Date } | undefined)?.toDate?.()
      return date instanceof Date ? date : undefined
    }
    const missing = ACCOUNTS.filter((_, index) => !existing[index]?.exists)
    const batch = db.batch()
    for (const { handle, key } of missing) {
      const dates = books.docs
        .map((doc) => doc.data())
        .filter((book) => book.recommendation?.recommenderName === handle)
        .map((book) => dateOf(book.addedAt))
        .filter((date): date is Date => date !== undefined)
      const lastSeenAt = dates.length > 0 ? new Date(Math.max(...dates.map(Number))) : new Date()
      batch.set(sightings.doc(`${READER}~${key}`), {
        userId: READER,
        key,
        handle,
        platforms: ['tiktok'],
        lastSeenAt,
      })
    }
    if (missing.length > 0) await batch.commit()
    return { ok: true, transformed: missing.length }
  },
}
