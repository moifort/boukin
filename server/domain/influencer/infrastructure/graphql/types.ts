import { BookType } from '~/domain/book/infrastructure/graphql/types'
import { BookQuery } from '~/domain/book/query'
import type { InfluencerLink, InfluencerPage } from '~/domain/influencer/types'
import type { FollowedInfluencer } from '~/domain/influencer/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { Count } from '~/domain/shared/primitives'
import { objectStore } from '~/system/object-store'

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

export const InfluencerType = builder.objectRef<InfluencerPage>('Influencer').implement({
  description:
    'An account the reader met on a social network screenshot they scanned, and the ' +
    'reader’s books it recommended, with what the web says of it once looked up: its ' +
    'handle on the other networks, two sentences on it, its picture. The books and the ' +
    'networks it was met on are the reader’s own; the rest is shared by every reader.',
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
        'Its address on each network, each from its own handle there: the networks it ' +
        'was met on first, then those the web linked to it. None for a channel named with ' +
        'spaces.',
      resolve: (profile) => profile.links,
    }),
    biography: t.string({
      nullable: true,
      description:
        'Two sentences on who it is and what it reads, in the reader’s language. Null ' +
        'until looked up, or when the web says nothing reliable.',
      resolve: (profile) => profile.biography ?? null,
    }),
    avatarUrl: t.string({
      nullable: true,
      description: 'Its profile picture, a signed address valid for a while. Null when none.',
      resolve: (profile) =>
        profile.avatarPath ? objectStore().downloadUrl(profile.avatarPath) : null,
    }),
    awaitingCatalogue: t.boolean({
      description:
        'Answered to `influencer(waitForCatalogue: false)` when the account was never ' +
        'looked up: the app draws the page, then asks again with `waitForCatalogue: true`.',
      resolve: (profile) => profile.awaitingCatalogue,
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
    dropped: t.field({
      type: [BookType],
      description: 'Given up on, the latest dropped first.',
      resolve: (profile) => BookQuery.withSignedCovers(profile.dropped),
    }),
  }),
})

export const InfluencerOrderEnum = builder.enumType('InfluencerOrder', {
  description: 'The order of the Library’s list of influencers.',
  values: {
    RECENT: { value: 'recent', description: 'The account met last first.' },
    NAME: { value: 'name', description: 'By handle, from A to Z, the `@` set aside.' },
  } as const,
})

/** Books drawn in one account's rail. */
const RAIL_BOOKS = 20

export const FollowedInfluencerType = builder
  .objectRef<FollowedInfluencer>('FollowedInfluencer')
  .implement({
    description:
      'An account in the Library’s list of influencers: its picture and the reader’s ' +
      'books it recommended.',
    fields: (t) => ({
      handle: t.field({ type: 'PersonName', resolve: (row) => row.handle }),
      platforms: t.field({ type: [SocialPlatformEnum], resolve: (row) => row.platforms }),
      avatarUrl: t.string({
        nullable: true,
        description: 'Its profile picture, signed. Null until looked up, or when none.',
        resolve: (row) => (row.avatarPath ? objectStore().downloadUrl(row.avatarPath) : null),
      }),
      recommendedCount: t.field({
        type: 'Count',
        description: 'The reader’s books it recommended.',
        resolve: (row) => Count(row.books.length),
      }),
      books: t.field({
        type: [BookType],
        description: `Its recommendations still to read, then those read; ${RAIL_BOOKS} at most.`,
        resolve: (row) => BookQuery.withSignedCovers(row.books.slice(0, RAIL_BOOKS)),
      }),
    }),
  })
