import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { BookFormatEnum } from '~/domain/book/infrastructure/graphql/enums'
import {
  FeedPageType,
  MissingFavoritesType,
  NarratorNewsType,
  UpcomingReleaseType,
} from '~/domain/news/infrastructure/graphql/types'
import type { FeedEvent } from '~/domain/news/types'
import { NewsUseCase } from '~/domain/news/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'

/** The events with the formats each book may be wished for in, worked out for
 *  all of them in one read. */
const withWishableFormats = async (
  userId: UserId,
  events: readonly FeedEvent[],
  language: Language,
): Promise<FeedEvent[]> => {
  const wishable = await AwaitedEditionUseCase.wishableFormatsForBooks(
    userId,
    events.map((event) => event.book),
    language,
  )
  return events.map((event, index) => ({ ...event, wishableFormats: wishable[index] }))
}

builder.queryFields((t) => ({
  newsFeed: t.field({
    type: FeedPageType,
    description:
      'What the reader’s friends did lately — picked a book up, finished it, loved it — ' +
      'newest first, one page at a time. A book a friend keeps to themselves is never in it.',
    args: {
      limit: t.arg.int({ defaultValue: 20, description: 'Maximum events in the page' }),
      after: t.arg.string({
        required: false,
        description: 'Cursor: `nextCursor` of the previous page',
      }),
    },
    resolve: async (_root, args, context) => {
      const [page, language] = await Promise.all([
        NewsUseCase.feed(
          context.userId,
          Math.max(1, Math.min(args.limit ?? 20, 50)),
          args.after ?? undefined,
        ),
        languageOfReader(context),
      ])
      return { ...page, events: await withWishableFormats(context.userId, page.events, language) }
    },
  }),

  friendsLiked: t.field({
    type: FeedPageType,
    description:
      'The books the reader’s friends liked, hearted (`LOVED`) or given four stars or more ' +
      '(`FINISHED`, with their stars), the latest verdict first: ten at most, in a single page. ' +
      'Each story once, no friend filling the list, and never a book the reader holds or one a ' +
      'friend keeps to themselves.',
    resolve: async (_root, _args, context) => {
      const [events, language] = await Promise.all([
        NewsUseCase.friendsLiked(context.userId),
        languageOfReader(context),
      ])
      return { events: await withWishableFormats(context.userId, events, language) }
    },
  }),

  narratorNews: t.field({
    type: [NarratorNewsType],
    description:
      'The recordings the narrators the reader follows lent their voice to in the last ' +
      'year, the newest first, the ones the reader holds left out. Read off the shared ' +
      'narrator watches a quarterly pass keeps: no web lookup.',
    resolve: (_root, _args, context) => NewsUseCase.narratorNews(context.userId),
  }),

  missingFavorites: t.field({
    type: MissingFavoritesType,
    description:
      'Whom the reader could heart among the authors and the narrators their library holds, ' +
      'while no author, or no narrator, has a heart: the favourites’ news stay empty until then.',
    resolve: (_root, _args, context) => NewsUseCase.missingFavorites(context.userId),
  }),

  yearReleases: t.field({
    type: [UpcomingReleaseType],
    description:
      'What came out since the start of the year: the volumes of the sagas the reader ' +
      'follows, held or not, and the editions they await. The newest first. Read off the ' +
      'release watches: no web lookup.',
    resolve: async (_root, _args, context) =>
      NewsUseCase.yearReleases(context.userId, await languageOfReader(context)),
  }),

  wishlistReleases: t.field({
    type: [UpcomingReleaseType],
    description:
      'What the wish list rail of Actualités shows of the editions the reader awaits: the ' +
      'ones announced for a date to come, the soonest first; the ones out in the last 30 ' +
      'days, the newest first; then the ones already out when the reader asked for them in ' +
      'the last 30 days, the latest asked first. Undated ones are left out. Read off the ' +
      'release watches: no web lookup.',
    resolve: async (_root, _args, context) =>
      NewsUseCase.wishlistReleases(context.userId, await languageOfReader(context)),
  }),

  upcomingReleases: t.field({
    type: [UpcomingReleaseType],
    description:
      'Everything announced across the sagas the reader follows, the authors they hold and ' +
      'the editions they await, the soonest first and the undated last. Read off the ' +
      'release watches: no web lookup.',
    args: {
      format: t.arg({
        type: BookFormatEnum,
        required: false,
        description: 'Keep only this format. Omit for all of them.',
      }),
    },
    resolve: async (_root, args, context) =>
      NewsUseCase.upcoming(
        context.userId,
        await languageOfReader(context),
        args.format === 'ebook' ? 'book' : (args.format ?? undefined),
      ),
  }),
}))
