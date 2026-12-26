import * as repository from '~/domain/series-opinion/infrastructure/repository'
import type { SeriesOpinion } from '~/domain/series-opinion/types'
import type { SagaKey } from '~/domain/series/types'
import type { UserId } from '~/domain/shared/types'

const indexedBySaga = new WeakMap<SeriesOpinion[], Map<SagaKey, SeriesOpinion>>()

export namespace SeriesOpinionQuery {
  export const of = async (userId: UserId, saga: SagaKey): Promise<SeriesOpinion | undefined> =>
    repository.findBy(userId, saga)

  export const all = async (userId: UserId): Promise<SeriesOpinion[]> =>
    repository.findAllByUser(userId)

  /** The reader's saga opinions indexed by saga key: one scan per request,
   *  shared across every row that resolves `seriesRating` and with concurrent
   *  requests in flight. */
  export const bySaga = async (userId: UserId): Promise<Map<SagaKey, SeriesOpinion>> => {
    const list = await all(userId)
    let indexed = indexedBySaga.get(list)
    if (!indexed) {
      indexed = new Map(list.map((opinion) => [opinion.seriesId, opinion]))
      indexedBySaga.set(list, indexed)
    }
    return indexed
  }
}
