import { accountBehind as accountBehindEdition } from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import { BookQuery } from '~/domain/book/query'
import { FriendshipQuery } from '~/domain/friendship/query'
import { InfluencerQuery } from '~/domain/influencer/query'
import { peopleNamedIn, withPictures } from '~/domain/person/business-rules'
import type { KnownPerson } from '~/domain/person/types'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { accountBehind as accountBehindWish } from '~/domain/wish/business-rules'
import { WishQuery } from '~/domain/wish/query'
import { isPresent } from '~/utils/input'

export namespace PersonUseCase {
  /** Everyone the reader may name on a book: who already recommended or gave
   *  one, and their friends. The library is the shelf every list reads, cached
   *  between requests; the wishlist, the editions awaited, the accounts met and
   *  the friendships cost one query each, the friends' profiles and the
   *  accounts' pictures one getAll each. Nothing is asked of the web. */
  export const known = async (userId: UserId, language: Language): Promise<KnownPerson[]> => {
    const [books, wishes, awaited, sightings, friends] = await Promise.all([
      BookQuery.shelf(userId),
      WishQuery.byUser(userId),
      AwaitedEditionQuery.byUser(userId),
      InfluencerQuery.sightings(userId),
      friendsNamed(userId),
    ])
    const people = peopleNamedIn({
      books,
      wishlistRecommenders: [
        ...wishes.map(accountBehindWish),
        ...awaited.map((edition) => accountBehindEdition(edition, userId)),
      ].filter(isPresent),
      accountKeys: new Set(sightings.map(({ key }) => key)),
      friends,
    })
    const accounts = people.filter(({ isAccount }) => isAccount).map(({ key }) => key)
    const catalogues =
      accounts.length > 0 ? await InfluencerQuery.catalogues(accounts, language) : []
    return withPictures(people, catalogues)
  }

  /** The friends' names and avatars. A photo is theirs and never carried. */
  const friendsNamed = async (userId: UserId) => {
    const profiles = await UserQuery.profilesOf(await FriendshipQuery.friendsOf(userId))
    return [...profiles.values()].map(({ firstName, avatar }) => ({
      firstName,
      ...(avatar && avatar.kind !== 'photo' ? { avatar } : {}),
    }))
  }
}
