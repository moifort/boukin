import { AudibleQuery } from '~/domain/audible/query'
import { FollowedAuthorType } from '~/domain/author/infrastructure/graphql/queries'
import { authorKeyOf } from '~/domain/author/primitives'
import { storeUrlOf } from '~/domain/awaited-edition/business-rules'
import { BookFormatEnum, BookLanguageEnum } from '~/domain/book/infrastructure/graphql/enums'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import type { ReleaseFormat } from '~/domain/discovery/types'
import { FollowedNarratorType } from '~/domain/narrator/infrastructure/graphql/queries'
import { narratorKeyOf } from '~/domain/narrator/primitives'
import { FeedEventKindEnum, ReleaseSourceEnum } from '~/domain/news/infrastructure/graphql/enums'
import type {
  FeedEvent,
  FeedPage,
  MissingFavorites,
  NarratorNews,
  UpcomingRelease,
} from '~/domain/news/types'
import { releaseAnnouncerOf } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import { builder } from '~/domain/shared/graphql/builder'
import { AvatarColorEnum, AvatarHeroEnum } from '~/domain/user/infrastructure/graphql/enums'

export const FeedEventType = builder.objectRef<FeedEvent>('FeedEvent').implement({
  description: 'One thing a friend did to a book, for the Actualités feed.',
  fields: (t) => ({
    id: t.string({ resolve: (event) => event.id }),
    kind: t.field({ type: FeedEventKindEnum, resolve: (event) => event.kind }),
    at: t.field({ type: 'DateTime', resolve: (event) => event.at }),
    friendId: t.field({ type: 'UserId', resolve: (event) => event.friend.userId }),
    friendAvatarHero: t.field({
      type: AvatarHeroEnum,
      nullable: true,
      description: 'The hero the friend wears, drawn by the app. Null without one.',
      resolve: (event) => (event.friend.avatar?.kind === 'hero' ? event.friend.avatar.hero : null),
    }),
    friendAvatarColor: t.field({
      type: AvatarColorEnum,
      nullable: true,
      description: 'The colour the friend’s initials are drawn on. Null without one.',
      resolve: (event) =>
        event.friend.avatar?.kind === 'initials' ? event.friend.avatar.color : null,
    }),
    friendFirstName: t.string({
      nullable: true,
      description: 'Null for an account that never finished its onboarding.',
      resolve: (event) => event.friend.firstName ?? null,
    }),
    bookId: t.field({
      type: 'BookId',
      description: 'The friend’s record: open it with `friendBook`.',
      resolve: (event) => event.book.id,
    }),
    title: t.field({ type: 'BookTitle', resolve: (event) => event.book.title }),
    authors: t.field({ type: ['AuthorName'], resolve: (event) => event.book.authors }),
    format: t.field({ type: BookFormatEnum, resolve: (event) => event.book.format }),
    language: t.field({
      type: BookLanguageEnum,
      nullable: true,
      description: 'The language of the friend’s edition. Null when their record names none.',
      resolve: (event) => event.book.language ?? null,
    }),
    putForward: t.boolean({
      description:
        'On a recommendation: whether it still leads the headlines — not added, wished for, ' +
        'awaited or turned down, and sent within thirty days. False on every other event.',
      resolve: (event) => event.putForward ?? false,
    }),
    coverUrl: t.string({
      nullable: true,
      description: 'The cover its page draws: the one picked for its edition, else its owner’s.',
      resolve: async ({ book }) => (await ReleaseQuery.drawnCoverOf(book)) ?? null,
    }),
    rating: t.field({
      type: 'StarRating',
      nullable: true,
      description: 'Their stars, when they gave any.',
      resolve: (event) => event.rating ?? null,
    }),
    alsoStartedBy: t.int({
      description: 'How many of the reader’s other friends picked up the same story lately.',
      resolve: (event) => event.alsoStartedBy,
    }),
    inLibrary: t.boolean({
      description: 'Whether the reader already holds the story, on any shelf.',
      resolve: (event) => event.inLibrary,
    }),
    wishableFormats: t.field({
      type: [ReleaseFormatEnum],
      description:
        'The formats it may be wished for in from the card’s "+ Ajouter": the book, and its ' +
        'recording in the app’s language once that recording exists, out or announced.',
      resolve: (event): ReleaseFormat[] => event.wishableFormats ?? ['book'],
    }),
  }),
})

export const FeedPageType = builder.objectRef<FeedPage>('FeedPage').implement({
  description: 'One page of the news feed, newest first.',
  fields: (t) => ({
    events: t.field({ type: [FeedEventType], resolve: (page) => page.events }),
    nextCursor: t.string({
      nullable: true,
      description: 'Pass it as `after` for the next page. Null on the last one.',
      resolve: (page) => page.nextCursor ?? null,
    }),
  }),
})

const UpcomingAuthorType = builder
  .objectRef<NonNullable<UpcomingRelease['author']>>('UpcomingReleaseAuthor')
  .implement({
    description: 'The author of an upcoming release the reader holds.',
    fields: (t) => ({
      key: t.field({ type: 'AuthorKey', resolve: (author) => author.key }),
      name: t.field({ type: 'AuthorName', resolve: (author) => author.name }),
      favorite: t.boolean({
        description: 'Whether the reader hearted the author.',
        resolve: (author) => author.favorite,
      }),
      portraitUrl: t.field({
        type: 'PortraitUrl',
        nullable: true,
        resolve: (author) => author.portraitUrl ?? null,
      }),
    }),
  })

const UpcomingSeriesType = builder
  .objectRef<NonNullable<UpcomingRelease['series']>>('UpcomingReleaseSeries')
  .implement({
    description: 'The saga an upcoming release belongs to.',
    fields: (t) => ({
      name: t.field({ type: 'SeriesName', resolve: (series) => series.name }),
      volume: t.field({
        type: 'VolumeNumber',
        nullable: true,
        resolve: (series) => series.volume ?? null,
      }),
    }),
  })

/** Who reads an announced recording: those its watch or the edition awaited
 *  names, else the narrator it was found for. */
const readersOfUpcoming = ({ release, narrators, narrator }: UpcomingRelease) => {
  if (release && release.narrators.length > 0) return release.narrators
  return narrators ?? (narrator ? [narrator] : [])
}

const readersOfNews = (news: NarratorNews) => news.narrators ?? [news.narrator]

export const UpcomingReleaseType = builder.objectRef<UpcomingRelease>('UpcomingRelease').implement({
  description: 'One book announced, merged from the reader’s follows.',
  fields: (t) => ({
    id: t.string({ resolve: (release) => release.id }),
    source: t.field({ type: ReleaseSourceEnum, resolve: (release) => release.source }),
    format: t.field({ type: BookFormatEnum, resolve: (release) => release.format }),
    title: t.field({
      type: 'BookTitle',
      nullable: true,
      description: 'Null on an announcement that names no title yet.',
      resolve: (release) => release.title ?? null,
    }),
    authors: t.field({ type: ['AuthorName'], resolve: (release) => release.authors }),
    authorKeys: t.field({
      type: ['AuthorKey'],
      description: 'The key of each author’s page, in the order of `authors`, held or not.',
      resolve: (release) => release.authors.map(authorKeyOf),
    }),
    date: t.string({
      nullable: true,
      description:
        'As precisely as announced: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Null when announced ' +
        'for a date nobody found.',
      resolve: (release) => release.date ?? null,
    }),
    coverUrl: t.field({
      type: 'CoverUrl',
      nullable: true,
      description:
        'The cover the release’s page draws, for a saga’s volume or an awaited edition: ' +
        'the edition’s own once found, else the book’s, else the one the page’s ' +
        'description found.',
      resolve: async (release) =>
        (release.release ? await ReleaseQuery.coverUrlOf(release.release) : release.coverUrl) ??
        null,
    }),
    series: t.field({
      type: UpcomingSeriesType,
      nullable: true,
      resolve: (release) => release.series ?? null,
    }),
    author: t.field({
      type: UpcomingAuthorType,
      nullable: true,
      description: 'Set on a work of an author the reader holds.',
      resolve: (release) => release.author ?? null,
    }),
    favoriteAuthor: t.boolean({
      description:
        'Whether the reader hearted one of its authors, whatever brought it in: their saga, ' +
        'their watch, an edition awaited. What every list of the favourite authors’ news ' +
        'filters on.',
      resolve: (release) => release.favoriteAuthor === true,
    }),
    sagaRating: t.field({
      type: 'StarRating',
      nullable: true,
      description: 'The reader’s stars for the saga, when it is a saga’s volume.',
      resolve: (release) => release.sagaRating ?? null,
    }),
    sagaFavorite: t.boolean({
      description: 'Whether the reader hearted the saga.',
      resolve: (release) => release.sagaFavorite,
    }),
    narrator: t.string({
      nullable: true,
      description: 'The narrator who lends their voice, on a recording found for one.',
      resolve: (release) => release.narrator ?? null,
    }),
    narrators: t.field({
      type: ['NarratorName'],
      description:
        'Everybody who reads the recording, as Audible lists them. Empty on a book, and on a ' +
        'recording Audible never confirmed.',
      resolve: readersOfUpcoming,
    }),
    narratorKeys: t.field({
      type: ['NarratorKey'],
      description: 'The key of each narrator’s page, in the order of `narrators`.',
      resolve: (release) => readersOfUpcoming(release).map(narratorKeyOf),
    }),
    language: t.field({
      type: BookLanguageEnum,
      nullable: true,
      description: 'The edition’s language. Null when the watch that announced it names none.',
      resolve: (release) => release.language ?? null,
    }),
    announcer: t.string({
      nullable: true,
      description:
        'Who announced it, as its cover names them while it is still to come: « Audible », ' +
        'another platform, or its publishing house. Null once out, and when nobody is known.',
      resolve: (release) =>
        (release.release ? releaseAnnouncerOf(release.release) : release.announcer) ?? null,
    }),
  }),
})

export const NarratorNewsType = builder.objectRef<NarratorNews>('NarratorNews').implement({
  description:
    'A narrator the reader follows lending their voice to a recording out in the last month, ' +
    'for the news feed.',
  fields: (t) => ({
    id: t.string({ resolve: (news) => news.id }),
    narratorKey: t.field({ type: 'NarratorKey', resolve: (news) => news.narratorKey }),
    narrator: t.string({ resolve: (news) => news.narrator }),
    narrators: t.field({
      type: ['NarratorName'],
      description: 'Everybody who reads it, the narrator followed among them.',
      resolve: readersOfNews,
    }),
    narratorKeys: t.field({
      type: ['NarratorKey'],
      description: 'The key of each narrator’s page, in the order of `narrators`.',
      resolve: (news) => readersOfNews(news).map(narratorKeyOf),
    }),
    title: t.field({ type: 'BookTitle', resolve: (news) => news.title }),
    authors: t.field({ type: ['AuthorName'], resolve: (news) => news.authors }),
    authorKeys: t.field({
      type: ['AuthorKey'],
      description:
        'The key of each author, in the order of `authors`: what opens their page, folded ' +
        'as the author pages are keyed.',
      resolve: (news) => news.authors.map(authorKeyOf),
    }),
    date: t.string({
      description: 'When it came out: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`.',
      resolve: (news) => news.date,
    }),
    coverUrl: t.field({
      type: 'CoverUrl',
      nullable: true,
      resolve: (news) => news.coverUrl ?? null,
    }),
    storeUrl: t.string({
      nullable: true,
      description:
        'The recording’s page on the reader’s Audible store, or on the store of its language. ' +
        'Null while Audible has not confirmed it.',
      resolve: async (news, _args, { userId }) => {
        if (!news.asin) return null
        const own = await AudibleQuery.recordingUrlOf(userId, news.asin)
        if (own) return own
        return (news.language && storeUrlOf('audiobook', news.language, news)) ?? null
      },
    }),
    language: t.field({
      type: BookLanguageEnum,
      nullable: true,
      description: 'The language the narrator recorded it in.',
      resolve: (news) => news.language ?? null,
    }),
  }),
})

export const MissingFavoritesType = builder
  .objectRef<MissingFavorites>('MissingFavorites')
  .implement({
    description:
      'Whom the reader could heart while they have no favourite, for Découvrir to offer the ' +
      'hearts in the place of the news they would bring.',
    fields: (t) => ({
      authors: t.field({
        type: [FollowedAuthorType],
        description:
          'The authors the library holds the most books of, first the most held. Empty once ' +
          'one author has a heart, or when the library names none.',
        resolve: (missing) => missing.authors.people,
      }),
      authorsCoverUrl: t.field({
        type: 'CoverUrl',
        nullable: true,
        description:
          'The cover the authors’ card is coloured by, a book of the first of them. Null when ' +
          'none of their books has a cover.',
        resolve: (missing) => missing.authors.coverUrl ?? null,
      }),
      narrators: t.field({
        type: [FollowedNarratorType],
        description:
          'The narrators the library holds the most recordings of, first the most held. Empty ' +
          'once one narrator has a heart, or when no recording names one.',
        resolve: (missing) => missing.narrators.people,
      }),
      narratorsCoverUrl: t.field({
        type: 'CoverUrl',
        nullable: true,
        description: 'The cover the narrators’ card is coloured by, as `authorsCoverUrl`.',
        resolve: (missing) => missing.narrators.coverUrl ?? null,
      }),
    }),
  })
