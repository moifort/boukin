import { AcclaimedKey } from '~/domain/acclaimed/primitives'
import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { badUserInput } from '~/domain/shared/graphql/errors'

const parseAcclaimedKey = (key: string) => {
  try {
    return AcclaimedKey(key)
  } catch {
    return badUserInput('Invalid acclaimed book key')
  }
}

builder.mutationFields((t) => ({
  dismissAcclaimedBook: t.boolean({
    description:
      '"Pas intéressé" on an acclaimed book: it leaves the reader’s « Populaires », in every ' +
      'format, until `reconsiderAcclaimedBook`.',
    args: { key: t.arg.string({ required: true, description: '`AcclaimedBook.key`.' }) },
    resolve: async (_root, { key }, context) => {
      await AcclaimedUseCase.dismiss(context.userId, parseAcclaimedKey(key))
      return true
    },
  }),
  reconsiderAcclaimedBook: t.boolean({
    description: 'A dismissal taken back: the acclaimed book is listed again.',
    args: { key: t.arg.string({ required: true, description: '`AcclaimedBook.key`.' }) },
    resolve: async (_root, { key }, context) => {
      await AcclaimedUseCase.reconsider(context.userId, parseAcclaimedKey(key))
      return true
    },
  }),
}))
