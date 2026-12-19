import { AcclaimedBookType } from '~/domain/acclaimed/infrastructure/graphql/types'
import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

builder.queryFields((t) => ({
  acclaimedBooks: t.field({
    type: [AcclaimedBookType],
    description:
      'Découvrir’s « Populaires »: the books the store charts of the genres the reader reads ' +
      'most acclaim — 4.6 stars or more from at least 300 readers, the book itself, no later ' +
      'volume — in the app’s language, that the reader neither keeps nor turned down, one ' +
      'genre after the other, ten at most. Empty when the reader reads no genre enough.',
    resolve: async (_root, _args, context) =>
      AcclaimedUseCase.rail(context.userId, await languageOfReader(context)),
  }),
}))
