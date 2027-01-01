import { recommendedAs } from '~/domain/awaited-edition/business-rules'
import * as repository from '~/domain/awaited-edition/infrastructure/repository'
import type {
  AwaitedEdition,
  AwaitedEditionId,
  EditionPassState,
  EditionWatch,
} from '~/domain/awaited-edition/types'
import type { Recommendation } from '~/domain/book/types'
import { ReleaseCommand } from '~/domain/release/command'
import type { UserId } from '~/domain/shared/types'

export namespace AwaitedEditionCommand {
  export const save = (awaited: AwaitedEdition): Promise<AwaitedEdition> => repository.save(awaited)

  /** Stop awaiting these editions. Only the reader's own are named, so an id
   *  of somebody else's is simply not found among them. */
  export const remove = (userId: UserId, ids: readonly AwaitedEditionId[]): Promise<void> =>
    repository.remove(userId, ids)

  /** The alert went out, or was passed over: either way, never again.
   *  Undefined when the reader stopped awaiting it meanwhile. */
  export const markNotified = (
    awaited: AwaitedEdition,
    now: Date,
  ): Promise<AwaitedEdition | undefined> =>
    revise(awaited, (stored) => ({ ...stored, notifiedAt: now }))

  /** Rewrite an edition as it is stored now, so what the reader records
   *  meanwhile is kept. Undefined when they stopped awaiting it. */
  export const revise = (
    { userId, id }: AwaitedEdition,
    change: (edition: AwaitedEdition) => AwaitedEdition,
  ): Promise<AwaitedEdition | undefined> => repository.revise(userId, id, change)

  /** Record who recommended the book, or forget them: passing none — or one
   *  that names nobody and says nothing — clears it. */
  export const recommend = async (
    userId: UserId,
    id: AwaitedEditionId,
    recommendation: Recommendation | undefined,
  ): Promise<AwaitedEdition | 'not-found'> =>
    (await repository.revise(userId, id, (stored) => recommendedAs(stored, recommendation))) ??
    'not-found'

  /** What the web says of an edition, beside the descriptions its release
   *  keeps. */
  export const saveWatch = ({
    descriptions: _,
    publicRating: _rating,
    ...watch
  }: EditionWatch): Promise<void> => ReleaseCommand.saveWatch(watch)

  export const deleteAllForUser = (userId: UserId): Promise<void> =>
    repository.removeAllByUser(userId)

  /** What the hourly pass leaves for the next one. */
  export const savePassState = (state: EditionPassState): Promise<void> =>
    repository.savePassState(state)
}
