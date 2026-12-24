import {
  FollowedInfluencerType,
  InfluencerOrderEnum,
  InfluencerPortraitChoiceType,
  InfluencerType,
} from '~/domain/influencer/infrastructure/graphql/types'
import { InfluencerUseCase } from '~/domain/influencer/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'
import { objectStore } from '~/system/object-store'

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
  influencerPortraitChoices: t.field({
    type: [InfluencerPortraitChoiceType],
    nullable: true,
    description:
      'The pictures the reader may give an account they scanned a post of: the one drawn ' +
      'now first, then its profile photo on each of its networks that serves one. Free: ' +
      'no model call, one fetch per network. Null for an account they never scanned a ' +
      'post of.',
    args: { name: t.arg({ type: 'PersonName', required: true }) },
    resolve: async (_root, { name }, { event, userId }) => {
      const found = await InfluencerUseCase.portraitChoices(
        userId,
        name,
        await languageOfReader({ event, userId }),
      )
      if (!found) return null
      const current = found.current ? await objectStore().downloadUrl(found.current) : undefined
      return [...(current ? [{ url: current, isCurrent: true }] : []), ...found.choices]
    },
  }),
  influencers: t.field({
    type: [FollowedInfluencerType],
    description:
      'The accounts the reader scanned a post of that recommend one of their books, ' +
      'on the shelf or in the wishlist: the ' +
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
