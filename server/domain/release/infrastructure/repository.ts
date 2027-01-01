import { gunzipSync, gzipSync } from 'node:zlib'
import type { Transaction } from 'firebase-admin/firestore'
import type { BookLanguage, CoverUrl } from '~/domain/book/types'
import type { PublicRating } from '~/domain/public-rating/types'
import type {
  KeptDescription,
  Release,
  ReleaseIdentity,
  ReleaseOverlay,
  TranslationLookup,
  WatchSummary,
} from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'
import { db } from '~/system/firebase'
import { evictFromRequestCache, isInRequestCache, memoizedPerRequest } from '~/system/request-cache'
import {
  findDocumentsPerRequest,
  genericDataConverter,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'
import { isPresent } from '~/utils/input'

// Shared, holding no reference to any reader: keyed by the book, the format
// and the language of the edition. The edition watch and the page's
// description of one release live in its one document, so a list and the page
// it opens read the same thing.
const releases = () => db().collection('releases').withConverter(genericDataConverter<Release>())

// Every release key that carries a hand-picked cover, in one compact document
// (as `lost-covers/current` keeps lost copies): stored as a single JSON string
// so Firestore builds no per-key index entries. Feeds, shelves and series lists
// check fifty to a hundred editions at a time where only a handful ever had a
// cover picked, so one document read replaces dozens of release reads.
type ChosenCoversIndex = { entries: string; updatedAt: Date }
const chosenCoversDoc = () =>
  db()
    .collection('chosen-covers')
    .withConverter(genericDataConverter<ChosenCoversIndex>())
    .doc('current')

// Every existing release key in one compact gzipped document so multi-key
// list screens (`HomeReleases`, `NewsOpening`, `DiscoverSides`, `NewsFeed`)
// skip `getAll` reads for the ~80–95% of volumes/works that have no `releases`
// document yet. Mirrors `library-snapshots`'s 900 KiB document cap: past it,
// falls back transparently to direct `getAll` reads.
type ReleaseKeysIndex = { keys?: string; overflow?: boolean; updatedAt: Date }
const releaseKeysDoc = () =>
  db()
    .collection('release-keys')
    .withConverter(genericDataConverter<ReleaseKeysIndex>())
    .doc('current')

// Every watched release's compact summary (`checkedAt`, `found`, `foundAt`) in
// one gzipped document so awaited-edition list screens (`HomeReleases`,
// `LibraryShelves`, `NewsOpening`, `Wishlist`, `UpcomingReleases`,
// `AwaitedEditions`) pay 1 document read instead of ~100 individual `releases`
// `getAll` reads. Mirrors `release-keys/current`'s 850 KiB cap + overflow fallback.
type WatchSummariesIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const editionWatchesDoc = () =>
  db()
    .collection('edition-watches')
    .withConverter(genericDataConverter<WatchSummariesIndex>())
    .doc('current')

// Every release's compact summary (`checkedAt`, `found`, `foundAt`,
// `descriptions`, `chosenCover`, `translation`, `series`) in one gzipped
// document so list screens (`HomeReleases`, `NewsOpening`, `Wishlist`,
// `UpcomingReleases`, `HomeOpening`, `LibraryShelves`, `DiscoverSides`,
// `AwardSections`, `AwaitedEditions`) pay 1 document read total across both
// watch summaries and `releaseViewFor` overlays instead of 50–150 individual
// `releases` reads. Past 850 KiB, falls back transparently to
// `edition-watches/current` (watches) and `findSparseReleases` (overlays).
type ReleaseSummary = ReleaseOverlay & Partial<WatchSummary>
type ReleaseSummariesIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const releaseSummariesDoc = () =>
  db()
    .collection('release-summaries')
    .withConverter(genericDataConverter<ReleaseSummariesIndex>())
    .doc('current')

const MAX_STORED_RELEASE_KEYS = 850_000
const MAX_STORED_WATCH_SUMMARIES = 850_000
const MAX_STORED_RELEASE_SUMMARIES = 850_000
const cacheKeyOf = (key: string) => `releases:${key}`
const CHOSEN_COVERS_CACHE_KEY = 'releases:chosen-covers'
const RELEASE_KEYS_CACHE_KEY = 'releases:keys'
const WATCH_SUMMARIES_CACHE_KEY = 'releases:watch-summaries'
const RELEASE_SUMMARIES_CACHE_KEY = 'releases:summaries'
const DATE_MARK = '$date'

const encodeDateMap = <T>(entries: ReadonlyMap<string, T>): string =>
  gzipSync(
    JSON.stringify(
      Object.fromEntries(entries),
      function (this: Record<string, unknown>, key, value) {
        const raw = this[key]
        return raw instanceof Date ? { [DATE_MARK]: raw.getTime() } : value
      },
    ),
  ).toString('base64')

const decodeDateMap = <T>(raw: string | undefined): Map<string, T> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(
    gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'),
    (_key, value) =>
      value !== null && typeof value === 'object' && typeof value[DATE_MARK] === 'number'
        ? new Date(value[DATE_MARK])
        : value,
  ) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(Object.entries(parsed as Record<string, T>))
}

// The release summaries as last decoded on this instance. Every list screen reads
// this one document, and it grows with the whole catalogue while it changes a few
// times a day: the same text is not decoded again. Shared by requests, so never
// written to: a registration decodes a copy of its own.
let lastSummariesDecoded:
  { raw: string; summaries: ReadonlyMap<string, ReleaseSummary> } | undefined

const decodeReleaseSummaries = (raw: string | undefined): ReadonlyMap<string, ReleaseSummary> => {
  if (!raw) return new Map()
  if (lastSummariesDecoded?.raw !== raw)
    lastSummariesDecoded = { raw, summaries: decodeDateMap<ReleaseSummary>(raw) }
  return lastSummariesDecoded.summaries
}

const encodeWatchSummaries = (entries: ReadonlyMap<string, WatchSummary>): string =>
  encodeDateMap(entries)

const decodeWatchSummaries = (raw: string | undefined): Map<string, WatchSummary> =>
  decodeDateMap<WatchSummary>(raw)

const overlayOf = (release: Partial<Release> | undefined): ReleaseOverlay | undefined => {
  if (!release) return undefined
  const descriptions =
    release.descriptions && Object.keys(release.descriptions).length > 0
      ? release.descriptions
      : undefined
  const overlay: ReleaseOverlay = {
    ...(descriptions ? { descriptions } : {}),
    ...(release.chosenCover ? { chosenCover: release.chosenCover } : {}),
    ...(release.translation ? { translation: release.translation } : {}),
    ...(release.series ? { series: release.series } : {}),
    ...(release.publicRating ? { publicRating: release.publicRating } : {}),
  }
  return Object.keys(overlay).length > 0 ? overlay : undefined
}

const watchSummaryOf = (release: Partial<Release> | undefined): WatchSummary | undefined =>
  release?.checkedAt
    ? {
        checkedAt: release.checkedAt,
        ...(release.found ? { found: release.found } : {}),
        ...(release.foundAt ? { foundAt: release.foundAt } : {}),
      }
    : undefined

const summaryOf = (release: Partial<Release> | undefined): ReleaseSummary | undefined => {
  const overlay = overlayOf(release)
  const watch = watchSummaryOf(release)
  const found = !watch && release?.found ? { found: release.found } : undefined
  if (!overlay && !watch && !found) return undefined
  return { ...overlay, ...watch, ...found }
}

const mergeSummary = (
  existing: ReleaseSummary | undefined,
  patch: ReleaseSummary,
): ReleaseSummary => ({
  ...existing,
  ...patch,
  ...(existing?.descriptions || patch.descriptions
    ? { descriptions: { ...existing?.descriptions, ...patch.descriptions } }
    : {}),
})

/** All release summaries (watches + view overlays) in one compact document, or
 *  `'unindexed'` past Firestore's document ceiling. Lazily backfilled once
 *  from `releases`. */
const findAllReleaseSummaries = (): Promise<ReadonlyMap<string, ReleaseSummary> | 'unindexed'> =>
  memoizedPerRequest(
    RELEASE_SUMMARIES_CACHE_KEY,
    async () => {
      const ref = releaseSummariesDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeReleaseSummaries(kept.entries)
      const snapshot = await releases()
        .select(
          'checkedAt',
          'found',
          'foundAt',
          'descriptions',
          'chosenCover',
          'translation',
          'series',
          'publicRating',
        )
        .get()
      const backfilled = new Map<string, ReleaseSummary>()
      for (const doc of snapshot.docs) {
        const summary = summaryOf(doc.data() as Partial<Release>)
        if (summary) backfilled.set(doc.id, summary)
      }
      const encoded = encodeDateMap(backfilled)
      const overflow = encoded.length > MAX_STORED_RELEASE_SUMMARIES
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current)
          return current.overflow ? 'unindexed' : decodeDateMap<ReleaseSummary>(current.entries)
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

const registerReleaseSummaries = (updates: ReadonlyMap<string, ReleaseSummary>): Promise<void> =>
  transactionally(async (tx) => {
    const ref = releaseSummariesDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeDateMap<ReleaseSummary>(index.entries)
    for (const [key, patch] of updates) known.set(key, mergeSummary(known.get(key), patch))
    const encoded = encodeDateMap(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_RELEASE_SUMMARIES
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastSummaryRegistration: Promise<void> = Promise.resolve()
let gatheringSummaries:
  { entries: Map<string, ReleaseSummary>; registered: Promise<void> } | undefined

/** Register a summary patch, coalescing concurrent writes into one transaction
 *  on `release-summaries/current` and merging per-field so concurrent writers
 *  touching different fields of one release keep both. */
const registerReleaseSummary = (key: string, patch: ReleaseSummary): Promise<void> => {
  if (!gatheringSummaries) {
    const entries = new Map<string, ReleaseSummary>()
    const registered = lastSummaryRegistration.then(() => {
      gatheringSummaries = undefined
      return registerReleaseSummaries(entries)
    })
    gatheringSummaries = { entries, registered }
    lastSummaryRegistration = registered.catch(() => undefined)
  }
  gatheringSummaries.entries.set(key, mergeSummary(gatheringSummaries.entries.get(key), patch))
  return gatheringSummaries.registered
}

const endOfTurn = () =>
  new Promise<void>((resolve) => {
    void Promise.resolve().then(() => process.nextTick(resolve))
  })

/** All watched release summaries in one compact document, or `'unindexed'` past
 *  Firestore's document ceiling. Lazily backfilled once from releases carrying
 *  `checkedAt` (filtered query, never a full collection scan). */
const findAllWatchSummaries = (): Promise<ReadonlyMap<string, WatchSummary> | 'unindexed'> =>
  memoizedPerRequest(
    WATCH_SUMMARIES_CACHE_KEY,
    async () => {
      const ref = editionWatchesDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeWatchSummaries(kept.entries)
      const snapshot = await releases()
        .where('checkedAt', '>', new Date(0))
        .select('checkedAt', 'found', 'foundAt')
        .get()
      const backfilled = new Map<string, WatchSummary>()
      for (const doc of snapshot.docs) {
        const data = doc.data() as Partial<Release>
        if (!data.checkedAt) continue
        backfilled.set(doc.id, {
          checkedAt: data.checkedAt,
          ...(data.found ? { found: data.found } : {}),
          ...(data.foundAt ? { foundAt: data.foundAt } : {}),
        })
      }
      const encoded = encodeWatchSummaries(backfilled)
      const overflow = encoded.length > MAX_STORED_WATCH_SUMMARIES
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current) return current.overflow ? 'unindexed' : decodeWatchSummaries(current.entries)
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

const registerWatchSummaries = (updates: ReadonlyMap<string, WatchSummary>): Promise<void> =>
  transactionally(async (tx) => {
    const ref = editionWatchesDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeWatchSummaries(index.entries)
    for (const [key, summary] of updates) known.set(key, summary)
    const encoded = encodeWatchSummaries(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_WATCH_SUMMARIES
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastWatchRegistration: Promise<void> = Promise.resolve()
let gatheringWatches: { entries: Map<string, WatchSummary>; registered: Promise<void> } | undefined

/** Register a watch summary, coalescing concurrent `saveWatch` calls (e.g. the
 *  hourly pass's parallel batch) into one transaction on `edition-watches/current`. */
const registerWatchSummary = (key: string, summary: WatchSummary): Promise<void> => {
  if (!gatheringWatches) {
    const entries = new Map<string, WatchSummary>()
    const registered = lastWatchRegistration.then(() => {
      gatheringWatches = undefined
      return registerWatchSummaries(entries)
    })
    gatheringWatches = { entries, registered }
    lastWatchRegistration = registered.catch(() => undefined)
  }
  gatheringWatches.entries.set(key, summary)
  return gatheringWatches.registered
}

const encodeReleaseKeys = (keys: ReadonlySet<string>): string =>
  gzipSync(JSON.stringify([...keys])).toString('base64')

const decodeReleaseKeys = (raw: string | undefined): Set<string> => {
  if (!raw) return new Set()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')) as unknown
  return Array.isArray(parsed)
    ? new Set(parsed.filter((item): item is string => typeof item === 'string'))
    : new Set()
}

/** The set of every existing release key, or `'unindexed'` if the index grew
 *  past Firestore's document ceiling. One document read per request, shared
 *  across concurrent resolvers and requests in flight; lazily backfilled once
 *  from `releases` document IDs on a database that has not built it yet. */
const findKnownReleaseKeys = (): Promise<ReadonlySet<string> | 'unindexed'> =>
  memoizedPerRequest(
    RELEASE_KEYS_CACHE_KEY,
    async () => {
      const ref = releaseKeysDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeReleaseKeys(kept.keys)
      const snapshot = await releases().select().get()
      const backfilled = new Set(snapshot.docs.map((doc) => doc.id))
      const encoded = encodeReleaseKeys(backfilled)
      const overflow = encoded.length > MAX_STORED_RELEASE_KEYS
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current) return current.overflow ? 'unindexed' : decodeReleaseKeys(current.keys)
        tx.set(
          ref,
          overflow
            ? { overflow: true, updatedAt: new Date() }
            : { keys: encoded, updatedAt: new Date() },
        )
        return overflow ? 'unindexed' : backfilled
      })
    },
    { shareInFlight: true },
  )

/** Add keys to `release-keys/current`, in one transaction. Nothing to do on a
 *  database that has not built the index, or one past its ceiling. */
const registerReleaseKeys = (keys: ReadonlySet<string>): Promise<void> =>
  transactionally(async (tx) => {
    const ref = releaseKeysDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeReleaseKeys(index.keys)
    const missing = [...keys].filter((key) => !known.has(key))
    if (missing.length === 0) return
    const encoded = encodeReleaseKeys(new Set([...known, ...missing]))
    tx.set(
      ref,
      encoded.length > MAX_STORED_RELEASE_KEYS
        ? { overflow: true, updatedAt: new Date() }
        : { keys: encoded, updatedAt: new Date() },
    )
  })

let lastRegistration: Promise<void> = Promise.resolve()
let gathering: { keys: Set<string>; registered: Promise<void> } | undefined

/** Register one key, together with those asked while the registration before is
 *  under way: every new release writes the same document, and a selection keeps
 *  some forty of them, eight at a time. Each in a transaction of its own, they
 *  would wait on one another's lock. */
const registerReleaseKey = (key: string): Promise<void> => {
  if (!gathering) {
    const keys = new Set<string>()
    const registered = lastRegistration.then(() => {
      gathering = undefined
      return registerReleaseKeys(keys)
    })
    gathering = { keys, registered }
    // A registration that fails is its callers' error, not the next one's.
    lastRegistration = registered.catch(() => undefined)
  }
  gathering.keys.add(key)
  return gathering.registered
}

/** Write a release over what is kept of it, or nothing when `written` answers
 *  undefined.
 *
 *  A release nobody kept yet is registered in `release-keys/current` first: a
 *  key without a release costs one read for nothing, while a release without
 *  its key would never show in a list. */
const saveRelease = async <T extends Release | undefined>(
  key: string,
  written: (existing: Release | undefined) => T,
): Promise<T> => {
  const ref = releases().doc(key)
  const write = (tx: Transaction, existing: Release | undefined): T => {
    const release = written(existing)
    if (release) tx.set(ref, withoutAbsentFields(release))
    return release
  }
  const kept = await transactionally(async (tx) => {
    const existing = (await tx.get(ref)).data()
    return existing ? { release: write(tx, existing) } : undefined
  })
  if (kept) {
    evictFromRequestCache(cacheKeyOf(key))
    return kept.release
  }
  await registerReleaseKey(key)
  evictFromRequestCache(RELEASE_KEYS_CACHE_KEY)
  const release = await transactionally(async (tx) => write(tx, (await tx.get(ref)).data()))
  evictFromRequestCache(cacheKeyOf(key))
  return release
}

const parseChosenCovers = (raw: string | undefined): Record<string, CoverUrl> => {
  if (!raw) return {}
  const parsed = JSON.parse(raw) as Record<string, CoverUrl>
  return parsed && typeof parsed === 'object' ? parsed : {}
}

/** The releases under these keys, each read once per request whoever asks it:
 *  the awaited editions, the awards and the discoveries composed in one
 *  request read the same documents. */
export const findReleases = (keys: readonly string[]): Promise<Release[]> =>
  findDocumentsPerRequest(releases(), keys, cacheKeyOf)

/** Same as `findReleases`, for sparse lookups where most keys have no stored
 *  release document (`HomeReleases`, `NewsOpening`, `NewsFeed`, `AwardSections`,
 *  `AcclaimedBooks`). Once two or more keys are gathered in a tick — or the
 *  index is already in this request's cache — filters against
 *  `release-keys/current` so missing keys bill zero Firestore reads. Single-key
 *  lookups bypass the index so they never pay two reads instead of one. */
export const findSparseReleases = (keys: readonly string[]): Promise<Release[]> =>
  findDocumentsPerRequest(releases(), keys, cacheKeyOf, async (wanted) => {
    if (wanted.length <= 1 && !isInRequestCache(RELEASE_KEYS_CACHE_KEY)) return wanted
    const known = await findKnownReleaseKeys()
    if (known === 'unindexed') return wanted
    return wanted.filter((key) => known.has(key))
  })

/** View overlays (`descriptions`, `chosenCover`, `translation`, `series`) for
 *  the requested keys, batched across GraphQL field resolvers in the same
 *  event-loop turn. Single-key lookups bypass the index when not already cached
 *  in this request so detail screens never pay two reads instead of one;
 *  multi-key lookups serve every release from `release-summaries/current` in
 *  one document read shared with `findWatchSummaries` (falling back
 *  transparently to `findSparseReleases` past the 850 KiB document ceiling). */
export const findViewOverlays = async (
  keys: readonly string[],
): Promise<Map<string, ReleaseOverlay>> => {
  const unique = [...new Set(keys)]
  if (unique.length === 0) return new Map()
  const pickFrom = (all: ReadonlyMap<string, ReleaseSummary>) => {
    const picked = new Map<string, ReleaseOverlay>()
    for (const key of unique) {
      const overlay = overlayOf(all.get(key))
      if (overlay) picked.set(key, overlay)
    }
    return picked
  }
  if (isInRequestCache(RELEASE_SUMMARIES_CACHE_KEY)) {
    const all = await findAllReleaseSummaries()
    if (all !== 'unindexed') return pickFrom(all)
  }
  type OverlayGathering = {
    keys: Set<string>
    read: Promise<ReadonlyMap<string, ReleaseSummary>>
  }
  const holder = memoizedPerRequest<{ gathering?: OverlayGathering }>(
    'gathering:releases:view-overlays',
    () => ({}),
  )
  if (!holder.gathering) {
    const asked = new Set<string>()
    holder.gathering = {
      keys: asked,
      read: endOfTurn().then(async () => {
        delete holder.gathering
        const wanted = [...asked]
        if (wanted.length === 1 && !isInRequestCache(RELEASE_SUMMARIES_CACHE_KEY)) {
          const found = await findReleases(wanted)
          const single = new Map<string, ReleaseSummary>()
          for (const release of found) {
            const overlay = overlayOf(release)
            if (overlay) single.set(release.key, overlay)
          }
          return single
        }
        const all = await findAllReleaseSummaries()
        if (all !== 'unindexed') return all
        const fallback = await findSparseReleases(wanted)
        const mapped = new Map<string, ReleaseSummary>()
        for (const release of fallback) {
          const overlay = overlayOf(release)
          if (overlay) mapped.set(release.key, overlay)
        }
        return mapped
      }),
    }
  }
  const { keys: asked, read } = holder.gathering
  for (const key of unique) asked.add(key)
  return pickFrom(await read)
}

/** Watch summaries (`checkedAt`, `found`, `foundAt`) for the requested keys.
 *  Single-key lookups bypass the index when not already cached in this request
 *  so they never pay more than one read; multi-key lookups share
 *  `release-summaries/current` with `findViewOverlays` in one document read,
 *  falling back to `edition-watches/current` and direct `releases` reads past
 *  the 850 KiB document ceiling. */
export const findWatchSummaries = async (
  keys: readonly string[],
): Promise<Map<string, WatchSummary>> => {
  const unique = [...new Set(keys)]
  if (unique.length === 0) return new Map()
  if (
    unique.length === 1 &&
    !isInRequestCache(RELEASE_SUMMARIES_CACHE_KEY) &&
    !isInRequestCache(WATCH_SUMMARIES_CACHE_KEY)
  ) {
    const found = await findReleases(unique)
    return new Map(
      found.flatMap((release) => {
        const summary = watchSummaryOf(release)
        return summary ? [[release.key, summary] as const] : []
      }),
    )
  }
  const summaries = await findAllReleaseSummaries()
  if (summaries !== 'unindexed') {
    const picked = new Map<string, WatchSummary>()
    for (const key of unique) {
      const summary = watchSummaryOf(summaries.get(key))
      if (summary) picked.set(key, summary)
    }
    return picked
  }
  const all = await findAllWatchSummaries()
  if (all === 'unindexed') {
    const found = await findReleases(unique)
    return new Map(
      found.flatMap((release) => {
        const summary = watchSummaryOf(release)
        return summary ? [[release.key, summary] as const] : []
      }),
    )
  }
  const picked = new Map<string, WatchSummary>()
  for (const key of unique) {
    const summary = all.get(key)
    if (summary) picked.set(key, summary)
  }
  return picked
}

/** Every hand-picked release cover, keyed by release key: one document read
 *  per request, shared across concurrent requests in flight — or zero extra
 *  reads when this request already loaded `release-summaries/current`. On a
 *  database that has not built `chosen-covers/current` yet, backfills it once
 *  from the releases that carry a `chosenCover` (filtered query). */
export const findChosenCovers = (): Promise<ReadonlyMap<string, CoverUrl>> =>
  memoizedPerRequest(
    CHOSEN_COVERS_CACHE_KEY,
    async () => {
      if (isInRequestCache(RELEASE_SUMMARIES_CACHE_KEY)) {
        const summaries = await findAllReleaseSummaries()
        if (summaries !== 'unindexed') {
          const picked = new Map<string, CoverUrl>()
          for (const [key, summary] of summaries) {
            if (summary.chosenCover) picked.set(key, summary.chosenCover.url)
          }
          return picked
        }
      }
      const ref = chosenCoversDoc()
      const kept = (await ref.get()).data()
      if (kept) return new Map(Object.entries(parseChosenCovers(kept.entries)))
      const snapshot = await releases()
        .where('chosenCover.url', '>', '')
        .select('chosenCover')
        .get()
      const backfilled: Record<string, CoverUrl> = {}
      for (const doc of snapshot.docs) {
        const url = (doc.data() as Partial<Release>).chosenCover?.url
        if (url) backfilled[doc.id] = url
      }
      const entries = await transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current) return parseChosenCovers(current.entries)
        tx.set(ref, { entries: JSON.stringify(backfilled), updatedAt: new Date() })
        return backfilled
      })
      return new Map(Object.entries(entries))
    },
    { shareInFlight: true },
  )

/** Every cover the releases draw — the one picked, the edition's, its
 *  translation's, its descriptions' — for the nightly pass that copies them.
 *  Served from the compact `release-summaries/current` index (1 doc read
 *  instead of scanning every release document), falling back to a collection
 *  scan only past Firestore's document ceiling. */
export const findCoverUrls = async (): Promise<CoverUrl[]> => {
  const summaries = await findAllReleaseSummaries()
  if (summaries !== 'unindexed')
    return [...summaries.values()].flatMap(({ chosenCover, found, translation, descriptions }) =>
      [
        chosenCover?.url,
        found?.coverUrl,
        translation?.edition?.coverUrl,
        ...Object.values(descriptions ?? {}).map(({ description }) => description.book.coverUrl),
      ].filter(isPresent),
    )
  return (
    await releases().select('chosenCover', 'found', 'translation', 'descriptions').get()
  ).docs.flatMap((doc) => {
    const { chosenCover, found, translation, descriptions } = doc.data() as Partial<Release>
    return [
      chosenCover?.url,
      found?.coverUrl,
      translation?.edition?.coverUrl,
      ...Object.values(descriptions ?? {}).map(({ description }) => description.book.coverUrl),
    ].filter(isPresent)
  })
}

/** The releases found out on a day between `since` and `until`, both
 *  included: one range query on `found.date`, which its automatic
 *  single-field index serves. A month or a year in the range comes too and is
 *  the caller's to tell apart. */
export const findOutBetween = async (since: string, until: string): Promise<Release[]> =>
  (
    await releases().where('found.date', '>=', since).where('found.date', '<=', until).get()
  ).docs.map((doc) => doc.data())

/** What the web was found to say of an edition, written over what the last
 *  look said and beside its descriptions and the cover picked for it, which
 *  stay: one transaction, so nothing kept meanwhile is lost. */
export const saveWatch = async (
  watch: Omit<Release, 'descriptions' | 'chosenCover' | 'translation' | 'publicRating'>,
): Promise<void> => {
  await saveRelease(watch.key, (existing) => {
    const { descriptions, chosenCover, translation, publicRating } = existing ?? {}
    return {
      ...watch,
      ...(descriptions ? { descriptions } : {}),
      ...(chosenCover ? { chosenCover } : {}),
      ...(translation ? { translation } : {}),
      ...(publicRating ? { publicRating } : {}),
    }
  })
  if (watch.checkedAt || watch.series) {
    const summaryPatch: ReleaseSummary = {
      ...(watch.checkedAt
        ? {
            checkedAt: watch.checkedAt,
            ...(watch.found ? { found: watch.found } : {}),
            ...(watch.foundAt ? { foundAt: watch.foundAt } : {}),
          }
        : {}),
      ...(watch.series ? { series: watch.series } : {}),
    }
    await Promise.all([
      watch.checkedAt
        ? registerWatchSummary(watch.key, {
            checkedAt: watch.checkedAt,
            ...(watch.found ? { found: watch.found } : {}),
            ...(watch.foundAt ? { foundAt: watch.foundAt } : {}),
          })
        : Promise.resolve(),
      registerReleaseSummary(watch.key, summaryPatch),
    ])
    evictFromRequestCache(WATCH_SUMMARIES_CACHE_KEY)
    evictFromRequestCache(RELEASE_SUMMARIES_CACHE_KEY)
  }
}

/** A description in one language of the app, kept beside whatever the
 *  release holds — its watch, its descriptions in other languages. The
 *  release is created with the book it is of when it held nothing yet. */
export const saveDescription = async (
  identity: ReleaseIdentity,
  language: Language,
  kept: KeptDescription,
  publicRating?: PublicRating,
): Promise<Release> => {
  const saved = await saveRelease(identity.key, (existing) => ({
    ...identity,
    ...existing,
    ...(publicRating && !existing?.publicRating ? { publicRating } : {}),
    descriptions: { ...existing?.descriptions, [language]: kept },
  }))
  await registerReleaseSummary(identity.key, {
    descriptions: { [language]: kept },
    ...(saved.publicRating ? { publicRating: saved.publicRating } : {}),
    ...(saved.series ? { series: saved.series } : {}),
  })
  evictFromRequestCache(RELEASE_SUMMARIES_CACHE_KEY)
  return saved
}

const samePublicRating = (a: PublicRating | undefined, b: PublicRating): boolean =>
  a !== undefined && a.stars === b.stars && a.count === b.count && a.source === b.source

/** Write what readers make of a release onto its shared document and summary
 *  index, creating a bare release when nobody kept it yet. No-op when the
 *  release already holds the same rating. */
export const savePublicRating = async (
  identity: ReleaseIdentity,
  publicRating: PublicRating,
): Promise<void> => {
  const saved = await saveRelease(identity.key, (existing) => {
    if (samePublicRating(existing?.publicRating, publicRating)) return undefined
    return { ...identity, ...existing, publicRating }
  })
  if (!saved) return
  await registerReleaseSummary(identity.key, {
    publicRating,
    ...(saved.series ? { series: saved.series } : {}),
  })
  evictFromRequestCache(RELEASE_SUMMARIES_CACHE_KEY)
}

/** A release kept under its identity, created with the book it is of when
 *  nobody kept it yet; one already kept is left as it is. */
export const saveIdentity = async (identity: ReleaseIdentity): Promise<void> => {
  const created = await saveRelease(identity.key, (existing) =>
    existing ? undefined : { ...identity },
  )
  if (created?.series) {
    await registerReleaseSummary(identity.key, { series: created.series })
    evictFromRequestCache(RELEASE_SUMMARIES_CACHE_KEY)
  }
}

/** The cover a reader picked for a release, written over the one picked
 *  before, beside everything else the release holds. Answers the cover it
 *  replaced, or `not-found` when nothing is kept under the key: a release is
 *  written when its page is first described. */
export const saveChosenCover = async (
  key: string,
  url: CoverUrl,
  at: Date,
): Promise<{ before: CoverUrl | undefined } | 'not-found'> => {
  const ref = releases().doc(key)
  const indexRef = chosenCoversDoc()
  const outcome = await transactionally(async (tx) => {
    const [existingSnap, indexSnap] = await Promise.all([tx.get(ref), tx.get(indexRef)])
    const existing = existingSnap.data()
    if (!existing) return 'not-found' as const
    tx.set(ref, withoutAbsentFields({ ...existing, chosenCover: { url, chosenAt: at } }))
    const index = indexSnap.data()
    if (index) {
      const entries = parseChosenCovers(index.entries)
      entries[key] = url
      tx.set(indexRef, { entries: JSON.stringify(entries), updatedAt: at })
    }
    return { before: existing.chosenCover?.url }
  })
  evictFromRequestCache(cacheKeyOf(key))
  evictFromRequestCache(CHOSEN_COVERS_CACHE_KEY)
  if (outcome !== 'not-found') {
    await registerReleaseSummary(key, { chosenCover: { url, chosenAt: at } })
    evictFromRequestCache(RELEASE_SUMMARIES_CACHE_KEY)
  }
  return outcome
}

/** What a catalogue lists of a release's book in its edition's language,
 *  beside everything else the release holds. The release is created with the
 *  book it is of when it held nothing yet. */
export const saveTranslation = async (
  identity: ReleaseIdentity,
  translation: TranslationLookup,
  originalLanguage?: BookLanguage,
): Promise<void> => {
  const saved = await saveRelease(identity.key, (existing) => ({
    ...identity,
    ...existing,
    ...(originalLanguage ? { originalLanguage } : {}),
    translation,
  }))
  await registerReleaseSummary(identity.key, {
    translation,
    ...(saved.series ? { series: saved.series } : {}),
  })
  evictFromRequestCache(RELEASE_SUMMARIES_CACHE_KEY)
}
