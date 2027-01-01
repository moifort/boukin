import { AcclaimedQuery } from '~/domain/acclaimed/query'
import {
  awaitableFormatsOf,
  editionWatchKeyOf,
  recordingToWishFor,
  stateOf,
  watchSummaryOnAudible,
  wishableFormatsOfBook,
} from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import type { AwaitedEditionId } from '~/domain/awaited-edition/types'
import { AwardQuery } from '~/domain/award/query'
import { shelfKeyOf } from '~/domain/book/copies'
import { BookQuery } from '~/domain/book/query'
import type { Book, ShelfBook } from '~/domain/book/types'
import { todayOf } from '~/domain/discovery/business-rules'
import { RELEASE_FORMATS, type ReleaseFormat } from '~/domain/discovery/types'
import { EntitlementQuery } from '~/domain/entitlement/query'
import { standInsOf } from '~/domain/known-story/business-rules'
import { KnownStoryQuery } from '~/domain/known-story/query'
import type { KnownStory } from '~/domain/known-story/types'
import { NotificationUseCase } from '~/domain/notification/use-case'
import { ReleaseQuery } from '~/domain/release/query'
import type { ReleaseIdentity, ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import { SeriesOpinionQuery } from '~/domain/series-opinion/query'
import type { SeriesOpinion } from '~/domain/series-opinion/types'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import {
  ASKED_COUNT,
  bookFormatOf,
  booksNeededOf,
  discoveriesAlertOf,
  isHourToTell,
  monthOf,
  readerProfileOf,
  referencesOf,
  releaseIdentityOf,
  releaseShownOf,
  shouldGenerate,
  shownOf,
  statusOf,
  tasteDigestOf,
} from '~/domain/suggestion/business-rules'
import { SuggestionCommand } from '~/domain/suggestion/command'
import { coverOf } from '~/domain/suggestion/infrastructure/catalogue'
import { ask, isConfigured } from '~/domain/suggestion/infrastructure/claude'
import { suggestionsOf } from '~/domain/suggestion/parsing'
import { suggestionsPrompt } from '~/domain/suggestion/prompts'
import { SuggestionQuery } from '~/domain/suggestion/query'
import type {
  Dismissal,
  DismissalReason,
  MonthlyDiscoveries,
  Suggestion,
  SuggestionQueue,
  SuggestionView,
} from '~/domain/suggestion/types'
import { UserQuery } from '~/domain/user/query'
import { WishQuery } from '~/domain/wish/query'
import type { Wish } from '~/domain/wish/types'
import { createLogger } from '~/system/logger'
import { withRequestCacheScope } from '~/system/request-cache'
import { mapWithAtMostInFlight } from '~/utils/concurrency'

const logger = createLogger('suggestion')

/** How many cover lookups run at once: twenty suggestions, without hammering
 *  Open Library. */
const LOOKUPS_AT_ONCE = 5

export namespace SuggestionUseCase {
  /** The month's discoveries: every suggestion of the month's selection the
   *  reader neither holds, wished for, dismissed nor awaits, in one format and the app's
   *  language, and where the selection stands. Only Découvrir asks for a
   *  selection to be made — `lookUp` — when the reader has none for this
   *  month, or one in another language, never twice a day: that takes about a
   *  minute. A look while another is making it answers `searching`, for the
   *  app to ask again; a failure answers `none` and is tried the next day. The
   *  home page only reads what there is. A selection that ran out is `ready`
   *  and empty until next month. `none`, and nothing asked, without an
   *  Anthropic key. `needsRatings` when the library gives the model nothing to
   *  go on: no selection is made until the reader rates a book. Never for an
   *  empty library, which has nothing to rate: its home greets it instead.
   *  `booksNeeded` counts the books missing for one to be made. A look at a
   *  library not ready for either reason does not spend the day's try: the
   *  tenth book, or the first rating, is answered the day it comes.
   *
   *  A test reader's look never asks the model: the nightly end-to-end runs
   *  sign a new reader up every night against production, and each first look
   *  cost a Sonnet call (≈ $0.11). It reads what the monthly pass made for it,
   *  if anything. */
  export const monthly = async (
    userId: UserId,
    format: ReleaseFormat,
    appLanguage: Language,
    lookUp: boolean,
    now = new Date(),
    { testReader = false, asFound = false }: { testReader?: boolean; asFound?: boolean } = {},
  ): Promise<MonthlyDiscoveries> => {
    const month = monthOf(now)
    if (!isConfigured())
      return { month, status: 'none', suggestions: [], needsRatings: false, booksNeeded: 0 }
    const queue = await SuggestionQuery.queue(userId)
    const mayGenerate = (current: typeof queue) => shouldGenerate(current, now, appLanguage)
    const isDue = lookUp && !testReader && mayGenerate(queue)
    const status = statusOf(queue, now, appLanguage)
    if (queue?.month !== month) {
      const shelf = await BookQuery.shelf(userId)
      const booksNeeded = booksNeededOf(shelf)
      const needsRatings = shelf.length > 0 && !(await hasTasteDigest(userId, shelf))
      if (!isDue || booksNeeded > 0 || needsRatings)
        return { month, status, suggestions: [], needsRatings, booksNeeded }
    }
    const library = await libraryOf(userId)
    const { books, opinions, dismissals, awaited, known } = library
    const booksNeeded = booksNeededOf(books)
    const needsRatings = books.length > 0 && !tasteDigestOf(books, opinions, dismissals, known)
    let suggestions =
      queue?.month === month ? await keptOf(queue.suggestions, library, appLanguage) : []
    let nextStatus = status
    const mayCall = isDue && booksNeeded === 0 && !needsRatings
    if (
      mayCall &&
      (await SuggestionCommand.claimGeneration(userId, mayGenerate, now, appLanguage))
    ) {
      const selection = await newSelection(userId, library, appLanguage, now)
      if (selection) {
        suggestions = selection
        nextStatus = 'ready'
      } else {
        nextStatus = queue?.month === month ? 'ready' : 'none'
      }
    } else if (mayCall && queue?.month !== month) {
      // Another look took the day's try since this one read the queue: the
      // selection is on its way, and the app asks again.
      nextStatus = 'searching'
    }
    return {
      month,
      status: nextStatus,
      suggestions: await viewsOf(suggestions, {
        userId,
        format,
        appLanguage,
        now,
        books,
        opinions,
        awaited,
        asFound,
      }),
      needsRatings,
      booksNeeded,
    }
  }

  /** Describe one of the month's discoveries for its page, as its release, in
   *  one format and the app's language: `not-found` for one the reader is not
   *  shown this month. */
  export const describe = async (
    userId: UserId,
    key: string,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    // Described as it was found: its day says whether a description still serves.
    const { suggestions } = await monthly(userId, format, appLanguage, false, now, {
      asFound: true,
    })
    const view = suggestions.find((candidate) => candidate.suggestion.key === key)
    if (!view) return 'not-found'
    return ReleaseUseCase.describeShown(
      userId,
      releaseIdentityOf(view),
      releaseShownOf(view),
      appLanguage,
      now,
    )
  }

  export const dismiss = (userId: UserId, key: string, reason: DismissalReason, now = new Date()) =>
    SuggestionCommand.dismiss(userId, key, reason, now)

  export const reconsider = (userId: UserId, key: string) =>
    SuggestionCommand.reconsider(userId, key)

  /** The first of the month's pass, called by Cloud Scheduler from the night
   *  on. Every subscriber who had a selection before and has none for this
   *  month is given it, in the language of their account, alert on or not: a
   *  reader who opens the app in the morning finds their books there rather
   *  than waiting a minute for them. Then, from ten in the morning — see
   *  `isHourToTell` — every reader who left the alert on with a device to hear
   *  it is told the month's discoveries are made, once, whoever asked for them.
   *  A reader who never had a selection is given theirs when they open the
   *  home, as before.
   *
   *  A generation takes a minute or two, so a run makes a few at once and
   *  leaves the rest to the next run; a reader whose generation failed is
   *  given theirs the day after. Answers the counts: the selections missing as
   *  the run began, those it made, and the readers it told. */
  export const generateForEveryReader = async (
    now = new Date(),
  ): Promise<{ due: number; made: number; told: number }> => {
    if (!isConfigured()) return { due: 0, made: 0, told: 0 }
    const month = monthOf(now)
    const mayGenerate = (queue: SuggestionQueue | undefined, language: Language) =>
      queue !== undefined && queue.month !== month && shouldGenerate(queue, now, language)
    const isToTell = (queue: SuggestionQueue) =>
      queue.month === month &&
      queue.toldMonth !== month &&
      queue.generatingSince === undefined &&
      queue.suggestions.length > 0
    // No device heard it: it stays due for the next run. Switched off, it is
    // settled, or the reader's settings would be read again at every run.
    const tell = async ({ userId, language }: SuggestionQueue) => {
      try {
        const delivery = await NotificationUseCase.notify(userId, {
          kind: 'discoveries',
          ...discoveriesAlertOf(language),
          link: 'shiori://discover',
        })
        if (delivery !== 'undelivered') await SuggestionCommand.markTold(userId, month)
        return delivery === 'delivered'
      } catch (error) {
        logger.warn('monthly discoveries alert failed', { error, userId })
        return false
      }
    }
    const tellEach = async (waiting: readonly SuggestionQueue[]) =>
      isHourToTell(now)
        ? (await mapWithAtMostInFlight(waiting, READERS_TOLD_AT_ONCE, tell)).filter(Boolean).length
        : 0
    // Subscribers only: there is no free plan, and each selection is a paid Claude call.
    const subscribers = await EntitlementQuery.subscribers(now)
    const stored = (await SuggestionQuery.all()).filter((queue) => subscribers.has(queue.userId))
    // Chosen and told in the language the reader's account holds today, one
    // getAll for the pass: the one their last selection was made in stands in
    // for an account that holds none yet.
    const languages = await UserQuery.languagesOf(stored.map((queue) => queue.userId))
    const queues = stored.map((queue) => ({
      ...queue,
      language: languages.get(queue.userId) ?? queue.language,
    }))
    // Told before any selection is made: the night's readers never wait on the
    // model, and a run cut short by a slow one has recorded whom it told.
    const toldFirst = await tellEach(queues.filter(isToTell))
    const due = queues.filter((queue) => mayGenerate(queue, queue.language))
    // A library not ready keeps its day's try for the reader's next look, and
    // takes no place in the run: the readers behind it would never be served.
    const served: typeof due = []
    for (const queue of due) {
      if (served.length === READERS_PER_PASS) break
      if (await withRequestCacheScope(() => isReadyForSelection(queue.userId))) served.push(queue)
    }
    const made = (
      await Promise.all(
        served.map(async (queue) => {
          const { userId, language } = queue
          try {
            const claimed = await SuggestionCommand.claimGeneration(
              userId,
              (current) => mayGenerate(current, language),
              now,
              language,
            )
            if (!claimed) return undefined
            // Read in a scope of its own: the library is not kept until the pass ends.
            const library = await withRequestCacheScope(() => libraryOf(userId))
            const selection = await newSelection(userId, library, language, now)
            return selection && selection.length > 0 ? queue : undefined
          } catch (error) {
            logger.warn('monthly discoveries pass failed', { error, userId })
            return undefined
          }
        }),
      )
    ).filter((queue) => queue !== undefined)
    const told = toldFirst + (await tellEach(made))
    const counts = { due: due.length, made: made.length, told }
    // A library not ready stays due for two days: alone, it is not worth a line a run.
    if (served.length > 0 || told > 0) logger.info('monthly discoveries pass', counts)
    return counts
  }
}

/** How many readers one run of the monthly pass makes a selection for, at
 *  once: each is a minute or two of the model, inside the function's three. */
const READERS_PER_PASS = 5

/** How many readers are told side by side: at ten, everyone served in the
 *  night is told in the same run. */
const READERS_TOLD_AT_ONCE = 10

type Library = {
  books: ShelfBook[]
  opinions: SeriesOpinion[]
  dismissals: Dismissal[]
  awaited: Awaited<ReturnType<typeof AwaitedEditionQuery.byUser>>
  wishes: Wish[]
  /** The stories they read, heard or saw without keeping a book of them. */
  known: KnownStory[]
  /** The keys of the books turned down in « Populaires » and the prizes:
   *  `shelfKeyOf(title, author)`, the book in either of its titles. */
  turnedDownElsewhere: Set<string>
}

/** Whether the reader has enough ratings, hearts, drops or dismissals to
 *  build a taste digest. Checks the shelf alone first so a reader with any
 *  rated, hearted or dropped book skips reading opinions and dismissals when
 *  no monthly queue exists yet. */
const hasTasteDigest = async (userId: UserId, books: readonly ShelfBook[]): Promise<boolean> => {
  if (tasteDigestOf(books, [], [])) return true
  const [opinions, dismissals, known] = await Promise.all([
    SeriesOpinionQuery.all(userId),
    SuggestionQuery.dismissals(userId),
    KnownStoryQuery.byUser(userId),
  ])
  return Boolean(tasteDigestOf(books, opinions, dismissals, known))
}

/** Whether the library holds enough books, and says enough of the reader, for
 *  a selection to be made from it. */
const isReadyForSelection = async (userId: UserId): Promise<boolean> => {
  const books = await BookQuery.shelf(userId)
  return booksNeededOf(books) === 0 && (await hasTasteDigest(userId, books))
}

/** What the selection is made from and checked against. */
const libraryOf = async (userId: UserId): Promise<Library> => {
  const [books, opinions, dismissals, awaited, wishes, known, popularDismissed, prizesDismissed] =
    await Promise.all([
      BookQuery.shelf(userId),
      SeriesOpinionQuery.all(userId),
      SuggestionQuery.dismissals(userId),
      AwaitedEditionQuery.byUser(userId),
      WishQuery.byUser(userId),
      KnownStoryQuery.byUser(userId),
      AcclaimedQuery.dismissedKeys(userId),
      AwardQuery.dismissedKeys(userId),
    ])
  const turnedDownElsewhere = new Set<string>([...popularDismissed, ...prizesDismissed])
  return { books, opinions, dismissals, awaited, wishes, known, turnedDownElsewhere }
}

/** The suggestions the reader neither holds, knows, dismissed here or elsewhere in
 *  Découvrir nor awaits in any format, under either of their titles. */
const keptOf = async (
  candidates: readonly Suggestion[],
  { books, dismissals, awaited, wishes, known, turnedDownElsewhere }: Library,
  language: Language,
): Promise<Suggestion[]> => {
  const dismissed = new Set(dismissals.map((dismissal) => dismissal.key))
  // A book on the wishlist or known already has had its answer, as one on the shelf has.
  const shown = shownOf(candidates, [...books, ...wishes, ...standInsOf(known)], dismissed)
  const titledOf = ({ title, originalTitle, authors }: Suggestion) => [
    { title: originalTitle, authors },
    { title, authors },
  ]
  const awaitedByKey = await AwaitedEditionQuery.byWatchKey(awaited, shown.flatMap(titledOf))
  return shown.filter(
    (suggestion) =>
      !titledOf(suggestion).some((book) =>
        RELEASE_FORMATS.some((candidate) =>
          awaitedByKey.has(editionWatchKeyOf(book, candidate, language)),
        ),
      ) &&
      ![suggestion.title, suggestion.originalTitle].some((title) =>
        turnedDownElsewhere.has(shelfKeyOf(title, suggestion.authors[0])),
      ),
  )
}

/** The model asked for the month's selection, once the generation is
 *  claimed: saved as the reader's queue, or the claim let go when the model
 *  failed, and undefined. */
const newSelection = async (
  userId: UserId,
  library: Library,
  language: Language,
  now: Date,
): Promise<Suggestion[] | undefined> => {
  const answered = await generated(library, language)
  if (!answered) {
    await SuggestionCommand.endGeneration(userId)
    return undefined
  }
  const suggestions = await keptOf(answered, library, language)
  await SuggestionCommand.saveQueue({
    userId,
    month: monthOf(now),
    language,
    generatedAt: now,
    suggestions,
  })
  // Each drawn by its title and cover in the reader's language: the model's
  // title is a guess, a free catalogue knows the one it was published under.
  await ReleaseUseCase.translate(translationIdentitiesOf(suggestions, language), now)
  return suggestions
}

/** The releases a selection is drawn from, in every format it may be awaited
 *  in, whose translation is looked up together. */
export const translationIdentitiesOf = (
  suggestions: readonly Suggestion[],
  language: Language,
): ReleaseIdentity[] =>
  suggestions.flatMap((suggestion) =>
    RELEASE_FORMATS.map((format) => ({
      key: watchKeyOf(suggestion, format, language),
      title: suggestion.originalTitle,
      ...(suggestion.authors[0] ? { author: suggestion.authors[0] } : {}),
      originalLanguage: suggestion.language,
      format,
      language,
    })),
  )

/** The model's suggestions for this library, each given the cover Open
 *  Library has. None is left out for a catalogue not knowing it: the 2026-10-12
 *  test found no invented book, and Open Library misses real ones. Undefined
 *  when the model failed, or was not asked: a library too small, or with
 *  nothing ranked, dropped or dismissed, gives it nothing to go on, and it answers
 *  asking for the list instead of suggesting. */
const generated = async (
  { books, opinions, dismissals, known }: Library,
  appLanguage: Language,
): Promise<Suggestion[] | undefined> => {
  const digest = tasteDigestOf(books, opinions, dismissals, known)
  if (!digest || booksNeededOf(books) > 0) return undefined
  try {
    const prompt = suggestionsPrompt(digest, readerProfileOf(books), appLanguage)
    const answered = suggestionsOf(await ask(prompt))
    // What the paid call gave, beside the tokens it is logged with.
    logger.info('discoveries read', { asked: ASKED_COUNT, obtained: answered.length })
    const covered: Suggestion[] = []
    for (let start = 0; start < answered.length; start += LOOKUPS_AT_ONCE) {
      covered.push(
        ...(await Promise.all(
          answered.slice(start, start + LOOKUPS_AT_ONCE).map(async (suggestion) => {
            const coverUrl = await coverOf(suggestion.originalTitle, suggestion.authors[0] ?? '')
            return coverUrl ? { ...suggestion, coverUrl } : suggestion
          }),
        )),
      )
    }
    return covered
  } catch (error) {
    logger.error('discoveries not generated', { error })
    return undefined
  }
}

/** The shared watch a suggestion's edition in one format and language is kept
 *  under: the one an edition awaited from its page uses. */
const watchKeyOf = (suggestion: Suggestion, format: ReleaseFormat, language: Language) =>
  editionWatchKeyOf(
    { title: suggestion.originalTitle, authors: suggestion.authors },
    format,
    language,
  )

type Context = {
  userId: UserId
  format: ReleaseFormat
  appLanguage: Language
  now: Date
  books: readonly Book[]
  opinions: readonly SeriesOpinion[]
  awaited: readonly { watchKey: string; id: AwaitedEditionId }[]
  /** Whether the editions are given as found, whatever stores the reader chose. */
  asFound: boolean
}

/** The rows as the reader sees them: where each edition stands, the formats
 *  it may still be awaited in, the cover its page found, its references. */
const viewsOf = async (
  suggestions: readonly Suggestion[],
  context: Context,
): Promise<SuggestionView[]> => {
  if (suggestions.length === 0) return []
  const { format, appLanguage, now } = context
  const keys = suggestions.flatMap((suggestion) =>
    RELEASE_FORMATS.map((candidate) => watchKeyOf(suggestion, candidate, appLanguage)),
  )
  const [watches, audibleOnly] = await Promise.all([
    ReleaseQuery.watchSummaries(keys),
    !context.asFound && UserQuery.isAudibleOnly(context.userId),
  ])
  const today = todayOf(now)
  const watchAt = (key: string, candidate: ReleaseFormat) => {
    const watch = watches.get(key)
    return watch && audibleOnly ? watchSummaryOnAudible(watch, candidate, today) : watch
  }
  const awaitedByKey = new Map(context.awaited.map((edition) => [edition.watchKey, edition.id]))
  // The covers of the books cited, signed once for every row: a photo's URL
  // is signed per request.
  const referencesBySuggestion = new Map(
    suggestions.map((suggestion) => [
      suggestion.key,
      referencesOf(suggestion, [...context.books], context.opinions),
    ]),
  )
  const cited = new Set(
    [...referencesBySuggestion.values()].flat().map((reference) => reference.bookId),
  )
  const covers = new Map(
    (await BookQuery.withSignedCovers(context.books.filter((book) => cited.has(book.id)))).flatMap(
      (book) => (book.coverUrl ? [[book.id, book.coverUrl as string] as const] : []),
    ),
  )
  return suggestions.map((suggestion) => {
    const watchKey = watchKeyOf(suggestion, format, appLanguage)
    const watch = watchAt(watchKey, format)
    const awaitedId = awaitedByKey.get(watchKey)
    const book = { language: suggestion.language, format: bookFormatOf(suggestion) }
    const audioWatch = watches.get(watchKeyOf(suggestion, 'audiobook', appLanguage))
    const wishableFormats = wishableFormatsOfBook(
      book,
      appLanguage,
      recordingToWishFor(
        audioWatch ? { found: audioWatch.found, format: 'audiobook' } : undefined,
        audibleOnly,
        today,
      ),
    )
    return {
      suggestion,
      format,
      language: appLanguage,
      watchKey,
      ...(watch ? { watch } : {}),
      state: stateOf(watch?.found, format, today),
      // An edition out is wished for; one that may not be is awaited all the same.
      awaitableFormats: awaitableFormatsOf(book, appLanguage).filter((candidate) => {
        const key = watchKeyOf(suggestion, candidate, appLanguage)
        if (awaitedByKey.has(key)) return false
        const isOut = stateOf(watchAt(key, candidate)?.found, candidate, today) === 'available'
        return !isOut || !wishableFormats.includes(candidate)
      }),
      wishableFormats,
      ...(awaitedId ? { awaitedId } : {}),
      references: (referencesBySuggestion.get(suggestion.key) ?? []).map((reference) => {
        const coverUrl = covers.get(reference.bookId)
        return coverUrl ? { ...reference, coverUrl } : reference
      }),
    }
  })
}
