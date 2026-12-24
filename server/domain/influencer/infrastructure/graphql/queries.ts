import {
  FollowedInfluencerType,
  InfluencerOrderEnum,
  InfluencerType,
} from '~/domain/influencer/infrastructure/graphql/types'
import { InfluencerUseCase } from '~/domain/influencer/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

builder.queryFields((t) => ({
  influencer: t.field({
    type: InfluencerType,
    nullable: true,
    description:
      'The page of the account a recommendation names, by that name as the book or wish ' +
      'carries it: case and accents set aside. Null when the reader holds neither a ' +
      'screenshot of it nor a book it recommended. An account met on a screenshot is ' +
      'looked up on the web on its first opening, once for every reader in a language.',
    args: {
      name: t.arg({ type: 'PersonName', required: true }),
      waitForCatalogue: t.arg.boolean({
        required: false,
        description:
          '`false` answers at once with what is stored, `awaitingCatalogue` saying a lookup ' +
          'would come next. Defaults to `true`: the answer waits for the lookup.',
      }),
    },
    resolve: async (_root, { name, waitForCatalogue }, { event, userId }) =>
      InfluencerUseCase.page(userId, name, await languageOfReader({ event, userId }), {
        waitForCatalogue: waitForCatalogue ?? true,
      }),
  }),
  influencers: t.field({
    type: [FollowedInfluencerType],
    description:
      'The accounts the reader scanned a post of that recommend one of their books: the ' +
      'Library’s « Influenceurs » list. Nothing is asked of the web.',
    args: { order: t.arg({ type: InfluencerOrderEnum, defaultValue: 'recent' }) },
    resolve: async (_root, { order }, { event, userId }) =>
      InfluencerUseCase.followed(
        userId,
        await languageOfReader({ event, userId }),
        order ?? 'recent',
      ),
  }),
}))
