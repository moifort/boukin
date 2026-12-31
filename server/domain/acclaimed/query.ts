import { STORE_CHARTS } from '~/domain/acclaimed/business-rules'
import * as repository from '~/domain/acclaimed/infrastructure/repository'
import type { AcclaimedChart, AcclaimedKey } from '~/domain/acclaimed/types'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'

export namespace AcclaimedQuery {
  /** The charts kept, by id, served from the compact `acclaimed-charts-index/current`. */
  export const chartsByIds = (ids: readonly string[]): Promise<AcclaimedChart[]> =>
    repository.findChartsByIds(ids)

  /** Authoritative chart docs directly from `acclaimed-charts`, for the monthly pass. */
  export const chartsDirectByIds = (ids: readonly string[]): Promise<AcclaimedChart[]> =>
    repository.findChartsDirectByIds(ids)

  /** Every chart kept in a language: one read each, nine in all. */
  export const chartsIn = (language: Language): Promise<AcclaimedChart[]> =>
    chartsByIds(
      STORE_CHARTS.filter((chart) => chart.language === language).map((chart) => chart.id),
    )

  /** The books the reader turned down. */
  export const dismissedKeys = async (userId: UserId): Promise<Set<AcclaimedKey>> =>
    new Set((await repository.findDismissals(userId)).map((dismissal) => dismissal.key))
}
