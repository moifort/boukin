import { gunzipSync, gzipSync } from 'node:zlib'
import type { CoverUrl } from '~/domain/book/types'
import { seriesIdOf } from '~/domain/series/primitives'
import type { Series, SeriesEdition as Edition, SeriesMiss } from '~/domain/series/types'
import { db } from '~/system/firebase'
import {
  evictFromRequestCache,
  isInRequestCache,
  memoizedPerRequest,
  rememberInRequestCache,
} from '~/system/request-cache'
import {
  findDocumentsPerRequest,
  genericDataConverter,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// A single global collection, separate from `books`. A catalogue entry is
// a fact about the world with no reference to any reader, so one document serves
// everyone and the AI call that produced it is paid once rather than once per
// reader. It is never exposed through library sharing.
//
// One document per saga and edition language, under its series id: a
// translation is its own list of volumes.
const series = () => db().collection('series').withConverter(genericDataConverter<Series>())

// Every series catalogue in one compact gzipped document so multi-series list
// screens (`LibraryShelves`, `MySeriesPage`, `ListeningQueue`, `Friends`,
// `refresh-discover`) and `findCoverUrls` pay 1 document read instead of
// 12–381 individual `series/{id}` reads. Past Firestore's document ceiling,
// falls back transparently to `findDocumentsPerRequest` / collection scan.
type SeriesIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const seriesIndexDoc = () =>
  db().collection('series-index').withConverter(genericDataConverter<SeriesIndex>()).doc('current')

const MAX_STORED_SERIES_INDEX = 850_000
const SERIES_INDEX_CACHE_KEY = 'series:index'
const DATE_MARK = '$date'

const encodeSeriesIndex = (entries: ReadonlyMap<string, Series>): string =>
  gzipSync(
    JSON.stringify(
      Object.fromEntries(entries),
      function (this: Record<string, unknown>, key, value) {
        const raw = this[key]
        return raw instanceof Date ? { [DATE_MARK]: raw.getTime() } : value
      },
    ),
  ).toString('base64')

const decodeSeriesIndexFresh = (raw: string | undefined): Map<string, Series> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'), (_k, value) =>
    value && typeof value === 'object' && !Array.isArray(value) && DATE_MARK in value
      ? new Date((value as { [DATE_MARK]: number })[DATE_MARK])
      : value,
  ) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(Object.entries(parsed as Record<string, Series>))
}

// Keep the last decoded map per instance so an unchanged payload is inflated
// and parsed once across requests. Shared read-only; writers decode fresh.
let lastSeriesIndexDecoded: { raw: string; entries: ReadonlyMap<string, Series> } | undefined

const decodeSeriesIndex = (raw: string | undefined): ReadonlyMap<string, Series> => {
  if (!raw) return new Map()
  if (lastSeriesIndexDecoded?.raw !== raw)
    lastSeriesIndexDecoded = { raw, entries: decodeSeriesIndexFresh(raw) }
  return lastSeriesIndexDecoded.entries
}

/** All series catalogues in one compact document, or `'unindexed'` past
 *  Firestore's document ceiling. Lazily backfilled once from `series`. */
const findAllSeriesIndex = (): Promise<ReadonlyMap<string, Series> | 'unindexed'> =>
  memoizedPerRequest(
    SERIES_INDEX_CACHE_KEY,
    async () => {
      const ref = seriesIndexDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeSeriesIndex(kept.entries)
      const snapshot = await series().get()
      const backfilled = new Map<string, Series>()
      for (const doc of snapshot.docs) backfilled.set(doc.id, doc.data())
      const encoded = encodeSeriesIndex(backfilled)
      const overflow = encoded.length > MAX_STORED_SERIES_INDEX
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current) return current.overflow ? 'unindexed' : decodeSeriesIndex(current.entries)
        tx.set(
          ref,
          overflow
            ? { overflow: true, updatedAt: new Date() }
            : { entries: encoded, updatedAt: new Date() },
        )
        return overflow ? 'unindexed' : backfilled
      })
    },
    { shareInFlight: true },
  )

const registerSeriesEntries = (updates: ReadonlyMap<string, Series>): Promise<void> =>
  transactionally(async (tx) => {
    const ref = seriesIndexDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeSeriesIndexFresh(index.entries)
    for (const [id, entry] of updates) known.set(id, entry)
    const encoded = encodeSeriesIndex(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_SERIES_INDEX
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastSeriesRegistration: Promise<void> = Promise.resolve()
let gatheringSeries: { entries: Map<string, Series>; registered: Promise<void> } | undefined

/** Register a catalogue change, coalescing concurrent writes into one
 *  transaction on `series-index/current`. */
const registerSeriesEntry = (id: string, entry: Series): Promise<void> => {
  if (!gatheringSeries) {
    const entries = new Map<string, Series>()
    const registered = lastSeriesRegistration.then(() => {
      gatheringSeries = undefined
      return registerSeriesEntries(entries)
    })
    gatheringSeries = { entries, registered }
    lastSeriesRegistration = registered.catch(() => undefined)
  }
  gatheringSeries.entries.set(id, entry)
  return gatheringSeries.registered
}

const documentIdOf = ({ saga, language }: Edition) => seriesIdOf(saga, language)
const cacheKeyOf = (id: string) => `series:${id}`
const cacheKey = (edition: Edition) => cacheKeyOf(documentIdOf(edition))

/** Every cover the catalogues draw, for the nightly pass that copies them. */
export const findCoverUrls = async (): Promise<CoverUrl[]> => {
  const index = await findAllSeriesIndex()
  if (index !== 'unindexed')
    return [...index.values()].flatMap((entry) =>
      entry.volumes.flatMap(({ covers }) => Object.values(covers ?? {})),
    )
  return (await series().select('volumes').get()).docs.flatMap((doc) =>
    ((doc.data() as Partial<Series>).volumes ?? []).flatMap(({ covers }) =>
      Object.values(covers ?? {}),
    ),
  )
}

export const findById = (edition: Edition): Promise<Series | undefined> =>
  memoizedPerRequest(cacheKey(edition), async () => {
    const doc = await series().doc(documentIdOf(edition)).get()
    return doc.data()
  })

// Multi-series lookups read the compact `series-index/current` (1 doc read
// regardless of how many sagas are listed), sharing the per-saga request memo
// with `findById` both ways so a saga read here answers a later `findById` at
// zero cost. Single uncached lookups bypass the index unless already loaded.
export const findManyByIds = async (editions: readonly Edition[]): Promise<Series[]> => {
  const unique = [...new Set(editions.map(documentIdOf))]
  if (unique.length === 0) return []
  const uncached = unique.filter((id) => !isInRequestCache(cacheKeyOf(id)))
  if (uncached.length === 0) return findDocumentsPerRequest(series(), unique, cacheKeyOf)
  if (uncached.length === 1 && !isInRequestCache(SERIES_INDEX_CACHE_KEY))
    return findDocumentsPerRequest(series(), unique, cacheKeyOf)
  const index = await findAllSeriesIndex()
  if (index === 'unindexed') return findDocumentsPerRequest(series(), unique, cacheKeyOf)
  const result: Series[] = []
  for (const id of unique) {
    if (isInRequestCache(cacheKeyOf(id))) {
      const [cached] = await findDocumentsPerRequest(series(), [id], cacheKeyOf)
      if (cached) result.push(cached)
      continue
    }
    const found = index.get(id)
    rememberInRequestCache(cacheKeyOf(id), Promise.resolve(found))
    if (found) result.push(found)
  }
  return result
}

// A read-modify-write on the catalogue as it stands when the transaction runs:
// a scan, a reader's correction and the hourly release watch write the same
// shared document, and none may write back a copy read before another landed.
// `revise` answers undefined to leave the document as it is, which is then what
// comes back. The memo is dropped either way: a scan looks the saga up, finds
// nothing, catalogues it, and the resolver that renders the book reads it back
// in the same request — it must not read the absence from before the write.
export const revise = async (
  edition: Edition,
  revise: (current: Series | undefined) => Series | undefined,
): Promise<Series | undefined> => {
  const id = documentIdOf(edition)
  let written: Series | undefined
  const result = await transactionally(async (tx) => {
    const ref = series().doc(id)
    const current = (await tx.get(ref)).data()
    const revised = revise(current)
    if (!revised) return current
    tx.set(ref, withoutAbsentFields(revised))
    written = revised
    return revised
  })
  evictFromRequestCache(cacheKey(edition))
  if (written) {
    evictFromRequestCache(SERIES_INDEX_CACHE_KEY)
    await registerSeriesEntry(id, written)
  }
  return result
}

// What the catalogue call found nothing on, beside the catalogues rather than in
// them: an empty catalogue would mark the saga as known for good. Shared like a
// catalogue, keyed like one, and holding no reference to any reader.
const misses = () =>
  db().collection('series-misses').withConverter(genericDataConverter<SeriesMiss>())

export const findMiss = async (edition: Edition): Promise<SeriesMiss | undefined> =>
  (await misses().doc(documentIdOf(edition)).get()).data()

export const saveMiss = async (miss: SeriesMiss): Promise<void> => {
  await misses().doc(miss.id).set(withoutAbsentFields(miss))
}
