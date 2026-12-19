import * as repository from '~/domain/acclaimed/infrastructure/repository'
import type { AcclaimedChart, AcclaimedKey } from '~/domain/acclaimed/types'
import type { UserId } from '~/domain/shared/types'

export namespace AcclaimedCommand {
  export const saveChart = (chart: AcclaimedChart): Promise<void> => repository.saveChart(chart)

  /** "Pas intéressé": the book leaves the reader's rail. */
  export const dismiss = async (
    userId: UserId,
    key: AcclaimedKey,
    now = new Date(),
  ): Promise<void> => {
    await repository.saveDismissal({ userId, key, dismissedAt: now })
  }

  /** A dismissal taken back: the book is listed again. */
  export const reconsider = (userId: UserId, key: AcclaimedKey): Promise<void> =>
    repository.removeDismissal(userId, key)

  /** Every book the reader turned down (account deletion). */
  export const deleteAllForUser = (userId: UserId): Promise<void> =>
    repository.removeAllByUser(userId)
}
