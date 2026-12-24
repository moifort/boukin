import type { TimeZone } from '~/domain/analytics/types'
import { BookQuery } from '~/domain/book/query'
import { libraryCsvOf } from '~/domain/library-export/business-rules'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { WishQuery } from '~/domain/wish/query'
import { WishUseCase } from '~/domain/wish/use-case'

export namespace LibraryExportUseCase {
  /** The reader's books, the last added first, then their wishes, as one CSV:
   *  one scan of the library and the wish list as its page reads it. */
  export const csv = async (
    userId: UserId,
    timeZone: TimeZone,
    appLanguage: Language,
  ): Promise<string> => {
    // The library first: the wish list then reads its keys off that same scan.
    const books = await BookQuery.all(userId)
    const wishes = await WishUseCase.wishes(userId, appLanguage)
    const lastAddedFirst = books.toSorted(
      (one, other) => other.addedAt.getTime() - one.addedAt.getTime(),
    )
    return libraryCsvOf(lastAddedFirst, wishes, timeZone)
  }

  /** Whether there is nothing to export, neither book nor wish: one document
   *  read for a reader who holds a book. */
  export const isEmpty = async (userId: UserId): Promise<boolean> =>
    !(await BookQuery.holdsAny(userId)) && (await WishQuery.byUser(userId)).length === 0
}
