import type { BookLanguage, CoverUrl } from '~/domain/book/types'
import type {
  KeptDescription,
  Release,
  ReleaseIdentity,
  TranslationLookup,
} from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'
import { db } from '~/system/firebase'
import { evictFromRequestCache, memoizedPerRequest } from '~/system/request-cache'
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

const cacheKeyOf = (key: string) => `releases:${key}`
const CHOSEN_COVERS_CACHE_KEY = 'releases:chosen-covers'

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
  const ref = releases().doc(watch.key)
  await transactionally(async (tx) => {
    const existing = (await tx.get(ref)).data()
    const { descriptions, chosenCover, translation } = existing ?? {}
    tx.set(
      ref,
      withoutAbsentFields({
        ...watch,
        ...(descriptions ? { descriptions } : {}),
        ...(chosenCover ? { chosenCover } : {}),
        ...(translation ? { translation } : {}),
      }),
    )
  })
  evictFromRequestCache(cacheKeyOf(watch.key))
}

/** A description in one language of the app, kept beside whatever the
 *  release holds — its watch, its descriptions in other languages. The
 *  release is created with the book it is of when it held nothing yet. */
export const saveDescription = async (
  identity: ReleaseIdentity,
  language: Language,
  kept: KeptDescription,
): Promise<Release> => {
  const ref = releases().doc(identity.key)
  const saved = await transactionally(async (tx) => {
    const existing = (await tx.get(ref)).data()
    const release: Release = {
      ...identity,
      ...existing,
      descriptions: { ...existing?.descriptions, [language]: kept },
    }
    tx.set(ref, withoutAbsentFields(release))
    return release
  })
  evictFromRequestCache(cacheKeyOf(identity.key))
  return saved
}

/** A release kept under its identity, created with the book it is of when
 *  nobody kept it yet; one already kept is left as it is. */
export const saveIdentity = async (identity: ReleaseIdentity): Promise<void> => {
  const ref = releases().doc(identity.key)
  await transactionally(async (tx) => {
    if ((await tx.get(ref)).data()) return
    tx.set(ref, withoutAbsentFields({ ...identity }))
  })
  evictFromRequestCache(cacheKeyOf(identity.key))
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
  const ref = releases().doc(identity.key)
  await transactionally(async (tx) => {
    const existing = (await tx.get(ref)).data()
    tx.set(
      ref,
      withoutAbsentFields({
        ...identity,
        ...existing,
        ...(originalLanguage ? { originalLanguage } : {}),
        translation,
      }),
    )
  })
  evictFromRequestCache(cacheKeyOf(identity.key))
}
