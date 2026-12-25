import { CoverCopyId } from '~/domain/cover-copy/primitives'
import type { CoverCopy, CoverCopyId as CoverCopyIdType } from '~/domain/cover-copy/types'
import { db } from '~/system/firebase'
import { genericDataConverter, withoutAbsentFields } from '~/utils/firestore'

// Shared, holding no reference to any reader: one document per image, under the
// hash of its address.
const copies = () =>
  db().collection('cover-copies').withConverter(genericDataConverter<CoverCopy>())

// The images to draw from their copy, in one document every instance reads: a
// read rather than a query on each. The ids stand in one string, since an array
// is indexed element by element, up to 40,000 a document, and the day Amazon
// goes this holds nearly all of them.
type LostCovers = { ids: string; updatedAt: Date }
const lost = () =>
  db().collection('lost-covers').withConverter(genericDataConverter<LostCovers>()).doc('current')

export const findAll = async (): Promise<CoverCopy[]> =>
  (await copies().get()).docs.map((doc) => doc.data())

export const findById = async (id: CoverCopyIdType): Promise<CoverCopy | undefined> =>
  (await copies().doc(id).get()).data()

export const save = async (copy: CoverCopy): Promise<CoverCopy> => {
  await copies().doc(copy.id).set(withoutAbsentFields(copy))
  return copy
}

export const remove = async (id: CoverCopyIdType): Promise<void> => {
  await copies().doc(id).delete()
}

export const findLostIds = async (): Promise<Set<CoverCopyIdType>> => {
  const ids = (await lost().get()).data()?.ids
  return new Set(ids ? ids.split(',').map((id) => CoverCopyId(id)) : [])
}

export const saveLostIds = async (
  ids: ReadonlySet<CoverCopyIdType>,
  updatedAt: Date,
): Promise<void> => {
  await lost().set({ ids: [...ids].join(','), updatedAt })
}
