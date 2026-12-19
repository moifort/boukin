import * as repository from '~/domain/acclaimed/infrastructure/repository'
import type { AcclaimedChart, AcclaimedKey } from '~/domain/acclaimed/types'
import type { UserId } from '~/domain/shared/types'

export namespace AcclaimedQuery {
  /** The charts kept, by id: one read each. */
  export const chartsByIds = (ids: readonly string[]): Promise<AcclaimedChart[]> =>
    repository.findChartsByIds(ids)

  /** The books the reader turned down. */
  export const dismissedKeys = async (userId: UserId): Promise<Set<AcclaimedKey>> =>
    new Set((await repository.findDismissals(userId)).map((dismissal) => dismissal.key))
}
