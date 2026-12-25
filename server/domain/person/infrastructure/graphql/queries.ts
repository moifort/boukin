import { KnownPersonType } from '~/domain/person/infrastructure/graphql/types'
import { PersonUseCase } from '~/domain/person/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

builder.queryFields((t) => ({
  people: t.field({
    type: [KnownPersonType],
    description:
      'Everyone the reader may name on a book: who already recommended or gave one, on the ' +
      'shelf or in the wishlist, the most named first, then the friends never named. Empty ' +
      'for a reader with neither. Nothing is asked of the web.',
    resolve: async (_root, _args, { event, userId }) =>
      PersonUseCase.known(userId, await languageOfReader({ event, userId })),
  }),
}))
