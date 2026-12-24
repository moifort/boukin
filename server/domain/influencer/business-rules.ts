import { keepingCorrectionsOf } from '~/domain/author/business-rules'
import type { Book } from '~/domain/book/types'
import {
  INFLUENCER_CORRECTABLE_FIELDS,
  type InfluencerAccount,
  type InfluencerCatalogue,
  type InfluencerCorrectableField,
  type InfluencerCorrection,
  type InfluencerLink,
  type InfluencerPortraitChoice,
  type SocialPlatform,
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

/** The recommended books as the page reads them: those still to come (on the
 *  pile or open), the finished ones and the dropped ones, each the latest
 *  first. A dropped book counts, rated, in the average: it says as much of the
 *  advice as one finished. */
export const recommendationsRead = (
  books: readonly Book[],
): { toRead: Book[]; read: Book[]; dropped: Book[]; averageRating?: number } => {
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
  const dropped = latestFirst(
    books.filter((book) => book.status === 'dropped'),
    (book) => book.statusChangedAt ?? book.addedAt,
  )
  const ratings = books.flatMap((book) => (book.rating === undefined ? [] : [Number(book.rating)]))
  const averageRating =
    ratings.length === 0
      ? undefined
      : Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10
  return { toRead, read, dropped, ...(averageRating === undefined ? {} : { averageRating }) }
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

/** Link-in-bio pages: the picture they share is a card with the handle and
 *  their mark written on it, never the account's photo. */
const LINK_IN_BIO_HOSTS = [
  'linktr.ee',
  'beacons.ai',
  'lnk.bio',
  'linkin.bio',
  'bio.link',
  'campsite.bio',
  'taplink.cc',
  'solo.to',
  'allmylinks.com',
]

const isLinkInBio = (address: string): boolean => {
  const host = URL.parse(address)?.hostname
  return (
    host !== undefined &&
    LINK_IN_BIO_HOSTS.some((known) => host === known || host.endsWith(`.${known}`))
  )
}

/** Where the account's picture may be fetched, the likeliest first:
 *  unavatar.io for each of its accounts, which serves the network's own photo,
 *  then the address the web gave, unless it is a link-in-bio page's card. */
export const avatarSourcesOf = (
  avatarUrl: string | undefined,
  accounts: readonly InfluencerAccount[],
): string[] => {
  const given = avatarUrl?.startsWith('https://') && !isLinkInBio(avatarUrl) ? [avatarUrl] : []
  return [...networkAvatarSourcesOf(accounts), ...given]
}

/** unavatar.io's address of the account's photo on each network it reads. */
const networkAvatarSourcesOf = (accounts: readonly InfluencerAccount[]): string[] =>
  accounts.flatMap(({ platform, handle }) => {
    const bare = handle.trim().replace(/^@/u, '')
    if (!AVATAR_NETWORKS.includes(platform) || bare === '' || /\s/u.test(bare)) return []
    return [`https://unavatar.io/${platform}/${encodeURIComponent(bare)}?fallback=false`]
  })

/** The catalogue with a reader's correction written in, the fields it names
 *  marked as corrected for good. A catalogue nobody looked up counts as looked
 *  up from then on: the web is not asked to write over a reader's words. */
export const withCorrection = (
  catalogue: InfluencerCatalogue,
  correction: InfluencerCorrection,
  at: Date,
): InfluencerCatalogue => {
  const named = INFLUENCER_CORRECTABLE_FIELDS.filter((field) => field in correction)
  const { missedAt: _missed, ...rest } = catalogue
  const written: InfluencerCatalogue = {
    ...rest,
    cataloguedAt: catalogue.cataloguedAt ?? at,
    corrected: [...new Set([...(catalogue.corrected ?? []), ...named])],
  }
  for (const field of named) {
    if (field === 'accounts') written.accounts = [...(correction.accounts ?? [])]
    else if (correction[field] === undefined) delete written[field]
    else Object.assign(written, { [field]: correction[field] })
  }
  return written
}

/** What a lookup found, written over the catalogue as it stands: the model
 *  answers seconds after it was asked, and a reader may have corrected the
 *  account meanwhile. Their words are kept, and a lookup that found nothing
 *  erases no description another one stored. */
export const lookedUpOver = (
  stored: InfluencerCatalogue | undefined,
  found: InfluencerCatalogue,
): InfluencerCatalogue =>
  stored?.cataloguedAt && !found.cataloguedAt
    ? stored
    : keepingCorrectionsOf<InfluencerCorrectableField, InfluencerCatalogue>(found, stored)

/** The account's handle on each network as the page shows it: what the
 *  screenshots showed first, then what the web linked, unless a reader
 *  corrected them, whose list stands alone. */
export const accountsShown = (
  seen: readonly InfluencerAccount[],
  catalogue: InfluencerCatalogue,
): InfluencerAccount[] =>
  catalogue.corrected?.includes('accounts')
    ? [...catalogue.accounts]
    : accountsAfter(seen, catalogue.accounts)

/** unavatar.io's address of the account's photo on each network it reads. */
export const networkPhotosOf = (
  accounts: readonly InfluencerAccount[],
): InfluencerPortraitChoice[] =>
  accounts.flatMap((account) =>
    networkAvatarSourcesOf([account]).map((url) => ({
      platform: account.platform,
      url,
      isCurrent: false,
    })),
  )
