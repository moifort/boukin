import { AwaitedEditionType } from '~/domain/awaited-edition/infrastructure/graphql/types'
import type { AwaitedEditionView } from '~/domain/awaited-edition/types'
import {
  BookFormatEnum,
  BookLanguageEnum,
  GenreEnum,
} from '~/domain/book/infrastructure/graphql/enums'
import { BookType, RecommendationType } from '~/domain/book/infrastructure/graphql/types'
import type { BookView } from '~/domain/book/types'
import { SocialPlatformEnum } from '~/domain/influencer/infrastructure/graphql/enums'
import { builder } from '~/domain/shared/graphql/builder'
import { accountBehind, recommendationOf } from '~/domain/wish/business-rules'
import type { Wish } from '~/domain/wish/types'

export const WishOriginEnum = builder.enumType('WishOrigin', {
  description: 'Where the reader came across a book they wish for.',
  values: {
    FRIEND: { value: 'friend', description: 'On a friend’s shelf.' },
    DISCOVERY: { value: 'discovery', description: 'Among the month’s discoveries.' },
    AWARD: { value: 'award', description: 'Among an award’s winners.' },
    AUTHOR: { value: 'author', description: 'Among the works of an author.' },
    SCAN: { value: 'scan', description: 'Scanned, and not added.' },
    GOODREADS: { value: 'goodreads', description: 'The to-read shelf of a Goodreads export.' },
  } as const,
})

export const WishType = builder.objectRef<Wish>('Wish').implement({
  description:
    'A book the reader does not hold and would like to. Owned by its reader alone, never ' +
    'counted nor grouped into a saga; their friends see it through `friendWishes`, without ' +
    'whom it came from. Only the catalogue facts of the page it was wished from. It goes on its own once the library holds the story — scanned, ' +
    'synced, or added from anywhere.',
  fields: (t) => ({
    id: t.field({ type: 'WishId', resolve: (wish) => wish.id }),
    title: t.field({ type: 'BookTitle', resolve: (wish) => wish.title }),
    authors: t.field({ type: ['AuthorName'], resolve: (wish) => wish.authors }),
    format: t.field({ type: BookFormatEnum, resolve: (wish) => wish.format }),
    language: t.field({
      type: BookLanguageEnum,
      nullable: true,
      resolve: (wish) => wish.language ?? null,
    }),
    seriesName: t.field({
      type: 'SeriesName',
      nullable: true,
      resolve: (wish) => wish.series?.name ?? null,
    }),
    volume: t.field({
      type: 'VolumeNumber',
      nullable: true,
      resolve: (wish) => wish.series?.volume ?? null,
    }),
    coverUrl: t.field({
      type: 'CoverUrl',
      nullable: true,
      resolve: (wish) => wish.coverUrl ?? null,
    }),
    isbn13: t.field({ type: 'Isbn13', nullable: true, resolve: (wish) => wish.isbn13 ?? null }),
    genre: t.field({
      type: GenreEnum,
      nullable: true,
      description:
        'Its genre, kept from the page it was wished from, else its description’s: what ' +
        'the list is narrowed by. Null when neither gave one.',
      resolve: (wish) => wish.genre ?? null,
    }),
    origin: t.field({ type: WishOriginEnum, resolve: (wish) => wish.origin.kind }),
    originLabel: t.string({
      nullable: true,
      description:
        'Who or what it came from, as the cover labels it: the friend’s first name, the ' +
        'award’s. Null where the origin says it all.',
      // A scan's label is who recommended the book, which installed builds
      // read here: the reader's correction of it included.
      resolve: (wish) =>
        (wish.origin.kind === 'scan' ? accountBehind(wish) : wish.origin.label) ?? null,
    }),
    recommendation: t.field({
      type: RecommendationType,
      nullable: true,
      description:
        'Who recommended it and what they said of it, as the reader recorded them with ' +
        '`setWishRecommendation`, else whom the scan’s review named. The book takes it on ' +
        'arrival. Null for a friend’s book the reader said nothing of — `originLabel` ' +
        'names the friend — and always null in `friendWishes`.',
      resolve: (wish) => recommendationOf(wish) ?? null,
    }),
    friendId: t.field({
      type: 'UserId',
      nullable: true,
      description: 'The friend it was seen at, for a wish from a friend’s shelf.',
      resolve: (wish) => wish.origin.friendId ?? null,
    }),
    sharedOn: t.field({
      type: SocialPlatformEnum,
      nullable: true,
      description:
        'For a scan, the network its screenshot was posted on, which the cover says in place ' +
        'of "scanned"; `OTHER` for a page or an image shared to the app from anywhere else. ' +
        'Null for a cover the reader photographed, and any other origin.',
      resolve: (wish) => wish.origin.sharedOn ?? null,
    }),
    wishedAt: t.field({ type: 'DateTime', resolve: (wish) => wish.wishedAt }),
  }),
})

export const LatestWishesType = builder
  .objectRef<{ wishes: Wish[]; count: number }>('LatestWishes')
  .implement({
    description: 'A glimpse of the wishlist: its latest wishes, and how many it holds.',
    fields: (t) => ({
      wishes: t.field({
        type: [WishType],
        description: 'The latest wishes, the latest first.',
        resolve: (latest) => latest.wishes,
      }),
      count: t.int({
        description: 'How many books the wishlist holds, the ones not shown included.',
        resolve: (latest) => latest.count,
      }),
    }),
  })

type WishlistView = { wishes: Wish[]; awaited: AwaitedEditionView[] }

export const WishlistType = builder.objectRef<WishlistView>('Wishlist').implement({
  description:
    'Everything the reader would like and does not hold: the books they wished for, and ' +
    'the editions they await.',
  fields: (t) => ({
    wishes: t.field({
      type: [WishType],
      description: 'The books wished for, the latest first.',
      resolve: (list) => list.wishes,
    }),
    awaited: t.field({
      type: [AwaitedEditionType],
      description:
        'Every edition awaited, in both formats: the ones out first, then the ones ' +
        'announced, the soonest first, then the ones not announced.',
      resolve: (list) => list.awaited,
    }),
  }),
})

type DraftHoldingsView = { ownedCopy?: BookView; wish?: Wish; awaited: AwaitedEditionView[] }

export const DraftHoldingsType = builder.objectRef<DraftHoldingsView>('DraftHoldings').implement({
  description:
    'What the reader already keeps of a book not added yet, the one a scan proposes: the ' +
    'copy on their shelf, their wish for it, the editions of it they await. The review ' +
    'says so and opens each on its own page.',
  fields: (t) => ({
    ownedCopy: t.field({
      type: BookType,
      nullable: true,
      description:
        'The record on the shelf, known as the scan’s `ownedCopy` is: the same title and ' +
        'first author, or the same ISBN. The earliest when there are several.',
      resolve: (holdings) => holdings.ownedCopy ?? null,
    }),
    wish: t.field({
      type: WishType,
      nullable: true,
      description: 'Their wish for it. Null once the library holds the story.',
      resolve: (holdings) => holdings.wish ?? null,
    }),
    awaited: t.field({
      type: [AwaitedEditionType],
      description: 'Its editions awaited in the app’s language, one a format at most.',
      resolve: (holdings) => holdings.awaited,
    }),
  }),
})

// Declared here rather than on the awaited types, which the wish types build on.
builder.objectFields(AwaitedEditionType, (t) => ({
  origin: t.field({
    type: WishOriginEnum,
    nullable: true,
    description:
      'Where it was awaited from, as a wish’s origin: `FRIEND` for a friend’s book, ' +
      'Découvrir, an award, an author or a scan for a book on no shelf. Null for one ' +
      'awaited from the reader’s own shelf, and for a book on no shelf awaited before ' +
      'its origin was kept.',
    resolve: (view, _args, { userId }) =>
      view.source.ownerId !== userId ? 'friend' : (view.origin ?? null),
  }),
  sharedOn: t.field({
    type: SocialPlatformEnum,
    nullable: true,
    description: 'As a wish’s `sharedOn`: where the scan it was awaited from was shared from.',
    resolve: (view) => view.sharedOn ?? null,
  }),
}))
