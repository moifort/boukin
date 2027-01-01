import type { ApolloServerPlugin } from '@apollo/server'
import { Kind, type OperationDefinitionNode } from 'graphql'
import { DiscoveryCommand } from '~/domain/discovery/command'
import { queueReaderRefresh } from '~/domain/discovery/infrastructure/reader-refresh'
import type { GraphQLContext } from '~/domain/shared/graphql/builder'
import { createLogger } from '~/system/logger'
import { clientBuildOf, userAgentOf } from '~/utils/client-build'

const logger = createLogger('discovery')

/** The mutations that change nothing a Découvrir tab is drawn from: devices,
 *  friends, the account's look, the lookups that only answer, the player.
 *  Any other one marks the reader's projections stale — one forgotten here
 *  only costs a tab worked out again, but the player sends a position about
 *  every minute, and each used to make the next opening work the tab out
 *  again. `saveAudiblePosition` tells Découvrir itself when a position moves
 *  a status. `lookUpDiscovery` keeps the projection it works out itself, and
 *  `deleteAccount` must not leave a document behind. `describeReleaseOf` tells
 *  Découvrir itself when it drew a volume's or an author's work's cover. An
 *  author's heart is not one of them: it has the author watched. */
const LEAVE_DISCOVERY_ALONE = new Set([
  'acceptFriendInvitation',
  'audibleFairPlayKey',
  'audibleWidevineKey',
  'blockReader',
  'changeAvatar',
  'completeAudibleLogin',
  'completeKindleLogin',
  'completeOnboarding',
  'correctInfluencer',
  'deleteAccount',
  'describeDetectedBook',
  'describeRelease',
  'describeReleaseOf',
  'detectBooks',
  'detectShelf',
  'disconnectAudible',
  'disconnectKindle',
  'dismissHomePrompt',
  'dismissRecommendation',
  'inviteFriend',
  'inviteFriendOfFriend',
  'lookUpDiscovery',
  'previewGoodreadsExport',
  'recommendBook',
  'refuseFriendInvitation',
  'registerDevice',
  'releaseOfEdition',
  'removeFriend',
  'reportDataError',
  'saveAudiblePosition',
  'scanBook',
  'scanLink',
  'scanSeriesVolume',
  'scanTitle',
  'searchTitle',
  'setAlert',
  'setAudibleAutoSync',
  'setBookGift',
  'setInfluencerFavorite',
  'setKindleAutoSync',
  'setWishRecommendation',
  'startAudibleLogin',
  'startAudiblePlayback',
  'startKindleLogin',
  'syncEntitlement',
  'syncPlayEntitlement',
  'unblockReader',
  'unregisterDevice',
])

const rootFieldsOf = (operation: OperationDefinitionNode) =>
  operation.selectionSet.selections.flatMap((selection) =>
    selection.kind === Kind.FIELD ? [selection.name.value] : ['(fragment)'],
  )

/** After a reader's mutation, before its answer leaves: the projections of
 *  their Découvrir tab are stale, so the next opening works the tab out again
 *  rather than read rows the mutation outdated. Marked even when the mutation
 *  failed part way: what it wrote before failing counts. A task is queued beside
 *  it to work them out once the reader is done, ahead of that opening — skipped
 *  for end-to-end test runs (`e2eBuild`), which keep mutating and resetting
 *  test accounts and otherwise fill the queue with no-op tasks. */
export const discoveryProjectionInvalidation: ApolloServerPlugin<GraphQLContext> = {
  requestDidStart: async () => ({
    willSendResponse: async ({ operation, contextValue }) => {
      if (operation?.operation !== 'mutation' || !contextValue.userId) return
      if (rootFieldsOf(operation).every((field) => LEAVE_DISCOVERY_ALONE.has(field))) return
      const { userId, event } = contextValue
      const now = new Date()
      const { e2eBuild } = clientBuildOf(userAgentOf(event))
      await Promise.all([
        DiscoveryCommand.recordLibraryChange([userId], now).catch((error) =>
          logger.warn('discovery projection not marked stale', { error }),
        ),
        e2eBuild ? Promise.resolve() : queueReaderRefresh(userId, now),
      ])
    },
  }),
}
