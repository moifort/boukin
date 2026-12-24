import type { Book } from '~/domain/book/types'
import type {
  InfluencerAccount,
  InfluencerCatalogue,
  InfluencerLink,
  SocialPlatform,
} from '~/domain/influencer/types'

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

/** A failed lookup is asked again after this many days. */
export const CATALOGUE_RETRY_DAYS = 30

/** Whether the web is to be asked about an account: never once described, and
 *  not within a month of a lookup that found nothing. */
export const isWorthCataloguing = (known: InfluencerCatalogue | undefined, now: Date): boolean => {
  if (!known) return true
  if (known.cataloguedAt) return false
  if (!known.missedAt) return true
  return now.getTime() - known.missedAt.getTime() >= CATALOGUE_RETRY_DAYS * 86_400_000
}

/** The account's handle on each network: what the screenshots showed first,
 *  then what the web linked to it, one per network. A handle the app can build
 *  no address from is dropped, unless a screenshot showed it. */
export const accountsAfter = (
  seen: readonly InfluencerAccount[],
  found: readonly InfluencerAccount[],
): InfluencerAccount[] => {
  const accounts: InfluencerAccount[] = []
  for (const account of seen)
    if (!accounts.some((known) => known.platform === account.platform)) accounts.push(account)
  for (const account of found)
    if (
      !accounts.some((known) => known.platform === account.platform) &&
      profileLinkOf(account.platform, account.handle)
    )
      accounts.push(account)
  return accounts
}

/** Every network's address, each from the account's own handle there. */
export const linksOfAccounts = (accounts: readonly InfluencerAccount[]): InfluencerLink[] =>
  accounts.flatMap(({ platform, handle }) => {
    const url = profileLinkOf(platform, handle)
    return url ? [{ platform, url }] : []
  })

/** The networks unavatar.io reads a profile picture from. */
const AVATAR_NETWORKS: readonly SocialPlatform[] = [
  'tiktok',
  'instagram',
  'youtube',
  'x',
  'bluesky',
]

/** Where the account's picture may be fetched, the likeliest first: the
 *  address the web gave, then unavatar.io for each of its accounts. */
export const avatarSourcesOf = (
  avatarUrl: string | undefined,
  accounts: readonly InfluencerAccount[],
): string[] => {
  const given = avatarUrl?.startsWith('https://') ? [avatarUrl] : []
  const read = accounts.flatMap(({ platform, handle }) => {
    const bare = handle.trim().replace(/^@/u, '')
    if (!AVATAR_NETWORKS.includes(platform) || bare === '' || /\s/u.test(bare)) return []
    return [`https://unavatar.io/${platform}/${encodeURIComponent(bare)}?fallback=false`]
  })
  return [...given, ...read]
}
