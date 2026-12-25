import type { Count, PersonName } from '~/domain/shared/types'
import type { Avatar } from '~/domain/user/types'
import type { ObjectPath } from '~/system/object-store/types'

/** Someone the reader may be about to name again: whoever already recommended
 *  or gave them a book, and the friends they share libraries with. Never
 *  stored: read from the books, the wishlist and the friendships that carry the
 *  name. */
export type KnownPerson = {
  name: PersonName
  /** The books they recommended, on the shelf and in the wishlist. */
  recommended: Count
  /** The books they gave. */
  gave: Count
  /** An account met on a social network rather than somebody the reader knows. */
  isAccount: boolean
  /** The hero or colour of the one friend who goes by this name. */
  avatar?: Avatar
  /** The account's picture, once somebody had it looked up. */
  picturePath?: ObjectPath
}
