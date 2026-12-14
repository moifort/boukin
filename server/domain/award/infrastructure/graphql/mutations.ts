import { AwardWorkKey } from '~/domain/award/primitives'
import { AwardUseCase } from '~/domain/award/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { badUserInput } from '~/domain/shared/graphql/errors'

const parseAwardWorkKey = (key: string) => {
  try {
    return AwardWorkKey(key)
  } catch {
    return badUserInput('Invalid award winner key')
  }
}

builder.mutationFields((t) => ({
  dismissAwardWinner: t.boolean({
    description:
      '"Pas intéressé" on an award winner: it leaves the reader’s lists, in every format, ' +
      'until `reconsiderAwardWinner`.',
    args: { key: t.arg.string({ required: true, description: '`AwardWinner.key`.' }) },
    resolve: async (_root, { key }, context) => {
      await AwardUseCase.dismiss(context.userId, parseAwardWorkKey(key))
      return true
    },
  }),
  reconsiderAwardWinner: t.boolean({
    description: 'A dismissal taken back: the winner is listed again.',
    args: { key: t.arg.string({ required: true, description: '`AwardWinner.key`.' }) },
    resolve: async (_root, { key }, context) => {
      await AwardUseCase.reconsider(context.userId, parseAwardWorkKey(key))
      return true
    },
  }),
}))
