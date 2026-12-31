import { gunzipSync, gzipSync } from 'node:zlib'
import type { AwaitedEdition } from '~/domain/awaited-edition/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import {
  evictUserDocCache,
  isUserDocInRequestCache,
  newLibraryVersion,
  readUserDoc,
  userDocRef,
} from '~/system/library-version'
import { createLogger } from '~/system/logger'
import { transactionally } from '~/utils/firestore'

const logger = createLogger('awaited-edition')

// Cross-request in-memory cache and single-document gzipped snapshot of a
// reader's awaited editions. Mirrors `library-cache.ts` and
// `library-snapshot.ts`: every GraphQL request already reads `users/{userId}`
// (via `readUserDoc`), so validating `awaitedVersion` costs zero extra
// Firestore reads. Warm hits cost 0 reads; cold hits with a snapshot cost 1
// read instead of scanning ~100+ `awaited-editions` documents on every
// `HomeOpening`, `HomeReleases`, `LibraryShelves`, `NewsOpening`, `Wishlist`,
// `ReceivedRecommendations`, `UpcomingReleases`, and `DraftWantedFormats`.
//
// Keyed per `Firestore` instance via WeakMap so tests get a clean cache on
// every `resetFakeFirestore()`.

export const MAX_CACHED_AWAITED_READERS = 64
export const MAX_CACHED_AWAITED_EDITIONS = 8_000
const MAX_TRACKED_READERS = 512

/** Under this many awaited editions, a scan costs about what the snapshot
 *  would; at or above it, one gzipped document replaces dozens to hundreds of
 *  document reads on every cold start. */
export const SNAPSHOT_FROM_AWAITED = 10

/** Stay well below Firestore's 1 MiB document ceiling. */
const MAX_STORED_ROWS = 900_000

type CachedEntry = {
  version: string | undefined
  editions: AwaitedEdition[]
  count: number
}

type CacheState = {
  entries: Map<UserId, CachedEntry>
  totalEditions: number
  lastWrittenVersion: Map<UserId, string>
  writeEpochs: Map<UserId, number>
}

type StoredSnapshot = { userId: UserId; version: string; rows: string }

const states = new WeakMap<object, CacheState>()

const stateOf = (): CacheState => {
  const firestore = db() as unknown as object
  let state = states.get(firestore)
  if (!state) {
    state = {
      entries: new Map(),
      totalEditions: 0,
      lastWrittenVersion: new Map(),
      writeEpochs: new Map(),
    }
    states.set(firestore, state)
  }
  return state
}

const snapshots = () => db().collection('awaited-snapshots')

const setBounded = <K, V>(map: Map<K, V>, key: K, value: V, limit: number): void => {
  if (map.has(key)) map.delete(key)
  map.set(key, value)
  while (map.size > limit) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

const cloneEditions = (editions: readonly AwaitedEdition[]): AwaitedEdition[] =>
  structuredClone(editions) as AwaitedEdition[]

export const peekCachedAwaited = (
  userId: UserId,
): { version: string | undefined; count: number } | undefined => {
  const entry = stateOf().entries.get(userId)
  return entry ? { version: entry.version, count: entry.count } : undefined
}

export const readCachedAwaited = (
  userId: UserId,
  version: string | undefined,
): AwaitedEdition[] | undefined => {
  const state = stateOf()
  const entry = state.entries.get(userId)
  if (!entry || entry.version !== version) return undefined
  state.entries.delete(userId)
  state.entries.set(userId, entry)
  return cloneEditions(entry.editions)
}

export const storeCachedAwaited = (
  userId: UserId,
  version: string | undefined,
  editions: readonly AwaitedEdition[],
): void => {
  const state = stateOf()
  const count = editions.length
  if (count > MAX_CACHED_AWAITED_EDITIONS) {
    evictCachedAwaited(userId)
    return
  }
  const existing = state.entries.get(userId)
  if (existing) {
    state.totalEditions -= existing.count
    state.entries.delete(userId)
  }
  state.entries.set(userId, { version, editions: cloneEditions(editions), count })
  state.totalEditions += count
  while (
    state.entries.size > MAX_CACHED_AWAITED_READERS ||
    state.totalEditions > MAX_CACHED_AWAITED_EDITIONS
  ) {
    const oldestKey = state.entries.keys().next().value
    if (oldestKey === undefined || oldestKey === userId) break
    const oldest = state.entries.get(oldestKey)
    state.entries.delete(oldestKey)
    if (oldest) state.totalEditions -= oldest.count
  }
}

export const evictCachedAwaited = (userId: UserId): void => {
  const state = stateOf()
  const existing = state.entries.get(userId)
  if (!existing) return
  state.totalEditions -= existing.count
  state.entries.delete(userId)
}

export const recordLocalAwaitedWrite = (userId: UserId, version?: string): void => {
  const state = stateOf()
  evictCachedAwaited(userId)
  const nextEpoch = (state.writeEpochs.get(userId) ?? 0) + 1
  setBounded(state.writeEpochs, userId, nextEpoch, MAX_TRACKED_READERS)
  if (version !== undefined) {
    setBounded(state.lastWrittenVersion, userId, version, MAX_TRACKED_READERS)
  } else {
    state.lastWrittenVersion.delete(userId)
  }
}

export const awaitedWriteEpochOf = (userId: UserId): number =>
  stateOf().writeEpochs.get(userId) ?? 0

export const lastWrittenAwaitedVersionOf = (userId: UserId): string | undefined =>
  stateOf().lastWrittenVersion.get(userId)

export const clearAwaitedCache = (): void => {
  const state = stateOf()
  state.entries.clear()
  state.totalEditions = 0
  state.lastWrittenVersion.clear()
  state.writeEpochs.clear()
}

export const cachedAwaitedReaderCount = (): number => stateOf().entries.size

const DATE = '$date'

const encodedRows = (editions: readonly AwaitedEdition[]): string =>
  gzipSync(
    JSON.stringify(editions, function (this: Record<string, unknown>, key, value) {
      const raw = this[key]
      return raw instanceof Date ? { [DATE]: raw.getTime() } : value
    }),
  ).toString('base64')

const decodedRows = (rows: string): AwaitedEdition[] =>
  JSON.parse(gunzipSync(Buffer.from(rows, 'base64')).toString('utf8'), (_key, value) =>
    value !== null && typeof value === 'object' && typeof value[DATE] === 'number'
      ? new Date(value[DATE])
      : value,
  )

/** The reader's awaited editions as they stood at `version`, or undefined when
 *  no snapshot holds them. Checks `users/{userId}` only when this request
 *  already holds it (zero extra reads). */
export const findAwaitedSnapshot = async (
  userId: UserId,
  version: string | undefined,
): Promise<AwaitedEdition[] | undefined> => {
  if (version === undefined || !isUserDocInRequestCache(userId)) return undefined
  if ((await readUserDoc(userId))?.awaitedSnapshotVersion !== version) return undefined
  const kept = (await snapshots().doc(userId).get()).data() as StoredSnapshot | undefined
  if (kept?.version !== version) return undefined
  try {
    return decodedRows(kept.rows)
  } catch (error) {
    logger.warn('awaited snapshot not readable', { error, userId })
    return undefined
  }
}

/** Keeps the awaited editions just scanned. When the reader's document already
 *  exists without an `awaitedVersion` yet (readers populated before this cache
 *  existed), initializes `awaitedVersion` and `awaitedSnapshotVersion` together
 *  in one transaction only if no concurrent write stamped a version meanwhile. */
export const saveAwaitedSnapshot = async (
  userId: UserId,
  version: string | undefined,
  editions: readonly AwaitedEdition[],
  epochBefore: number,
): Promise<void> => {
  if (editions.length < SNAPSHOT_FROM_AWAITED) return
  try {
    const rows = encodedRows(editions)
    if (rows.length > MAX_STORED_ROWS) {
      logger.info('awaited list too large for a snapshot', { userId, editions: editions.length })
      return
    }
    if (version !== undefined) {
      const batch = db().batch()
      batch.update(userDocRef(userId), { awaitedSnapshotVersion: version })
      batch.set(snapshots().doc(userId), { userId, version, rows } satisfies StoredSnapshot)
      await batch.commit()
      return
    }
    // Reader has not had `awaitedVersion` stamped yet: initialize atomically
    // only when `users/{userId}` already exists and still carries no version.
    const initial = newLibraryVersion()
    const initialized = await transactionally(async (tx) => {
      const ref = userDocRef(userId)
      const current = (await tx.get(ref)).data()
      if (!current || current.awaitedVersion !== undefined) return false
      tx.set(ref, { awaitedVersion: initial, awaitedSnapshotVersion: initial }, { merge: true })
      tx.set(snapshots().doc(userId), { userId, version: initial, rows } satisfies StoredSnapshot)
      return true
    })
    if (initialized && awaitedWriteEpochOf(userId) === epochBefore) {
      evictUserDocCache(userId)
      storeCachedAwaited(userId, initial, editions)
    }
  } catch (error) {
    logger.info('awaited snapshot not kept', { error, userId })
  }
}

export const removeAwaitedSnapshot = async (userId: UserId): Promise<void> => {
  await snapshots().doc(userId).delete()
}
