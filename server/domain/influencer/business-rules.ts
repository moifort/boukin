import type { Book } from '~/domain/book/types'
import type { InfluencerLink, SocialPlatform } from '~/domain/influencer/types'

/** The address of an account on one network, built from its handle; none for
 *  a handle with a space in it, a channel's display name rather than a handle,
 *  and none for a network the app has no address for. */
export const profileLinkOf = (platform: SocialPlatform, handle: string): string | undefined => {
  const bare = handle.trim().replace(/^@/u, '')
  if (bare === '' || /\s/u.test(bare)) return undefined
  const name = encodeURIComponent(bare)
  switch (platform) {
    case 'tiktok':
      return `https://www.tiktok.com/@${name}`
    case 'instagram':
      return `https://www.instagram.com/${name}/`
    case 'youtube':
      return `https://www.youtube.com/@${name}`
    case 'x':
      return `https://x.com/${name}`
    case 'threads':
      return `https://www.threads.net/@${name}`
    case 'bluesky':
      return `https://bsky.app/profile/${name}`
    case 'facebook':
      return `https://www.facebook.com/${name}`
    case 'other':
      return undefined
  }
}

/** Every network's address the handle has, in the order the account was met. */
export const profileLinksOf = (
  platforms: readonly SocialPlatform[],
  handle: string,
): InfluencerLink[] =>
  platforms.flatMap((platform) => {
    const url = profileLinkOf(platform, handle)
    return url ? [{ platform, url }] : []
  })

/** The networks an account is known on once it is seen on one more, in the order
 *  they were first met. */
export const platformsAfter = (
  known: readonly SocialPlatform[],
  seen: SocialPlatform | undefined,
): SocialPlatform[] => (seen === undefined || known.includes(seen) ? [...known] : [...known, seen])

/** The recommended books as the page reads them: finished ones apart from those
 *  still to come (on the pile or open), each the latest first. A dropped book
 *  is in neither rail, and still counts among the recommendations and, rated,
 *  in the average: it says as much of the advice as one finished. */
export const recommendationsRead = (
  books: readonly Book[],
): { toRead: Book[]; read: Book[]; averageRating?: number } => {
  const latestFirst = (list: Book[], at: (book: Book) => Date | undefined) =>
    list.sort((a, b) => (at(b)?.getTime() ?? 0) - (at(a)?.getTime() ?? 0))
  const toRead = latestFirst(
    books.filter((book) => book.status === 'to-read' || book.status === 'reading'),
    (book) => book.addedAt,
  )
  const read = latestFirst(
    books.filter((book) => book.status === 'read'),
    (book) => book.finishedAt ?? book.addedAt,
  )
  const ratings = books.flatMap((book) => (book.rating === undefined ? [] : [Number(book.rating)]))
  const averageRating =
    ratings.length === 0
      ? undefined
      : Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10
  return { toRead, read, ...(averageRating === undefined ? {} : { averageRating }) }
}
