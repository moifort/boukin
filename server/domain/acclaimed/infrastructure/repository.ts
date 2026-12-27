import type { AcclaimedChart, AcclaimedDismissal } from '~/domain/acclaimed/types'
import { db } from '~/system/firebase'
import { evictFromRequestCache } from '~/system/request-cache'
import {
  findDocumentsPerRequest,
  genericDataConverter,
  withoutAbsentFields,
} from '~/utils/firestore'
import { oneDocumentPerUserAndKey } from '~/utils/user-documents'

// Shared, naming nobody: one document per store chart, written whole by the
// monthly pass — eighteen in all.
const charts = () =>
  db().collection('acclaimed-charts').withConverter(genericDataConverter<AcclaimedChart>())

const chartCacheKey = (id: string) => `acclaimed-chart:${id}`

export const findChartsByIds = (ids: readonly string[]): Promise<AcclaimedChart[]> =>
  findDocumentsPerRequest(charts(), ids, chartCacheKey)

export const saveChart = async (chart: AcclaimedChart): Promise<void> => {
  await charts()
    .doc(chart.id)
    .set(withoutAbsentFields({ ...chart, books: chart.books.map(withoutAbsentFields) }))
  evictFromRequestCache(chartCacheKey(chart.id))
}

// Private: one document per reader and book turned down, read once per
// request: « Populaires » and the month's discoveries both leave them out.
const dismissals = oneDocumentPerUserAndKey({
  collection: () =>
    db()
      .collection('acclaimed-dismissals')
      .withConverter(genericDataConverter<AcclaimedDismissal>()),
  keyOf: (dismissal) => dismissal.key,
  cacheTag: 'acclaimed-dismissals',
})

export const {
  findAllByUser: findDismissals,
  save: saveDismissal,
  remove: removeDismissal,
  removeAllByUser,
} = dismissals
