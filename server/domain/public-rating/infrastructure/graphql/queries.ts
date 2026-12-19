import { BookFormatEnum, BookLanguageEnum } from '~/domain/book/infrastructure/graphql/enums'
import { BookUseCase } from '~/domain/book/use-case'
import { PublicRatingType } from '~/domain/public-rating/infrastructure/graphql/types'
import { PublicRatingUseCase } from '~/domain/public-rating/use-case'
import { builder } from '~/domain/shared/graphql/builder'

builder.queryFields((t) => ({
  bookPublicRating: t.field({
    type: PublicRatingType,
    nullable: true,
    description:
      'What readers make of a book of the library, for the line under its author: what its ' +
      'record holds, else looked up once — Amazon’s search for its title, first author and ' +
      'language, about a second, four at most — and written on the record for good. Asked ' +
      'by the page once open, so the page never waits on a store. Null when the reader ' +
      'does not own the book, or no store rates it.',
    args: { id: t.arg({ type: 'BookId', required: true }) },
    resolve: async (_root, args, context) =>
      (await BookUseCase.publicRatingOf(context.userId, args.id)) ?? null,
  }),
  publicRating: t.field({
    type: PublicRatingType,
    nullable: true,
    description:
      'What readers make of a book, for the line under its author on its page. Named by ' +
      'title, first author and language rather than by a record, so a book the reader does ' +
      'not hold — a wish, a suggestion, a scan being checked — is rated as well as one of ' +
      'theirs. Give the original title and language when the page knows them: a ' +
      "translation then shows what the book's own readers think.\n\n" +
      'Looked up once for every reader and kept for good; the first reader to open a book ' +
      "waits for Amazon's search, about a second, four at most. Null when no store rated a " +
      'book of that title, or none could be asked: the page then draws no line.',
    args: {
      title: t.arg({ type: 'BookTitle', required: true }),
      author: t.arg({ type: 'AuthorName' }),
      language: t.arg({ type: BookLanguageEnum, required: true }),
      format: t.arg({
        type: BookFormatEnum,
        description:
          'AUDIOBOOK asks Audible’s listeners, Amazon’s readers standing in when Audible ' +
          'sells no such recording. Any other, or none, asks Amazon.',
      }),
    },
    resolve: async (_root, args) =>
      (await PublicRatingUseCase.ratingOf({
        title: args.title,
        author: args.author ?? undefined,
        language: args.language,
        audio: args.format === 'audiobook',
      })) ?? null,
  }),
}))
