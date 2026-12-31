import { gunzipSync, gzipSync } from 'node:zlib'
import type {
  CollectionReference,
  DocumentData,
  QueryDocumentSnapshot,
  Timestamp,
} from 'firebase-admin/firestore'
import { releaseDaysOf } from '~/domain/discovery/business-rules'
import type {
  AuthorWatch,
  Discovery,
  DiscoveryLibraryChange,
  DiscoveryPassState,
  DiscoveryProjection,
  DiscoveryProjectionState,
  DiscoveryReader,
  NarratorWatch,
  ReleaseFormat,
  SagaWatch,
  YearSagaVolume,
} from '~/domain/discovery/types'
import { RELEASE_FORMATS } from '~/domain/discovery/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import {
  evictFromRequestCache,
  isInRequestCache,
  memoizedPerRequest,
  rememberInRequestCache,
} from '~/system/request-cache'
import {
  compositeId,
  findDocuments,
  findDocumentsPerRequest,
  genericDataConverter,
  setInBatches,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// Shared documents, holding no reference to any reader: keyed by the saga and
// the language, so every reader who follows the same saga converges on one
// document and the call behind it is paid once.
const watches = () =>
  db().collection('saga-watches').withConverter(genericDataConverter<SagaWatch>())

// Shared as the saga watches are: keyed by the author, the format and the
// language, holding no reference to any reader.
const authorWatches = () =>
  db().collection('author-watches').withConverter(genericDataConverter<AuthorWatch>())

// Shared as the author watches are: keyed by the narrator and the language,
// holding no reference to any reader.
const narratorWatches = () =>
  db().collection('narrator-watches').withConverter(genericDataConverter<NarratorWatch>())

// One document per reader, keyed by the reader.
const readers = () =>
  db().collection('discovery-readers').withConverter(genericDataConverter<DiscoveryReader>())

// The watches of one kind, saga, author or narrator: the same code over three
// collections.
//
// A watch is memoized for the request under its key, from the moment it is
// asked: the tab's two formats, the year's releases and the calendar, resolved
// side by side in one composed request, read each watch once between them. A
// write forgets it.
//
// The watches looked up before `before` or after `after` are found by two range
// queries on `checkedAt`, which its automatic single-field index serves: the
// stale ones and the ones looked up today, without reading the rest.
//
// Each watch is stored with `releaseDays`, the full days its volumes or works
// came or come out on, kept off the domain type: the morning alerts ask for the
// watches with a release in their two weeks of grace with one
// `array-contains-any` query, which the automatic single-field index serves,
// instead of reading every watch followed. Migration 066 wrote it on the
// watches stored before it.
const watchesIn = <T extends { key: string; checkedAt: Date }>(
  collection: () => CollectionReference<T>,
  cacheTag: string,
  datesOf: (watch: T) => readonly (string | undefined)[],
) => {
  const cacheKeyOf = (key: string) => `${cacheTag}:${key}`
  const storedOf = (watch: T): T =>
    withoutAbsentFields({
      ...withoutReleaseDays(watch),
      releaseDays: releaseDaysOf(datesOf(watch)),
    })
  return {
    find: async (keys: readonly string[]): Promise<T[]> =>
      (await findDocumentsPerRequest(collection(), keys, cacheKeyOf)).map(withoutReleaseDays),
    save: async (watch: T): Promise<void> => {
      await collection().doc(watch.key).set(storedOf(watch))
      evictFromRequestCache(cacheKeyOf(watch.key))
    },
    // From the watch as stored when the transaction runs, never from a copy
    // read earlier: a lookup crossing it keeps what it found. `revise` answers
    // undefined to leave the watch as it is.
    revise: async (key: string, revise: (stored: T) => T | undefined): Promise<void> => {
      await transactionally(async (tx) => {
        const ref = collection().doc(key)
        const stored = (await tx.get(ref)).data()
        const revised = stored && revise(withoutReleaseDays(stored))
        if (revised) tx.set(ref, storedOf(revised))
      })
      evictFromRequestCache(cacheKeyOf(key))
    },
    findReleasedOn: async (days: readonly string[]): Promise<T[]> => {
      if (days.length === 0) return []
      const answers = await Promise.all(
        chunksOf(days, ARRAY_CONTAINS_ANY_LIMIT).map((chunk) =>
          collection().where('releaseDays', 'array-contains-any', chunk).get(),
        ),
      )
      const found = new Map(
        answers.flatMap((answer) => answer.docs.map((doc) => [doc.id, doc.data()] as const)),
      )
      return [...found.values()].map(withoutReleaseDays)
    },
    findCheckedSince: async (after: Date): Promise<T[]> =>
      (await collection().where('checkedAt', '>', after).get()).docs.map((doc) =>
        withoutReleaseDays(doc.data()),
      ),
  }
}

const withoutReleaseDays = <T>(watch: T): T => {
  const { releaseDays: _, ...rest } = watch as T & { releaseDays?: unknown }
  return rest as T
}

/** How many values one `array-contains-any` may name. */
const ARRAY_CONTAINS_ANY_LIMIT = 30

const chunksOf = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  )

const sagaWatches = watchesIn(watches, 'saga-watches', (watch) =>
  watch.volumes.map((volume) => volume.date),
)
const authorWatchesOf = watchesIn(authorWatches, 'author-watches', (watch) =>
  watch.works.map((work) => work.date),
)
const narratorWatchesOf = watchesIn(narratorWatches, 'narrator-watches', (watch) =>
  watch.works.map((work) => work.date),
)

// Every narrator watch in one compact gzipped document (~57 docs, ~4 KiB
// gzipped) so HomeReleases, NewsOpening and refresh-discover pay 1 document
// read instead of 10–57 individual `narrator-watches/{key}` reads. Past
// Firestore's document ceiling, falls back transparently to `narratorWatchesOf.find`.
type NarratorWatchesIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const narratorWatchesIndexDoc = () =>
  db()
    .collection('narrator-watches-index')
    .withConverter(genericDataConverter<NarratorWatchesIndex>())
    .doc('current')

const MAX_STORED_NARRATOR_WATCHES_INDEX = 850_000
const NARRATOR_WATCHES_INDEX_CACHE_KEY = 'narrator-watches:index'
const narratorWatchCacheKey = (key: string) => `narrator-watches:${key}`
const WATCH_DATE_MARK = '$date'

const encodeNarratorWatchesIndex = (entries: ReadonlyMap<string, NarratorWatch>): string =>
  gzipSync(
    JSON.stringify(
      Object.fromEntries(entries),
      function (this: Record<string, unknown>, key, value) {
        const raw = this[key]
        return raw instanceof Date ? { [WATCH_DATE_MARK]: raw.getTime() } : value
      },
    ),
  ).toString('base64')

const decodeNarratorWatchesFresh = (raw: string | undefined): Map<string, NarratorWatch> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'), (_k, value) =>
    value && typeof value === 'object' && !Array.isArray(value) && WATCH_DATE_MARK in value
      ? new Date((value as { [WATCH_DATE_MARK]: number })[WATCH_DATE_MARK])
      : value,
  ) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(Object.entries(parsed as Record<string, NarratorWatch>))
}

let lastNarratorWatchesDecoded:
  { raw: string; entries: ReadonlyMap<string, NarratorWatch> } | undefined

const decodeNarratorWatchesIndex = (
  raw: string | undefined,
): ReadonlyMap<string, NarratorWatch> => {
  if (!raw) return new Map()
  if (lastNarratorWatchesDecoded?.raw !== raw)
    lastNarratorWatchesDecoded = { raw, entries: decodeNarratorWatchesFresh(raw) }
  return lastNarratorWatchesDecoded.entries
}

const findAllNarratorWatchesIndex = (): Promise<ReadonlyMap<string, NarratorWatch> | 'unindexed'> =>
  memoizedPerRequest(
    NARRATOR_WATCHES_INDEX_CACHE_KEY,
    async () => {
      const ref = narratorWatchesIndexDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodeNarratorWatchesIndex(kept.entries)
      const snapshot = await narratorWatches().get()
      const backfilled = new Map<string, NarratorWatch>()
      for (const doc of snapshot.docs) backfilled.set(doc.id, withoutReleaseDays(doc.data()))
      const encoded = encodeNarratorWatchesIndex(backfilled)
      const overflow = encoded.length > MAX_STORED_NARRATOR_WATCHES_INDEX
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current)
          return current.overflow ? 'unindexed' : decodeNarratorWatchesIndex(current.entries)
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

const registerNarratorWatchEntries = (updates: ReadonlyMap<string, NarratorWatch>): Promise<void> =>
  transactionally(async (tx) => {
    const ref = narratorWatchesIndexDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodeNarratorWatchesFresh(index.entries)
    for (const [key, watch] of updates) known.set(key, withoutReleaseDays(watch))
    const encoded = encodeNarratorWatchesIndex(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_NARRATOR_WATCHES_INDEX
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastNarratorWatchRegistration: Promise<void> = Promise.resolve()
let gatheringNarratorWatches:
  { entries: Map<string, NarratorWatch>; registered: Promise<void> } | undefined

const registerNarratorWatchEntry = (watch: NarratorWatch): Promise<void> => {
  if (!gatheringNarratorWatches) {
    const entries = new Map<string, NarratorWatch>()
    const registered = lastNarratorWatchRegistration.then(() => {
      gatheringNarratorWatches = undefined
      return registerNarratorWatchEntries(entries)
    })
    gatheringNarratorWatches = { entries, registered }
    lastNarratorWatchRegistration = registered.catch(() => undefined)
  }
  gatheringNarratorWatches.entries.set(watch.key, watch)
  return gatheringNarratorWatches.registered
}

export const {
  find: findWatches,
  save: saveWatch,
  findCheckedSince: findWatchesCheckedSince,
  findReleasedOn: findWatchesReleasedOn,
} = sagaWatches

export const {
  find: findAuthorWatches,
  save: saveAuthorWatch,
  revise: reviseAuthorWatch,
  findCheckedSince: findAuthorWatchesCheckedSince,
  findReleasedOn: findAuthorWatchesReleasedOn,
} = authorWatchesOf

export const findNarratorWatches = async (keys: readonly string[]): Promise<NarratorWatch[]> => {
  const unique = [...new Set(keys)]
  if (unique.length === 0) return []
  const uncached = unique.filter((key) => !isInRequestCache(narratorWatchCacheKey(key)))
  if (uncached.length === 0) return narratorWatchesOf.find(unique)
  if (uncached.length === 1 && !isInRequestCache(NARRATOR_WATCHES_INDEX_CACHE_KEY))
    return narratorWatchesOf.find(unique)
  const index = await findAllNarratorWatchesIndex()
  if (index === 'unindexed') return narratorWatchesOf.find(unique)
  const result: NarratorWatch[] = []
  for (const key of unique) {
    if (isInRequestCache(narratorWatchCacheKey(key))) {
      const [cached] = await narratorWatchesOf.find([key])
      if (cached) result.push(cached)
      continue
    }
    const found = index.get(key)
    rememberInRequestCache(narratorWatchCacheKey(key), Promise.resolve(found))
    if (found) result.push(found)
  }
  return result
}

export const saveNarratorWatch = async (watch: NarratorWatch): Promise<void> => {
  await narratorWatchesOf.save(watch)
  evictFromRequestCache(NARRATOR_WATCHES_INDEX_CACHE_KEY)
  await registerNarratorWatchEntry(watch)
}

export const { findReleasedOn: findNarratorWatchesReleasedOn } = narratorWatchesOf

// One document, written by the hourly pass for the next one. A migration that
// ever deletes watches must delete it too: it trusts that watches are never
// deleted, and the next pass without it reads every watch followed, as it did
// before it existed.
const passState = () =>
  db()
    .collection('discovery-pass')
    .withConverter(genericDataConverter<DiscoveryPassState>())
    .doc('hourly')

export const findPassState = async (): Promise<DiscoveryPassState | undefined> =>
  (await passState().get()).data()

export const savePassState = async (state: DiscoveryPassState): Promise<void> => {
  await passState().set(withoutAbsentFields(state))
}

const readerCacheKey = (userId: UserId) => `discovery-readers:${userId}`

// Memoized for the request: every section of a composed request asks for it.
export const findReader = (userId: UserId): Promise<DiscoveryReader | undefined> =>
  memoizedPerRequest(readerCacheKey(userId), async () => (await readers().doc(userId).get()).data())

/** Every reader, for the scheduled passes. One document per reader, read once
 *  per run. */
export const findAllReaders = async (): Promise<DiscoveryReader[]> =>
  (await readers().get()).docs.map((doc) => doc.data())

/** Write what the passes need to know of the reader's library, those fields
 *  alone: the alerts and digests a pass recorded meanwhile stay as stored, at
 *  no read. A reader stored for the first time starts with none sent. */
export const saveReaderLibrary = async (
  library: Pick<
    DiscoveryReader,
    'userId' | 'language' | 'sagas' | 'authors' | 'narrators' | 'syncedAt'
  >,
  known: DiscoveryReader | undefined,
): Promise<DiscoveryReader> => {
  const fields = known ? library : { ...library, notified: [] }
  await readers().doc(library.userId).set(withoutAbsentFields(fields), { merge: true })
  const reader: DiscoveryReader = { notified: [], ...known, ...fields }
  rememberInRequestCache(readerCacheKey(library.userId), Promise.resolve(reader))
  return reader
}

/** Rewrite the reader from what is stored when the transaction runs, never
 *  from a copy a pass read earlier: two passes crossing each keep what the
 *  other wrote. `revise` answers undefined to write nothing — a reader deleted
 *  meanwhile is not brought back — and the stored reader is then returned. */
export const reviseReader = async (
  userId: UserId,
  revise: (stored: DiscoveryReader | undefined) => DiscoveryReader | undefined,
): Promise<DiscoveryReader | undefined> => {
  const written = await transactionally(async (tx) => {
    const ref = readers().doc(userId)
    const stored = (await tx.get(ref)).data()
    const revised = revise(stored)
    if (!revised) return stored
    const document = withoutAbsentFields(revised)
    tx.set(ref, document)
    return document
  })
  if (written) rememberInRequestCache(readerCacheKey(userId), Promise.resolve(written))
  else evictFromRequestCache(readerCacheKey(userId))
  return written
}

export const removeReader = async (userId: UserId): Promise<void> => {
  await Promise.all([
    readers().doc(userId).delete(),
    // The projections hold the reader's books: they go with the account.
    ...RELEASE_FORMATS.map((format) => projections().doc(projectionIdOf(userId, format)).delete()),
    libraryChanges().doc(userId).delete(),
  ])
  evictFromRequestCache(readerCacheKey(userId))
  evictFromRequestCache(libraryChangeCacheKey(userId))
}

// The read model of the tab, one document per reader and format. The rows are
// stored as one gzipped JSON string rather than as a map: a tab holds every
// volume of every saga it shows, which as fields would be indexed one by one
// and could pass Firestore's 1 MiB a document; compressed it is a tenth of it.
type StoredProjection = DiscoveryProjectionState & { rows?: string }

const projections = () =>
  db()
    .collection('discovery-projections')
    .withConverter({
      toFirestore: (projection: StoredProjection) => projection,
      fromFirestore: (snapshot: QueryDocumentSnapshot) => storedProjectionOf(snapshot.data()),
    })

// Not the generic converter: it would walk the rows character by character.
const storedProjectionOf = ({ builtAt, openedAt, ...rest }: DocumentData): StoredProjection =>
  ({
    ...rest,
    builtAt: instantOf(builtAt),
    ...(openedAt ? { openedAt: instantOf(openedAt) } : {}),
  }) as StoredProjection

const instantOf = (value: Date | Timestamp): Date =>
  value instanceof Date ? value : value.toDate()

const projectionIdOf = (userId: UserId, format: ReleaseFormat) => compositeId(userId, format)

/** A projection larger than this is not kept: the tab is worked out on each
 *  opening, as before the projection existed. */
const MAX_STORED_ROWS = 900_000

// An instant, as JSON writes a Date: read back as one.
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

type StoredRows = Discovery & { yearVolumes?: YearSagaVolume[] }

const encodedRows = (discovery: Discovery, yearVolumes?: YearSagaVolume[]) =>
  gzipSync(
    JSON.stringify({ ...discovery, ...(yearVolumes !== undefined ? { yearVolumes } : {}) }),
  ).toString('base64')

const decodedRows = (rows: string): StoredRows =>
  JSON.parse(gunzipSync(Buffer.from(rows, 'base64')).toString('utf8'), (_key, value) =>
    typeof value === 'string' && INSTANT.test(value) ? new Date(value) : value,
  )

export const findProjection = async (
  userId: UserId,
  format: ReleaseFormat,
): Promise<DiscoveryProjection | undefined> => {
  const stored = (await projections().doc(projectionIdOf(userId, format)).get()).data()
  if (!stored?.rows) return undefined
  const { rows, ...state } = stored
  const { yearVolumes, ...discovery } = decodedRows(rows)
  return { ...state, discovery, ...(yearVolumes !== undefined ? { yearVolumes } : {}) }
}

/** Every projection without its rows, for the hourly pass to tell the stale. */
export const findProjectionStates = async (): Promise<DiscoveryProjectionState[]> =>
  (
    await projections().select('userId', 'format', 'language', 'day', 'builtAt', 'openedAt').get()
  ).docs.map((doc) => storedProjectionOf(doc.data()))

/** One reader's projections without their rows. */
export const findProjectionStatesOf = async (userId: UserId): Promise<DiscoveryProjectionState[]> =>
  (
    await projections()
      .where('userId', '==', userId)
      .select('userId', 'format', 'language', 'day', 'builtAt', 'openedAt')
      .get()
  ).docs.map((doc) => storedProjectionOf(doc.data()))

/** The reader opened the tab: one field, not the rows. Fails if the projection
 *  is gone, which a deleted account must not see come back. */
export const recordProjectionOpened = async (
  userId: UserId,
  format: ReleaseFormat,
  openedAt: Date,
): Promise<void> => {
  await projections().doc(projectionIdOf(userId, format)).update({ openedAt })
}

/** Keeps the projection; false when it is too large to keep. */
export const saveProjection = async ({
  discovery,
  yearVolumes,
  ...state
}: DiscoveryProjection): Promise<boolean> => {
  const rows = encodedRows(discovery, yearVolumes)
  if (rows.length > MAX_STORED_ROWS) return false
  await projections()
    .doc(projectionIdOf(state.userId, state.format))
    .set(withoutAbsentFields({ ...state, rows }))
  return true
}

// One document per reader, keyed by the reader.
const libraryChanges = () =>
  db()
    .collection('discovery-library-changes')
    .withConverter(genericDataConverter<DiscoveryLibraryChange>())

const libraryChangeCacheKey = (userId: UserId) => `discovery-library-changes:${userId}`

// Memoized for the request: the tab's two formats ask for it side by side.
export const findLibraryChange = (userId: UserId): Promise<DiscoveryLibraryChange | undefined> =>
  memoizedPerRequest(libraryChangeCacheKey(userId), async () =>
    (await libraryChanges().doc(userId).get()).data(),
  )

export const findLibraryChanges = (userIds: readonly UserId[]): Promise<DiscoveryLibraryChange[]> =>
  findDocuments(libraryChanges(), userIds)

export const saveLibraryChanges = async (
  userIds: readonly UserId[],
  changedAt: Date,
): Promise<void> => {
  const unique = [...new Set(userIds)]
  await setInBatches(
    unique.map((userId) => ({ ref: libraryChanges().doc(userId), data: { userId, changedAt } })),
  )
  for (const userId of unique) evictFromRequestCache(libraryChangeCacheKey(userId))
}
