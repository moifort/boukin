import type { Author, AuthorKey, AuthorMiss, PortraitUrl } from '~/domain/author/types'
import type { CoverUrl } from '~/domain/book/types'
import { db } from '~/system/firebase'
import { genericDataConverter, oneDocumentByKey, withoutAbsentFields } from '~/utils/firestore'
import { isPresent } from '~/utils/input'

// A single global collection, as `series` is. An author catalogue is a fact
// about the world with no reference to any reader, so one document serves
// everyone and the model call that produced it is paid once. It is never
// exposed through library sharing.
const authors = () => db().collection('authors').withConverter(genericDataConverter<Author>())

// `findManyByKeys`: one getAll for a page of the Authors tab rather than a
// lookup per row, sharing the per-author memo with `findByKey` both ways.
//
// `revise`: drops the memoized absence, so the page that built the catalogue
// reads it back in the same request. A read-modify-write on the entry as it
// stands when the transaction runs: a page's catalogue call, a reader's
// correction and a portrait lookup write the same shared document, and none
// may write back a copy read before another landed. `revise` answers undefined
// to leave it as it is, which is then what comes back. The memo is dropped
// either way.
export const { findByKey, findManyByKeys, revise } = oneDocumentByKey<AuthorKey, Author>({
  collection: authors,
  cacheKeyOf: (key) => `authors:${key}`,
})

/** Every face and cover the authors' pages draw, for the nightly pass that
 *  copies them. */
export const findImageUrls = async (): Promise<(CoverUrl | PortraitUrl)[]> =>
  (await authors().select('portraitUrl', 'bibliographies').get()).docs.flatMap((doc) => {
    const { portraitUrl, bibliographies } = doc.data() as Partial<Author>
    const works = Object.values(bibliographies ?? {}).flatMap(({ series, books }) => [
      ...series,
      ...books,
    ])
    return [portraitUrl, ...works.map(({ coverUrl }) => coverUrl)].filter(isPresent)
  })

const misses = () =>
  db().collection('author-misses').withConverter(genericDataConverter<AuthorMiss>())

export const findMiss = async (key: AuthorKey): Promise<AuthorMiss | undefined> =>
  (await misses().doc(key).get()).data()

export const saveMiss = async (miss: AuthorMiss): Promise<void> => {
  await misses().doc(miss.key).set(withoutAbsentFields(miss))
}
