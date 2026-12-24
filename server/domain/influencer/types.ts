import type { Brand } from 'ts-brand'
import type { Book, RecommenderKey } from '~/domain/book/types'
import type { Language } from '~/domain/shared/language'
import type { PersonName, UserId } from '~/domain/shared/types'
import type { ObjectPath } from '~/system/object-store/types'

/** Where a screenshot the reader scanned was posted, as the scan read it off the
 *  interface. `other` for a network the app has no address for. */
export const SOCIAL_PLATFORMS = [
  'tiktok',
  'instagram',
  'youtube',
  'x',
  'threads',
  'bluesky',
  'facebook',
  'other',
] as const
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]

/** An account the reader met on a screenshot they scanned: its handle as shown
 *  and the networks it was seen on. Private to the reader, keyed by the pair, so
 *  the same handle seen on TikTok then Instagram is one account with both. The
 *  books it recommended are not held here: they are the reader's books whose
 *  recommendation names it. */
export type InfluencerSighting = {
  userId: UserId
  key: RecommenderKey
  handle: PersonName
  platforms: SocialPlatform[]
  lastSeenAt: Date
}

/** One network's address for an account. */
export type InfluencerLink = { platform: SocialPlatform; url: string }

/** The account's handle on one network: one person often signs differently on
 *  each, `@lecturesdelea` on TikTok and `@lea.lit` on Instagram. */
export type InfluencerAccount = { platform: SocialPlatform; handle: PersonName }

/** Two sentences on who an account is and what they read, in the reader's
 *  language. */
export type InfluencerBiography = Brand<string, 'InfluencerBiography'>

/** What the web says of an account, asked once for every reader and kept per
 *  language: its handle on each network, a short biography and its picture,
 *  copied into the app's storage because the networks' own links expire. Holds
 *  no reference to any reader. A failed lookup is remembered as `missedAt`, and
 *  no opening asks again for a month. */
export type InfluencerCatalogue = {
  key: RecommenderKey
  language: Language
  accounts: InfluencerAccount[]
  biography?: InfluencerBiography
  avatarPath?: ObjectPath
  cataloguedAt?: Date
  missedAt?: Date
}

/** What an influencer's page shows: the account and the reader's books it
 *  recommended, read apart from what is still to come. */
export type InfluencerProfile = {
  key: RecommenderKey
  handle: PersonName
  platforms: SocialPlatform[]
  links: InfluencerLink[]
  toRead: Book[]
  read: Book[]
  dropped: Book[]
  recommendedCount: number
  averageRating?: number
  /** The reader scanned one of its posts: only then is the web asked about it.
   *  A name typed by hand on a book is somebody the web cannot tell apart. */
  sighted: boolean
}

/** The page as it is drawn: the profile and what the web says of the account. */
export type InfluencerPage = InfluencerProfile & {
  biography?: InfluencerBiography
  avatarPath?: ObjectPath
  /** Nobody looked the account up yet, and the page did not wait for it. */
  awaitingCatalogue: boolean
}
