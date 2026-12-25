import { AwaitedEditionType } from '~/domain/awaited-edition/infrastructure/graphql/types'
import { BookType } from '~/domain/book/infrastructure/graphql/types'
import { BookQuery } from '~/domain/book/query'
import type {
  InfluencerAccount,
  InfluencerLink,
  InfluencerPage,
  InfluencerPortraitChoice,
} from '~/domain/influencer/types'
import type { FollowedInfluencer } from '~/domain/influencer/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { Count } from '~/domain/shared/primitives'
import { WishType } from '~/domain/wish/infrastructure/graphql/types'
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

const InfluencerAccountType = builder.objectRef<InfluencerAccount>('InfluencerAccount').implement({
  description: 'The account’s handle on one network: what its link is built from.',
  fields: (t) => ({
    platform: t.field({ type: SocialPlatformEnum, resolve: (account) => account.platform }),
    handle: t.field({ type: 'PersonName', resolve: (account) => account.handle }),
  }),
})

export const InfluencerAccountInput = builder.inputType('InfluencerAccountInput', {
  description: 'The account’s handle on one network, as the reader corrects it.',
  fields: (t) => ({
    platform: t.field({ type: SocialPlatformEnum, required: true }),
    handle: t.field({ type: 'PersonName', required: true }),
  }),
})

export const InfluencerPortraitChoiceType = builder
  .objectRef<InfluencerPortraitChoice>('InfluencerPortraitChoice')
  .implement({
    description: 'A picture the reader may give an account, as the portrait picker offers it.',
    fields: (t) => ({
      platform: t.field({
        type: SocialPlatformEnum,
        nullable: true,
        description: 'The network whose profile photo it is. Null for the one drawn now.',
        resolve: (choice) => choice.platform ?? null,
      }),
      url: t.string({ resolve: (choice) => choice.url }),
      isCurrent: t.boolean({
        description: 'The picture the account is drawn with now.',
        resolve: (choice) => choice.isCurrent,
      }),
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
    accounts: t.field({
      type: [InfluencerAccountType],
      description:
        'Its handle on each network its links are built from: what the edit form opens on. ' +
        'Empty for a recommender typed by hand.',
      resolve: (profile) => profile.accounts,
    }),
    favorite: t.boolean({
      description: 'The reader hearted the account: their own heart, never shared.',
      resolve: (profile) => profile.favorite,
    }),
    correctable: t.boolean({
      description:
        'The reader scanned one of its posts, so `correctInfluencer` and ' +
        '`influencerPortraitChoices` take it. A name typed by hand is somebody the app ' +
        'cannot tell apart, and is corrected on the book.',
      resolve: (profile) => profile.sighted,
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
      description:
        'The books it recommended: the reader’s, whatever their status, and those of ' +
        'their wishlist.',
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
    wishes: t.field({
      type: [WishType],
      description: 'Its recommendations the reader wishes for, the latest first.',
      resolve: (profile) => profile.wishlist.wishes,
    }),
    awaited: t.field({
      type: [AwaitedEditionType],
      description:
        'Its recommendations whose edition the reader awaits, in both formats, in the ' +
        'wishlist’s order.',
      resolve: (profile) => profile.wishlist.awaited,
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
      favorite: t.boolean({
        description: 'The reader hearted the account: their own heart, never shared.',
        resolve: (row) => row.favorite,
      }),
      recommendedCount: t.field({
        type: 'Count',
        description: 'The books it recommended, on the shelf and in the wishlist.',
        resolve: ({ books, wishlist }) =>
          Count(books.length + wishlist.wishes.length + wishlist.awaited.length),
      }),
      books: t.field({
        type: [BookType],
        description: `Its recommendations still to read, then those read; ${RAIL_BOOKS} at most.`,
        resolve: (row) => BookQuery.withSignedCovers(row.books.slice(0, RAIL_BOOKS)),
      }),
      wishes: t.field({
        type: [WishType],
        description: 'Its recommendations the reader wishes for, the latest first.',
        resolve: (row) => row.wishlist.wishes,
      }),
      awaited: t.field({
        type: [AwaitedEditionType],
        description:
          'Its recommendations whose edition the reader awaits, in both formats, in the ' +
          'wishlist’s order.',
        resolve: (row) => row.wishlist.awaited,
      }),
    }),
  })
