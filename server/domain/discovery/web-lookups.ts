// The web looks behind Découvrir: a saga or an author searched for with a
// grounded model call, its finds checked against Audible and Amazon, a
// narrator read off Audible's catalogue, and the watch kept for every reader
// who follows it. Split from use-case.ts,
// which decides what to look up and when.

import { BookQuery } from '~/domain/book/query'
import type { BookLanguage } from '~/domain/book/types'
import {
  AUTHOR_RECENT_DAYS,
  authorWatchKeyOf,
  catalogueVolumesOf,
  formatOf,
  lastVolumeOutOf,
  mergedVolumes,
  mergedWorks,
  narratorWatchKeyOf,
  onAudible,
  todayOf,
  watchKeyOf,
} from '~/domain/discovery/business-rules'
import { DiscoveryCommand } from '~/domain/discovery/command'
import { amazonEditionOf } from '~/domain/discovery/infrastructure/amazon-catalogue'
import { soldOnAppleBooks } from '~/domain/discovery/infrastructure/apple-books'
import {
  audibleNarratedBy,
  audibleProductOf,
  audibleProductTitled,
  audibleSeriesOf,
} from '~/domain/discovery/infrastructure/audible-catalogue'
import { sellerOf } from '~/domain/discovery/infrastructure/seller-pages'
import { volumesFrom, worksFrom } from '~/domain/discovery/parsing'
import { authorReleasesPrompt, releasesPrompt } from '~/domain/discovery/prompts'
import {
  AUTHOR_RELEASES_SCHEMA,
  type AuthorReleasesOutput,
  RELEASES_SCHEMA,
  type ReleasesOutput,
} from '~/domain/discovery/schemas'
import type {
  AuthorWatch,
  EditionSought,
  FoundVolume,
  FoundWork,
  NamedSeller,
  NarratorWatch,
  SagaWatch,
  Seller,
  WatchedAuthor,
  WatchedNarrator,
  WatchedSaga,
  WithNamedSeller,
} from '~/domain/discovery/types'
import { SeriesCommand } from '~/domain/series/command'
import { AMAZON_STORES } from '~/domain/shared/amazon-stores'
import { AUDIBLE_STORES } from '~/domain/shared/audible-stores'
import { SUPPORTED_LANGUAGES } from '~/domain/shared/language'
import { dayMinus, daysFromRelease, isUpcoming } from '~/domain/shared/release-date'
import { generate } from '~/system/gemini'
import { isSpendCapReached } from '~/system/gemini/spend-cap'
import { createLogger } from '~/system/logger'
import { isPresent } from '~/utils/input'
import { slugify } from '~/utils/slug'

const logger = createLogger('discovery')

/** How far back a narrator's recordings are kept: what Actualités shows of them. */
const NARRATED_SINCE_DAYS = 365

/** How many grounded calls run side by side: a library of sagas is caught up
 *  over a few hours rather than in one request the function would not live
 *  through. */
export const CALLS_AT_ONCE = 5

/** Look these sagas up on the web, a few side by side, until the budget is
 *  spent, keeping each watch in `watches` and writing what was found into the
 *  sagas' catalogues. A lookup that fails leaves its saga as it was. A refusal
 *  for want of Gemini credit ends the pass: every saga after it would be
 *  refused too, each its own Sentry event, every hour until someone tops the
 *  credit up. What it did not reach is deferred, and `refused` says why. */
export const lookUpAll = async (
  sagas: readonly WatchedSaga[],
  watches: Map<string, SagaWatch>,
  now: Date,
  overBudget: () => boolean,
): Promise<{ watched: number; failed: number; deferred: number; refused: boolean }> => {
  let watched = 0
  let failed = 0
  let refusal: unknown
  for (let start = 0; start < sagas.length; start += CALLS_AT_ONCE) {
    if (refusal) {
      logger.warn('release watch stopped, AI credit spent', { error: refusal })
      return { watched, failed, deferred: sagas.length - start, refused: true }
    }
    if (overBudget()) return { watched, failed, deferred: sagas.length - start, refused: false }
    const found = await Promise.all(
      sagas.slice(start, start + CALLS_AT_ONCE).map(async (saga) => {
        try {
          return await lookUp(saga, watches.get(watchKeyOf(saga)), now)
        } catch (error) {
          failed += 1
          if (isSpendCapReached(error)) refusal = error
          else logger.warn('saga release lookup failed', { error, saga: watchKeyOf(saga) })
          return undefined
        }
      }),
    )
    // One after the other: a saga followed in two languages would otherwise
    // have each write overwrite the other's from the same stale read.
    for (const watch of found) {
      if (!watch) continue
      watched += 1
      watches.set(watch.key, watch)
      try {
        await SeriesCommand.recordReleases(
          watch.seriesId,
          watch.language,
          catalogueVolumesOf(watch),
        )
      } catch (error) {
        logger.warn('release dates not recorded', { error, saga: watch.key })
      }
    }
  }
  if (refusal) logger.warn('release watch stopped, AI credit spent', { error: refusal })
  return { watched, failed, deferred: 0, refused: refusal !== undefined }
}

/** A printed volume's cover, found by its ISBN, unless the last look already
 *  found it for that ISBN. One that cannot be found goes without. */
export const withCover = async <Found extends Pick<FoundVolume, 'coverUrl' | 'isbn13'>>(
  volume: Found,
  known: Found | undefined,
): Promise<Found> => {
  if (volume.coverUrl || !volume.isbn13) return volume
  if (known?.coverUrl && known.isbn13 === volume.isbn13)
    return { ...volume, coverUrl: known.coverUrl }
  try {
    const coverUrl = await BookQuery.publishedCoverOf(volume.isbn13)
    return coverUrl ? { ...volume, coverUrl } : volume
  } catch (error) {
    logger.warn('release cover lookup failed', { error, isbn13: volume.isbn13 })
    return volume
  }
}

/** A recording's ASIN kept only once Audible's catalogue answers for it — with
 *  its exact release day and cover, which Audible knows better than the web,
 *  and the ASIN the reader's store sells it under, which the web often gets
 *  from another store, or as a Kindle ASIN. An ASIN Audible does not know,
 *  nor finds a recording for by its title, is dropped and the volume offered
 *  through a search; one Audible could not be asked about keeps the one confirmed last
 *  time, if any. */
export const confirmedOnAudible = async <
  Found extends Pick<
    FoundVolume,
    'asin' | 'title' | 'date' | 'coverUrl' | 'publisher' | 'narrators'
  >,
>(
  volume: Found,
  known: Found | undefined,
  language: BookLanguage,
): Promise<Found> => {
  const { asin } = volume
  if (!asin) return volume
  // One confirmed before its narrators were kept is asked for again, once.
  if (asin === known?.asin && known.narrators) return keptAsConfirmed(volume, known)
  const product = await audibleProductOf(asin, language, volume.title)
  if (product === 'unreachable')
    return asin === known?.asin
      ? keptAsConfirmed(volume, known)
      : { ...volume, asin: known?.asin, narrators: known?.asin ? known.narrators : undefined }
  // The web search names a Kindle ASIN, or one no store sells, every run:
  // dropping it is what this check is for, not a failure anyone has to fix.
  if (product === 'unknown') {
    logger.info('Audible ASIN not confirmed', { asin, title: volume.title })
    return { ...volume, asin: undefined }
  }
  return {
    ...volume,
    asin: product.asin,
    date: product.releaseDate ?? volume.date,
    coverUrl: product.coverUrl ?? volume.coverUrl,
    publisher: product.publisher ?? volume.publisher,
    // None listed is kept as such: Audible answered, and is not asked again.
    narrators: product.narrators ?? [],
  }
}

/** A recording found again under the ASIN already confirmed: with the cover,
 *  the house and the narrators known of it. */
const keptAsConfirmed = <Found extends Pick<FoundVolume, 'coverUrl' | 'publisher' | 'narrators'>>(
  volume: Found,
  known: Found,
): Found => {
  const { coverUrl = known.coverUrl } = volume
  const { publisher = volume.publisher, narrators } = known
  return {
    ...volume,
    ...(coverUrl ? { coverUrl } : {}),
    ...(publisher ? { publisher } : {}),
    ...(narrators ? { narrators } : {}),
  }
}

/** Look one saga up in one language and keep what was found. A saga heard is
 *  judged by Audible's own listing of its series: reached straight from a
 *  recording already known, with no grounded call, else from one the web
 *  search named and Audible confirmed. The web alone decides only when Audible
 *  cannot be reached that way. */
export const lookUp = async (
  saga: WatchedSaga,
  previous: SagaWatch | undefined,
  now: Date,
): Promise<SagaWatch> => {
  const today = todayOf(now)
  const audio = formatOf(saga.seriesId) === 'audiobook'
  const known = new Map((previous?.volumes ?? []).map((volume) => [volume.number, volume]))
  const entry = saga.asin ?? previous?.volumes.find((volume) => volume.asin)?.asin
  const direct = audio && entry ? await audibleSeriesOf(entry, saga.language) : undefined
  if (Array.isArray(direct))
    return keepWatch(saga, now, onAudible(direct, previous?.volumes ?? [], today), previous)
  const after = previous ? lastVolumeOutOf(previous.volumes, today) : undefined
  const { value } = await generate<ReleasesOutput>({
    step: 'discovery-releases',
    parts: [{ text: releasesPrompt({ ...saga }, today, after) }],
    responseSchema: RELEASES_SCHEMA,
    grounded: true,
  })
  const volumes = volumesFrom(value.volumes ?? [])
  const found = audio
    ? await Promise.all(
        volumes.map((volume) =>
          confirmedOnAudible(volume, known.get(volume.number), saga.language),
        ),
      )
    : await datedOnAmazon(volumes.map(withoutAsin), known, saga.language)
  const confirmed = found.find((volume) => volume.asin)?.asin
  const listed =
    audio && confirmed && confirmed !== entry
      ? await audibleSeriesOf(confirmed, saga.language)
      : undefined
  if (Array.isArray(listed))
    return keepWatch(
      saga,
      now,
      onAudible(listed, mergedVolumes(previous?.volumes ?? [], found), today),
      previous,
    )
  return keepWatch(saga, now, mergedVolumes(previous?.volumes ?? [], found), previous)
}

/** One saga's watch as Audible's own listing of its series gives it, marked as
 *  asked; the watch it had, marked as asked, when Audible files the recording
 *  under no series; nothing when Audible could not be asked, or files it under
 *  none and the saga was never looked up — the hourly pass will. */
export const listedOnAudible = async (
  saga: WatchedSaga,
  previous: SagaWatch | undefined,
  now: Date,
): Promise<SagaWatch | undefined> => {
  if (!saga.asin) return undefined
  const listing = await audibleSeriesOf(saga.asin, saga.language)
  if (listing === 'unreachable') return undefined
  if (Array.isArray(listing))
    return keepWatch(
      saga,
      now,
      onAudible(listing, previous?.volumes ?? [], todayOf(now)),
      previous,
      true,
    )
  if (!previous) return undefined
  const watch: SagaWatch = { ...previous, audibleListed: true }
  await DiscoveryCommand.saveWatch(watch)
  return watch
}

const keepWatch = async (
  saga: WatchedSaga,
  now: Date,
  volumes: readonly WithNamedSeller<FoundVolume>[],
  previous: SagaWatch | undefined,
  listed = previous?.audibleListed === true,
): Promise<SagaWatch> => {
  const known = new Map(previous?.volumes.map((volume) => [volume.number, volume]))
  const watch: SagaWatch = {
    key: watchKeyOf(saga),
    seriesId: saga.seriesId,
    name: saga.name,
    author: saga.author,
    language: saga.language,
    checkedAt: now,
    volumes: await withSellers(volumes, (volume) => known.get(volume.number), {
      author: saga.author,
      format: formatOf(saga.seriesId),
      language: saga.language,
      today: todayOf(now),
    }),
    ...(listed ? { audibleListed: true as const } : {}),
  }
  await DiscoveryCommand.saveWatch(watch)
  return watch
}

type Sellable = Pick<FoundVolume, 'title' | 'date' | 'asin' | 'isbn13' | 'publisher' | 'seller'>

/** A watch's volumes or works, each with where it is ordered: sought while a
 *  list shows the edition, announced or out lately, and past that the seller
 *  already known, no longer checked. One dated by nobody came out long ago. One
 *  after the other: Apple answers some twenty searches a minute. */
const withSellers = async <Found extends Sellable>(
  editions: readonly WithNamedSeller<Found>[],
  knownOf: (edition: Found) => Found | undefined,
  sought: EditionSought,
): Promise<Found[]> => {
  const { today } = sought
  const kept: Found[] = []
  for (const edition of editions) {
    const known = knownOf(edition)
    const isListed =
      isUpcoming(edition.date, today) ||
      (edition.date !== undefined && daysFromRelease(today, edition.date) <= AUTHOR_RECENT_DAYS)
    kept.push(
      isListed
        ? await withSeller(edition, known, sought)
        : soldBy(edition, isSoldByOurStores(edition, sought) ? undefined : known?.seller),
    )
  }
  return kept
}

/** An edition with where it is ordered when neither Audible, by its ASIN, nor
 *  Amazon, by its ISBN, is known to sell it: Apple Books, whose own catalogue
 *  says so, then the page the model named, then the one known from an earlier
 *  look, each read before it is kept. A page that cannot be read says nothing:
 *  the one known stays, a new one is dropped. Free. */
export const withSeller = async <Found extends Sellable>(
  found: WithNamedSeller<Found>,
  known: Found | undefined,
  sought: EditionSought,
): Promise<Found> => {
  if (isSoldByOurStores(found, sought)) return soldBy(found, undefined)
  const { author } = sought
  return soldBy(
    found,
    (await soldOnAppleBooks(found, sought, known?.seller)) ??
      (await sellerByItsPage(found.namedSeller, known?.seller, {
        title: found.title,
        ...(author ? { author } : {}),
        ...(found.isbn13 ? { isbn13: found.isbn13 } : {}),
        ...(found.publisher ? { publisher: found.publisher } : {}),
      })),
  )
}

/** Whether the app links the edition to Audible or Amazon: neither has a store
 *  in every language, and an ISBN alone then opens nothing. */
const isSoldByOurStores = (
  { asin, isbn13 }: Pick<FoundVolume, 'asin' | 'isbn13'>,
  { format, language }: EditionSought,
): boolean =>
  format === 'audiobook'
    ? asin !== undefined && AUDIBLE_STORES[language] !== undefined
    : isbn13 !== undefined && AMAZON_STORES[language] !== undefined

/** The edition as it is kept: with the seller checked, never the one a model
 *  named. */
const soldBy = <Found extends Sellable>(
  found: WithNamedSeller<Found>,
  seller: Seller | undefined,
): Found => {
  const { namedSeller: _unread, seller: _checkedAgain, ...edition } = found
  return { ...edition, ...(seller ? { seller } : {}) } as Found
}

const sellerByItsPage = async (
  named: NamedSeller | undefined,
  known: Seller | undefined,
  sought: Parameters<typeof sellerOf>[1],
): Promise<Seller | undefined> => {
  const read = named ? await sellerOf(named, sought) : 'unknown'
  if (typeof read !== 'string') return read
  const page = SUPPORTED_LANGUAGES.map((reader) => known?.pages[reader]).find(isPresent)
  if (!known || !page) return undefined
  const again = page === named?.page ? read : await sellerOf({ name: known.name, page }, sought)
  return again === 'unreachable' ? known : again === 'unknown' ? undefined : again
}

/** A printed saga's volumes as Amazon dates them, one page after the other so
 *  Amazon sees a reader browsing rather than a crawler, each with its cover. */
const datedOnAmazon = async (
  volumes: readonly FoundVolume[],
  known: ReadonlyMap<number, FoundVolume>,
  language: BookLanguage,
): Promise<FoundVolume[]> => {
  const dated: FoundVolume[] = []
  for (const volume of volumes)
    dated.push(await withCover(await confirmedOnAmazon(volume, language), known.get(volume.number)))
  return dated
}

/** A printed volume dated as Amazon's page for its ISBN dates it: a book is out
 *  once Amazon sells it, not when the web says another edition came out. An
 *  ISBN Amazon knows no book of in that language is dropped; a page that could
 *  not be read leaves the web's date. */
export const confirmedOnAmazon = async <
  Found extends Pick<FoundVolume, 'isbn13' | 'title' | 'date'>,
>(
  volume: Found,
  language: BookLanguage,
): Promise<Found> => {
  const { isbn13 } = volume
  if (!isbn13) return volume
  const edition = await amazonEditionOf(isbn13, language)
  if (edition === 'unreachable') return volume
  // The web search names ISBNs that never existed every run: dropping them is
  // what this check is for, not a failure anyone has to fix.
  if (edition === 'unknown') {
    logger.info('Amazon ISBN not confirmed', { isbn13, title: volume.title })
    return { ...volume, isbn13: undefined }
  }
  return edition.releaseDate ? { ...volume, date: edition.releaseDate } : volume
}

/** A printed saga's volumes are bought in a bookshop: an ASIN the model gave
 *  anyway is not kept. */
export const withoutAsin = <Found extends { asin?: unknown }>(volume: Found): Found => ({
  ...volume,
  asin: undefined,
})

// MARK: - The authors

/** Look these authors up on the web, a few side by side, until the budget is
 *  spent, keeping each watch in `watches`. A lookup that fails leaves its
 *  author as they were; a refusal for want of Gemini credit ends the pass, as
 *  it ends the sagas'. */
export const lookUpAllAuthors = async (
  authors: readonly WatchedAuthor[],
  watches: Map<string, AuthorWatch>,
  now: Date,
  overBudget: () => boolean,
): Promise<{ watched: number; failed: number; deferred: number }> => {
  let watched = 0
  let failed = 0
  let refusal: unknown
  for (let start = 0; start < authors.length; start += CALLS_AT_ONCE) {
    if (refusal || overBudget()) {
      if (refusal) logger.warn('release watch stopped, AI credit spent', { error: refusal })
      return { watched, failed, deferred: authors.length - start }
    }
    const found = await Promise.all(
      authors.slice(start, start + CALLS_AT_ONCE).map(async (author) => {
        try {
          return await lookUpAuthor(author, watches.get(authorWatchKeyOf(author)), now)
        } catch (error) {
          failed += 1
          if (isSpendCapReached(error)) refusal = error
          else
            logger.warn('author release lookup failed', { error, author: authorWatchKeyOf(author) })
          return undefined
        }
      }),
    )
    for (const watch of found) {
      if (!watch) continue
      watched += 1
      watches.set(watch.key, watch)
    }
  }
  if (refusal) logger.warn('release watch stopped, AI credit spent', { error: refusal })
  return { watched, failed, deferred: 0 }
}

/** An author's recording as Audible sells it: under the ASIN the web named,
 *  else found by its title, which the web names far more often. */
const recordingOnAudible = async (
  work: FoundWork,
  known: FoundWork | undefined,
  { name, language }: Pick<WatchedAuthor, 'name' | 'language'>,
): Promise<FoundWork> => {
  const confirmed = await confirmedOnAudible(work, known, language)
  return confirmed.asin ? confirmed : confirmedByTitle(confirmed, name, language)
}

/** A recording with the ASIN, day and cover Audible sells it under, found by
 *  its title and author; as the web named it when Audible sells none or could
 *  not be asked. Only a reading out around the day announced is the one: an
 *  older one of the same book would take its place, and its day with it, so a
 *  recording announced without a day is left as named. Free. */
export const confirmedByTitle = async (
  work: FoundWork,
  author: string,
  language: BookLanguage,
): Promise<FoundWork> => {
  if (!work.date) return work
  const product = await audibleProductTitled(work.title, author, language, {
    announcedFor: work.date,
  })
  if (typeof product === 'string') return work
  return {
    ...work,
    asin: product.asin,
    date: product.releaseDate ?? work.date,
    coverUrl: product.coverUrl ?? work.coverUrl,
    publisher: product.publisher ?? work.publisher,
    narrators: product.narrators ?? [],
  }
}

/** Look one author up in one language and format and keep what was found:
 *  a recording kept only once Audible confirms it, a printed book dated as
 *  Amazon dates it and given its cover — as a saga's volumes are. */
const lookUpAuthor = async (
  author: WatchedAuthor,
  previous: AuthorWatch | undefined,
  now: Date,
): Promise<AuthorWatch> => {
  const today = todayOf(now)
  const since = new Date(now.getTime() - AUTHOR_RECENT_DAYS * 86_400_000).toISOString().slice(0, 10)
  const { value } = await generate<AuthorReleasesOutput>({
    step: 'discovery-author-releases',
    parts: [{ text: authorReleasesPrompt(author, today, since) }],
    responseSchema: AUTHOR_RELEASES_SCHEMA,
    grounded: true,
  })
  const known = new Map((previous?.works ?? []).map((work) => [slugify(work.title), work]))
  const works = worksFrom(value.works ?? [])
  const found: FoundWork[] = []
  // One after the other, as a saga's volumes: Amazon sees a reader browsing.
  for (const work of works) {
    const before = known.get(slugify(work.title))
    found.push(
      author.format === 'audiobook'
        ? await recordingOnAudible(work, before, author)
        : await withCover(await confirmedOnAmazon(withoutAsin(work), author.language), before),
    )
  }
  const watch: AuthorWatch = {
    key: authorWatchKeyOf(author),
    authorKey: author.authorKey,
    name: author.name,
    format: author.format,
    language: author.language,
    checkedAt: now,
    works: await withSellers(
      mergedWorks(previous?.works ?? [], found, today),
      (work) => known.get(slugify(work.title)),
      { author: author.name, format: author.format, language: author.language, today },
    ),
  }
  await DiscoveryCommand.saveAuthorWatch(watch)
  return watch
}

// MARK: - The narrators

/** Look these narrators up on Audible, a few side by side, until the budget
 *  is spent, keeping each watch in `watches`. A lookup that fails leaves its
 *  narrator as they were, for the next pass. */
export const lookUpAllNarrators = async (
  narrators: readonly WatchedNarrator[],
  watches: Map<string, NarratorWatch>,
  now: Date,
  overBudget: () => boolean,
): Promise<{ watched: number; failed: number; deferred: number }> => {
  let watched = 0
  let failed = 0
  for (let start = 0; start < narrators.length; start += CALLS_AT_ONCE) {
    if (overBudget()) return { watched, failed, deferred: narrators.length - start }
    const found = await Promise.all(
      narrators.slice(start, start + CALLS_AT_ONCE).map(async (narrator) => {
        try {
          return await lookUpNarrator(narrator, watches.get(narratorWatchKeyOf(narrator)), now)
        } catch (error) {
          failed += 1
          logger.warn('narrator release lookup failed', {
            error,
            narrator: narratorWatchKeyOf(narrator),
          })
          return undefined
        }
      }),
    )
    for (const watch of found) {
      if (!watch) continue
      watched += 1
      watches.set(watch.key, watch)
    }
  }
  return { watched, failed, deferred: 0 }
}

/** Look one narrator up in one language and keep what was found: the
 *  recordings Audible's own catalogue lists in their voice, out since a year
 *  and at least their latest few, dated and with the ASIN Audible sells them
 *  under. No model is called: the search by narrator is free and exact.
 *  Shared by every reader who follows them. */
const lookUpNarrator = async (
  narrator: WatchedNarrator,
  previous: NarratorWatch | undefined,
  now: Date,
): Promise<NarratorWatch> => {
  const today = todayOf(now)
  const found = await audibleNarratedBy(
    narrator.name,
    narrator.language,
    dayMinus(today, NARRATED_SINCE_DAYS),
  )
  if (found === 'unreachable') throw new Error('Audible catalogue unreachable')
  const watch: NarratorWatch = {
    key: narratorWatchKeyOf(narrator),
    narratorKey: narrator.narratorKey,
    name: narrator.name,
    language: narrator.language,
    checkedAt: now,
    works: mergedWorks(previous?.works ?? [], found, today),
  }
  await DiscoveryCommand.saveNarratorWatch(watch)
  return watch
}
