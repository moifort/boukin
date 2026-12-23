import { BookType } from '~/domain/book/infrastructure/graphql/types'
import { BookQuery } from '~/domain/book/query'
import type { InfluencerLink, InfluencerProfile } from '~/domain/influencer/types'
import { builder } from '~/domain/shared/graphql/builder'
import { Count } from '~/domain/shared/primitives'

export const SocialPlatformEnum = builder.enumType('SocialPlatform', {
  description:
    'Where a screenshot the reader scanned was posted, read off its interface. `OTHER` ' +
    'for a network the app has no address for. A value the app does not know reads as `OTHER`.',
  values: {
    TIKTOK: { value: 'tiktok' },
    INSTAGRAM: { value: 'instagram' },
    YOUTUBE: { value: 'youtube' },
    X: { value: 'x' },
    THREADS: { value: 'threads' },
    BLUESKY: { value: 'bluesky' },
    FACEBOOK: { value: 'facebook' },
    OTHER: { value: 'other' },
  } as const,
})

const InfluencerLinkType = builder.objectRef<InfluencerLink>('InfluencerLink').implement({
  description: 'The address of the account on one network, built from its handle.',
  fields: (t) => ({
    platform: t.field({ type: SocialPlatformEnum, resolve: (link) => link.platform }),
    url: t.string({ resolve: (link) => link.url }),
  }),
})

export const InfluencerType = builder.objectRef<InfluencerProfile>('Influencer').implement({
  description:
    'An account the reader met on a social network screenshot they scanned, and the ' +
    'reader’s books it recommended. Private to the reader, derived from their books and ' +
    'the screenshots they scanned; nothing is read from the network itself.',
  fields: (t) => ({
    handle: t.field({
      type: 'PersonName',
      description: 'The handle as last shown on a screenshot, `@lecturesdelea`.',
      resolve: (profile) => profile.handle,
    }),
    platforms: t.field({
      type: [SocialPlatformEnum],
      description:
        'The networks it was met on, first met first. Empty for a recommender typed by hand.',
      resolve: (profile) => profile.platforms,
    }),
    links: t.field({
      type: [InfluencerLinkType],
      description:
        'Its address on each network that has one for its handle; none for a channel ' +
        'named with spaces.',
      resolve: (profile) => profile.links,
    }),
    recommendedCount: t.field({
      type: 'Count',
      description: 'The reader’s books it recommended, whatever their status.',
      resolve: (profile) => Count(profile.recommendedCount),
    }),
    readCount: t.field({
      type: 'Count',
      description: 'Those the reader finished.',
      resolve: (profile) => Count(profile.read.length),
    }),
    toReadCount: t.field({
      type: 'Count',
      description: 'Those on the pile or open.',
      resolve: (profile) => Count(profile.toRead.length),
    }),
    averageRating: t.float({
      nullable: true,
      description:
        'The reader’s average rating of the books it recommended, to one decimal. Null ' +
        'until one of them is rated.',
      resolve: (profile) => profile.averageRating ?? null,
    }),
    toRead: t.field({
      type: [BookType],
      description: 'On the pile or open, the latest added first.',
      resolve: (profile) => BookQuery.withSignedCovers(profile.toRead),
    }),
    read: t.field({
      type: [BookType],
      description: 'Finished, the latest finished first.',
      resolve: (profile) => BookQuery.withSignedCovers(profile.read),
    }),
  }),
})
