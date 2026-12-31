import { gunzipSync, gzipSync } from 'node:zlib'
import type { PortraitUrl } from '~/domain/author/types'
import type { CoverUrl } from '~/domain/book/types'
import type { Narrator, NarratorKey } from '~/domain/narrator/types'
import { db } from '~/system/firebase'
import { evictFromRequestCache, isInRequestCache, memoizedPerRequest } from '~/system/request-cache'
import { genericDataConverter, oneDocumentByKey, transactionally } from '~/utils/firestore'
import { isPresent } from '~/utils/input'

// A single global collection, as `authors` is: a narrator's face is a fact
// about the world with no reference to any reader, so one document serves
// everyone. It is never exposed through library sharing.
const narrators = () => db().collection('narrators').withConverter(genericDataConverter<Narrator>())

// Every narrator key that carries a portrait URL, in one compact gzipped
// document so list screens (`LibraryShelves`, `MyNarratorsPage`) pay 1
// document read instead of 12–40 individual `narrators/{key}` reads. Past
// Firestore's document ceiling, falls back transparently to `findManyByKeys`.
type NarratorPortraitsIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const narratorPortraitsDoc = () =>
  db()
    .collection('narrator-portraits')
    .withConverter(genericDataConverter<NarratorPortraitsIndex>())
    .doc('current')

const MAX_STORED_NARRATOR_PORTRAITS = 850_000
const NARRATOR_PORTRAITS_CACHE_KEY = 'narrators:portraits'

const encodePortraits = (entries: ReadonlyMap<NarratorKey, PortraitUrl>): string =>
  gzipSync(JSON.stringify(Object.fromEntries(entries))).toString('base64')

const decodePortraitsFresh = (raw: string | undefined): Map<NarratorKey, PortraitUrl> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(
    Object.entries(parsed as Record<string, PortraitUrl>) as [NarratorKey, PortraitUrl][],
  )
}

let lastPortraitsDecoded:
  { raw: string; entries: ReadonlyMap<NarratorKey, PortraitUrl> } | undefined

const decodePortraits = (raw: string | undefined): ReadonlyMap<NarratorKey, PortraitUrl> => {
  if (!raw) return new Map()
  if (lastPortraitsDecoded?.raw !== raw)
    lastPortraitsDecoded = { raw, entries: decodePortraitsFresh(raw) }
  return lastPortraitsDecoded.entries
}

/** All narrator portraits in one compact document, or `'unindexed'` past
 *  Firestore's document ceiling. Lazily backfilled once from `narrators`. */
const findAllNarratorPortraits = (): Promise<ReadonlyMap<NarratorKey, PortraitUrl> | 'unindexed'> =>
  memoizedPerRequest(
    NARRATOR_PORTRAITS_CACHE_KEY,
    async () => {
      const ref = narratorPortraitsDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodePortraits(kept.entries)
      const snapshot = await narrators().select('portraitUrl').get()
      const backfilled = new Map<NarratorKey, PortraitUrl>()
      for (const doc of snapshot.docs) {
        const { portraitUrl } = doc.data() as Partial<Narrator>
        if (portraitUrl) backfilled.set(doc.id as NarratorKey, portraitUrl)
      }
      const encoded = encodePortraits(backfilled)
      const overflow = encoded.length > MAX_STORED_NARRATOR_PORTRAITS
      return transactionally(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (current) return current.overflow ? 'unindexed' : decodePortraits(current.entries)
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

const registerNarratorPortraits = (
  updates: ReadonlyMap<NarratorKey, PortraitUrl | undefined>,
): Promise<void> =>
  transactionally(async (tx) => {
    const ref = narratorPortraitsDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodePortraitsFresh(index.entries)
    for (const [key, url] of updates) {
      if (url) known.set(key, url)
      else known.delete(key)
    }
    const encoded = encodePortraits(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_NARRATOR_PORTRAITS
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastPortraitRegistration: Promise<void> = Promise.resolve()
let gatheringPortraits:
  { entries: Map<NarratorKey, PortraitUrl | undefined>; registered: Promise<void> } | undefined

/** Register a portrait change, coalescing concurrent writes into one
 *  transaction on `narrator-portraits/current`. */
const registerNarratorPortrait = (
  key: NarratorKey,
  url: PortraitUrl | undefined,
): Promise<void> => {
  if (!gatheringPortraits) {
    const entries = new Map<NarratorKey, PortraitUrl | undefined>()
    const registered = lastPortraitRegistration.then(() => {
      gatheringPortraits = undefined
      return registerNarratorPortraits(entries)
    })
    gatheringPortraits = { entries, registered }
    lastPortraitRegistration = registered.catch(() => undefined)
  }
  gatheringPortraits.entries.set(key, url)
  return gatheringPortraits.registered
}

// `findManyByKeys`: one getAll for the Library tab's rail rather than a lookup
// per face, sharing the per-narrator memo with `findByKey` both ways.
//
// `revise`: a read-modify-write on the entry as it stands when the transaction
// runs: a page's catalogue call, a reader's correction and a portrait lookup
// write the same shared document, and none may write back a copy read before
// another landed. `revise` answers undefined to leave it as it is, which is
// then what comes back. The memo is dropped either way.
const base = oneDocumentByKey<NarratorKey, Narrator>({
  collection: narrators,
  cacheKeyOf: (key) => `narrators:${key}`,
})

export const { findByKey, findManyByKeys } = base

export const revise = async (
  key: NarratorKey,
  change: (stored: Narrator | undefined) => Narrator | undefined,
): Promise<Narrator | undefined> => {
  let portraitChanged = false
  const result = await base.revise(key, (stored) => {
    const next = change(stored)
    portraitChanged = next !== undefined && next.portraitUrl !== stored?.portraitUrl
    return next
  })
  if (portraitChanged) {
    evictFromRequestCache(NARRATOR_PORTRAITS_CACHE_KEY)
    await registerNarratorPortrait(key, result?.portraitUrl)
  }
  return result
}

/** Portrait URLs for `keys`, served from the single compact
 *  `narrator-portraits/current` index (1 read regardless of list length) with
 *  transparent fallback to `findManyByKeys` past Firestore's document ceiling. */
export const findPortraits = async (
  keys: readonly NarratorKey[],
): Promise<Map<NarratorKey, PortraitUrl>> => {
  const unique = [...new Set(keys)]
  if (unique.length === 0) return new Map()
  if (unique.length === 1 && !isInRequestCache(NARRATOR_PORTRAITS_CACHE_KEY)) {
    const [narrator] = await findManyByKeys(unique)
    return narrator?.portraitUrl ? new Map([[narrator.key, narrator.portraitUrl]]) : new Map()
  }
  const index = await findAllNarratorPortraits()
  if (index === 'unindexed') {
    const found = await findManyByKeys(unique)
    return new Map(
      found.flatMap((narrator) =>
        narrator.portraitUrl ? [[narrator.key, narrator.portraitUrl] as const] : [],
      ),
    )
  }
  const result = new Map<NarratorKey, PortraitUrl>()
  for (const key of unique) {
    const url = index.get(key)
    if (url) result.set(key, url)
  }
  return result
}

/** Every face and cover the narrators' pages draw, for the nightly pass that
 *  copies them. */
export const findImageUrls = async (): Promise<(CoverUrl | PortraitUrl)[]> =>
  (await narrators().select('portraitUrl', 'recordings').get()).docs.flatMap((doc) => {
    const { portraitUrl, recordings } = doc.data() as Partial<Narrator>
    return [portraitUrl, ...(recordings ?? []).map(({ coverUrl }) => coverUrl)].filter(isPresent)
  })
