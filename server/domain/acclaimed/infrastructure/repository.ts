import { gunzipSync, gzipSync } from 'node:zlib'
import { STORE_CHARTS } from '~/domain/acclaimed/business-rules'
import type { AcclaimedChart, AcclaimedDismissal } from '~/domain/acclaimed/types'
import { db } from '~/system/firebase'
import {
  evictFromRequestCache,
  isInRequestCache,
  memoizedPerRequest,
  rememberInRequestCache,
} from '~/system/request-cache'
import {
  findDocuments,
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

// All store charts of a language packed into one compact gzipped document
// (~2 KiB gzipped, written once a month) so HomeOpening and genreInsights pay
// 1 document read instead of 5–9 individual `acclaimed-charts/{id}` reads on
// every open. Past Firestore's document ceiling, falls back transparently to
// `findDocumentsPerRequest`.
type AcclaimedChartsIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const chartsIndexDoc = (language: string) =>
  db()
    .collection('acclaimed-charts-index')
    .withConverter(genericDataConverter<AcclaimedChartsIndex>())
    .doc(language)

const MAX_STORED_CHARTS_INDEX = 850_000
const chartsIndexCacheKey = (language: string) => `acclaimed-charts:index:${language}`
const chartCacheKey = (id: string) => `acclaimed-chart:${id}`
const chartLanguageOf = (id: string): string | undefined => {
  const sep = id.indexOf('~')
  return sep > 0 ? id.slice(0, sep) : undefined
}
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

const lastChartsDecoded = new Map<
  string,
  { raw: string; entries: ReadonlyMap<string, AcclaimedChart> }
>()

const decodeChartsIndex = (
  language: string,
  raw: string | undefined,
): ReadonlyMap<string, AcclaimedChart> => {
  if (!raw) return new Map()
  const cached = lastChartsDecoded.get(language)
  if (cached?.raw !== raw) {
    const entries = decodeChartsFresh(raw)
    lastChartsDecoded.set(language, { raw, entries })
    return entries
  }
  return cached.entries
}

const findLanguageChartsIndex = (
  language: string,
): Promise<ReadonlyMap<string, AcclaimedChart> | 'unindexed'> =>
  memoizedPerRequest(
    chartsIndexCacheKey(language),
    async () => {
      const ref = chartsIndexDoc(language)
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeChartsIndex(language, kept.entries)
      const langIds = STORE_CHARTS.filter((chart) => chart.language === language).map(
        (chart) => chart.id,
      )
      if (langIds.length === 0) return 'unindexed'
      // Backfill via fixed language chart ids (`getAll`, 0 query reads) so
      // read-only queries on an unseeded database neither scan nor write.
      const found = await findDocuments(charts(), langIds)
      if (found.length === 0) return new Map()
      const backfilled = new Map<string, AcclaimedChart>()
      for (const chart of found) backfilled.set(chart.id, chart)
      const encoded = encodeChartsIndex(backfilled)
      const overflow = encoded.length > MAX_STORED_CHARTS_INDEX
      await ref.set(
        overflow
          ? { overflow: true, updatedAt: new Date() }
          : { entries: encoded, updatedAt: new Date() },
      )
      return overflow ? 'unindexed' : backfilled
    },
    { shareInFlight: true },
  )

const registerChartEntries = (
  language: string,
  updates: ReadonlyMap<string, AcclaimedChart>,
): Promise<void> =>
  transactionally(async (tx) => {
    const ref = chartsIndexDoc(language)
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

const lastChartRegistration = new Map<string, Promise<void>>()
const gatheringCharts = new Map<
  string,
  { entries: Map<string, AcclaimedChart>; registered: Promise<void> }
>()

const registerChartEntry = (chart: AcclaimedChart): Promise<void> => {
  const language = chart.language
  let gathering = gatheringCharts.get(language)
  if (!gathering) {
    const entries = new Map<string, AcclaimedChart>()
    const prev = lastChartRegistration.get(language) ?? Promise.resolve()
    const registered = prev.then(() => {
      gatheringCharts.delete(language)
      return registerChartEntries(language, entries)
    })
    gathering = { entries, registered }
    gatheringCharts.set(language, gathering)
    lastChartRegistration.set(
      language,
      registered.catch(() => undefined),
    )
  }
  gathering.entries.set(chart.id, chart)
  return gathering.registered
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
  const languages = [...new Set(uncached.map(chartLanguageOf))]
  if (
    languages.length !== 1 ||
    !languages[0] ||
    (uncached.length === 1 && !isInRequestCache(chartsIndexCacheKey(languages[0])))
  )
    return findDocumentsPerRequest(charts(), unique, chartCacheKey)
  const index = await findLanguageChartsIndex(languages[0])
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
  evictFromRequestCache(chartsIndexCacheKey(chart.language))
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
