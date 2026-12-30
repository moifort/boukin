import { match, P } from 'ts-pattern'
import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'
import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { AwardUseCase } from '~/domain/award/use-case'
import { BookLanguageEnum } from '~/domain/book/infrastructure/graphql/enums'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import { FriendshipUseCase } from '~/domain/friendship/use-case'
import { ReleaseType } from '~/domain/release/infrastructure/graphql/types'
import type { ReleaseView } from '~/domain/release/types'
import { type DescribeRefusal, ReleaseUseCase } from '~/domain/release/use-case'
import { seriesReferenceOf } from '~/domain/series/primitives'
import { builder } from '~/domain/shared/graphql/builder'
import {
  aiUnavailable,
  badUserInput,
  domainError,
  notFound,
  premiumRequired,
} from '~/domain/shared/graphql/errors'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'
import { SuggestionUseCase } from '~/domain/suggestion/use-case'
import { WishUseCase } from '~/domain/wish/use-case'

const AcclaimedBookReleaseInput = builder.inputType('AcclaimedBookReleaseInput', {
  description: 'An acclaimed book’s edition in one format.',
  fields: (t) => ({
    key: t.string({ required: true, description: 'The book: `AcclaimedBook.key`.' }),
    format: t.field({ type: ReleaseFormatEnum, required: true }),
  }),
})

const AwardWinnerReleaseInput = builder.inputType('AwardWinnerReleaseInput', {
  description: 'An award winner’s edition in one format.',
  fields: (t) => ({
    key: t.string({ required: true, description: 'The novel: `AwardWinner.key`.' }),
    format: t.field({ type: ReleaseFormatEnum, required: true }),
  }),
})

const SuggestionReleaseInput = builder.inputType('SuggestionReleaseInput', {
  description: 'One of the month’s discoveries, in one format.',
  fields: (t) => ({
    id: t.string({ required: true, description: '`Suggestion.id`.' }),
    format: t.field({ type: ReleaseFormatEnum, required: true }),
  }),
})

const SagaVolumeReleaseInput = builder.inputType('SagaVolumeReleaseInput', {
  description: 'A volume a saga’s watch announced, in the edition shown.',
  fields: (t) => ({
    seriesId: t.field({ type: 'SeriesId', required: true }),
    number: t.field({ type: 'VolumeNumber', required: true }),
  }),
})

const FriendWishReleaseInput = builder.inputType('FriendWishReleaseInput', {
  description: 'A book on a friend’s wishlist, as `friendWishes` lists it.',
  fields: (t) => ({
    friendId: t.field({ type: 'UserId', required: true }),
    wishId: t.field({ type: 'WishId', required: true }),
  }),
})

const AuthorWorkReleaseInput = builder.inputType('AuthorWorkReleaseInput', {
  description:
    'A book an author’s page offers to discover, as `booksNotHeld` lists it, or the first ' +
    'volume of a saga `sagasNotHeld` lists, by its `firstVolumeTitle` (its `name` when it ' +
    'has none): its page shows the saga. Also a work the author’s release watch announced, as ' +
    '`upcomingReleases` names it (`source: AUTHOR`), which the bibliography may not list yet.',
  fields: (t) => ({
    authorKey: t.field({ type: 'AuthorKey', required: true }),
    title: t.field({ type: 'BookTitle', required: true }),
    format: t.field({
      type: ReleaseFormatEnum,
      required: false,
      description:
        '`AUDIOBOOK` for a recording the author’s release watch found, described as such. ' +
        'Absent, the book first, then whichever edition the watches found.',
    }),
  }),
})

const NarratorWorkReleaseInput = builder.inputType('NarratorWorkReleaseInput', {
  description:
    'A recording a narrator’s page offers to discover, as `recordingsNotHeld` lists it: ' +
    'its page shows its saga when it belongs to one. Or one `narratorNews` or a release of ' +
    'theirs tells, by the same narrator and title.',
  fields: (t) => ({
    narratorKey: t.field({ type: 'NarratorKey', required: true }),
    title: t.field({ type: 'BookTitle', required: true }),
  }),
})

const EditionInput = builder.inputType('EditionInput', {
  description:
    'A book as a page draws it — a book of the library, a friend’s, a recording, a saga’s ' +
    'annex volume — enough to name its edition.',
  fields: (t) => ({
    title: t.field({ type: 'BookTitle', required: true }),
    author: t.field({ type: 'AuthorName', required: false }),
    format: t.field({ type: ReleaseFormatEnum, required: true }),
    language: t.field({ type: BookLanguageEnum, required: true }),
  }),
})

const ReleaseItemInput = builder.inputType('ReleaseItemInput', {
  description:
    'What a list showed the release as, exactly one of: an edition the reader awaits, an ' +
    'award winner, a book a store chart acclaims, a discovery, a saga’s volume, a book wished for, one a friend wishes for, one an author’s or a narrator’s page offers. The server knows the release from it; the ' +
    'device sends nothing of the book.',
  fields: (t) => ({
    awaitedEditionId: t.field({ type: 'AwaitedEditionId', required: false }),
    awardWinner: t.field({ type: AwardWinnerReleaseInput, required: false }),
    acclaimedBook: t.field({ type: AcclaimedBookReleaseInput, required: false }),
    suggestion: t.field({ type: SuggestionReleaseInput, required: false }),
    sagaVolume: t.field({ type: SagaVolumeReleaseInput, required: false }),
    wishId: t.field({ type: 'WishId', required: false }),
    friendWish: t.field({ type: FriendWishReleaseInput, required: false }),
    authorWork: t.field({ type: AuthorWorkReleaseInput, required: false }),
    narratorWork: t.field({ type: NarratorWorkReleaseInput, required: false }),
  }),
})

const answered = (outcome: ReleaseView | DescribeRefusal | 'not-found') =>
  match(outcome)
    .with('not-found', () => notFound('No such release among what the reader is shown'))
    .with('quota-exhausted', () => domainError('QUOTA_EXHAUSTED', 'Scan allowance is used up'))
    .with('ai-unavailable', aiUnavailable)
    .with('premium-required', premiumRequired)
    .with({ failed: P.string }, ({ failed }) => domainError('SCAN_FAILED', failed))
    .with({ key: P.string }, (view) => view)
    .exhaustive()

builder.mutationFields((t) => ({
  releaseOfEdition: t.field({
    type: 'String',
    description:
      'The shared record of the edition a page draws, kept bare when nobody kept it yet, so ' +
      '`releaseCoverChoices` and `chooseReleaseCover` can pick its cover for every reader. ' +
      'Answers its `Release.key`. Free: one read, at most one write.',
    args: { edition: t.arg({ type: EditionInput, required: true }) },
    resolve: (_root, { edition }) =>
      ReleaseUseCase.editionOf({
        title: edition.title,
        ...(edition.author ? { author: edition.author } : {}),
        format: edition.format,
        language: edition.language,
      }),
  }),

  chooseReleaseCover: t.field({
    type: 'CoverUrl',
    description:
      'Draw a book nobody here holds with the cover the reader picked — one ' +
      '`releaseCoverChoices` offered, or an address they pasted — before any other source, ' +
      'in every list and on every page, for every reader: a shared correction, logged with ' +
      'who made it. A book added from it keeps that cover. Answers the cover now drawn. ' +
      'Free. NOT_FOUND while no page of the release was ever described; ' +
      'COVER_NOT_AN_IMAGE when `url` does not serve an image.',
    args: {
      key: t.arg.string({ required: true, description: '`Release.key`.' }),
      url: t.arg({ type: 'CoverUrl', required: true }),
    },
    resolve: async (_root, args, context) =>
      match(await ReleaseUseCase.chooseCover(context.userId, args.key, args.url))
        .with('not-found', () => notFound('Release not found'))
        .with('not-an-image', () =>
          domainError('COVER_NOT_AN_IMAGE', 'This address does not lead to an image'),
        )
        .with('chosen', () => args.url)
        .exhaustive(),
  }),

  describeReleaseOf: t.field({
    type: ReleaseType,
    description:
      'Describe for its page a book a list shows — an edition awaited, an award winner, a ' +
      'discovery, a saga’s volume, a book wished for, by the reader or a friend, one an author’s page offers — as a scan describes one: the web-grounded model fills in ' +
      'its summary, genre, pages and publisher, and Audible the narrators and running time ' +
      'of a recording. About ten seconds the first time. Answers the release as every list ' +
      'and its page now draw it.\n\n' +
      'Kept in the release for every reader, for sixty days: the call is paid once and ' +
      'spends nobody’s scan. Refused with `QUOTA_EXHAUSTED` when the reader’s allowance is ' +
      'used up and nobody described it yet, `SCAN_FAILED` (`AI_UNAVAILABLE` while the AI is ' +
      'out of credit) when the model call errors, `NOT_FOUND` for a release the reader is ' +
      'not shown.',
    args: { item: t.arg({ type: ReleaseItemInput, required: true }) },
    resolve: async (_root, { item }, context) => {
      const language = await languageOfReader(context)
      const named = [
        item.awaitedEditionId,
        item.awardWinner,
        item.acclaimedBook,
        item.suggestion,
        item.sagaVolume,
        item.wishId,
        item.friendWish,
        item.authorWork,
        item.narratorWork,
      ]
      if (named.filter((one) => one != null).length !== 1)
        return badUserInput('Name exactly one item')
      if (item.awaitedEditionId)
        return answered(
          await AwaitedEditionUseCase.describe(context.userId, item.awaitedEditionId, language),
        )
      if (item.awardWinner)
        return answered(
          await AwardUseCase.describe(
            context.userId,
            item.awardWinner.key,
            item.awardWinner.format,
            language,
          ),
        )
      if (item.acclaimedBook)
        return answered(
          await AcclaimedUseCase.describe(
            context.userId,
            item.acclaimedBook.key,
            item.acclaimedBook.format,
            language,
          ),
        )
      if (item.suggestion)
        return answered(
          await SuggestionUseCase.describe(
            context.userId,
            item.suggestion.id,
            item.suggestion.format,
            language,
          ),
        )
      if (item.wishId)
        return answered(await WishUseCase.describe(context.userId, item.wishId, language))
      if (item.friendWish)
        return answered(
          await FriendshipUseCase.describeWish(
            context.userId,
            item.friendWish.friendId,
            item.friendWish.wishId,
            language,
          ),
        )
      if (item.authorWork)
        return answered(
          await ReleaseUseCase.describeAuthorWork(
            context.userId,
            item.authorWork.authorKey,
            item.authorWork.title,
            language,
            new Date(),
            item.authorWork.format ?? undefined,
          ),
        )
      if (item.narratorWork)
        return answered(
          await ReleaseUseCase.describeNarratorWork(
            context.userId,
            item.narratorWork.narratorKey,
            item.narratorWork.title,
            language,
          ),
        )
      const volume = item.sagaVolume
      if (!volume) return badUserInput('Name exactly one item')
      const { saga, language: edition } = seriesReferenceOf(volume.seriesId)
      if (!edition) return badUserInput('The series id names no edition')
      return answered(
        await DiscoveryUseCase.describeVolume(
          context.userId,
          { saga, language: edition, number: volume.number },
          language,
        ),
      )
    },
  }),
}))
