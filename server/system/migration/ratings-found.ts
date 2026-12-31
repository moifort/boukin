import { ratingKeyOf } from '~/domain/public-rating/business-rules'
import type { PublicRating, RatedBook } from '~/domain/public-rating/types'

const BATCH_SIZE = 400

type StoredBook = {
  title?: string
  authors?: string[]
  language?: string
  format?: string
  publicRating?: unknown
}

/** Writes the public ratings a nightly catch-up found
 *  (`scripts/missing-ratings.ts`), keyed as `public-ratings` is, on every book
 *  and shared lookup that holds none. A rating already there stays, so a second
 *  run writes nothing. Answers how many documents it wrote. */
export const writeRatingsFound = async (
  db: FirebaseFirestore.Firestore,
  ratings: Record<string, PublicRating>,
  now = new Date(),
): Promise<number> => {
  const writes: ((batch: FirebaseFirestore.WriteBatch) => void)[] = []

  const lookups = db.collection('public-ratings')
  const rated = new Set(
    (await lookups.get()).docs.filter((doc) => doc.data().rating).map((doc) => doc.id),
  )
  for (const [key, rating] of Object.entries(ratings)) {
    if (rated.has(key)) continue
    // Whole, so a lookup that found nobody or reached no source is settled.
    writes.push((batch) => batch.set(lookups.doc(key), { key, lookedUpAt: now, rating }))
  }

  for (const doc of (await db.collection('books').get()).docs) {
    const book = doc.data() as StoredBook
    if (book.publicRating || typeof book.title !== 'string') continue
    const rating =
      ratings[
        ratingKeyOf({
          title: book.title,
          author: book.authors?.[0],
          language: book.language ?? 'fr',
          audio: book.format === 'audiobook',
        } as RatedBook)
      ]
    if (rating) writes.push((batch) => batch.update(doc.ref, { publicRating: rating }))
  }

  for (let start = 0; start < writes.length; start += BATCH_SIZE) {
    const batch = db.batch()
    for (const write of writes.slice(start, start + BATCH_SIZE)) write(batch)
    await batch.commit()
  }
  return writes.length
}
