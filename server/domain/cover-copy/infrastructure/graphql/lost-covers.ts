import type { ApolloServerPlugin } from '@apollo/server'
import { drawFromCopies } from '~/domain/cover-copy/business-rules'
import { CoverCopyQuery, serverUrl } from '~/domain/cover-copy/query'
import type { GraphQLContext } from '~/domain/shared/graphql/builder'

/** Every image whose source is gone, drawn from its copy: done once, on the
 *  answer as it leaves, rather than in the thirty fields that carry a cover or a
 *  face, where a field added later would be forgotten. Nothing is walked while
 *  no image is lost. The list is asked for as the operation starts, so the first
 *  one of an instance does not wait on it. */
export const lostCoversDrawnFromCopies: ApolloServerPlugin<GraphQLContext> = {
  requestDidStart: async () => {
    const asked = CoverCopyQuery.lost()
    return {
      willSendResponse: async ({ response }) => {
        const lost = await asked
        if (lost.size === 0 || response.body.kind !== 'single') return
        drawFromCopies(response.body.singleResult.data, lost, serverUrl())
      },
    }
  },
}
