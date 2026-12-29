import type { Brand } from 'ts-brand'
import type {
  BookFormat,
  BookLanguage,
  CoverUrl,
  Genre,
  Isbn13,
  Recommendation,
} from '~/domain/book/types'
import type { SocialPlatform } from '~/domain/influencer/types'
import type { SeriesName, VolumeNumber } from '~/domain/series/types'
import type { AuthorName, BookTitle, UserId } from '~/domain/shared/types'

/** `{userId}--{shelfKey}`: a reader wishes for a story once. */
export type WishId = Brand<string, 'WishId'>

/** Where the reader came across the book they wish for. */
export type WishOriginKind = 'friend' | 'discovery' | 'award' | 'author' | 'scan' | 'goodreads'

export type WishOrigin = {
  kind: WishOriginKind
  /** Who or what it came from, as the cover labels it: the friend's first
   *  name, the award's. Kept as it was when wished for. */
  label?: string
  /** The friend it was seen at. */
  friendId?: UserId
  /** For a scan, the network its screenshot was posted on, `other` for a page or
   *  an image shared to the app from anywhere else. Absent for a cover the
   *  reader photographed. */
  sharedOn?: SocialPlatform
}

/** A book the reader does not hold yet and would like to, shown to their
 *  friends without its origin's label (`sharedWishOf`): one
 *  document per story, owned by exactly one reader. Not a book — it is never
 *  counted or grouped into a saga — only its catalogue facts as the
 *  page it was wished from showed them. It goes on its own once the library
 *  holds the story. */
export type Wish = {
  id: WishId
  userId: UserId
  title: BookTitle
  authors: AuthorName[]
  format: BookFormat
  language?: BookLanguage
  series?: { name: SeriesName; volume?: VolumeNumber }
  coverUrl?: CoverUrl
  isbn13?: Isbn13
  /** The genre the page it was wished from gave it, kept from the start so
   *  the list can be narrowed to a genre without reading anything else. Absent
   *  where that page had none (a Goodreads import): its description then
   *  supplies it, when there is one. */
  genre?: Genre
  origin: WishOrigin
  /** Who recommended it, as the reader recorded them, and what they said of
   *  it: their own word, before whom the origin names. It outlives every wish
   *  made again for the story, and the book takes it on arrival. Private. */
  recommendation?: Recommendation
  wishedAt: Date
}

/** A book as the reader wishes for it, before it is a wish. */
export type WishedBook = Omit<Wish, 'id' | 'userId' | 'origin' | 'recommendation' | 'wishedAt'>
