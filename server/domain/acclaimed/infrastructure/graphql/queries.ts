import { AcclaimedBookType } from '~/domain/acclaimed/infrastructure/graphql/types'
import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'
import { GenreEnum } from '~/domain/book/infrastructure/graphql/enums'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

builder.queryFields((t) => ({
  acclaimedBooks: t.field({
    type: [AcclaimedBookType],
    description:
      'Découvrir’s « Populaires »: the books the store charts of the genres the reader reads ' +
      'most acclaim — rated 4.3 stars or more by more than 500 readers of Goodreads or ' +
      'Amazon, or else 100 of Audible’s listeners, the book itself, no later volume — in the ' +
      'app’s language, that the reader neither keeps nor turned down, one genre after the ' +
      'other, ten at most. Other genres, drawn for the reader and the month, complete a list ' +
      'short of ten.\n\n' +
      'With a genre: the books its own chart acclaims, twenty at most, whether or not the ' +
      'reader reads it. Empty for a genre no chart answers for.',
    args: {
      genre: t.arg({
        type: GenreEnum,
        required: false,
        description: 'One genre’s chart, for its page, rather than the reader’s own genres.',
      }),
    },
    resolve: async (_root, { genre }, context) => {
      const language = await languageOfReader(context)
      return genre
        ? AcclaimedUseCase.ofGenre(context.userId, genre, language)
        : AcclaimedUseCase.rail(context.userId, language)
    },
  }),
}))
