import { AwardSectionType } from '~/domain/award/infrastructure/graphql/types'
import { AwardUseCase } from '~/domain/award/use-case'
import { GenreEnum } from '~/domain/book/infrastructure/graphql/enums'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

builder.queryFields((t) => ({
  awardSections: t.field({
    type: [AwardSectionType],
    description:
      'The novels the latest ceremony of each literary award crowned, one section per ' +
      'genre the reader reads most — three at most, the most read first — in one format, with where their ' +
      'edition stands in the app’s language. A novel two genres’ awards crowned is in ' +
      'one section only: the genre whose own award crowned it, else the one read most. ' +
      'Empty when the reader reads no genre with awards enough.\n\n' +
      'With a genre: its section alone, whether or not the reader reads it, or nothing.',
    args: {
      format: t.arg({ type: ReleaseFormatEnum, required: true }),
      genre: t.arg({
        type: GenreEnum,
        required: false,
        description: 'One genre’s awards, for its page, rather than the reader’s own genres.',
      }),
    },
    resolve: async (_root, { format, genre }, context) => {
      const language = await languageOfReader(context)
      return genre
        ? AwardUseCase.sectionOf(context.userId, genre, format, language)
        : AwardUseCase.sections(context.userId, format, language)
    },
  }),
}))
