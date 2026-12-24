import { match, P } from 'ts-pattern'
import { recommenderKeyOf } from '~/domain/book/primitives'
import { InfluencerCommand } from '~/domain/influencer/command'
import {
  InfluencerAccountInput,
  InfluencerType,
} from '~/domain/influencer/infrastructure/graphql/types'
import { InfluencerUseCase } from '~/domain/influencer/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { domainError, notFound } from '~/domain/shared/graphql/errors'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

builder.mutationFields((t) => ({
  correctInfluencer: t.field({
    type: InfluencerType,
    description:
      'Correct what the web says of an account the reader scanned a post of: its two ' +
      'sentences, its handle on each network, its picture. Omitted fields are left alone; ' +
      'a `biography` passed as null is cleared, `accounts` replaces the whole list. Written ' +
      'into the shared catalogue of the reader’s language, for every reader, and never ' +
      'written over by a later lookup. Free: no model call.\n\n' +
      'Answers the page as `influencer` with `waitForCatalogue: false` would. `NOT_FOUND` ' +
      'for an account the reader never scanned a post of; `PORTRAIT_NOT_AN_IMAGE` when ' +
      '`avatarUrl` does not serve an image.',
    args: {
      name: t.arg({ type: 'PersonName', required: true }),
      biography: t.arg({ type: 'InfluencerBiography', required: false }),
      accounts: t.arg({ type: [InfluencerAccountInput], required: false }),
      avatarUrl: t.arg({
        type: 'PortraitUrl',
        required: false,
        description: 'One `influencerPortraitChoices` offered, or an address the reader pasted.',
      }),
    },
    resolve: async (_root, { name, biography, accounts, avatarUrl }, { userId, event }) =>
      match(
        await InfluencerUseCase.correct(userId, name, await languageOfReader({ event, userId }), {
          // Omitted is left alone; null clears, which the command reads as undefined.
          ...(biography === undefined ? {} : { biography: biography ?? undefined }),
          ...(accounts ? { accounts } : {}),
          ...(avatarUrl ? { avatarUrl } : {}),
        }),
      )
        .with(undefined, () => notFound('Influencer not found'))
        .with('not-an-image', () =>
          domainError('PORTRAIT_NOT_AN_IMAGE', 'This address does not lead to an image'),
        )
        .with(P.not(P.string), (page) => page)
        .exhaustive(),
  }),
  setInfluencerFavorite: t.boolean({
    description:
      'Heart an account, or take the heart back: the reader’s own, never shared. Answers ' +
      'what is now true. One write.',
    args: {
      name: t.arg({ type: 'PersonName', required: true }),
      favorite: t.arg.boolean({ required: true, description: 'True hearts, false takes it back' }),
    },
    resolve: (_root, { name, favorite }, { userId }) =>
      InfluencerCommand.setFavorite(userId, recommenderKeyOf(name), favorite),
  }),
}))
