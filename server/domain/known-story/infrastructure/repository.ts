import type { KnownStory } from '~/domain/known-story/types'
import { db } from '~/system/firebase'
import { genericDataConverter } from '~/utils/firestore'
import { oneDocumentPerUserAndKey } from '~/utils/user-documents'

// Private: one document per reader and story, read once per request — every
// list that offers books leaves them out.
const stories = oneDocumentPerUserAndKey({
  collection: () =>
    db().collection('known-stories').withConverter(genericDataConverter<KnownStory>()),
  keyOf: (story) => story.key,
  cacheTag: 'known-stories',
})

export const { findAllByUser, save, remove, removeAllByUser } = stories
