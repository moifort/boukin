import { gunzipSync, gzipSync } from 'node:zlib'
import type { Transaction } from 'firebase-admin/firestore'
import type { BookLanguage, CoverUrl } from '~/domain/book/types'
import type {
  KeptDescription,
  Release,
  ReleaseIdentity,
  TranslationLookup,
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

const MAX_STORED_RELEASE_KEYS = 850_000
const cacheKeyOf = (key: string) => `releases:${key}`
const CHOSEN_COVERS_CACHE_KEY = 'releases:chosen-covers'
const RELEASE_KEYS_CACHE_KEY = 'releases:keys'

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

/** Every hand-picked release cover, keyed by release key: one document read
 *  per request, shared across concurrent requests in flight. On a database
 *  that has not built the index yet, backfills it once from the releases that
 *  carry a `chosenCover` (filtered query, never a full collection scan). */
export const findChosenCovers = (): Promise<ReadonlyMap<string, CoverUrl>> =>
  memoizedPerRequest(
    CHOSEN_COVERS_CACHE_KEY,
    async () => {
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
 *  translation's, its descriptions' — for the nightly pass that copies them. */
export const findCoverUrls = async (): Promise<CoverUrl[]> =>
  (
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
  watch: Omit<Release, 'descriptions' | 'chosenCover' | 'translation'>,
): Promise<void> => {
  await saveRelease(watch.key, (existing) => {
    const { descriptions, chosenCover, translation } = existing ?? {}
    return {
      ...watch,
      ...(descriptions ? { descriptions } : {}),
      ...(chosenCover ? { chosenCover } : {}),
      ...(translation ? { translation } : {}),
    }
  })
}

/** A description in one language of the app, kept beside whatever the
 *  release holds — its watch, its descriptions in other languages. The
 *  release is created with the book it is of when it held nothing yet. */
export const saveDescription = async (
  identity: ReleaseIdentity,
  language: Language,
  kept: KeptDescription,
): Promise<Release> =>
  saveRelease(identity.key, (existing) => ({
    ...identity,
    ...existing,
    descriptions: { ...existing?.descriptions, [language]: kept },
  }))

/** A release kept under its identity, created with the book it is of when
 *  nobody kept it yet; one already kept is left as it is. */
export const saveIdentity = async (identity: ReleaseIdentity): Promise<void> => {
  await saveRelease(identity.key, (existing) => (existing ? undefined : { ...identity }))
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
  await saveRelease(identity.key, (existing) => ({
    ...identity,
    ...existing,
    ...(originalLanguage ? { originalLanguage } : {}),
    translation,
  }))
}
