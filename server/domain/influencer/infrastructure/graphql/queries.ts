import { InfluencerType } from '~/domain/influencer/infrastructure/graphql/types'
import { InfluencerQuery } from '~/domain/influencer/query'
import { builder } from '~/domain/shared/graphql/builder'

builder.queryFields((t) => ({
  influencer: t.field({
    type: InfluencerType,
    nullable: true,
    description:
      'The page of the account a recommendation names, by that name as the book or wish ' +
      'carries it: case and accents set aside. Null when the reader holds neither a ' +
      'screenshot of it nor a book it recommended.',
    args: { name: t.arg({ type: 'PersonName', required: true }) },
    resolve: (_root, { name }, { userId }) => InfluencerQuery.profile(userId, name),
  }),
}))
