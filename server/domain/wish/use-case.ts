import { recommendationLeftBy as recommendationLeftByAwaited } from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import type { AwaitedEdition } from '~/domain/awaited-edition/types'
import { completedRecommendation, shelfKeysOf } from '~/domain/book/business-rules'
import { recommenderKeyOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type { Recommendation, RecommenderKey } from '~/domain/book/types'
import { KnownStoryCommand } from '~/domain/known-story/command'
import { KnownStoryQuery } from '~/domain/known-story/query'
import { keptDescriptionOf } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import type { ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import type { Language } from '~/domain/shared/language'
import { PersonName } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import {
  accountBehind,
  isHeld,
  namedBy,
  newestFirst,
  releaseIdentityOf,
  releaseShownOf,
  rewishedOf,
  wishIdOf,
} from '~/domain/wish/business-rules'
import { WishCommand } from '~/domain/wish/command'
import { WishQuery } from '~/domain/wish/query'
import type { Wish, WishedBook, WishId, WishOrigin } from '~/domain/wish/types'

export type WishOutcome = Wish | 'in-library'

/** What an edition awaited leaves to its book, now wished for: the friend it
 *  was awaited at is named, unless the wish is made at theirs. */
const leftByAwaited = async (awaited: AwaitedEdition, userId: UserId, origin: WishOrigin) => {
  const friendId = awaited.source.ownerId
  const isFriendGone = friendId !== userId && friendId !== origin.friendId
  const name = isFriendGone ? (await UserQuery.namesOf([friendId])).get(friendId) : undefined
  return recommendationLeftByAwaited(awaited, name ? PersonName(name) : undefined, {
    ownerId: origin.friendId ?? userId,
    name: namedBy(origin),
  })
}

/** The stories no wish is drawn for: the library's, and the ones the reader
 *  said they know. The wish itself is kept, and is back once that is taken back. */
const answeredKeysOf = async (userId: UserId): Promise<Set<string>> => {
  const [held, known] = await Promise.all([
    BookQuery.shelfKeys(userId),
    KnownStoryQuery.standIns(userId),
  ])
  return new Set([...held, ...shelfKeysOf(known)])
}

export namespace WishUseCase {
  /** Wish for a book the reader came across — a friend's, a discovery, a
   *  scan. Wishing for it twice keeps the one wish, brought to the top and
   *  credited to where it came from the second time, in the format then
   *  wished for. Who recommended it, as the reader wrote it here or on an
   *  edition of it they await, is kept. A story the library holds already is
   *  not wished for; one the reader said they know is wanted after all. */
  export const wish = async (
    userId: UserId,
    book: WishedBook,
    origin: WishOrigin,
    now = new Date(),
    given?: Recommendation,
  ): Promise<WishOutcome> => {
    const [shelfKeys, all] = await Promise.all([
      BookQuery.shelfKeys(userId),
      WishQuery.byUser(userId),
    ])
    if (isHeld(book, shelfKeys)) return 'in-library'
    await KnownStoryCommand.forgetStory(userId, book)
    const id = wishIdOf(userId, book)
    const known = all.find((wish) => wish.id === id)
    const awaited = await AwaitedEditionQuery.recommendedBehind(userId, book)
    const recommendation = completedRecommendation(
      given,
      awaited && (await leftByAwaited(awaited, userId, origin)),
    )
    if (known)
      return WishCommand.revise(known, (wish) =>
        rewishedOf(wish, book, origin, now, recommendation),
      )
    return WishCommand.save({
      ...book,
      id,
      userId,
      origin,
      ...(recommendation ? { recommendation } : {}),
      wishedAt: now,
    })
  }

  /** Drop a wish. False when the reader has none by that id. */
  export const remove = async (userId: UserId, id: WishId): Promise<boolean> => {
    const all = await WishQuery.byUser(userId)
    if (!all.some((wish) => wish.id === id)) return false
    await WishCommand.remove(userId, [id])
    return true
  }

  /** Every wish, the latest first. A story the library now holds is no
   *  longer wished for: the book's arrival deleted its wish
   *  (`WishCommand.forgetHeld`), and one the library held before that rule is
   *  left out here all the same. */
  export const wishes = async (userId: UserId, appLanguage: Language): Promise<Wish[]> =>
    (await latestWishes(userId, appLanguage)).wishes

  /** The wish for a book not added yet — the one a scan proposes —, as the
   *  wishlist draws it. Undefined when the reader made none, or holds the
   *  story by now. */
  export const wishOfDraft = async (
    userId: UserId,
    draft: Pick<WishedBook, 'title' | 'authors'>,
    appLanguage: Language,
  ): Promise<Wish | undefined> => {
    const wish = await WishQuery.byId(userId, wishIdOf(userId, draft))
    if (!wish || isHeld(wish, await answeredKeysOf(userId))) return undefined
    return (await asDrawn([wish], appLanguage))[0]
  }

  /** The wishes a scan's review named a recommender for — the account that
   *  posted the screenshot —, the latest first, one account's alone when
   *  `recommender` names it. Nothing more is read for a reader with none. */
  export const recommendedByAccounts = async (
    userId: UserId,
    appLanguage: Language,
    recommender?: RecommenderKey,
  ): Promise<Wish[]> =>
    (
      await latestWishes(userId, appLanguage, undefined, (wish) => {
        const name = accountBehind(wish)
        return !!name && (!recommender || recommenderKeyOf(name) === recommender)
      })
    ).wishes

  /** The `first` latest wishes (every one when absent), as `wishes` gives
   *  them, and how many the list holds. Only the wishes shown read their
   *  release, so the home's glimpse costs a handful of reads, not the list's. */
  export const latestWishes = async (
    userId: UserId,
    appLanguage: Language,
    first?: number,
    keeps: (wish: Wish) => boolean = () => true,
  ): Promise<{ wishes: Wish[]; count: number }> => {
    const all = (await WishQuery.byUser(userId)).filter(keeps)
    if (all.length === 0) return { wishes: [], count: 0 }
    const answered = await answeredKeysOf(userId)
    const wished = newestFirst(all.filter((wish) => !isHeld(wish, answered)))
    const shown = first === undefined ? wished : wished.slice(0, first)
    return { count: wished.length, wishes: await asDrawn(shown, appLanguage) }
  }

  // A cover picked for its release is drawn on the wish too, as on its page.
  const asDrawn = async (wishes: Wish[], appLanguage: Language): Promise<Wish[]> => {
    const keyOf = (wish: Wish) => releaseIdentityOf(wish, appLanguage).key
    const releases = await ReleaseQuery.viewOverlays(wishes.map(keyOf))
    return wishes.map((wish) => {
      const release = releases.get(keyOf(wish))
      const chosen = release?.chosenCover
      // A wish kept no genre when its page had none: its description's, if
      // it was described, narrows the list all the same.
      const genre =
        wish.genre ??
        keptDescriptionOf(release, releaseShownOf(wish, appLanguage).seed, appLanguage)?.description
          .book.genre
      return {
        ...wish,
        ...(chosen ? { coverUrl: chosen.url } : {}),
        ...(genre ? { genre } : {}),
      }
    })
  }

  /** Describe a wish for its page, as a discovery is: the shared release of
   *  its edition, paid once for every reader — a friend's wish opened after
   *  the friend opened it costs nothing. `ownerId` is whose list it is on,
   *  the reader's own unless a friend's (whose friendship the caller has
   *  checked). Not found for a wish not on that list. */
  export const describe = async (
    userId: UserId,
    id: WishId,
    appLanguage: Language,
    now = new Date(),
    ownerId: UserId = userId,
  ): Promise<ReleaseView | DescribeRefusal | 'not-found'> => {
    const wish = (await WishQuery.byUser(ownerId)).find((candidate) => candidate.id === id)
    if (!wish) return 'not-found'
    return ReleaseUseCase.describeShown(
      userId,
      releaseIdentityOf(wish, appLanguage),
      releaseShownOf(wish, appLanguage),
      appLanguage,
      now,
    )
  }
}
