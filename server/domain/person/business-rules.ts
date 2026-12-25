import { recommenderKeyOf } from '~/domain/book/primitives'
import type { Book, RecommenderKey } from '~/domain/book/types'
import type { InfluencerCatalogue } from '~/domain/influencer/types'
import type { KnownPerson } from '~/domain/person/types'
import { Count, PersonName } from '~/domain/shared/primitives'
import type { Avatar } from '~/domain/user/types'

type NamedFriend = { firstName: string; avatar?: Avatar }

type Mentions = {
  key: RecommenderKey
  spellings: Map<string, number>
  recommended: number
  gave: number
}

const latinFirst = (a: string, b: string) => a.localeCompare(b, 'fr')

/** The spelling written most often. */
const usualSpelling = ({ spellings }: Mentions): string | undefined =>
  [...spellings].sort(([a, left], [b, right]) => right - left || latinFirst(a, b))[0]?.[0]

/** Everyone the reader named, and their friends, one entry per name: accents and
 *  case set aside, as an influencer's page already gathers its books. The most
 *  named come first, then the friends never named, each group by name.
 *
 *  A friend lends their own spelling and avatar to the name they go by. Two
 *  friends of the same first name lend neither: nothing says which one was
 *  meant. An account is one met on a screenshot, or a name written as a handle. */
export const peopleNamedIn = ({
  books,
  wishlistRecommenders,
  accountKeys,
  friends,
}: {
  books: readonly Pick<Book, 'recommendation' | 'gift'>[]
  wishlistRecommenders: readonly string[]
  accountKeys: ReadonlySet<RecommenderKey>
  friends: readonly NamedFriend[]
}): (KnownPerson & { key: RecommenderKey })[] => {
  const mentions = new Map<RecommenderKey, Mentions>()
  const mentionsOf = (name: string): Mentions => {
    const key = recommenderKeyOf(name)
    const known = mentions.get(key) ?? { key, spellings: new Map(), recommended: 0, gave: 0 }
    mentions.set(key, known)
    return known
  }
  const mention = (written: string | undefined, part: 'recommended' | 'gave') => {
    const name = written?.trim()
    if (!name) return
    const known = mentionsOf(name)
    known.spellings.set(name, (known.spellings.get(name) ?? 0) + 1)
    known[part] += 1
  }
  for (const { recommendation, gift } of books) {
    mention(recommendation?.recommenderName, 'recommended')
    mention(gift?.giverName, 'gave')
  }
  for (const name of wishlistRecommenders) mention(name, 'recommended')

  const friendsByKey = Map.groupBy(
    friends.filter(({ firstName }) => firstName.trim()),
    ({ firstName }) => recommenderKeyOf(firstName),
  )
  for (const [, [friend]] of friendsByKey) if (friend) mentionsOf(friend.firstName)

  return [...mentions.values()]
    .map((known) => {
      const namesakes = friendsByKey.get(known.key) ?? []
      const friend = namesakes.length === 1 ? namesakes[0] : undefined
      const name =
        friend?.firstName.trim() ?? usualSpelling(known) ?? namesakes[0]?.firstName.trim() ?? ''
      return {
        key: known.key,
        name: PersonName(name),
        recommended: Count(known.recommended),
        gave: Count(known.gave),
        isAccount: namesakes.length === 0 && (name.startsWith('@') || accountKeys.has(known.key)),
        ...(friend?.avatar ? { avatar: friend.avatar } : {}),
      }
    })
    .sort((a, b) => b.recommended + b.gave - (a.recommended + a.gave) || latinFirst(a.name, b.name))
}

/** The people with the pictures their accounts were found to have. */
export const withPictures = (
  people: readonly (KnownPerson & { key: RecommenderKey })[],
  catalogues: readonly Pick<InfluencerCatalogue, 'key' | 'avatarPath'>[],
): KnownPerson[] => {
  const pictures = new Map(catalogues.map(({ key, avatarPath }) => [key, avatarPath]))
  return people.map(({ key, ...person }) => {
    const picturePath = person.isAccount ? pictures.get(key) : undefined
    return picturePath ? { ...person, picturePath } : person
  })
}
