import type { CoverUrl } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import { recommendingOriginOf } from '~/domain/wish/business-rules'
import * as repository from '~/domain/wish/infrastructure/repository'
import type { Wish, WishedBook, WishId, WishOrigin } from '~/domain/wish/types'

export namespace WishQuery {
  /** Every cover the wishlists draw, for the copies kept of them. */
  export const coversKept = (): Promise<CoverUrl[]> => repository.findCoverUrls()

  export const byUser = (userId: UserId): Promise<Wish[]> => repository.findAllByUser(userId)

  export const byId = (userId: UserId, id: WishId): Promise<Wish | undefined> =>
    repository.findById(userId, id)

  /** Who recommended a story wished for — the friend it was seen at, whom a
   *  scan named —, if anyone: read before the book's arrival deletes its
   *  wish, so the book keeps who showed it. */
  export const recommendedBehind = async (
    userId: UserId,
    book: Pick<WishedBook, 'title' | 'authors'>,
  ): Promise<WishOrigin | undefined> => recommendingOriginOf(await byUser(userId), userId, book)
}
