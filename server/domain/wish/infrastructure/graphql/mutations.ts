import { match, P } from 'ts-pattern'
import { coverSourcesOf } from '~/domain/book/business-rules'
import {
  BookFormatEnum,
  BookLanguageEnum,
  GenreEnum,
  heldAs,
} from '~/domain/book/infrastructure/graphql/enums'
import {
  RecommendationInput,
  SeriesPlacementInput,
} from '~/domain/book/infrastructure/graphql/inputs'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import { FriendshipUseCase } from '~/domain/friendship/use-case'
import { SocialPlatformEnum } from '~/domain/influencer/infrastructure/graphql/enums'
import { builder } from '~/domain/shared/graphql/builder'
import { badUserInput, domainError, notFound } from '~/domain/shared/graphql/errors'
import { UserQuery } from '~/domain/user/query'
import { isHeldFormat, wishedFormatOf } from '~/domain/wish/business-rules'
import { WishCommand } from '~/domain/wish/command'
import { WishOriginEnum, WishType } from '~/domain/wish/infrastructure/graphql/types'
import { type WishOutcome, WishUseCase } from '~/domain/wish/use-case'

const wishOrError = (outcome: WishOutcome) =>
  match(outcome)
    .with('in-library', () =>
      domainError('ALREADY_IN_LIBRARY', 'That book is already in your library'),
    )
    .with({ id: P.string }, (wish) => wish)
    .exhaustive()

const WISH_DESCRIPTION =
  'Wishing for it twice answers the first wish, from wherever it came. Fails with ' +
  '`ALREADY_IN_LIBRARY` when the library holds the story.'

const WishedBookInput = builder.inputType('WishedBookInput', {
  description: 'A book as the page the reader wishes for it from shows it.',
  fields: (t) => ({
    title: t.field({ type: 'BookTitle', required: true }),
    authors: t.field({ type: ['AuthorName'], required: false }),
    format: t.field({ type: BookFormatEnum, required: true }),
    language: t.field({ type: BookLanguageEnum, required: false }),
    series: t.field({ type: SeriesPlacementInput, required: false }),
    coverUrl: t.field({ type: 'CoverUrl', required: false }),
    isbn13: t.field({ type: 'Isbn13', required: false }),
    genre: t.field({ type: GenreEnum, required: false }),
  }),
})

builder.mutationFields((t) => ({
  wishBook: t.field({
    type: WishType,
    description:
      'Wish for a book seen in Découvrir, among an award’s winners or an author’s works, ' +
      `or scanned and not added. ${WISH_DESCRIPTION} A friend’s book goes through ` +
      '`wishFriendBook`: `BAD_USER_INPUT` for the `FRIEND` origin here.',
    args: {
      book: t.arg({ type: WishedBookInput, required: true }),
      origin: t.arg({ type: WishOriginEnum, required: true }),
      originLabel: t.arg.string({
        required: false,
        description:
          'What the cover labels it with: the award’s name, say; for a scan, who recommended ' +
          'it, as the account that posted a shared screenshot, which the book takes on arrival.',
      }),
      sharedOn: t.arg({
        type: SocialPlatformEnum,
        required: false,
        description:
          'For the `SCAN` origin, the network the scan’s `postedOn` read, or `OTHER` for what ' +
          'was shared to the app without one. Ignored for any other origin.',
      }),
      recommendation: t.arg({
        type: RecommendationInput,
        required: false,
        description:
          'Who recommended it and what they said of it, as the reader wrote them before. ' +
          'What was recorded already stays, completed by this.',
      }),
    },
    resolve: async (_root, { book, origin, originLabel, sharedOn, recommendation }, context) => {
      const label = originLabel?.trim().slice(0, 80)
      if (origin === 'friend') return badUserInput('Wish for a friend’s book with wishFriendBook')
      return wishOrError(
        await WishUseCase.wish(
          context.userId,
          {
            title: book.title,
            authors: book.authors ?? [],
            format: heldAs(book.format).format ?? 'book',
            ...(book.language ? { language: book.language } : {}),
            ...(book.series
              ? {
                  series: {
                    name: book.series.name,
                    ...(book.series.volume != null ? { volume: book.series.volume } : {}),
                  },
                }
              : {}),
            ...(book.coverUrl ? { coverUrl: book.coverUrl } : {}),
            ...(book.isbn13 ? { isbn13: book.isbn13 } : {}),
            ...(book.genre ? { genre: book.genre } : {}),
          },
          {
            kind: origin,
            ...(label ? { label } : {}),
            ...(origin === 'scan' && sharedOn ? { sharedOn } : {}),
          },
          new Date(),
          recommendation
            ? {
                recommenderName: recommendation.recommenderName ?? undefined,
                comment: recommendation.comment ?? undefined,
              }
            : undefined,
        ),
      )
    },
  }),

  wishFriendBook: t.field({
    type: WishType,
    description:
      'Wish for a book seen on a friend’s shelf. Only the friend and the book are named: ' +
      'the server re-reads the book and keeps its catalogue facts, never what the friend ' +
      `made of it, nor their photo of the cover. ${WISH_DESCRIPTION} \`NOT_FOUND\` for a ` +
      'stranger, a missing book or one marked "do not share".',
    args: {
      userId: t.arg({ type: 'UserId', required: true, description: 'The friend' }),
      bookId: t.arg({ type: 'BookId', required: true }),
      format: t.arg({
        type: ReleaseFormatEnum,
        required: false,
        description:
          'The format wished for, from that format’s section of the "+ Ajouter": the ' +
          'recording, or the book whatever the friend holds. Absent: the friend’s format.',
      }),
    },
    resolve: async (_root, args, context) => {
      const [book, names] = await Promise.all([
        FriendshipUseCase.book(context.userId, args.userId, args.bookId),
        UserQuery.namesOf([args.userId]),
      ])
      if (!book) return notFound('Book not found')
      const cover = coverSourcesOf(book).publishedCoverUrl
      const name = names.get(args.userId)
      return wishOrError(
        await WishUseCase.wish(
          context.userId,
          {
            title: book.title,
            authors: book.authors,
            format: wishedFormatOf(book.format, args.format ?? undefined),
            ...(book.language ? { language: book.language } : {}),
            ...(book.series
              ? {
                  series: {
                    name: book.series.name,
                    ...(book.series.volume !== undefined ? { volume: book.series.volume } : {}),
                  },
                }
              : {}),
            ...(cover ? { coverUrl: cover } : {}),
            ...(book.isbn13 && isHeldFormat(book.format, args.format ?? undefined)
              ? { isbn13: book.isbn13 }
              : {}),
            ...(book.genre ? { genre: book.genre } : {}),
          },
          { kind: 'friend', friendId: args.userId, ...(name ? { label: name } : {}) },
        ),
      )
    },
  }),

  setWishRecommendation: t.field({
    type: WishType,
    description:
      'Record who recommended a book wished for and what they said of it, replacing any ' +
      'recommendation already there. Passing null, or one with neither a name nor a ' +
      'comment, clears it. The book takes it once the library holds the story. ' +
      '`NOT_FOUND` when the reader has no wish by that id.',
    args: {
      id: t.arg({ type: 'WishId', required: true }),
      recommendation: t.arg({ type: RecommendationInput, required: false }),
    },
    resolve: async (_root, { id, recommendation }, context) => {
      const result = await WishCommand.recommend(
        context.userId,
        id,
        recommendation
          ? {
              recommenderName: recommendation.recommenderName ?? undefined,
              comment: recommendation.comment ?? undefined,
            }
          : undefined,
      )
      return match(result)
        .with('not-found', () => notFound('No such wish'))
        .otherwise((wish) => wish)
    },
  }),

  removeWish: t.boolean({
    description: 'Drop a wish. False when the reader has none by that id.',
    args: { id: t.arg({ type: 'WishId', required: true }) },
    resolve: (_root, { id }, context) => WishUseCase.remove(context.userId, id),
  }),
}))
