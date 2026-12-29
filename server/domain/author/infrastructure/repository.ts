import { gunzipSync, gzipSync } from 'node:zlib'
import type { Author, AuthorKey, AuthorMiss, PortraitUrl } from '~/domain/author/types'
import type { CoverUrl } from '~/domain/book/types'
import { db } from '~/system/firebase'
import { evictFromRequestCache, isInRequestCache, memoizedPerRequest } from '~/system/request-cache'
import {
  genericDataConverter,
  oneDocumentByKey,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'
import { isPresent } from '~/utils/input'

// A single global collection, as `series` is. An author catalogue is a fact
// about the world with no reference to any reader, so one document serves
// everyone and the model call that produced it is paid once. It is never
// exposed through library sharing.
const authors = () => db().collection('authors').withConverter(genericDataConverter<Author>())

// Every author key that carries a portrait URL, in one compact gzipped
// document so list screens (`LibraryShelves`, `MyAuthorsPage`, `NewsOpening`,
// `People`, `Discovery`, friend recommendations) pay 1 document read instead
// of 12–40 individual `authors/{key}` reads. Past Firestore's document ceiling,
// falls back transparently to `findManyByKeys`.
type AuthorPortraitsIndex = { entries?: string; overflow?: boolean; updatedAt: Date }
const authorPortraitsDoc = () =>
  db()
    .collection('author-portraits')
    .withConverter(genericDataConverter<AuthorPortraitsIndex>())
    .doc('current')

const MAX_STORED_AUTHOR_PORTRAITS = 850_000
const AUTHOR_PORTRAITS_CACHE_KEY = 'authors:portraits'

const encodePortraits = (entries: ReadonlyMap<AuthorKey, PortraitUrl>): string =>
  gzipSync(JSON.stringify(Object.fromEntries(entries))).toString('base64')

const decodePortraits = (raw: string | undefined): Map<AuthorKey, PortraitUrl> => {
  if (!raw) return new Map()
  const parsed = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  return new Map(
    Object.entries(parsed as Record<string, PortraitUrl>) as [AuthorKey, PortraitUrl][],
  )
}

/** All author portraits in one compact document, or `'unindexed'` past
 *  Firestore's document ceiling. Lazily backfilled once from `authors`. */
const findAllAuthorPortraits = (): Promise<ReadonlyMap<AuthorKey, PortraitUrl> | 'unindexed'> =>
  memoizedPerRequest(
    AUTHOR_PORTRAITS_CACHE_KEY,
    async () => {
      const ref = authorPortraitsDoc()
      const kept = (await ref.get()).data()
      if (kept) return kept.overflow ? 'unindexed' : decodePortraits(kept.entries)
      const snapshot = await authors().select('portraitUrl').get()
      const backfilled = new Map<AuthorKey, PortraitUrl>()
      for (const doc of snapshot.docs) {
        const { portraitUrl } = doc.data() as Partial<Author>
        if (portraitUrl) backfilled.set(doc.id as AuthorKey, portraitUrl)
      }
      const encoded = encodePortraits(backfilled)
      const overflow = encoded.length > MAX_STORED_AUTHOR_PORTRAITS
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

const registerAuthorPortraits = (
  updates: ReadonlyMap<AuthorKey, PortraitUrl | undefined>,
): Promise<void> =>
  transactionally(async (tx) => {
    const ref = authorPortraitsDoc()
    const index = (await tx.get(ref)).data()
    if (!index || index.overflow) return
    const known = decodePortraits(index.entries)
    for (const [key, url] of updates) {
      if (url) known.set(key, url)
      else known.delete(key)
    }
    const encoded = encodePortraits(known)
    tx.set(
      ref,
      encoded.length > MAX_STORED_AUTHOR_PORTRAITS
        ? { overflow: true, updatedAt: new Date() }
        : { entries: encoded, updatedAt: new Date() },
    )
  })

let lastPortraitRegistration: Promise<void> = Promise.resolve()
let gatheringPortraits:
  { entries: Map<AuthorKey, PortraitUrl | undefined>; registered: Promise<void> } | undefined

/** Register a portrait change, coalescing concurrent writes into one
 *  transaction on `author-portraits/current`. */
const registerAuthorPortrait = (key: AuthorKey, url: PortraitUrl | undefined): Promise<void> => {
  if (!gatheringPortraits) {
    const entries = new Map<AuthorKey, PortraitUrl | undefined>()
    const registered = lastPortraitRegistration.then(() => {
      gatheringPortraits = undefined
      return registerAuthorPortraits(entries)
    })
    gatheringPortraits = { entries, registered }
    lastPortraitRegistration = registered.catch(() => undefined)
  }
  gatheringPortraits.entries.set(key, url)
  return gatheringPortraits.registered
}

// `findManyByKeys`: one getAll for a page of the Authors tab rather than a
// lookup per row, sharing the per-author memo with `findByKey` both ways.
//
// `revise`: drops the memoized absence, so the page that built the catalogue
// reads it back in the same request. A read-modify-write on the entry as it
// stands when the transaction runs: a page's catalogue call, a reader's
// correction and a portrait lookup write the same shared document, and none
// may write back a copy read before another landed. `revise` answers undefined
// to leave it as it is, which is then what comes back. The memo is dropped
// either way.
const base = oneDocumentByKey<AuthorKey, Author>({
  collection: authors,
  cacheKeyOf: (key) => `authors:${key}`,
})

export const { findByKey, findManyByKeys } = base

export const revise = async (
  key: AuthorKey,
  change: (stored: Author | undefined) => Author | undefined,
): Promise<Author | undefined> => {
  let portraitChanged = false
  const result = await base.revise(key, (stored) => {
    const next = change(stored)
    portraitChanged = next !== undefined && next.portraitUrl !== stored?.portraitUrl
    return next
  })
  if (portraitChanged) {
    evictFromRequestCache(AUTHOR_PORTRAITS_CACHE_KEY)
    await registerAuthorPortrait(key, result?.portraitUrl)
  }
  return result
}

/** Portrait URLs for `keys`, served from the single compact
 *  `author-portraits/current` index (1 read regardless of list length) with
 *  transparent fallback to `findManyByKeys` past Firestore's document ceiling. */
export const findPortraits = async (
  keys: readonly AuthorKey[],
): Promise<Map<AuthorKey, PortraitUrl>> => {
  const unique = [...new Set(keys)]
  if (unique.length === 0) return new Map()
  // A single-author lookup bypasses the index unless already loaded in this
  // request, so a caller that also reads the author's bibliography never pays
  // two reads instead of one.
  if (unique.length === 1 && !isInRequestCache(AUTHOR_PORTRAITS_CACHE_KEY)) {
    const [author] = await findManyByKeys(unique)
    return author?.portraitUrl ? new Map([[author.key, author.portraitUrl]]) : new Map()
  }
  const index = await findAllAuthorPortraits()
  if (index === 'unindexed') {
    const found = await findManyByKeys(unique)
    return new Map(
      found.flatMap((author) =>
        author.portraitUrl ? [[author.key, author.portraitUrl] as const] : [],
      ),
    )
  }
  const result = new Map<AuthorKey, PortraitUrl>()
  for (const key of unique) {
    const url = index.get(key)
    if (url) result.set(key, url)
  }
  return result
}

/** Every face and cover the authors' pages draw, for the nightly pass that
 *  copies them. */
export const findImageUrls = async (): Promise<(CoverUrl | PortraitUrl)[]> =>
  (await authors().select('portraitUrl', 'bibliographies').get()).docs.flatMap((doc) => {
    const { portraitUrl, bibliographies } = doc.data() as Partial<Author>
    const works = Object.values(bibliographies ?? {}).flatMap(({ series, books }) => [
      ...series,
      ...books,
    ])
    return [portraitUrl, ...works.map(({ coverUrl }) => coverUrl)].filter(isPresent)
  })

const misses = () =>
  db().collection('author-misses').withConverter(genericDataConverter<AuthorMiss>())

export const findMiss = async (key: AuthorKey): Promise<AuthorMiss | undefined> =>
  (await misses().doc(key).get()).data()

export const saveMiss = async (miss: AuthorMiss): Promise<void> => {
  await misses().doc(miss.key).set(withoutAbsentFields(miss))
}
