import type { Book, RecommenderKey } from '~/domain/book/types'
import type { PersonName, UserId } from '~/domain/shared/types'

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

/** What an influencer's page shows: the account and the reader's books it
 *  recommended, read apart from what is still to come. */
export type InfluencerProfile = {
  key: RecommenderKey
  handle: PersonName
  platforms: SocialPlatform[]
  links: InfluencerLink[]
  toRead: Book[]
  read: Book[]
  recommendedCount: number
  averageRating?: number
}
