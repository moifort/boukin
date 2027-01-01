import {
  accountBehind,
  alertIsDue,
  alertMayStillBeDue,
  alertOf,
  alertSinceOf,
  audibleTitlesOf,
  awaitableFormatsOf,
  awaitedFrom,
  awaitedIdOf,
  type AwaitOrigin,
  dueWatchesOf,
  editionWatchKeyOf,
  foundAtOf,
  inShelfOrder,
  isAwaitedAs,
  isNoLongerAwaited,
  isOneAwaited,
  isOutUnconfirmed,
  lookupDeferredUntilOf,
  MAX_SEARCHED,
  mayTell,
  PASS_CLOCK_MARGIN_MS,
  PASS_REBUILT_EVERY_MS,
  passCandidatesOf,
  passEntryOf,
  passStateUnchanged,
  reawaitedOf,
  recordingToWishFor,
  releaseIdentityOf,
  releaseShownOf,
  repeatedOf,
  viewOf,
  waitingForRoomOf,
  wantedFormatsOf,
  wishableFormatsOfBook,
} from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionCommand } from '~/domain/awaited-edition/command'
import { editionFrom } from '~/domain/awaited-edition/parsing'
import { editionPrompt } from '~/domain/awaited-edition/prompts'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import { EDITION_SCHEMA, type EditionOutput } from '~/domain/awaited-edition/schemas'
import type {
  AwaitedEdition,
  AwaitedEditionId,
  AwaitedEditionView,
  AwaitedSource,
  EditionOffer,
  EditionPassState,
  EditionWatch,
  FoundEdition,
  ScannedBook,
} from '~/domain/awaited-edition/types'
import {
  completedRecommendation,
  coverSourcesOf,
  drawnFormatOf,
} from '~/domain/book/business-rules'
import { recommenderKeyOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type {
  BookFormat,
  BookId,
  BookView,
  Recommendation,
  RecommenderKey,
} from '~/domain/book/types'
import { todayOf } from '~/domain/discovery/business-rules'
import type { ReleaseFormat, WithNamedSeller } from '~/domain/discovery/types'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import { EntitlementQuery } from '~/domain/entitlement/query'
import { toldKnownSince } from '~/domain/known-story/business-rules'
import { KnownStoryCommand } from '~/domain/known-story/command'
import { KnownStoryQuery } from '~/domain/known-story/query'
import type { KnownStory } from '~/domain/known-story/types'
import { NotificationUseCase } from '~/domain/notification/use-case'
import { QuotaCommand } from '~/domain/quota/command'
import { correctedOriginalLanguage } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import type {
  Release,
  ReleaseIdentity,
  ReleaseView,
  TranslatedEdition,
  WatchSummary,
} from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import { ScanUseCase } from '~/domain/scan/use-case'
import type { Language } from '~/domain/shared/language'
import { PersonName } from '~/domain/shared/primitives'
import type { PersonName as PersonNameType, UserId } from '~/domain/shared/types'
import { SuggestionQuery } from '~/domain/suggestion/query'
import { UserQuery } from '~/domain/user/query'
import {
  recommendationLeftBy as recommendationLeftByWish,
  wishIdOf,
} from '~/domain/wish/business-rules'
import { WishQuery } from '~/domain/wish/query'
import type { Wish } from '~/domain/wish/types'
import { generate } from '~/system/gemini'
import { isSpendCapReached } from '~/system/gemini/spend-cap'
import { createLogger } from '~/system/logger'
import { isSubscriptionRequired } from '~/system/subscriber-gate'
import { slugify } from '~/utils/slug'

const logger = createLogger('awaited-edition')

/** How many grounded calls run side by side, as the release watches run theirs. */
const CALLS_AT_ONCE = 5

/** What the hourly pass may spend on the awaited editions before the sagas
 *  have their turn: the two share one function run. */
const SCHEDULED_BUDGET_MS = 40_000

export type AwaitOutcome = AwaitedEditionView | 'not-found' | 'not-awaitable'

export namespace AwaitedEditionUseCase {
  /** What the page of one of the reader's own books offers. Null for a book
   *  that is not theirs. */
  export const offerForBook = async (
    userId: UserId,
    bookId: BookId,
    appLanguage: Language,
    now = new Date(),
  ): Promise<EditionOffer | undefined> => {
    const book = await BookQuery.byId(userId, bookId)
    return book ? offerFor(userId, book, book.userId, appLanguage, now) : undefined
  }

  /** The formats a book not added yet — the one a scan proposes — may be
   *  awaited in once added: what its page will offer, so the review can offer
   *  it before the book is saved. */
  export const formatsForDraft = (
    draft: Pick<BookView, 'language' | 'format'>,
    appLanguage: Language,
  ): ReleaseFormat[] => awaitableFormatsOf(draft, appLanguage)

  /** The formats a book not added yet — the one a scan proposes — may be
   *  wished for in: see `wishableFormatsForBooks`. */
  export const wishableFormatsForDraft = async (
    userId: UserId,
    draft: Pick<ScannedBook, 'title' | 'authors' | 'language' | 'format'>,
    appLanguage: Language,
  ): Promise<ReleaseFormat[]> =>
    (await wishableFormatsForBooks(userId, [draft], appLanguage))[0] ?? ['book']

  /** The formats books the reader does not hold — a scan's, a friend's
   *  recommendations — may be wished for in, in order: the book, and its
   *  recording in the app's language once the release watch found it, or when
   *  the book is that recording. One read of what the watch stored for them
   *  all; never looks anything up. A recording out elsewhere than on Audible
   *  is no wish for a reader who wants Audible alone: it is awaited. */
  export const wishableFormatsForBooks = async (
    userId: UserId,
    books: Pick<ScannedBook, 'title' | 'authors' | 'language' | 'format'>[],
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseFormat[][]> => {
    const keys = books.map((book) => editionWatchKeyOf(book, 'audiobook', appLanguage))
    // A book in another language is never wished for heard: nothing to read.
    const read = keys.filter((_, index) => (books[index].language ?? appLanguage) === appLanguage)
    const [watches, audibleOnly] = read.length
      ? await Promise.all([
          ReleaseQuery.watchSummaries([...new Set(read)]),
          UserQuery.isAudibleOnly(userId),
        ])
      : [new Map<string, WatchSummary>(), false]
    return books.map((book, index) => {
      const summary = watches.get(keys[index])
      const recording = recordingToWishFor(
        summary ? { found: summary.found, format: 'audiobook' } : undefined,
        audibleOnly,
        todayOf(now),
      )
      return wishableFormatsOfBook(book, appLanguage, recording)
    })
  }

  /** The formats a book not added yet — the one a scan proposes — is wanted
   *  in already: wished for, or its edition in the app's language awaited.
   *  The review says so, and wishing for it again brings it to the top. Two
   *  queries, the reader's wishes and awaited editions, and the releases of
   *  the same author's; looks nothing up. */
  export const wantedFormatsForDraft = async (
    userId: UserId,
    draft: AwaitedBook,
    appLanguage: Language,
  ): Promise<ReleaseFormat[]> => {
    const [wishes, awaited, known] = await Promise.all([
      WishQuery.byUser(userId),
      awaitedAsBook(userId, draft, appLanguage),
      KnownStoryQuery.byUser(userId),
    ])
    const wishId = wishIdOf(userId, draft)
    const isWanted = (askedAt: Date) =>
      !toldKnownSince([draft.title], draft.authors[0], askedAt, known)
    return wantedFormatsOf(
      wishes.find((wish) => wish.id === wishId && isWanted(wish.wishedAt)),
      awaited.filter((edition) => isWanted(edition.awaitedAt)),
    )
  }

  /** The editions of a book not added yet — the one a scan proposes — the
   *  reader awaits already, as the wishlist draws them: the review opens their
   *  page. Reads the releases of those editions alone; looks nothing up. */
  export const awaitedOfDraft = async (
    userId: UserId,
    draft: AwaitedBook,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AwaitedEditionView[]> => {
    const mine = await awaitedAsBook(userId, draft, appLanguage)
    return inShelfOrder(await viewsFor(userId, mine, now), now)
  }

  /** What the page of a book nobody here holds offers — a volume a saga
   *  lacks, a wish —: the formats its edition in the app's language may be
   *  awaited in, and the ones the reader awaits already, known by the edition
   *  they watch as a scan's are. Reads the reader's awaited editions and their
   *  releases; never looks anything up. */
  export const offerForDraft = async (
    userId: UserId,
    draft: AwaitedBook & Pick<ScannedBook, 'language' | 'format'>,
    appLanguage: Language,
    now = new Date(),
  ): Promise<EditionOffer> => {
    const mine = await awaitedAsBook(userId, draft, appLanguage)
    const releases = mine.length
      ? await ReleaseQuery.byKeys(mine.map((awaited) => awaited.watchKey))
      : new Map()
    const today = todayOf(now)
    const audibleOnly = await UserQuery.isAudibleOnly(userId)
    return {
      formats: awaitableFormatsOf(draft, appLanguage),
      awaited: await AwaitedEditionQuery.named(
        userId,
        mine.map((awaited) => viewOf(awaited, releases.get(awaited.watchKey), today, audibleOnly)),
      ),
    }
  }

  /** What a book's page offers: the formats its edition in the app's language
   *  may be awaited in, and the ones the reader awaits already. Only the
   *  editions matching this book read their release and check the shelf. */
  export const offerFor = async (
    userId: UserId,
    book: BookView,
    ownerId: UserId,
    appLanguage: Language,
    now = new Date(),
  ): Promise<EditionOffer> => {
    // One awaited from the book's scan, before it was added, is this book's
    // too: it carries no record, so it is known by the edition it watches.
    const source = sourceOf(book, ownerId, userId, appLanguage)
    const unshelved = new Set(
      (['book', 'audiobook'] as const).map((format) =>
        editionWatchKeyOf(source, format, appLanguage),
      ),
    )
    const all = await AwaitedEditionQuery.byUser(userId)
    const own = all.filter((edition) =>
      edition.source.bookId
        ? edition.source.bookId === book.id && edition.source.ownerId === ownerId
        : unshelved.has(edition.watchKey),
    )
    const matching = [
      ...own,
      ...(await underAnotherTitle(all, source, appLanguage)).filter(
        (edition) => !own.some(({ format }) => format === edition.format),
      ),
    ]
    return {
      formats: awaitableFormatsOf(book, appLanguage),
      awaited: await viewsFor(userId, matching, now),
    }
  }

  /** Await one of the reader's own books in the app's language. */
  export const awaitOwnBook = async (
    userId: UserId,
    bookId: BookId,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AwaitOutcome> => {
    const book = await BookQuery.byId(userId, bookId)
    if (!book) return 'not-found'
    return awaitBook(userId, book, book.userId, format, appLanguage, now)
  }

  /** Await a book's edition in the app's language, in one format, and look it
   *  up on the web at once when nobody did — one grounded call — so its page
   *  says straight away whether it is announced or already out. Awaiting it
   *  twice keeps the one awaited edition, brought to the top of the wishlist
   *  and credited to where it came from the second time. An edition already
   *  out when it is awaited is never pushed: the reader sees it there and
   *  then. Who recommended the reader's own copy recommends its edition too; a
   *  friend's record says who advised the friend, and stays theirs. */
  export const awaitBook = async (
    userId: UserId,
    book: BookView,
    ownerId: UserId,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
  ): Promise<AwaitOutcome> => {
    if (!awaitableFormatsOf(book, appLanguage).includes(format)) return 'not-awaitable'
    return awaitSource(
      userId,
      sourceOf(book, ownerId, userId, appLanguage),
      format,
      appLanguage,
      now,
      { recommendation: ownerId === userId ? book.recommendation : undefined },
    )
  }

  /** Await a book a scan proposed, from its review, without adding it to the
   *  library: the reader saw it in a shop and wants to know when it comes out
   *  in their language. Answered as an edition awaited from a shelf is. */
  export const awaitScannedBook = async (
    userId: UserId,
    scanned: ScannedBook,
    format: ReleaseFormat,
    appLanguage: Language,
    now = new Date(),
    origin?: AwaitOrigin,
    recommendation?: Recommendation,
  ): Promise<AwaitOutcome> => {
    if (!awaitableFormatsOf(scanned, appLanguage).includes(format)) return 'not-awaitable'
    const source: AwaitedSource = {
      ownerId: userId,
      title: scanned.title,
      authors: scanned.authors,
      language: scanned.language ?? appLanguage,
      ...drawnSourceOf(scanned.format),
      ...(scanned.series ? { series: scanned.series } : {}),
      ...(scanned.coverUrl ? { coverUrl: scanned.coverUrl } : {}),
      ...(scanned.genre ? { genre: scanned.genre } : {}),
      ...(scanned.recommenderName ? { recommenderName: scanned.recommenderName } : {}),
    }
    return awaitSource(userId, source, format, appLanguage, now, { origin, recommendation })
  }

  const awaitSource = async (
    userId: UserId,
    source: AwaitedSource,
    format: ReleaseFormat,
    appLanguage: Language,
    now: Date,
    {
      origin,
      recommendation: given,
    }: { origin?: AwaitOrigin; recommendation?: Recommendation } = {},
  ): Promise<AwaitOutcome> => {
    const watchKey = editionWatchKeyOf(source, format, appLanguage)
    const id = awaitedIdOf(userId, watchKey)
    // Wanted after all, as a wish says it.
    await KnownStoryCommand.forgetStory(userId, source)
    const already = await AwaitedEditionQuery.byUser(userId)
    const today = todayOf(now)
    const [watches, audibleOnly] = await Promise.all([
      AwaitedEditionQuery.watches([watchKey]),
      UserQuery.isAudibleOnly(userId),
    ])
    // The same edition awaited under its original's title, or its translation's,
    // is the one awaited: nothing is searched for it a second time.
    const known =
      already.find((awaited) => awaited.id === id) ??
      (await underAnotherTitle(already, source, appLanguage)).find(
        (awaited) => awaited.format === format,
      )
    // A book wished for keeps who recommended it, even once the wish is dropped.
    const wished = await WishQuery.byId(userId, wishIdOf(userId, source))
    const recommendation = completedRecommendation(
      given,
      wished && leftByWish(wished, userId, source),
    )
    const awaitAgain = async (known: AwaitedEdition, watch: EditionWatch | undefined) => {
      const friendName = await friendBehind(known, source)
      const seen = known.id === id ? source : { ...source, ...storyOf(known.source) }
      const awaitedAgain = (edition: AwaitedEdition) =>
        reawaitedOf(edition, seen, now, origin, { recommendation, friendName })
      const again =
        (await AwaitedEditionCommand.revise(known, awaitedAgain)) ??
        (await AwaitedEditionCommand.save(awaitedAgain(known)))
      const [view] = await AwaitedEditionQuery.named(userId, [
        viewOf(again, watch, today, audibleOnly),
      ])
      return view
    }
    if (known) {
      const itsWatches =
        known.id === id ? watches : await AwaitedEditionQuery.watches([known.watchKey])
      return awaitAgain(known, itsWatches.get(known.watchKey))
    }
    // The first web search of an edition nobody looked up is the reader's to
    // pay once searches are paid, as a scan is: taken from their allowance, or,
    // with nothing left, put off to the month it renews. With no room among
    // the editions searched for, it is left to the hourly pass, and takes
    // nothing from the allowance; with none left, that pass waits for it too.
    const searched = watches.has(watchKey)
    const [lookup, waiting] = searched
      ? [undefined, false]
      : await Promise.all([
          ScanUseCase.webLookupOf(userId),
          waitingForRoom(userId, today, { id, watchKey, format, awaitedAt: now }).then((ids) =>
            ids.has(id),
          ),
        ])
    const saved = await AwaitedEditionCommand.save({
      id,
      userId,
      format,
      language: appLanguage,
      source: await withCatalogueCover(source),
      watchKey,
      ...(recommendation ? { recommendation } : {}),
      awaitedAt: now,
      ...awaitedFrom(origin),
      ...(lookup?.mode === 'catalogue-only'
        ? { lookupDeferredUntil: lookupDeferredUntilOf(now) }
        : {}),
    })
    // Its title and cover in the language awaited while nobody announced it:
    // a free catalogue lookup, kept for every reader of the same book. It
    // runs before the web is searched, whose prompt names the language the
    // book was written in, which the catalogue may correct.
    await ReleaseUseCase.translate([releaseIdentityOf(saved)], now)
    const releases = await ReleaseQuery.byKeys([watchKey])
    const [awaited = saved] = await correctedLanguages([saved], releases)
    let watch = watches.get(watchKey)
    if (!watch && !waiting && (lookup?.mode === 'free' || lookup?.mode === 'metered'))
      try {
        const translated = releases.get(watchKey)?.translation?.edition
        const search = () => lookUp(releaseIdentityOf(awaited), undefined, now, translated)
        const searched =
          lookup.mode === 'metered'
            ? await QuotaCommand.spending(userId, lookup.plan, search)
            : await search()
        if (searched !== 'nothing-left') watch = searched
      } catch (error) {
        // Refused by the gate, the edition stays awaited and nobody looked it up yet.
        if (!isSubscriptionRequired(error))
          logger.warn('edition lookup failed', { error, watchKey })
      }
    // Only the search could tell that it is one awaited already.
    const [repeated] =
      !searched && watch?.found
        ? (await underAnotherTitle(already, source, appLanguage, watch)).filter(
            (edition) => edition.format === format,
          )
        : []
    if (repeated) {
      await AwaitedEditionCommand.remove(userId, [id])
      const itsWatches = await AwaitedEditionQuery.watches([repeated.watchKey])
      return awaitAgain(repeated, itsWatches.get(repeated.watchKey))
    }
    const [view] = await AwaitedEditionQuery.named(userId, [
      viewOf(awaited, watch, today, audibleOnly),
    ])
    if (view.state !== 'available') return view
    return { ...view, ...(await AwaitedEditionCommand.markNotified(awaited, now)) }
  }

  /** These awaited editions, each with the language its book was written in
   *  as the catalogue of its translation corrects it — an English novel a
   *  draft sent without its language, taken to be in the language awaited —
   *  saved when corrected. Run once its release's translation was looked up. */
  export const inCatalogueLanguage = async (
    editions: readonly AwaitedEdition[],
  ): Promise<AwaitedEdition[]> =>
    correctedLanguages(
      editions,
      await ReleaseQuery.byKeys(editions.map((awaited) => awaited.watchKey)),
    )

  /** Record who recommended an edition awaited and what they said of it, or
   *  forget them, as on a book of the library. */
  export const recommend = async (
    userId: UserId,
    id: AwaitedEditionId,
    recommendation: Recommendation | undefined,
    now = new Date(),
  ): Promise<AwaitedEditionView | 'not-found'> => {
    const saved = await AwaitedEditionCommand.recommend(userId, id, recommendation)
    if (saved === 'not-found') return saved
    const [watches, audibleOnly] = await Promise.all([
      AwaitedEditionQuery.watches([saved.watchKey]),
      UserQuery.isAudibleOnly(userId),
    ])
    const [view] = await AwaitedEditionQuery.named(userId, [
      viewOf(saved, watches.get(saved.watchKey), todayOf(now), audibleOnly),
    ])
    return view
  }

  /** Stop awaiting an edition. False when the reader awaits nothing by that id. */
  export const stopAwaiting = async (userId: UserId, id: AwaitedEditionId): Promise<boolean> => {
    if (!(await AwaitedEditionQuery.byId(userId, id))) return false
    await AwaitedEditionCommand.remove(userId, [id])
    return true
  }

  /** Describe one of the reader's awaited editions for its page, as its
   *  release: `not-found` for an edition they do not await. */
  export const describe = async (
    userId: UserId,
    id: AwaitedEditionId,
    appLanguage: Language,
    now = new Date(),
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    const edition = await AwaitedEditionQuery.byId(userId, id)
    if (!edition) return 'not-found'
    // Described as it was found: its day says whether a description still serves.
    const [view] = await viewsFor(userId, [edition], now, false)
    if (!view) return 'not-found'
    return ReleaseUseCase.describeShown(
      userId,
      releaseIdentityOf(view),
      releaseShownOf(view),
      appLanguage,
      now,
    )
  }

  /** The editions the reader awaits in one format, in the shelf's order, the
   *  ones just awaited first. Reads only the releases of that format. */
  export const awaited = async (
    userId: UserId,
    format: ReleaseFormat,
    now = new Date(),
  ): Promise<AwaitedEditionView[]> => {
    const matching = (await AwaitedEditionQuery.byUser(userId)).filter(
      (edition) => edition.format === format,
    )
    return inShelfOrder(await viewsFor(userId, matching, now), now)
  }

  /** Every edition the reader awaits, in both formats, in the shelf's order:
   *  what the wishlist draws beside the wishes. */
  export const everyAwaited = async (
    userId: UserId,
    now = new Date(),
  ): Promise<AwaitedEditionView[]> =>
    inShelfOrder(await viewsFor(userId, await AwaitedEditionQuery.byUser(userId), now), now)

  /** The editions awaited from a scan whose review named a recommender — the
   *  account that posted the screenshot —, one account's alone when
   *  `recommender` names it. No release is read for a reader with none. */
  export const recommendedByAccounts = async (
    userId: UserId,
    recommender?: RecommenderKey,
    now = new Date(),
  ): Promise<AwaitedEditionView[]> => {
    const recommended = (await AwaitedEditionQuery.byUser(userId)).filter((edition) => {
      const name = accountBehind(edition)
      return !!name && (!recommender || recommenderKeyOf(name) === recommender)
    })
    return inShelfOrder(await viewsFor(userId, recommended, now), now)
  }

  /** The hourly pass's share: every edition anybody awaits whose watch was
   *  never looked up, then every one two weeks old, until the budget is spent;
   *  whatever is not reached goes first next hour. An edition past what one
   *  reader is searched for waits for room (`waitingForRoomOf`). A refusal for want of
   *  Gemini credit ends the pass the same way: every edition after it would be
   *  refused too, each its own Sentry event. */
  export const watchDue = async (
    now = new Date(),
    budgetMs = SCHEDULED_BUDGET_MS,
    startedAt = Date.now(),
  ): Promise<{
    watched: number
    failed: number
    deferred: number
    /** The readers awaiting an edition looked up: what they await changed. */
    changedReaders: UserId[]
  }> => {
    const overBudget = () => Date.now() - startedAt > budgetMs
    const [{ all, watches, stateBefore, stateAfter }, subscribers] = await Promise.all([
      editionsForThePass(now),
      EntitlementQuery.subscribers(now),
    ])
    const lookedUp = new Set<string>()
    // Looked up for subscribers only: there is no free plan.
    const today = todayOf(now)
    const served = all.filter((awaited) => subscribers.has(awaited.userId))
    const searchable = await withRoom(dueWatchesOf(served, watches, now, today), served, today)
    const due = dueWatchesOf(searchable, watches, now, today)
    let watched = 0
    let failed = 0
    let refusal: unknown
    const lookUpDue = async (): Promise<{ watched: number; failed: number; deferred: number }> => {
      for (let start = 0; start < due.length; start += CALLS_AT_ONCE) {
        if (refusal || overBudget()) {
          if (refusal) logger.warn('edition watch stopped, AI credit spent', { error: refusal })
          return { watched, failed, deferred: due.length - start }
        }
        await Promise.all(
          due.slice(start, start + CALLS_AT_ONCE).map(async (awaited) => {
            try {
              const watch = await lookUp(
                releaseIdentityOf(awaited),
                watches.get(awaited.watchKey),
                now,
              )
              watches.set(watch.key, watch)
              lookedUp.add(watch.key)
              watched += 1
            } catch (error) {
              failed += 1
              if (isSpendCapReached(error)) refusal = error
              else logger.warn('edition lookup failed', { error, watchKey: awaited.watchKey })
            }
          }),
        )
      }
      if (refusal) logger.warn('edition watch stopped, AI credit spent', { error: refusal })
      return { watched, failed, deferred: 0 }
    }
    const result = await lookUpDue()
    // Best effort: without it, the next pass reads every edition awaited.
    const next = stateAfter()
    if (!passStateUnchanged(stateBefore, next))
      await AwaitedEditionCommand.savePassState(next).catch((error) =>
        logger.warn('edition pass state not saved', { error }),
      )
    const changedReaders = [
      ...new Set(
        all.filter((awaited) => lookedUp.has(awaited.watchKey)).map((awaited) => awaited.userId),
      ),
    ]
    return { ...result, changedReaders }
  }

  /** The morning pass's share: every edition awaited that came out, pushed to
   *  its reader once. No model is called; the hourly pass knows the dates. An
   *  edition found out too long ago is passed over silently; a recording out
   *  that Audible has not confirmed yet is left unmarked while its grace lasts,
   *  so the look that confirms it still brings its alert. */
  export const sendAlerts = async (now = new Date()): Promise<{ readers: number }> => {
    const today = todayOf(now)
    // Only the releases out in the grace: no other edition's alert can be
    // due. One out earlier is left as it stands rather than marked, where the
    // pass once read every edition awaited every morning to mark it.
    const watches = await AwaitedEditionQuery.watchesOutBetween(alertSinceOf(today), today)
    if (watches.size === 0) return { readers: 0 }
    const subscribers = await EntitlementQuery.subscribers(now)
    // Told to subscribers only: there is no free plan.
    const all = (await AwaitedEditionQuery.byWatchKeys([...watches.keys()])).filter((awaited) =>
      subscribers.has(awaited.userId),
    )
    // The alert is written in the reader's language of today, not the one
    // the edition was awaited in: one getAll for the pass.
    const languages = await UserQuery.languagesOf(all.map((awaited) => awaited.userId))
    const reached = new Set<UserId>()
    const views = all.map((awaited) => ({
      awaited,
      view: viewOf(awaited, watches.get(awaited.watchKey), today),
    }))
    // Those told on an earlier morning count: a translation found later than
    // its original is still the edition the reader heard of.
    const told = views.flatMap(({ view }) => (view.notifiedAt ? [view] : []))
    for (const { awaited, view } of views) {
      if (view.notifiedAt || view.state !== 'available') continue
      try {
        // One edition awaited under two titles is told once.
        const isTold = told.some(
          (other) => other.userId === view.userId && isOneAwaited(other, view),
        )
        if (alertIsDue(view, today) && !isTold) {
          if (isToldKnown(view, await KnownStoryQuery.byUser(awaited.userId))) {
            await AwaitedEditionCommand.markNotified(awaited, now)
            continue
          }
          const delivery = await NotificationUseCase.notify(awaited.userId, {
            kind: 'translation',
            ...alertOf(
              view,
              languages.get(awaited.userId) ?? (awaited.language === 'fr' ? 'fr' : 'en'),
            ),
            // Tapped, it opens the home, whose hero leads with what came out.
            link: 'shiori://home',
          })
          // No device heard it: it stays due while its grace lasts.
          if (delivery === 'undelivered') continue
          told.push(view)
          if (delivery === 'delivered') reached.add(awaited.userId)
        } else if (!isTold && alertMayStillBeDue(view, today)) continue
        await AwaitedEditionCommand.markNotified(awaited, now)
      } catch (error) {
        logger.warn('edition alert failed', { error, userId: awaited.userId })
      }
    }
    return { readers: reached.size }
  }
}

/** The reader's editions that wait for room among the ones searched for,
 *  `joining` counted with them: see `waitingForRoomOf`. Their releases are
 *  read only for a reader who awaits enough for any to wait. */
const waitingForRoom = async (
  userId: UserId,
  today: string,
  joining?: Pick<AwaitedEdition, 'id' | 'watchKey' | 'format' | 'awaitedAt'>,
): Promise<Set<AwaitedEditionId>> => {
  const awaited = await AwaitedEditionQuery.byUser(userId)
  const editions = joining ? [...awaited, joining] : awaited
  if (editions.length <= MAX_SEARCHED) return new Set()
  const watches = await ReleaseQuery.watchSummaries(editions.map(({ watchKey }) => watchKey))
  return waitingForRoomOf(editions, watches, today)
}

/** The editions awaited under the keys due that have room among the ones their
 *  reader is searched for. An edition one reader has no room for is searched
 *  all the same for another who has. */
const withRoom = async (
  due: readonly AwaitedEdition[],
  awaited: readonly AwaitedEdition[],
  today: string,
): Promise<AwaitedEdition[]> => {
  const keys = new Set(due.map(({ watchKey }) => watchKey))
  const concerned = awaited.filter(({ watchKey }) => keys.has(watchKey))
  const readers = [...new Set(concerned.map(({ userId }) => userId))]
  const waiting = new Set(
    (await Promise.all(readers.map((userId) => waitingForRoom(userId, today)))).flatMap((ids) => [
      ...ids,
    ]),
  )
  return concerned.filter(({ id }) => !waiting.has(id))
}

/** The editions the hourly pass decides on, read by what can be due rather
 *  than whole. The state the last pass left says, for each key awaited, when
 *  its watch may be due again, or that its edition is out and confirmed; a
 *  watch is only ever written by that pass, and by an edition's first await
 *  when its key has none, so a key can only become due later than it says,
 *  never sooner. This pass reads the keys that may be due now and the ones
 *  awaited since the last pass, a range on `awaitedAt`, and every edition
 *  awaited under them: `dueWatchesOf` then decides exactly as it would over
 *  every edition, in the same order. Without a state, or once a day, every
 *  edition is read and the state rebuilt. */
const editionsForThePass = async (now: Date) => {
  const today = todayOf(now)
  const state = await AwaitedEditionQuery.passState()
  const entriesOf = (keys: Iterable<string>, watches: ReadonlyMap<string, EditionWatch>) =>
    [...new Set(keys)].map((key) => passEntryOf(key, watches.get(key), today))
  if (!state || now.getTime() - state.rebuiltAt.getTime() > PASS_REBUILT_EVERY_MS) {
    const all = await AwaitedEditionQuery.all()
    const watches = await AwaitedEditionQuery.watches(all.map((awaited) => awaited.watchKey))
    return {
      all,
      watches,
      stateBefore: state,
      stateAfter: (): EditionPassState => ({
        entries: entriesOf(
          all.map((awaited) => awaited.watchKey),
          watches,
        ),
        savedAt: now,
        rebuiltAt: now,
      }),
    }
  }
  const since = await AwaitedEditionQuery.awaitedSince(
    new Date(state.savedAt.getTime() - PASS_CLOCK_MARGIN_MS),
  )
  const candidates = passCandidatesOf(state.entries, since, now)
  const [all, watches] = await Promise.all([
    AwaitedEditionQuery.byWatchKeys(candidates),
    AwaitedEditionQuery.watches(candidates),
  ])
  const read = new Set(candidates)
  return {
    all,
    watches,
    stateBefore: state,
    // A key read and awaited by nobody now leaves the state; one not read
    // keeps what the last pass knew of it.
    stateAfter: (): EditionPassState => ({
      entries: [
        ...state.entries.filter((entry) => !read.has(entry.key)),
        ...entriesOf(
          all.map((awaited) => awaited.watchKey),
          watches,
        ),
      ],
      savedAt: now,
      rebuiltAt: state.rebuiltAt,
    }),
  }
}

/** The reader said since that they know the story: its edition is drawn and
 *  told no more, and is back once that is taken back. */
const isToldKnown = (
  view: Pick<AwaitedEditionView, 'source' | 'found' | 'awaitedAt'>,
  known: readonly KnownStory[],
): boolean =>
  toldKnownSince(
    [view.source.title, view.found?.title],
    view.source.authors[0],
    view.awaitedAt,
    known,
  )

/** The given awaited editions as they stand. The ones the library now holds —
 *  bought and brought in by the Audible sync, or added by hand — are no longer
 *  awaited, and go; so does one that repeats another of them, found since to be
 *  the same edition. Only these editions read their releases and check the shelf. */
const viewsFor = async (
  userId: UserId,
  editions: readonly AwaitedEdition[],
  now: Date,
  /** False for the editions as they were found, whatever the reader chose. */
  asChosen = true,
): Promise<AwaitedEditionView[]> => {
  if (editions.length === 0) return []
  const [releases, audibleOnly, known] = await Promise.all([
    ReleaseQuery.watchSummaries(editions.map((awaited) => awaited.watchKey)),
    asChosen && UserQuery.isAudibleOnly(userId),
    asChosen ? KnownStoryQuery.byUser(userId) : [],
  ])
  const today = todayOf(now)
  const views = await AwaitedEditionQuery.named(
    userId,
    editions
      .map((awaited) => viewOf(awaited, releases.get(awaited.watchKey), today, audibleOnly))
      .filter((view) => !isToldKnown(view, known)),
  )
  if (!views.some((view) => view.found)) return views
  const books = await BookQuery.shelf(userId)
  const held = views.filter((view) => isNoLongerAwaited(view, books, today))
  const awaited = views.filter((view) => !held.includes(view))
  const gone = [...held, ...repeatedOf(awaited)]
  if (gone.length === 0) return views
  await AwaitedEditionCommand.remove(
    userId,
    gone.map((view) => view.id),
  )
  return views.filter((view) => !gone.includes(view))
}

type AwaitedBook = Pick<ScannedBook, 'title' | 'authors' | 'series'>

/** The editions of a book not held the reader awaits in the app's language,
 *  under its own title, else under its original's or its translation's. */
const awaitedAsBook = async (
  userId: UserId,
  book: AwaitedBook,
  appLanguage: Language,
): Promise<AwaitedEdition[]> => {
  const ids = new Set(
    (['book', 'audiobook'] as const).map((format) =>
      awaitedIdOf(userId, editionWatchKeyOf(book, format, appLanguage)),
    ),
  )
  const all = await AwaitedEditionQuery.byUser(userId)
  const named = all.filter((awaited) => ids.has(awaited.id))
  const others = await underAnotherTitle(all, book, appLanguage)
  return [
    ...named,
    ...others.filter((awaited) => !named.some(({ format }) => format === awaited.format)),
  ]
}

/** Those of these editions that are a book's, awaited under another title than
 *  its own: see `isAwaitedAs`. Reads the releases of the same author's
 *  editions and the book's, in one getAll; nothing when the reader awaits no
 *  other of that author. `watch` is what a search just found of the book. */
const underAnotherTitle = async (
  editions: readonly AwaitedEdition[],
  book: AwaitedBook,
  appLanguage: Language,
  watch?: EditionWatch,
): Promise<AwaitedEdition[]> => {
  const keyIn = (format: ReleaseFormat) => editionWatchKeyOf(book, format, appLanguage)
  const others = editions.filter(
    (edition) =>
      edition.language === appLanguage &&
      edition.watchKey !== keyIn(edition.format) &&
      mayTell(edition, { authors: book.authors }),
  )
  if (others.length === 0) return []
  const releases = await ReleaseQuery.byKeys([
    ...new Set(others.flatMap(({ watchKey, format }) => [watchKey, keyIn(format)])),
  ])
  return others.filter((edition) =>
    isAwaitedAs(
      edition,
      releases.get(edition.watchKey),
      book,
      watch ?? releases.get(keyIn(edition.format)),
    ),
  )
}

/** The story an edition is awaited of, which its release is keyed on. */
const storyOf = ({ title, authors, language, series }: AwaitedSource) => ({
  title,
  authors,
  language,
  ...(series ? { series } : {}),
})

/** What a wish leaves to its book, now awaited. A friend's shelf names them by
 *  itself, known here by their id: a wish seen at that same friend's leaves
 *  the reader's word alone. */
const leftByWish = (wish: Wish, userId: UserId, source: AwaitedSource) =>
  wish.origin.friendId === source.ownerId
    ? wish.recommendation
    : recommendationLeftByWish(
        wish,
        source.ownerId === userId ? source.recommenderName : source.ownerId,
      )

/** The friend an edition was awaited at, when it is awaited again from
 *  elsewhere: their name is kept as who recommended it, or with the reader's
 *  words about them. */
const friendBehind = async (
  known: AwaitedEdition,
  source: AwaitedSource,
): Promise<PersonNameType | undefined> => {
  const friendId = known.source.ownerId
  if (
    known.recommendation?.recommenderName ||
    friendId === known.userId ||
    friendId === source.ownerId ||
    (source.ownerId !== known.userId && !known.recommendation)
  )
    return undefined
  const name = (await UserQuery.namesOf([friendId])).get(friendId)
  return name ? PersonName(name) : undefined
}

/** The book as the awaited edition remembers it. The reader's own photo is
 *  kept by its path, to be signed when drawn; a friend's never is. */
const drawnSourceOf = (format: BookFormat) => {
  const drawnFormat = drawnFormatOf(format)
  return drawnFormat ? { drawnFormat } : {}
}

const sourceOf = (
  book: BookView,
  ownerId: UserId,
  userId: UserId,
  appLanguage: Language,
): AwaitedSource => {
  const covers = coverSourcesOf(book)
  return {
    bookId: book.id,
    ownerId,
    title: book.title,
    authors: book.authors,
    language: book.language ?? appLanguage,
    ...drawnSourceOf(book.format),
    ...(book.series
      ? {
          series: {
            name: book.series.name,
            ...(book.series.volume !== undefined ? { volume: book.series.volume } : {}),
          },
        }
      : {}),
    ...(covers.publishedCoverUrl ? { coverUrl: covers.publishedCoverUrl } : {}),
    ...(covers.coverPath && ownerId === userId ? { coverPath: covers.coverPath } : {}),
    ...(book.genre ? { genre: book.genre } : {}),
  }
}

/** The source with the free catalogue's cover when it brings none of its
 *  own: a book awaited from Découvrir, an award or a scan whose page drew the
 *  catalogue's cover, which the app does not send back. Every screen that
 *  awaits a book is covered at once, installed builds included. */
const withCatalogueCover = async (source: AwaitedSource): Promise<AwaitedSource> => {
  if (source.coverUrl || source.coverPath || !source.authors[0]) return source
  const catalogueCoverUrl = await SuggestionQuery.catalogueCoverOf(source.title, source.authors[0])
  return catalogueCoverUrl ? { ...source, catalogueCoverUrl } : source
}

/** Look one edition up on the web and keep what was found, confirmed by the
 *  store that sells it. A week that finds nothing keeps what an earlier one
 *  found: the web forgets an announcement more often than it retracts one.
 *  A recording the web missed, or named without an ASIN Audible knows, is
 *  then sought in Audible's own catalogue by its title, for free. A recording
 *  already out that Audible never confirmed is sought there alone: a web
 *  search, paid, cannot bring what only Audible's catalogue holds. */
const lookUp = async (
  seed: ReleaseIdentity,
  previous: EditionWatch | undefined,
  now: Date,
  translated = previous?.translation?.edition,
): Promise<EditionWatch> => {
  const audio = seed.format === 'audiobook'
  const searched =
    previous && isOutUnconfirmed(previous, todayOf(now))
      ? previous.found
      : await searchedOnTheWeb(seed, previous, now)
  const listed =
    audio && !searched?.asin
      ? ((await onAudibleByTitle(seed, searched, translated)) ?? searched)
      : searched
  const found =
    listed &&
    (await DiscoveryUseCase.withSeller(listed, previous?.found, {
      author: seed.author,
      format: seed.format,
      language: seed.language,
      today: todayOf(now),
    }))
  const foundAt = foundAtOf(previous, found, now)
  const watch: EditionWatch = {
    ...seed,
    checkedAt: now,
    ...(found ? { found } : {}),
    ...(foundAt ? { foundAt } : {}),
  }
  await AwaitedEditionCommand.saveWatch(watch)
  return watch
}

/** What one grounded call finds of the edition, confirmed by its store; what
 *  an earlier look found when it finds nothing. */
const searchedOnTheWeb = async (
  seed: ReleaseIdentity,
  previous: EditionWatch | undefined,
  now: Date,
): Promise<WithNamedSeller<FoundEdition> | undefined> => {
  const { value } = await generate<EditionOutput>({
    step: 'awaited-edition',
    parts: [{ text: editionPrompt(seed, todayOf(now)) }],
    responseSchema: EDITION_SCHEMA,
    grounded: true,
  })
  const known = previous?.found
  const raw = editionFrom(value)
  if (!raw) return known
  // The web names the house one week and not the next.
  const publisher =
    raw.publisher ?? (known && slugify(known.title) === slugify(raw.title) && known.publisher)
  const edition = { ...raw, ...(publisher ? { publisher } : {}) }
  return seed.format === 'audiobook'
    ? DiscoveryUseCase.confirmedRecording(edition, known, seed.language)
    : DiscoveryUseCase.confirmedPrinting(edition, known, seed.language)
}

/** The recording Audible's catalogue sells under one of the titles it may
 *  carry, as found: its ASIN, Audible's release day and cover over what the
 *  web said. Nothing when Audible sells none under them, or the book names
 *  no author to tell it from a namesake. */
const onAudibleByTitle = async (
  seed: ReleaseIdentity,
  found: WithNamedSeller<FoundEdition> | undefined,
  translated: TranslatedEdition | undefined,
): Promise<WithNamedSeller<FoundEdition> | undefined> => {
  if (!seed.author) return undefined
  for (const title of audibleTitlesOf(seed, found, translated)) {
    const recording = await DiscoveryUseCase.recordingTitled(title, seed.author, seed.language)
    if (recording === 'unreachable') return undefined
    if (recording === 'unknown') continue
    logger.info('recording found on Audible by its title', { key: seed.key, title })
    return {
      ...found,
      title: found?.title ?? recording.title,
      asin: recording.asin,
      ...((recording.releaseDate ?? found?.date)
        ? { date: recording.releaseDate ?? found?.date }
        : {}),
      ...((recording.coverUrl ?? found?.coverUrl)
        ? { coverUrl: recording.coverUrl ?? found?.coverUrl }
        : {}),
      ...((recording.publisher ?? found?.publisher)
        ? { publisher: recording.publisher ?? found?.publisher }
        : {}),
      narrators: recording.narrators ?? [],
    }
  }
  return undefined
}

/** These awaited editions with their language corrected by their releases'
 *  translations, as read: see `inCatalogueLanguage`. */
const correctedLanguages = (
  editions: readonly AwaitedEdition[],
  releases: ReadonlyMap<string, Release>,
): Promise<AwaitedEdition[]> =>
  Promise.all(
    editions.map(async (awaited) => {
      const language = correctedOriginalLanguage(
        releaseIdentityOf(awaited),
        releases.get(awaited.watchKey)?.translation,
      )
      if (!language) return awaited
      logger.info('awaited source language corrected', {
        id: awaited.id,
        from: awaited.source.language,
        to: language,
      })
      const corrected = (edition: AwaitedEdition): AwaitedEdition => ({
        ...edition,
        source: { ...edition.source, language },
      })
      return (await AwaitedEditionCommand.revise(awaited, corrected)) ?? corrected(awaited)
    }),
  )
