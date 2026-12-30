import { gunzipSync, gzipSync } from 'node:zlib'
import type { AcclaimedChart, AcclaimedDismissal } from '~/domain/acclaimed/types'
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
import { oneDocumentPerUserAndKey } from '~/utils/user-documents'

// Shared, naming nobody: one document per store chart, written whole by the
// monthly pass — eighteen in all.
const charts = () =>
  db().collection('acclaimed-charts').withConverter(genericDataConverter<AcclaimedChart>())

// All store charts packed into one compact gzipped document (~4.5 KiB gzipped,
// written once a month) so HomeOpening pays 1 document read instead of 5–6
// individual `acclaimed-charts/{id}` reads on every open. Past Firestore's
// document ceiling, falls back transparently to `findDocumentsPerRequest`.
type AcclaimedChartsIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const chartsIndexDoc = () =>
  db()
    .collection('acclaimed-charts-index')
    .withConverter(genericDataConverter<AcclaimedChartsIndex>())
    .doc('current')

const MAX_STORED_CHARTS_INDEX = 850_000
const CHARTS_INDEX_CACHE_KEY = 'acclaimed-charts:index'
const chartCacheKey = (id: string) => `acclaimed-chart:${id}`
const DATE_MARK = '$date'

const encodeChartsIndex = (entries: ReadonlyMap<string, AcclaimedChart>): string =>
  gzipSync(
    JSON.stringify(
      Object.fromEntries(entries),
      function (this: Record<string, unknown>, key, value) {
        const raw = this[key]
        return raw instanceof Date ? { [DATE_MARK]: raw.getTime() } : value
      },
    ),
  ).toString('base64')

const decodeChartsFresh = (raw: string | undefined): Map<string, AcclaimedChart> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'), (_k, value) =>
    value && typeof value === 'object' && !Array.isArray(value) && DATE_MARK in value
      ? new Date((value as { [DATE_MARK]: number })[DATE_MARK])
      : value,
  ) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(Object.entries(parsed as Record<string, AcclaimedChart>))
}

let lastChartsDecoded: { raw: string; entries: ReadonlyMap<string, AcclaimedChart> } | undefined

const decodeChartsIndex = (raw: string | undefined): ReadonlyMap<string, AcclaimedChart> => {
  if (!raw) return new Map()
  if (lastChartsDecoded?.raw !== raw) lastChartsDecoded = { raw, entries: decodeChartsFresh(raw) }
  return lastChartsDecoded.entries
}

const findAllChartsIndex = (): Promise<ReadonlyMap<string, AcclaimedChart> | 'unindexed'> =>
  memoizedPerRequest(
    CHARTS_INDEX_CACHE_KEY,
    async () => {
      const ref = chartsIndexDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeChartsIndex(kept.entries)
      const snapshot = await charts().get()
      const backfilled = new Map<string, AcclaimedChart>()
      for (const doc of snapshot.docs) backfilled.set(doc.id, doc.data())
      const encoded = encodeChartsIndex(backfilled)
      const overflow = encoded.length > MAX_STORED_CHARTS_INDEX
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current) return current.overflow ? 'unindexed' : decodeChartsIndex(current.entries)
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

const registerChartEntries = (updates: ReadonlyMap<string, AcclaimedChart>): Promise<void> =>
  transactionally(async (tx) => {
    const ref = chartsIndexDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeChartsFresh(index.entries)
    for (const [id, chart] of updates) known.set(id, chart)
    const encoded = encodeChartsIndex(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_CHARTS_INDEX
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastChartRegistration: Promise<void> = Promise.resolve()
let gatheringCharts: { entries: Map<string, AcclaimedChart>; registered: Promise<void> } | undefined

const registerChartEntry = (chart: AcclaimedChart): Promise<void> => {
  if (!gatheringCharts) {
    const entries = new Map<string, AcclaimedChart>()
    const registered = lastChartRegistration.then(() => {
      gatheringCharts = undefined
      return registerChartEntries(entries)
    })
    gatheringCharts = { entries, registered }
    lastChartRegistration = registered.catch(() => undefined)
  }
  gatheringCharts.entries.set(chart.id, chart)
  return gatheringCharts.registered
}

/** Direct lookup from `acclaimed-charts` (bypasses the compact index), used by
 *  the monthly `watchCharts` pass so it always sees authoritative chart docs. */
export const findChartsDirectByIds = (ids: readonly string[]): Promise<AcclaimedChart[]> =>
  findDocumentsPerRequest(charts(), ids, chartCacheKey)

export const findChartsByIds = async (ids: readonly string[]): Promise<AcclaimedChart[]> => {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return []
  const uncached = unique.filter((id) => !isInRequestCache(chartCacheKey(id)))
  if (uncached.length === 0) return findDocumentsPerRequest(charts(), unique, chartCacheKey)
  if (uncached.length === 1 && !isInRequestCache(CHARTS_INDEX_CACHE_KEY))
    return findDocumentsPerRequest(charts(), unique, chartCacheKey)
  const index = await findAllChartsIndex()
  if (index === 'unindexed') return findDocumentsPerRequest(charts(), unique, chartCacheKey)
  const result: AcclaimedChart[] = []
  for (const id of unique) {
    if (isInRequestCache(chartCacheKey(id))) {
      const [cached] = await findDocumentsPerRequest(charts(), [id], chartCacheKey)
      if (cached) result.push(cached)
      continue
    }
    const found = index.get(id)
    rememberInRequestCache(chartCacheKey(id), Promise.resolve(found))
    if (found) result.push(found)
  }
  return result
}

export const saveChart = async (chart: AcclaimedChart): Promise<void> => {
  const cleaned = withoutAbsentFields({ ...chart, books: chart.books.map(withoutAbsentFields) })
  await charts().doc(chart.id).set(cleaned)
  evictFromRequestCache(chartCacheKey(chart.id))
  evictFromRequestCache(CHARTS_INDEX_CACHE_KEY)
  await registerChartEntry(cleaned)
}

// Private: one document per reader and book turned down, read once per
// request: « Populaires » and the month's discoveries both leave them out.
const dismissals = oneDocumentPerUserAndKey({
  collection: () =>
    db()
      .collection('acclaimed-dismissals')
      .withConverter(genericDataConverter<AcclaimedDismissal>()),
  keyOf: (dismissal) => dismissal.key,
  cacheTag: 'acclaimed-dismissals',
})

export const {
  findAllByUser: findDismissals,
  save: saveDismissal,
  remove: removeDismissal,
  removeAllByUser,
} = dismissals
