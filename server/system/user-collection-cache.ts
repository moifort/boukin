import type { Firestore } from 'firebase-admin/firestore'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'

// Cross-request in-memory cache for per-reader document collections
// (`series-opinions`, `author-favorites`, `narrator-favorites`,
// `suggestion-dismissals`, `acclaimed-dismissals`, `award-dismissals`,
// `influencer-sightings`, `influencer-favorites`, `known-stories`, `wishes`).
//
// Each entry is tagged with `users/{userId}.userCollectionVersions[tag]`
// observed BEFORE the query that populated it, and validated on each request
// against `users/{userId}` (which authenticated requests already read for
// language/library/awaited version checks at zero extra cost). Writes from any
// Cloud Run instance atomically stamp a fresh UUID so stale reads cannot occur.
//
// Keyed per `Firestore` instance via WeakMap so tests get a clean cache on
// every `resetFakeFirestore()`.

export const MAX_CACHED_COLLECTION_ENTRIES = 512
export const MAX_CACHED_COLLECTION_DOCS = 20_000
const MAX_TRACKED_KEYS = 2_048

type CacheEntry = {
  version: string | undefined
  docs: unknown[]
  count: number
}

type CacheState = {
  entries: Map<string, CacheEntry>
  totalDocs: number
  lastWrittenVersion: Map<string, string>
  writeEpochs: Map<string, number>
}

const caches = new WeakMap<Firestore, CacheState>()

const stateOf = (): CacheState => {
  const instance = db()
  let state = caches.get(instance)
  if (!state) {
    state = {
      entries: new Map(),
      totalDocs: 0,
      lastWrittenVersion: new Map(),
      writeEpochs: new Map(),
    }
    caches.set(instance, state)
  }
  return state
}

const entryKeyOf = (tag: string, userId: UserId) => `${tag}:${userId}`

const setBounded = <V>(map: Map<string, V>, key: string, value: V, limit: number): void => {
  map.delete(key)
  map.set(key, value)
  while (map.size > limit) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

export const peekCachedUserCollection = (
  tag: string,
  userId: UserId,
): { count: number } | undefined => {
  const entry = stateOf().entries.get(entryKeyOf(tag, userId))
  return entry ? { count: entry.count } : undefined
}

export const readCachedUserCollection = <T>(
  tag: string,
  userId: UserId,
  version: string | undefined,
): T[] | undefined => {
  const state = stateOf()
  const key = entryKeyOf(tag, userId)
  const entry = state.entries.get(key)
  if (!entry || entry.version !== version) return undefined
  state.entries.delete(key)
  state.entries.set(key, entry)
  return structuredClone(entry.docs) as T[]
}

export const storeCachedUserCollection = <T>(
  tag: string,
  userId: UserId,
  version: string | undefined,
  docs: readonly T[],
): void => {
  if (docs.length > MAX_CACHED_COLLECTION_DOCS) return
  const state = stateOf()
  const key = entryKeyOf(tag, userId)
  const existing = state.entries.get(key)
  if (existing) {
    state.totalDocs -= existing.count
    state.entries.delete(key)
  }
  const cloned = structuredClone(docs) as unknown[]
  state.entries.set(key, { version, docs: cloned, count: cloned.length })
  state.totalDocs += cloned.length
  while (
    state.entries.size > MAX_CACHED_COLLECTION_ENTRIES ||
    state.totalDocs > MAX_CACHED_COLLECTION_DOCS
  ) {
    const oldestKey = state.entries.keys().next().value
    if (oldestKey === undefined || oldestKey === key) break
    const oldest = state.entries.get(oldestKey)
    state.entries.delete(oldestKey)
    if (oldest) state.totalDocs -= oldest.count
  }
}

export const evictCachedUserCollection = (tag: string, userId: UserId): void => {
  const state = stateOf()
  const key = entryKeyOf(tag, userId)
  const existing = state.entries.get(key)
  if (!existing) return
  state.totalDocs -= existing.count
  state.entries.delete(key)
}

export const recordLocalUserCollectionWrite = (
  tag: string,
  userId: UserId,
  version?: string,
): void => {
  const state = stateOf()
  const key = entryKeyOf(tag, userId)
  evictCachedUserCollection(tag, userId)
  const nextEpoch = (state.writeEpochs.get(key) ?? 0) + 1
  setBounded(state.writeEpochs, key, nextEpoch, MAX_TRACKED_KEYS)
  if (version !== undefined) {
    setBounded(state.lastWrittenVersion, key, version, MAX_TRACKED_KEYS)
  } else {
    state.lastWrittenVersion.delete(key)
  }
}

export const userCollectionWriteEpochOf = (tag: string, userId: UserId): number =>
  stateOf().writeEpochs.get(entryKeyOf(tag, userId)) ?? 0

export const lastWrittenUserCollectionVersionOf = (
  tag: string,
  userId: UserId,
): string | undefined => stateOf().lastWrittenVersion.get(entryKeyOf(tag, userId))

export const clearUserCollectionCache = (): void => {
  const state = stateOf()
  state.entries.clear()
  state.totalDocs = 0
  state.lastWrittenVersion.clear()
  state.writeEpochs.clear()
}
