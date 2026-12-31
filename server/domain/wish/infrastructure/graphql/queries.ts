import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { BookQuery } from '~/domain/book/query'
import { builder } from '~/domain/shared/graphql/builder'
import { pageSizeOf } from '~/domain/shared/graphql/pagination'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'
import {
  DraftHoldingsType,
  LatestWishesType,
  WishlistType,
} from '~/domain/wish/infrastructure/graphql/types'
import { WishUseCase } from '~/domain/wish/use-case'

builder.queryFields((t) => ({
  wishlist: t.field({
    type: WishlistType,
    description:
      'The reader’s wishlist: the books wished for and the editions awaited. Neither ' +
      'one the library now holds — they go on their own. Read off the reader’s own ' +
      'documents and the shared release watches: no web lookup.',
    resolve: async (_root, _args, context) => {
      const [wishes, awaited] = await Promise.all([
        WishUseCase.wishes(context.userId, await languageOfReader(context)),
        AwaitedEditionUseCase.everyAwaited(context.userId),
      ])
      return { wishes, awaited }
    },
  }),
  draftHoldings: t.field({
    type: DraftHoldingsType,
    description:
      'What the reader already keeps of a book not added yet, the one a scan proposes. ' +
      'Asked as the review opens, and again when it is taken up after a walk through the ' +
      'app. Read off the reader’s own documents: no web lookup.',
    args: {
      title: t.arg({ type: 'BookTitle', required: true }),
      author: t.arg({ type: 'AuthorName', required: true }),
      isbn13: t.arg({ type: 'Isbn13' }),
    },
    resolve: async (_root, { title, author, isbn13 }, context) => {
      const draft = { title, authors: [author] }
      const language = await languageOfReader(context)
      const [ownedCopy, wish, awaited] = await Promise.all([
        BookQuery.copyOf(context.userId, { ...draft, ...(isbn13 ? { isbn13 } : {}) }),
        WishUseCase.wishOfDraft(context.userId, draft, language),
        AwaitedEditionUseCase.awaitedOfDraft(context.userId, draft, language),
      ])
      return { ownedCopy, wish, awaited }
    },
  }),
  latestWishes: t.field({
    type: LatestWishesType,
    description:
      'The latest books wished for, as the home shows them under the pile, and how many ' +
      'the wishlist holds. Only the wishes shown read their release.',
    args: { first: t.arg.int({ description: 'How many wishes, 10 by default, 30 at most.' }) },
    resolve: async (_root, { first }, context) =>
      WishUseCase.latestWishes(
        context.userId,
        await languageOfReader(context),
        pageSizeOf(first, { fallback: 10, ceiling: 30 }),
      ),
  }),
}))
