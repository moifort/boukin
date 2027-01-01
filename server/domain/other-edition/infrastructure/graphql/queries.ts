import { OtherEditionType } from '~/domain/other-edition/infrastructure/graphql/types'
import { OtherEditionUseCase } from '~/domain/other-edition/use-case'
import { builder } from '~/domain/shared/graphql/builder'

builder.queryField('bookOtherEdition', (t) =>
  t.field({
    type: OtherEditionType,
    nullable: true,
    description:
      'Where a book of the library is sold in its other format: the recording of a book on ' +
      'Audible, the printed book of a recording on Amazon. Looked up once for every reader in ' +
      'free catalogues. Asked by the page once open, so the page never waits on one. Null when ' +
      'nobody sells it, when the reader already holds it, on a drawn story, or when the book is ' +
      'not theirs.',
    args: { id: t.arg({ type: 'BookId', required: true }) },
    resolve: async (_root, args, context) =>
      (await OtherEditionUseCase.of(context.userId, args.id)) ?? null,
  }),
)
