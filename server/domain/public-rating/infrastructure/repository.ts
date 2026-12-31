import type { Firestore } from 'firebase-admin/firestore'
import type { RatingLookup } from '~/domain/public-rating/types'
import { db } from '~/system/firebase'
import { genericDataConverter, withoutAbsentFields } from '~/utils/firestore'

// Shared, holding no reference to any reader: keyed by the book, so every
// reader who opens it reads the one lookup, and the store is asked once, for good.
const lookups = () =>
  db().collection('public-ratings').withConverter(genericDataConverter<RatingLookup>())

export const MAX_CACHED_PUBLIC_RATINGS = 2_000
const CACHE_TTL_MS = 60 * 60 * 1_000

type CacheEntry = {
  lookup: RatingLookup
  expiresAt: number
}

type CacheState = {
  entries: Map<string, CacheEntry>
  inFlight: Map<string, Promise<RatingLookup | undefined>>
}

// Keyed per `Firestore` instance via WeakMap so tests get a clean cache on
// every `resetFakeFirestore()`.
const caches = new WeakMap<Firestore, CacheState>()

const stateOf = (): CacheState => {
  const instance = db()
  let state = caches.get(instance)
  if (!state) {
    state = { entries: new Map(), inFlight: new Map() }
    caches.set(instance, state)
  }
  return state
}

const putCached = (state: CacheState, lookup: RatingLookup): void => {
  state.entries.delete(lookup.key)
  state.entries.set(lookup.key, { lookup, expiresAt: Date.now() + CACHE_TTL_MS })
  while (state.entries.size > MAX_CACHED_PUBLIC_RATINGS) {
    const oldest = state.entries.keys().next().value
    if (oldest === undefined) break
    state.entries.delete(oldest)
  }
}

export const findBy = async (key: string): Promise<RatingLookup | undefined> => {
  const state = stateOf()
  const hit = state.entries.get(key)
  if (hit) {
    if (hit.expiresAt > Date.now()) {
      // Refresh LRU position.
      state.entries.delete(key)
      state.entries.set(key, hit)
      return hit.lookup
    }
    state.entries.delete(key)
  }
  const running = state.inFlight.get(key)
  if (running) return running
  const promise = lookups()
    .doc(key)
    .get()
    .then((snap) => {
      const lookup = snap.data()
      if (lookup) putCached(state, lookup)
      return lookup
    })
    .finally(() => {
      if (state.inFlight.get(key) === promise) state.inFlight.delete(key)
    })
  state.inFlight.set(key, promise)
  return promise
}

export const save = async (lookup: RatingLookup): Promise<void> => {
  const state = stateOf()
  await lookups().doc(lookup.key).set(withoutAbsentFields(lookup))
  putCached(state, lookup)
}

export const clearPublicRatingCache = (): void => {
  const state = stateOf()
  state.entries.clear()
  state.inFlight.clear()
}
