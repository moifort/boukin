import type { InfluencerSighting } from '~/domain/influencer/types'
import { db } from '~/system/firebase'
import { genericDataConverter } from '~/utils/firestore'
import { oneDocumentPerUserAndKey } from '~/utils/user-documents'

// Flat, keyed by the reader and the account's folded handle: one reader meets
// one account once, whatever network it was on, so the pair IS the identity.
const sightings = oneDocumentPerUserAndKey({
  collection: () =>
    db()
      .collection('influencer-sightings')
      .withConverter(genericDataConverter<InfluencerSighting>()),
  keyOf: (sighting) => sighting.key,
})

export const { save, removeAllByUser } = sightings
export const findBy = sightings.findOne
