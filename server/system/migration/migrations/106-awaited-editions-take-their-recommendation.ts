import { chunk } from 'lodash-es'
import { DiscoveryCommand } from '~/domain/discovery/command'
import type { UserId } from '~/domain/shared/types'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

// How many books one getAll reads.
const BOOKS_AT_ONCE = 400

/** Gives an edition awaited from the reader's own copy whoever recommended
 *  that copy, which awaiting did not carry before: its page says it, and the
 *  edition takes it into the library. A friend's copy is left alone: its
 *  record says who advised the friend. An edition that has its own is kept.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const awaitedEditionsTakeTheirRecommendation: Migration = {
  version: MigrationVersion(106),
  name: MigrationName('awaited-editions-take-their-recommendation'),
  migrate: async ({ db }) => {
    const editions = (await db.collection('awaited-editions').get()).docs.filter((doc) => {
      const { userId, source, recommendation } = doc.data()
      return !recommendation && source?.bookId && source.ownerId === userId
    })
    const ids = [...new Set(editions.map((doc) => doc.data().source.bookId as string))]
    const books = new Map<string, FirebaseFirestore.DocumentData>()
    for (const slice of chunk(ids, BOOKS_AT_ONCE)) {
      const found = await db.getAll(...slice.map((id) => db.collection('books').doc(id)))
      for (const doc of found) {
        const data = doc.data()
        if (data) books.set(doc.id, data)
      }
    }
    const taking = editions.flatMap((doc) => {
      const { userId, source } = doc.data()
      const book = books.get(source.bookId)
      return book && book.userId === userId && book.recommendation
        ? [{ ref: doc.ref, userId, recommendation: book.recommendation }]
        : []
    })
    // Read again as each is written: the app is live, and an edition given up
    // or recommended meanwhile is left as the reader made it.
    let transformed = 0
    const changed = new Set<UserId>()
    for (const { ref, userId, recommendation } of taking) {
      const written = await db.runTransaction(async (tx) => {
        const stored = (await tx.get(ref)).data()
        if (!stored || stored.recommendation) return false
        tx.set(ref, { recommendation }, { merge: true })
        return true
      })
      if (!written) continue
      transformed += 1
      changed.add(userId as UserId)
    }
    // Découvrir draws the editions awaited from what it kept of them.
    if (changed.size > 0) await DiscoveryCommand.recordLibraryChange([...changed])
    return { ok: true, transformed }
  },
}
