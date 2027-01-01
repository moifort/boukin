import type { AudibleAsin } from '~/domain/audible/types'
import { bibliographyIn } from '~/domain/author/business-rules'
import { AuthorQuery } from '~/domain/author/query'
import type { AuthorKey } from '~/domain/author/types'
import { releaseOnAudible } from '~/domain/awaited-edition/business-rules'
import {
  isbnCoversOf,
  isImageAt,
  otherEditionCoversOf,
  publishedCoverOf,
} from '~/domain/book/infrastructure/published-cover'
import type { BookLanguage, CoverChoice, CoverUrl } from '~/domain/book/types'
import { CatalogueCorrectionCommand } from '~/domain/catalogue-correction/command'
import {
  authorWatchKeyOf,
  narratorWatchKeyOf,
  releaseDescriptionOf,
  releaseEditionOf,
} from '~/domain/discovery/business-rules'
import { DiscoveryCommand } from '~/domain/discovery/command'
import { DiscoveryQuery } from '~/domain/discovery/query'
import { RELEASE_FORMATS, type ReleaseFormat, type ReleaseSeed } from '~/domain/discovery/types'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import { NarratorCommand } from '~/domain/narrator/command'
import { NarratorQuery } from '~/domain/narrator/query'
import type { Narrator, NarratorKey, NarratorRecording } from '~/domain/narrator/types'
import { PublicRatingQuery } from '~/domain/public-rating/query'
import {
  authorWorkReleaseOf,
  coverIsbnOf,
  describedFromOf,
  editionIdentityOf,
  type EditionOfBook,
  isDescriptionFresh,
  keptDescriptionOf,
  knownCoversOf,
  releaseCoverChoicesOf,
  releaseViewOf,
  translationWorkOf,
  wantsTranslation,
  watchedWorkOf,
  watchedWorkReleaseOf,
} from '~/domain/release/business-rules'
import { ReleaseCommand } from '~/domain/release/command'
import { ReleaseQuery } from '~/domain/release/query'
import type {
  Release,
  ReleaseIdentity,
  ReleaseShown,
  ReleaseView,
  TranslatedEdition,
} from '~/domain/release/types'
import { bnfTranslationsOf, type CataloguedTranslation } from '~/domain/scan/infrastructure/bnf'
import type { ScanResult } from '~/domain/scan/types'
import { type ScanOutcome, ScanUseCase } from '~/domain/scan/use-case'
import { seriesIdOf, seriesKeyOf, SeriesName, VolumeNumber } from '~/domain/series/primitives'
import { type Language, SUPPORTED_LANGUAGES } from '~/domain/shared/language'
import { BookTitle } from '~/domain/shared/primitives'
import { todayOf } from '~/domain/shared/release-date'
import type { BookTitle as BookTitleValue, UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { createLogger } from '~/system/logger'
import { optionally } from '~/utils/input'
import { slugify } from '~/utils/slug'

const logger = createLogger('release')

/** Why a release could not be described: the reader's allowance, the model. */
export type DescribeRefusal = Exclude<ScanOutcome, ScanResult>

export namespace ReleaseUseCase {
  /** Describe a release for its page, as a scan describes a book: the
   *  grounded model fills in its summary, genre, pages and publisher, and
   *  Audible its narrators and running time for a recording. Kept in the
   *  release, for every reader and every list that shows it, so the call is
   *  paid once and spends nobody's scan; a reader whose allowance is used up
   *  is refused one nobody described yet. `describe` is how the model is asked:
   *  a caller that meters the call hands the lookup that does. */
  export const describeTelling = async (
    userId: UserId,
    identity: ReleaseIdentity,
    seed: ReleaseSeed,
    appLanguage: Language,
    now = new Date(),
    describe = ScanUseCase.describeShown,
  ): Promise<{ release: Release } | DescribeRefusal> => {
    const release = (await ReleaseQuery.byKeys([identity.key])).get(identity.key)
    const kept = keptDescriptionOf(release, seed, appLanguage)
    if (release && kept && isDescriptionFresh(kept, now, seed.releasedOn)) return { release }
    // An edition once found names no language of its own: the one it was sought in.
    const edition = seed.language ?? identity.language
    const [described, heard, coverServed, keptRating] = await Promise.all([
      describe(userId, releaseEditionOf(seed), appLanguage, {
        watchedIsbn13: seed.isbn13,
        releasedOn: seed.releasedOn,
        siblings: [],
      }),
      seed.format === 'audiobook' && edition
        ? DiscoveryUseCase.audioEditionOf(seed.title, seed.authors[0], edition)
        : undefined,
      // `describeRelease` takes the cover as its caller sends it, and what is
      // kept here is drawn for every reader: only an image is.
      seed.coverUrl ? isImageAt(seed.coverUrl) : false,
      release?.publicRating
        ? undefined
        : PublicRatingQuery.kept({
            title: seed.title,
            author: seed.authors[0],
            language: edition ?? identity.language,
            audio: seed.format === 'audiobook',
          }),
    ])
    if (typeof described === 'string' || 'failed' in described) return described
    const description = releaseDescriptionOf(
      { ...seed, coverUrl: coverServed ? seed.coverUrl : undefined },
      described,
      typeof heard === 'object' ? heard : undefined,
      kept?.description.book,
    )
    return {
      release: await ReleaseCommand.keepDescription(
        identity,
        appLanguage,
        {
          description,
          describedAt: now,
          describedFrom: describedFromOf(seed),
        },
        keptRating,
      ),
    }
  }

  /** Describe a book an author's page offers to discover, named by its
   *  author and its title in the bibliography of the reader's language: the
   *  shared release of its edition, paid once for every reader. Not found for
   *  a title that bibliography does not list. */
  export const describeAuthorWork = async (
    userId: UserId,
    authorKey: AuthorKey,
    title: BookTitleValue,
    appLanguage: Language,
    now = new Date(),
    format?: ReleaseFormat,
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    // A bibliography lists books: a recording is only ever a watch's.
    if (format === 'audiobook')
      return describeWatchedWork(userId, authorKey, title, appLanguage, now, ['audiobook'])
    const author = await AuthorQuery.byKey(authorKey)
    const bibliography = author ? bibliographyIn(author, appLanguage) : undefined
    const work = bibliography?.books.find((listed) => listed.title === title)
    if (author && work) {
      const { identity, shown } = authorWorkReleaseOf(author.name, work, appLanguage)
      return withListsRedrawn(
        userId,
        await describeShown(userId, identity, shown, appLanguage, now),
      )
    }
    // A saga is offered by its first volume, whose page shows the saga.
    const saga = bibliography?.series.find(
      (listed) => (listed.firstVolumeTitle ?? listed.name) === title,
    )
    if (!author || !saga) return describeWatchedWork(userId, authorKey, title, appLanguage, now)
    const { identity, shown } = authorWorkReleaseOf(
      author.name,
      { title, language: appLanguage, coverUrl: saga.coverUrl },
      appLanguage,
      {
        seriesId: seriesIdOf(seriesKeyOf(saga.name, author.name, 'book'), appLanguage),
        name: saga.name,
        volume: VolumeNumber(1),
      },
    )
    return withListsRedrawn(userId, await describeShown(userId, identity, shown, appLanguage, now))
  }

  /** The author's work just described, the reader's Découvrir and home marked
   *  stale when its cover is one only its description knows, or when Audible
   *  was just found to sell it: their kept rows would draw the stand-in until
   *  the next day. One write; one that fails leaves the page as it was
   *  answered. */
  const withListsRedrawn = async (
    userId: UserId,
    answer: ReleaseView | DescribeRefusal,
    confirmed = false,
  ): Promise<ReleaseView | DescribeRefusal> => {
    if (typeof answer === 'string' || 'failed' in answer) return answer
    const onlyDescribed =
      !answer.chosenCoverUrl && !answer.coverUrl && answer.describedCoverUrl !== undefined
    if (!confirmed && !onlyDescribed) return answer
    try {
      await DiscoveryCommand.recordLibraryChange([userId])
    } catch (error) {
      logger.warn('author work not redrawn', { error, release: answer.key })
    }
    return answer
  }

  /** A work an author's watch announced, which their bibliography may not
   *  list yet: the release Home and Actualités put forward for a hearted
   *  author, opened on its own page. The watches of the formats asked, in
   *  every language the app speaks and the ones the reader holds the author
   *  in, are read at once: five reads for most readers, and only when the
   *  bibliography had nothing of the title. The books' come
   *  before the recordings', whatever their language: a title both list is the
   *  book. */
  const describeWatchedWork = async (
    userId: UserId,
    authorKey: AuthorKey,
    title: BookTitleValue,
    appLanguage: Language,
    now: Date,
    formats: readonly ReleaseFormat[] = RELEASE_FORMATS,
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    const followed = (await DiscoveryQuery.reader(userId))?.authors ?? []
    const languages = languagesWatched(
      appLanguage,
      followed.filter((author) => author.authorKey === authorKey),
    )
    const keys = formats.flatMap((format) =>
      languages.map((language) => authorWatchKeyOf({ authorKey, format, language })),
    )
    const watches = await DiscoveryQuery.authorWatches(keys)
    const ordered = keys.flatMap((key) => watches.get(key) ?? [])
    const found = watchedWorkOf(ordered, title)
    if (!found) return 'not-found'
    // A recording's store page is reached by its ASIN, which the web seldom names.
    const work =
      found.format === 'audiobook'
        ? await DiscoveryUseCase.authorRecordingOnAudible(found.work, {
            authorKey,
            name: found.author,
            language: found.language,
          })
        : found.work
    const { identity, shown } = watchedWorkReleaseOf({ ...found, work }, todayOf(now))
    const answer = await describeShown(userId, identity, shown, appLanguage, now)
    return withListsRedrawn(userId, answer, work !== found.work)
  }

  /** The languages an announcement may have been looked up in: those the
   *  reader holds the person in, whose watches are the ones Home and Actualités
   *  tell, the app's first among them; then the app's and the others it speaks,
   *  another reader's watch of the same title being only a stand-in. */
  const languagesWatched = (
    appLanguage: Language,
    followed: readonly { language: BookLanguage }[],
  ): BookLanguage[] => {
    const held = followed.map(({ language }) => language)
    return [
      ...new Set<BookLanguage>([
        ...held.filter((language) => language === appLanguage),
        ...held,
        appLanguage,
        ...SUPPORTED_LANGUAGES,
      ]),
    ]
  }

  /** Describe a recording a narrator's page offers to discover — as
   *  `NarratorPage.recordingsNotHeld` lists it — or one their release watch
   *  found, as Home and Actualités tell it, as any release is. */
  export const describeNarratorWork = async (
    userId: UserId,
    narratorKey: NarratorKey,
    title: BookTitleValue,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    // Their watch first: Audible gave it the day, the store page and the cover a
    // catalogue made by title alone may lack, and says what is still to come.
    const watched = await describeWatchedRecording(userId, narratorKey, title, appLanguage, now)
    if (watched !== 'not-found') return watched
    const narrator = await NarratorQuery.byKey(narratorKey)
    const recording = narrator?.recordings?.find((listed) => listed.title === title)
    if (!narrator || !recording) return 'not-found'
    const language = recording.language ?? appLanguage
    const saga = recording.series
      ? {
          seriesId: seriesIdOf(
            seriesKeyOf(recording.series.name, recording.author, 'audiobook'),
            language,
          ),
          name: recording.series.name,
          volume: recording.series.volume ?? VolumeNumber(1),
        }
      : undefined
    const { identity, shown } = authorWorkReleaseOf(
      recording.author,
      recording,
      appLanguage,
      saga,
      'audiobook',
    )
    const asin = recording.asin ?? (await soldByAudible(narrator, recording, language))
    const found = shown.found && {
      ...shown.found,
      ...(asin ? { asin } : {}),
      narrators: [narrator.name],
    }
    return describeShown(userId, identity, { ...shown, found }, appLanguage, now)
  }

  /** A recording a narrator's watch found, which their catalogue may not list,
   *  or which nobody asked for yet: the release Home and Actualités put forward
   *  for a hearted narrator. The watches of every language the app speaks and
   *  the ones the reader hears them in are read at once: three reads for most
   *  readers. Audible named the recording, so its
   *  store page, day and cover are already known. */
  const describeWatchedRecording = async (
    userId: UserId,
    narratorKey: NarratorKey,
    title: BookTitleValue,
    appLanguage: Language,
    now: Date,
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    const followed = (await DiscoveryQuery.reader(userId))?.narrators ?? []
    const keys = languagesWatched(
      appLanguage,
      followed.filter((narrator) => narrator.narratorKey === narratorKey),
    ).map((language) => narratorWatchKeyOf({ narratorKey, language }))
    const watches = await DiscoveryQuery.narratorWatches(keys)
    for (const key of keys) {
      const watch = watches.get(key)
      const work = watch?.works.find((listed) => listed.title === title)
      if (!watch || !work) continue
      const { identity, shown } = watchedWorkReleaseOf(
        {
          // A watch checked before narrators were kept names its own at least.
          work: { ...work, narrators: work.narrators ?? [watch.name] },
          author: work.authors[0],
          authors: work.authors,
          format: 'audiobook',
          language: watch.language,
        },
        todayOf(now),
      )
      return describeShown(userId, identity, shown, appLanguage, now)
    }
    return 'not-found'
  }

  /** Where Audible sells this narrator's reading of a recording their catalogue
   *  names by title alone, kept on it. Free. */
  const soldByAudible = async (
    narrator: Pick<Narrator, 'key' | 'name'>,
    { title, author }: NarratorRecording,
    language: BookLanguage,
  ): Promise<AudibleAsin | undefined> => {
    const sold = await DiscoveryUseCase.recordingTitled(title, author, language, narrator.name)
    if (typeof sold === 'string') return undefined
    try {
      await NarratorCommand.keepStoreOf(narrator.key, title, sold.asin)
    } catch (error) {
      logger.warn('recording store not kept', { error, asin: sold.asin })
    }
    return sold.asin
  }

  /** Describe what a list shows — an awaited edition, a winner, a discovery,
   *  a saga's volume — and answer it as the list and its page now draw it. */
  export const describeShown = async (
    userId: UserId,
    identity: ReleaseIdentity,
    shown: ReleaseShown,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal> => {
    const told = await describeTelling(userId, identity, shown.seed, appLanguage, now)
    if (typeof told === 'string' || 'failed' in told) return told
    // Described as it was found, for every reader, then shown as this one wants it.
    const audibleOnly = await UserQuery.isAudibleOnly(userId)
    const view = releaseViewOf(shown, told.release, appLanguage, now)
    return audibleOnly ? releaseOnAudible(view, todayOf(now)) : view
  }

  /** The covers a reader may pick for a release, the one drawn now first:
   *  what the release knows, and what Amazon and Open Library have for its
   *  ISBN and for its other editions in its language. Free — no model call,
   *  no scan spent — and a source that fails is a cover not offered.
   *  `not-found` when nothing is kept under the key yet. */
  export const coverChoices = async (
    key: string,
    drawn: CoverUrl | undefined,
  ): Promise<CoverChoice[] | 'not-found'> => {
    const release = (await ReleaseQuery.byKeys([key])).get(key)
    if (!release) return 'not-found'
    const isbn13 = coverIsbnOf(release)
    const [byIsbn, otherEditions] = await Promise.all([
      isbn13 ? isbnCoversOf(isbn13) : {},
      // Without an author a title alone is too loose a search to trust a cover from.
      release.author
        ? otherEditionCoversOf({
            title: release.title,
            author: release.author,
            volume: release.series?.volume,
            language: release.language,
            isbn13,
          })
        : [],
    ])
    return releaseCoverChoicesOf(drawn, knownCoversOf(release), { ...byIsbn, otherEditions })
  }

  /** The shared record of the edition a page draws, kept bare when nobody
   *  kept it yet, so its cover can be picked for every reader: a book of the
   *  library, a friend's, a recording, a saga's annex volume. Answers its
   *  key. One read and at most one write; free. */
  export const editionOf = async (edition: EditionOfBook): Promise<string> => {
    const identity = editionIdentityOf(edition)
    await ReleaseCommand.keep(identity)
    return identity.key
  }

  /** Draw a release with the cover a reader picked, for every reader: a
   *  shared correction, logged with who made it. An address must serve an
   *  image: a pasted link to a shop's page would leave every reader a broken
   *  cover. */
  export const chooseCover = async (
    userId: UserId,
    key: string,
    url: CoverUrl,
    now = new Date(),
  ): Promise<'chosen' | 'not-found' | 'not-an-image'> => {
    if (!(await isImageAt(url))) return 'not-an-image'
    const chosen = await ReleaseCommand.chooseCover(key, url, now)
    if (chosen === 'not-found') return 'not-found'
    await CatalogueCorrectionCommand.record(
      userId,
      'release',
      key,
      [{ field: 'cover', before: chosen.before ?? null, after: url }],
      now,
    )
    return 'chosen'
  }

  /** Look up, in a free catalogue, the book of each release in its edition's
   *  language — its translation's title, cover and saga — for those never
   *  looked up yet, and keep it on the release for every reader. One lookup
   *  per book, whatever the formats asked. Only French is looked up, in the
   *  BnF: the legal deposit lists every book printed in France. Never throws:
   *  a catalogue out of reach leaves the release as it was, to be asked again
   *  next time. Free: no model, no search billed. */
  export const translate = async (
    identities: readonly ReleaseIdentity[],
    now: Date = new Date(),
    fallbackTitles?: ReadonlyMap<string, string>,
  ): Promise<void> => {
    const wanted = identities.filter(wantsTranslation)
    if (wanted.length === 0) return
    const kept = await ReleaseQuery.byKeys(wanted.map((identity) => identity.key))
    const works = new Map<string, ReleaseIdentity[]>()
    for (const identity of wanted) {
      if (kept.get(identity.key)?.translation) continue
      const work = translationWorkOf(identity)
      works.set(work, [...(works.get(work) ?? []), identity])
    }
    const pending = [...works.values()]
    for (let start = 0; start < pending.length; start += LOOKUPS_AT_ONCE)
      await Promise.all(
        pending.slice(start, start + LOOKUPS_AT_ONCE).map(async (sameWork) => {
          const [first] = sameWork
          if (!first?.author) return
          try {
            const found = await bnfTranslationsOf({ title: first.title, author: first.author })
            // A catalogue out of reach says nothing: the book is asked again next time.
            if (found === 'unreachable') return
            const bnfEdition = await translatedEditionOf(found)
            const fallbackTitle = sameWork
              .map((identity) => fallbackTitles?.get(identity.key))
              .find((title): title is string => Boolean(title))
            const fallbackBookTitle = optionally(fallbackTitle, BookTitle)
            const edition =
              bnfEdition ?? (fallbackBookTitle ? { title: fallbackBookTitle } : undefined)
            // A translation published under the original's own title ("Spin",
            // "Indian Creek") leaves the label unsure: the book the reader
            // holds may be that very translation, rightly labelled French.
            const underItsOwnTitle = found.some(
              (record) => slugify(record.title) === slugify(first.title),
            )
            const originalLanguage = underItsOwnTitle
              ? undefined
              : found.find((record) => record.translatedFrom)?.translatedFrom
            await Promise.all(
              sameWork.map((identity) =>
                ReleaseCommand.keepTranslation(identity, {
                  lookedUpAt: now,
                  ...(edition ? { edition } : {}),
                  ...(originalLanguage ? { originalLanguage } : {}),
                }),
              ),
            )
          } catch (error) {
            logger.warn('translation not kept', { error, key: first.key })
          }
        }),
      )
  }
}

/** How many books are looked up in the catalogue at once. */
const LOOKUPS_AT_ONCE = 4

/** How many of a translation's printings are tried for a cover. */
const PRINTINGS_TRIED = 3

/** The translation as kept: the surest record's title and saga, and the cover
 *  of the latest printing a cover is found for. */
const translatedEditionOf = async (
  found: readonly CataloguedTranslation[],
): Promise<TranslatedEdition | undefined> => {
  const [first] = found
  const title = optionally(first?.title, BookTitle)
  if (!first || !title) return undefined
  let covered: { isbn13: NonNullable<typeof first.isbn13>; coverUrl: CoverUrl } | undefined
  // The latest printings first: an old ISBN-10 may now lead a store to
  // another book's cover ("Au guet !" of 1998 to "La saison de la Couleuvre").
  const latest = found
    .filter((candidate) => candidate.isbn13)
    .toSorted((a, b) => (b.year ?? 0) - (a.year ?? 0))
  for (const printing of latest.slice(0, PRINTINGS_TRIED)) {
    const isbn13 = printing.isbn13
    if (!isbn13) continue
    const coverUrl = await publishedCoverOf(isbn13)
    if (coverUrl) {
      covered = { isbn13, coverUrl }
      break
    }
  }
  const seriesName = optionally(first.series?.name, SeriesName)
  const volume = optionally(first.series?.volume, VolumeNumber)
  return {
    title,
    ...(covered ?? (first.isbn13 ? { isbn13: first.isbn13 } : {})),
    ...(seriesName ? { series: { name: seriesName, ...(volume ? { volume } : {}) } } : {}),
  }
}
