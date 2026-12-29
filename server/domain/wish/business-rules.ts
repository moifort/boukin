import {
  completedRecommendation,
  recommendationAskedAgain,
  shelfKeyOf,
  storedRecommendation,
} from '~/domain/book/business-rules'
import type { BookFormat, BookLanguage, Recommendation } from '~/domain/book/types'
import { releaseFormatOf } from '~/domain/discovery/business-rules'
import type { ReleaseFormat } from '~/domain/discovery/types'
import { releaseKeyOf } from '~/domain/release/business-rules'
import type { ReleaseIdentity, ReleaseShown } from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'
import { PersonName } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'
import { WishId } from '~/domain/wish/primitives'
import type { Wish, WishedBook, WishOrigin } from '~/domain/wish/types'

/** How full a Goodreads import may make a wishlist before it sends the rest to
 *  the pile. A wish made by hand is never refused: it costs no search. */
export const MAX_WISHES = 500

/** One wish per story: the same novel wished from a friend and from Découvrir
 *  is one wish, whatever the format. */
export const wishIdOf = (userId: UserId, book: Pick<WishedBook, 'title' | 'authors'>) =>
  WishId(`${userId}--${shelfKeyOf(book.title, book.authors[0])}`)

/** Whether a book is wished for in the format it is held in: nothing asked,
 *  or the section of the "+ Ajouter" it was wished from is its own. */
export const isHeldFormat = (held: BookFormat, asked?: ReleaseFormat): boolean =>
  asked === undefined || releaseFormatOf(held) === asked

/** The format a book is wished for in: the one it is held in, unless the
 *  other section of the "+ Ajouter" was chosen — the recording of a printed
 *  book, the book of a recording. */
export const wishedFormatOf = (held: BookFormat, asked?: ReleaseFormat): BookFormat =>
  isHeldFormat(held, asked) ? held : asked === 'audiobook' ? 'audiobook' : 'book'

/** The wish a story wished for again turns into: the latest wish, brought to
 *  the top of the list on the day it was made and credited to where it came
 *  from this time, so the reader sees what they just did. Whoever recommended
 *  it stays: the reader's own word always, whom the origin named unless this
 *  one names somebody too. In the other format
 *  — the recording after the book, or back — it takes that wish's edition
 *  facts; in the same one it keeps its own. */
export const rewishedOf = (
  known: Wish,
  book: WishedBook,
  origin: WishOrigin,
  now: Date,
  given?: Recommendation,
): Wish => {
  const { recommendation: _recommendation, ...rest } = known
  const recommendation = recommendationLeftBy(known, namedBy(origin), given)
  const again: Wish = {
    ...rest,
    origin,
    ...(recommendation ? { recommendation } : {}),
    wishedAt: now,
  }
  if (releaseFormatOf(known.format) === releaseFormatOf(book.format)) return again
  const { isbn13: _isbn13, ...story } = again
  return {
    ...story,
    format: book.format,
    ...(book.isbn13 ? { isbn13: book.isbn13 } : {}),
    ...(book.coverUrl ? { coverUrl: book.coverUrl } : {}),
  }
}

/** What a wish leaves to the story asked for again from elsewhere, wished for
 *  or awaited: `named` is whoever that place names. */
export const recommendationLeftBy = (
  wish: Pick<Wish, 'origin' | 'recommendation'>,
  named: string | undefined,
  given?: Recommendation,
): Recommendation | undefined => {
  const before = namedBy(wish.origin)
  return recommendationAskedAgain(
    wish.recommendation,
    given,
    before && before !== named ? PersonName(before) : undefined,
    !!named,
  )
}

/** Whom an origin names as recommending the book: the friend it was seen at,
 *  or whom a scan's review named. An award's label recommends nothing. */
export const namedBy = ({ kind, label }: WishOrigin): string | undefined =>
  kind === 'friend' || kind === 'scan' ? label?.trim() || undefined : undefined

const recommendationNamedBy = (origin: WishOrigin): Recommendation | undefined => {
  const name = namedBy(origin)
  return name ? { recommenderName: PersonName(name) } : undefined
}

/** The recommendation the reader may correct or take back: the one they
 *  recorded, else whom the scan's review named. Nothing for a friend's wish
 *  they said nothing of: the friend is where it came from. */
export const recommendationOf = (
  wish: Pick<Wish, 'origin' | 'recommendation'>,
): Recommendation | undefined =>
  completedRecommendation(
    wish.recommendation,
    wish.origin.kind === 'scan' ? recommendationNamedBy(wish.origin) : undefined,
  )

/** The wish with who recommended it as the reader now says, or nobody. Their
 *  word replaces the name a scan's review left, which would otherwise come
 *  back once theirs is taken back; the network the scan was shared from stays,
 *  and so does a friend's shelf. */
export const recommendedAs = (wish: Wish, recommendation: Recommendation | undefined): Wish => {
  const { recommendation: _recommendation, ...rest } = wish
  const { label: _label, ...unnamed } = wish.origin
  const stored = storedRecommendation(recommendation)
  return {
    ...rest,
    ...(wish.origin.kind === 'scan' ? { origin: unnamed } : {}),
    ...(stored ? { recommendation: stored } : {}),
  }
}

/** Whether the library holds the story wished for. */
export const isHeld = (wish: Pick<Wish, 'title' | 'authors'>, shelfKeys: ReadonlySet<string>) =>
  shelfKeys.has(shelfKeyOf(wish.title, wish.authors[0]))

/** The wish for a story when someone recommended it: whom the reader
 *  recorded, the friend who showed it, or whom a scan's review named — the
 *  account that posted a shared screenshot. Nothing for a story never wished
 *  for, or wished from anywhere else with no word of the reader's. */
export const recommendedWishOf = (
  wishes: readonly Wish[],
  userId: UserId,
  book: Pick<WishedBook, 'title' | 'authors'>,
): Wish | undefined => {
  const id = wishIdOf(userId, book)
  const wish = wishes.find((candidate) => candidate.id === id)
  return wish && (wish.origin.kind === 'friend' || recommendationOf(wish)) ? wish : undefined
}

/** Whom the reader recorded as recommending a wish, else the account that
 *  posted the screenshot it was scanned from. Nothing for a friend's the
 *  reader said nothing of: they have their own page. */
export const accountBehind = (wish: Pick<Wish, 'origin' | 'recommendation'>): string | undefined =>
  recommendationOf(wish)?.recommenderName

/** The wishes as the list draws them: the latest wished first. */
export const newestFirst = (wishes: readonly Wish[]): Wish[] =>
  [...wishes].sort((a, b) => b.wishedAt.getTime() - a.wishedAt.getTime())

/** A wish as the reader's friends see it: where it came from by kind alone,
 *  never the friend or the award it was seen at, nor who recommended it — a
 *  third reader's name must not travel to a second. */
export const sharedWishOf = ({ recommendation: _recommendation, ...wish }: Wish): Wish => ({
  ...wish,
  origin: { kind: wish.origin.kind },
})

/** The edition a wish is described in: the one it was wished in, else the
 *  app's. */
const editionOf = (wish: Pick<Wish, 'language'>, appLanguage: Language): BookLanguage =>
  wish.language ?? appLanguage

/** The book a wish's release is of: the story wished for, in its format and
 *  edition, so the page converges on the same shared description as a list
 *  showing that edition. */
export const releaseIdentityOf = (wish: Wish, appLanguage: Language): ReleaseIdentity => {
  const format = releaseFormatOf(wish.format)
  const language = editionOf(wish, appLanguage)
  return {
    key: releaseKeyOf(wish.title, wish.authors[0], format, language),
    title: wish.title,
    ...(wish.authors[0] ? { author: wish.authors[0] } : {}),
    originalLanguage: language,
    ...(wish.series ? { series: wish.series } : {}),
    format,
    language,
  }
}

/** A wish as its page shows it before its description: what the page it was
 *  wished from showed. It is out, being something to have now, and found as
 *  it was wished — what its store link is made of: the printed edition's
 *  page, by the ISBN wished with, else by the one its description brings. */
export const releaseShownOf = (wish: Wish, appLanguage: Language): ReleaseShown => {
  const identity = releaseIdentityOf(wish, appLanguage)
  return {
    key: identity.key,
    seed: {
      title: wish.title,
      authors: wish.authors,
      format: wish.format,
      ...(wish.language ? { language: wish.language } : {}),
      ...(wish.isbn13 ? { isbn13: wish.isbn13 } : {}),
      ...(wish.coverUrl ? { coverUrl: wish.coverUrl } : {}),
      ...(wish.genre ? { genre: wish.genre } : {}),
    },
    originalTitle: wish.title,
    originalLanguage: identity.language,
    language: identity.language,
    releaseFormat: identity.format,
    state: 'available',
    watched: false,
    found: {
      title: wish.title,
      ...(wish.isbn13 && identity.format === 'book' ? { isbn13: wish.isbn13 } : {}),
    },
    ...(wish.coverUrl ? { fallbackCoverUrl: wish.coverUrl } : {}),
    ...(wish.series ? { series: wish.series } : {}),
  }
}
