import type { RecommenderKey } from '~/domain/book/types'
import { documentKeyOf } from '~/domain/influencer/primitives'
import type { InfluencerCatalogue, InfluencerSighting } from '~/domain/influencer/types'
import type { Language } from '~/domain/shared/language'
import { db } from '~/system/firebase'
import { compositeId, genericDataConverter, oneDocumentByKey } from '~/utils/firestore'
import { oneDocumentPerUserAndKey } from '~/utils/user-documents'

// Flat, keyed by the reader and the account's folded handle: one reader meets
// one account once, whatever network it was on, so the pair IS the identity.
const sightings = oneDocumentPerUserAndKey({
  collection: () =>
    db()
      .collection('influencer-sightings')
      .withConverter(genericDataConverter<InfluencerSighting>()),
  keyOf: (sighting) => documentKeyOf(sighting.key),
})

export const { save, removeAllByUser } = sightings
export const findBy = (userId: InfluencerSighting['userId'], key: RecommenderKey) =>
  sightings.findOne(userId, documentKeyOf(key))
export const findAllBy = sightings.findAllByUser

/** How many accounts the reader met: one aggregation, what the Library reads
 *  to offer its « Influenceurs » row. */
export const countBy = async (userId: InfluencerSighting['userId']): Promise<number> => {
  const snapshot = await db()
    .collection('influencer-sightings')
    .where('userId', '==', userId)
    .count()
    .get()
  return snapshot.data().count
}

// Shared, one document per account and language, as a series catalogue is:
// what the web says of a public account holds no reference to any reader, so
// two readers who scanned the same account read one document and the grounded
// call is paid once per language.
const catalogues = oneDocumentByKey<string, InfluencerCatalogue>({
  collection: () =>
    db().collection('influencers').withConverter(genericDataConverter<InfluencerCatalogue>()),
  cacheKeyOf: (id) => `influencers:${id}`,
})
const catalogueId = (key: RecommenderKey, language: Language) =>
  compositeId(documentKeyOf(key), language)

export const findCatalogue = (key: RecommenderKey, language: Language) =>
  catalogues.findByKey(catalogueId(key, language))

export const findCatalogues = (keys: readonly RecommenderKey[], language: Language) =>
  catalogues.findManyByKeys(keys.map((key) => catalogueId(key, language)))

export const saveCatalogue = (catalogue: InfluencerCatalogue) =>
  catalogues.revise(catalogueId(catalogue.key, catalogue.language), () => catalogue)
