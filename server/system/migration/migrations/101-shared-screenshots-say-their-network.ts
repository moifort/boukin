import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'
import { foldedText } from '~/utils/slug'

const sightingIdOf = (userId: string, name: string) =>
  `${userId}~${foldedText(name.replace(/\s+/gu, ' ').trim()).replaceAll(/[/~]/gu, '-')}`

/** Gives the wishes and the awaited editions that came from a scan the network
 *  their screenshot was posted on, so their cover says « TikTok » rather than
 *  « Scanné »: the one the reader saw the account named on it. An account met
 *  on several networks, or on none, does not tell which, and a scan that named
 *  nobody kept no trace of a share: both are left as they are. No paid call.
 *
 *  Each document is read again in the transaction that writes it: readers are
 *  live while this runs, and one that was dropped, or wished again from
 *  elsewhere, is left as they made it.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const sharedScreenshotsSayTheirNetwork: Migration = {
  version: MigrationVersion(101),
  name: MigrationName('shared-screenshots-say-their-network'),
  migrate: async ({ db }) => {
    const [wishes, editions, sightings] = await Promise.all([
      db.collection('wishes').where('origin.kind', '==', 'scan').get(),
      db.collection('awaited-editions').where('origin', '==', 'scan').get(),
      db.collection('influencer-sightings').get(),
    ])
    const networks = new Map<string, string>()
    for (const doc of sightings.docs) {
      const platforms: string[] = doc.data().platforms ?? []
      const [platform] = platforms
      if (platform && platforms.length === 1) networks.set(doc.id, platform)
    }
    const networkOf = (userId: unknown, name: unknown) =>
      typeof userId === 'string' && typeof name === 'string'
        ? networks.get(sightingIdOf(userId, name))
        : undefined

    const wishNetwork = (wish: FirebaseFirestore.DocumentData) =>
      wish.origin?.kind === 'scan' && !wish.origin.sharedOn
        ? networkOf(wish.userId, wish.origin.label)
        : undefined
    const editionNetwork = (edition: FirebaseFirestore.DocumentData) =>
      edition.origin === 'scan' && !edition.sharedOn
        ? networkOf(edition.userId, edition.source?.recommenderName)
        : undefined

    const fill = (
      { ref }: FirebaseFirestore.DocumentSnapshot,
      networkIn: (data: FirebaseFirestore.DocumentData) => string | undefined,
      withNetwork: (data: FirebaseFirestore.DocumentData, sharedOn: string) => object,
    ) =>
      db.runTransaction(async (tx) => {
        const data = (await tx.get(ref)).data()
        const sharedOn = data && networkIn(data)
        if (!sharedOn) return 0
        tx.update(ref, withNetwork(data, sharedOn))
        return 1
      })

    let transformed = 0
    for (const doc of wishes.docs)
      if (wishNetwork(doc.data()))
        transformed += await fill(doc, wishNetwork, ({ origin }, sharedOn) => ({
          origin: { ...origin, sharedOn },
        }))
    for (const doc of editions.docs)
      if (editionNetwork(doc.data()))
        transformed += await fill(doc, editionNetwork, (_, sharedOn) => ({ sharedOn }))
    return { ok: true, transformed }
  },
}
