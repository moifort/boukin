import {
  awaitableFormatsOf,
  recordingToWishFor,
  stateOf,
  watchSummaryOnAudible,
  wishableFormatsOfBook,
} from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import type { AwaitedEdition } from '~/domain/awaited-edition/types'
import {
  AWARDS_BY_GENRE,
  genresOf,
  isHeld,
  isInLibrary,
  latestWinnersOf,
  latestYearsOf,
  MAX_AWARD_SECTIONS,
  readersChoiceFor,
  readersChoiceWorksOf,
  RECENT_COUNT,
  releaseIdentityOf,
  releaseShownOf,
  sectionGenreOf,
  watchKeyOf,
  winnerStateOf,
  worksOf,
} from '~/domain/award/business-rules'
import { AwardCommand } from '~/domain/award/command'
import {
  allWinnersAfter,
  type WikidataWinner,
  winnersAfter,
} from '~/domain/award/infrastructure/wikidata'
import { AwardQuery } from '~/domain/award/query'
import {
  type Award,
  type AwardedWork,
  type AwardedWorkView,
  AWARDS,
  type AwardSection,
  type AwardWorkKey,
} from '~/domain/award/types'
import { BookQuery } from '~/domain/book/query'
import type { Book, Genre } from '~/domain/book/types'
import { todayOf } from '~/domain/discovery/business-rules'
import { RELEASE_FORMATS, type ReleaseFormat } from '~/domain/discovery/types'
import type { StandIn } from '~/domain/known-story/business-rules'
import { KnownStoryQuery } from '~/domain/known-story/query'
import { ReleaseQuery } from '~/domain/release/query'
import type { ReleaseIdentity, ReleaseView, WatchSummary } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import type { Language } from '~/domain/shared/language'
import { AuthorName, BookTitle } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { createLogger } from '~/system/logger'

const logger = createLogger('award')

export namespace AwardUseCase {
  /** One section per genre the reader reads most, three at most, the most
   *  read first: the winners of its awards' latest ceremony they do not hold,
   *  in one format and the app's language. A work two genres' awards crowned is
   *  drawn in one section only — see `sectionGenreOf`. Where an edition stands
   *  is read off the shared watches, never looked up here: a winner is looked
   *  up once a reader awaits it, by the awaited editions' own pass. */
  export const sections = async (
    userId: UserId,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AwardSection[]> =>
    sectionsOf(
      userId,
      (books) => genresOf(books).slice(0, MAX_AWARD_SECTIONS),
      format,
      appLanguage,
      now,
    )

  /** One genre's section, whether or not the reader reads it: none for a genre
   *  without awards, without a read, or whose latest winners they all hold. */
  export const sectionOf = async (
    userId: UserId,
    genre: Genre,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AwardSection[]> =>
    AWARDS_BY_GENRE[genre] ? sectionsOf(userId, () => [genre], format, appLanguage, now) : []

  /** The books Goodreads' readers voted for at the latest Choice Awards that
   *  the reader neither holds in that format nor turned down, the genres they
   *  read most first: Découvrir's rail of that name. Nothing is looked up. */
  export const readersChoice = async (
    userId: UserId,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AwardedWorkView[]> => {
    const [books, dismissed, known] = await Promise.all([
      BookQuery.shelf(userId),
      AwardQuery.dismissedKeys(userId),
      KnownStoryQuery.standIns(userId),
    ])
    return offeredOf(
      readersChoiceFor(readersChoiceWorksOf(), books),
      userId,
      books,
      known,
      dismissed,
      format,
      appLanguage,
      now,
    )
  }

  /** Describe one winner's edition for its page, as its release, in one
   *  format and the app's language: `not-found` for a novel no ceremony
   *  crowned lately. */
  export const describe = async (
    userId: UserId,
    key: string,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    const ofKey = (candidate: AwardedWork) => candidate.key === key
    // The readers' vote first: it is in the code, and carries its covers.
    const work = readersChoiceWorksOf().find(ofKey) ?? (await latestWorksOf(AWARDS)).find(ofKey)
    if (!work) return 'not-found'
    const editions = await editionsOf([work], userId, appLanguage)
    // Described as it was found: its day says whether a description still serves.
    const asFound = { ...editions, audibleOnly: false }
    const view = viewOf(work, format, appLanguage, asFound, todayOf(now))
    return ReleaseUseCase.describeShown(
      userId,
      releaseIdentityOf(view),
      releaseShownOf(view),
      appLanguage,
      now,
    )
  }

  /** "Pas intéressé" on a winner: gone from the lists, in every format. */
  export const dismiss = (userId: UserId, key: AwardWorkKey) => AwardCommand.dismiss(userId, key)

  /** The red thumb pressed again: the winner is listed again. */
  export const reconsider = (userId: UserId, key: AwardWorkKey) =>
    AwardCommand.reconsider(userId, key)

  /** The daily pass: asks Wikidata for every award's winners after the latest
   *  year known in one batched Q-id query, falling back to per-award queries
   *  only if the batch fails, and keeps each new year. No model call. An award
   *  Wikidata fails on is logged and asked again the next day. */
  export const watchWinners = async (
    now = new Date(),
  ): Promise<{ found: number; failed: number }> => {
    const latest = latestYearsOf(await AwardQuery.foundWinners())
    let found = 0
    let failed = 0
    const wikidataFrenchTitles = new Map<string, string>()

    const saveAwardWinners = async (award: Award, winners: readonly WikidataWinner[]) => {
      const eligible = winners.filter(({ year }) => year <= now.getUTCFullYear())
      for (const winner of eligible) {
        if (!winner.titleFr) continue
        for (const format of RELEASE_FORMATS) {
          wikidataFrenchTitles.set(
            watchKeyOf(
              { title: BookTitle(winner.title), authors: winner.authors.map(AuthorName) },
              format,
              'fr',
            ),
            winner.titleFr,
          )
        }
      }
      const byYear = Map.groupBy(eligible, ({ year }) => year)
      for (const [year, crowned] of byYear) {
        await AwardCommand.saveWinners({
          key: `${award}~${year}`,
          award,
          year,
          winners: crowned.map(({ title, authors }) => ({ title, authors })),
          foundAt: now,
        })
        found += 1
        logger.info('award winners found', { award, year, count: crowned.length })
      }
    }

    try {
      const batched = await allWinnersAfter(latest)
      for (const award of AWARDS) {
        const winners = batched.get(award)
        if (winners && winners.length > 0) await saveAwardWinners(award, winners)
      }
    } catch (batchError) {
      logger.warn('batched award winners query failed, retrying per award', { error: batchError })
      for (const award of AWARDS) {
        try {
          await saveAwardWinners(award, await winnersAfter(award, latest[award]))
        } catch (error) {
          failed += 1
          logger.warn('award winners not read', { error, award })
        }
      }
    }
    // The latest winners are named in the language they won in: each is looked
    // up once in French, free, so a French reader reads it by its French title.
    try {
      await ReleaseUseCase.translate(
        translationIdentitiesOf([
          // A novel a jury crowned too is looked up once.
          ...new Map(
            [...(await latestWorksOf(AWARDS)), ...readersChoiceWorksOf()].map((work) => [
              work.key,
              work,
            ]),
          ).values(),
        ]),
        now,
        wikidataFrenchTitles,
      )
    } catch (error) {
      logger.warn('award translations not looked up', { error })
    }
    return { found, failed }
  }
}

/** The sections of the genres picked from the library, in their order: the
 *  winners of their awards' latest ceremony the reader neither holds nor
 *  turned down. */
const sectionsOf = async (
  userId: UserId,
  genresIn: (books: readonly Book[]) => Genre[],
  format: ReleaseFormat,
  appLanguage: Language,
  now: Date,
): Promise<AwardSection[]> => {
  const [books, dismissed, known] = await Promise.all([
    BookQuery.shelf(userId),
    AwardQuery.dismissedKeys(userId),
    KnownStoryQuery.standIns(userId),
  ])
  const genres = genresIn(books)
  if (genres.length === 0) return []
  const works = await latestWorksOf([
    ...new Set(genres.flatMap((genre) => AWARDS_BY_GENRE[genre] ?? [])),
  ])
  const shown = await offeredOf(works, userId, books, known, dismissed, format, appLanguage, now)
  const picked = genres.map((genre) => ({
    genre,
    winners: shown
      .filter((view) => sectionGenreOf(view.work, genres) === genre)
      .slice(0, RECENT_COUNT),
  }))
  return picked.filter((section) => section.winners.length > 0)
}

/** These works as the reader is shown them, in their order, less the ones they
 *  hold in that format, know already or turned down. */
const offeredOf = async (
  works: readonly AwardedWork[],
  userId: UserId,
  books: readonly Book[],
  known: readonly StandIn[],
  dismissed: ReadonlySet<AwardWorkKey>,
  format: ReleaseFormat,
  appLanguage: Language,
  now: Date,
): Promise<AwardedWorkView[]> => {
  const editions = await editionsOf(works, userId, appLanguage)
  const today = todayOf(now)
  return works.flatMap((work) => {
    const base = viewOf(work, format, appLanguage, editions, today)
    const view = { ...base, inLibrary: isInLibrary(work, base.watch?.found, books) }
    const isAnswered =
      dismissed.has(work.key) ||
      isHeld(work, format, view.watch?.found, books) ||
      isInLibrary(work, view.watch?.found, known)
    return isAnswered ? [] : [view]
  })
}

/** The releases of these works in French, in every format, whose translation
 *  is looked up together. */
const translationIdentitiesOf = (works: readonly AwardedWork[]): ReleaseIdentity[] =>
  works.flatMap((work) =>
    RELEASE_FORMATS.map((format) => ({
      key: watchKeyOf(work, format, 'fr'),
      title: work.title,
      ...(work.authors[0] ? { author: work.authors[0] } : {}),
      originalLanguage: work.language,
      format,
      language: 'fr' as const,
    })),
  )

/** The works of these awards' latest ceremonies, the years found by the daily
 *  pass included. */
const latestWorksOf = async (awards: readonly Award[]): Promise<AwardedWork[]> => {
  const found = await AwardQuery.foundWinners()
  return worksOf(awards, (award) => latestWinnersOf(award, found))
}

/** The shared watches of these works in both formats, and the editions the
 *  reader awaits, by watch key, a work awaited under another title included: one
 *  getAll and one query, whatever the format shown, so a page offers to await the recording of a translation listed. */
const editionsOf = async (
  works: readonly AwardedWork[],
  userId: UserId,
  appLanguage: Language,
): Promise<Editions> => {
  const keys = works.flatMap((work) =>
    RELEASE_FORMATS.map((format) => watchKeyOf(work, format, appLanguage)),
  )
  const [watches, awaited, audibleOnly] = await Promise.all([
    ReleaseQuery.watchSummaries(keys),
    AwaitedEditionQuery.byUser(userId),
    UserQuery.isAudibleOnly(userId),
  ])
  return {
    watches,
    audibleOnly,
    awaitedByKey: await AwaitedEditionQuery.byWatchKey(awaited, works),
  }
}

type Editions = {
  watches: Map<string, WatchSummary>
  /** Whether the reader wants a recording said out only once Audible sells it. */
  audibleOnly: boolean
  awaitedByKey: Map<string, AwaitedEdition>
}

const viewOf = (
  work: AwardedWork,
  format: ReleaseFormat,
  language: Language,
  editions: Editions,
  today: string,
): AwardedWorkView => {
  const watchKey = watchKeyOf(work, format, language)
  const watchAt = (key: string, candidate: ReleaseFormat) => {
    const watch = editions.watches.get(key)
    return watch && editions.audibleOnly ? watchSummaryOnAudible(watch, candidate, today) : watch
  }
  const watch = watchAt(watchKey, format)
  const awaitedId = editions.awaitedByKey.get(watchKey)?.id
  const book = { language: work.language, format: 'book' } as const
  const audioWatch = editions.watches.get(watchKeyOf(work, 'audiobook', language))
  // A card shows the book as it won; wanting it is wanting it in the app's
  // language, so one crowned in another is awaited, printed as heard, and
  // never wished for.
  const wishableFormats =
    work.language !== language
      ? []
      : wishableFormatsOfBook(
          book,
          language,
          recordingToWishFor(
            audioWatch ? { found: audioWatch.found, format: 'audiobook' } : undefined,
            editions.audibleOnly,
            today,
          ),
        )
  // An edition out is wished for; one that may not be is awaited all the same.
  const awaitableFormats = awaitableFormatsOf(book, language).filter((candidate) => {
    const key = watchKeyOf(work, candidate, language)
    if (editions.awaitedByKey.has(key)) return false
    const isOut = stateOf(watchAt(key, candidate)?.found, candidate, today) === 'available'
    return !isOut || !wishableFormats.includes(candidate)
  })
  return {
    work,
    format,
    language,
    watchKey,
    ...(watch ? { watch } : {}),
    state: winnerStateOf(work, format, language, watch?.found, today),
    awaitableFormats,
    wishableFormats,
    ...(awaitedId ? { awaitedId } : {}),
  }
}
