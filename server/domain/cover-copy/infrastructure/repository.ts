import { gunzipSync, gzipSync } from 'node:zlib'
import { CoverCopyId } from '~/domain/cover-copy/primitives'
import type { CoverCopy, CoverCopyId as CoverCopyIdType } from '~/domain/cover-copy/types'
import { db } from '~/system/firebase'
import { genericDataConverter, transactionally, withoutAbsentFields } from '~/utils/firestore'

// Shared, holding no reference to any reader: one document per image, under the
// hash of its address.
const copies = () =>
  db().collection('cover-copies').withConverter(genericDataConverter<CoverCopy>())

// Every stored cover copy in one compact gzipped document so the nightly
// `keep-cover-copies` pass pays 1 document read instead of scanning thousands of
// individual `cover-copies/{id}` documents every night. Past Firestore's
// document ceiling, falls back transparently to scanning `cover-copies`.
type CoverCopyIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const copyIndexDoc = () =>
  db()
    .collection('cover-copy-index')
    .withConverter(genericDataConverter<CoverCopyIndex>())
    .doc('current')

const MAX_STORED_COVER_COPY_INDEX = 850_000
const DATE_MARK = '$date'

const encodeCopyIndex = (entries: ReadonlyMap<CoverCopyIdType, CoverCopy>): string =>
  gzipSync(
    JSON.stringify(
      Object.fromEntries(entries),
      function (this: Record<string, unknown>, key, value) {
        const raw = this[key]
        return raw instanceof Date ? { [DATE_MARK]: raw.getTime() } : value
      },
    ),
  ).toString('base64')

const decodeCopyIndexFresh = (raw: string | undefined): Map<CoverCopyIdType, CoverCopy> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'), (_k, value) =>
    value && typeof value === 'object' && !Array.isArray(value) && DATE_MARK in value
      ? new Date((value as { [DATE_MARK]: number })[DATE_MARK])
      : value,
  ) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(
    Object.entries(parsed as Record<string, CoverCopy>) as [CoverCopyIdType, CoverCopy][],
  )
}

let lastIndexDecoded: { raw: string; entries: ReadonlyMap<CoverCopyIdType, CoverCopy> } | undefined

const decodeCopyIndex = (raw: string | undefined): ReadonlyMap<CoverCopyIdType, CoverCopy> => {
  if (!raw) return new Map()
  if (lastIndexDecoded?.raw !== raw) lastIndexDecoded = { raw, entries: decodeCopyIndexFresh(raw) }
  return lastIndexDecoded.entries
}

const registerCopyChanges = (
  updates: ReadonlyMap<CoverCopyIdType, CoverCopy | undefined>,
): Promise<void> =>
  transactionally(async (tx) => {
    const ref = copyIndexDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeCopyIndexFresh(index.entries)
    for (const [id, copy] of updates) {
      if (copy) known.set(id, withoutAbsentFields(copy))
      else known.delete(id)
    }
    const encoded = encodeCopyIndex(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_COVER_COPY_INDEX
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastIndexRegistration: Promise<void> = Promise.resolve()
let gatheringCopies:
  { entries: Map<CoverCopyIdType, CoverCopy | undefined>; registered: Promise<void> } | undefined

/** Register a copy save or deletion, coalescing concurrent writes from the
 *  nightly pass into one transaction on `cover-copy-index/current`. */
const registerCopyChange = (id: CoverCopyIdType, copy: CoverCopy | undefined): Promise<void> => {
  if (!gatheringCopies) {
    const entries = new Map<CoverCopyIdType, CoverCopy | undefined>()
    const registered = lastIndexRegistration.then(() => {
      gatheringCopies = undefined
      return registerCopyChanges(entries)
    })
    gatheringCopies = { entries, registered }
    lastIndexRegistration = registered.catch(() => undefined)
  }
  gatheringCopies.entries.set(id, copy)
  return gatheringCopies.registered
}

// The images to draw from their copy, in one document every instance reads: a
// read rather than a query on each. The ids stand in one string, since an array
// is indexed element by element, up to 40,000 a document, and the day Amazon
// goes this holds nearly all of them.
type LostCovers = { ids: string; updatedAt: Date }
const lost = () =>
  db().collection('lost-covers').withConverter(genericDataConverter<LostCovers>()).doc('current')

export const findAll = async (): Promise<CoverCopy[]> => {
  const ref = copyIndexDoc()
  const kept = (await ref.get()).data()
  if (kept) {
    if (!kept.overflow) return [...decodeCopyIndex(kept.entries).values()]
    return (await copies().get()).docs.map((doc) => doc.data())
  }
  const snapshot = await copies().get()
  const backfilled = new Map<CoverCopyIdType, CoverCopy>()
  for (const doc of snapshot.docs) {
    const copy = doc.data()
    backfilled.set(copy.id, copy)
  }
  const encoded = encodeCopyIndex(backfilled)
  const overflow = encoded.length > MAX_STORED_COVER_COPY_INDEX
  return transactionally(async (tx) => {
    const current = (await tx.get(ref)).data()
    if (current) {
      if (!current.overflow) return [...decodeCopyIndex(current.entries).values()]
      return [...backfilled.values()]
    }
    tx.set(
      ref,
      overflow
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
    return [...backfilled.values()]
  })
}

export const findById = async (id: CoverCopyIdType): Promise<CoverCopy | undefined> =>
  (await copies().doc(id).get()).data()

export const save = async (copy: CoverCopy): Promise<CoverCopy> => {
  const cleaned = withoutAbsentFields(copy)
  await copies().doc(copy.id).set(cleaned)
  await registerCopyChange(copy.id, cleaned)
  return copy
}

export const remove = async (id: CoverCopyIdType): Promise<void> => {
  await copies().doc(id).delete()
  await registerCopyChange(id, undefined)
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
