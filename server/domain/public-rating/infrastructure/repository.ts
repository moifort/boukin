import type { RatingLookup } from '~/domain/public-rating/types'
import { db } from '~/system/firebase'
import { genericDataConverter, withoutAbsentFields } from '~/utils/firestore'

// Shared, holding no reference to any reader: keyed by the book, so every
// reader who opens it reads the one lookup, and the store is asked once, for good.
const lookups = () =>
  db().collection('public-ratings').withConverter(genericDataConverter<RatingLookup>())

export const findBy = async (key: string): Promise<RatingLookup | undefined> =>
  (await lookups().doc(key).get()).data()

export const save = async (lookup: RatingLookup): Promise<void> => {
  await lookups().doc(lookup.key).set(withoutAbsentFields(lookup))
}
