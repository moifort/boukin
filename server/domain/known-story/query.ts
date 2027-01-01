import { type StandIn, standInsOf } from '~/domain/known-story/business-rules'
import * as repository from '~/domain/known-story/infrastructure/repository'
import type { KnownStory } from '~/domain/known-story/types'
import type { UserId } from '~/domain/shared/types'

export namespace KnownStoryQuery {
  export const byUser = (userId: UserId): Promise<KnownStory[]> => repository.findAllByUser(userId)

  /** The stories known as books the reader would hold, for a list that offers
   *  books to leave them out with the library's. */
  export const standIns = async (userId: UserId): Promise<StandIn[]> =>
    standInsOf(await byUser(userId))
}
