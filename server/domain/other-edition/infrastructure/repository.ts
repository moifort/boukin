import type { EditionLookup } from '~/domain/other-edition/types'
import { db } from '~/system/firebase'
import { genericDataConverter, transactionally, withoutAbsentFields } from '~/utils/firestore'

// Shared, holding no reference to any reader: keyed by the edition, so the
// catalogues are asked once for every reader who opens the book.
const lookups = () =>
  db().collection('other-editions').withConverter(genericDataConverter<EditionLookup>())

export const findBy = async (key: string): Promise<EditionLookup | undefined> =>
  (await lookups().doc(key).get()).data()

/** Writes what `revise` makes of the lookup stored now, and answers it: two
 *  readers may look one edition up at once. */
export const revise = (
  key: string,
  revise: (current: EditionLookup | undefined) => EditionLookup,
): Promise<EditionLookup> =>
  transactionally(async (tx) => {
    const ref = lookups().doc(key)
    const lookup = revise((await tx.get(ref)).data())
    tx.set(ref, withoutAbsentFields(lookup))
    return lookup
  })
