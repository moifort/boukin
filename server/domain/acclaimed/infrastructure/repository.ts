import type { AcclaimedChart, AcclaimedDismissal } from '~/domain/acclaimed/types'
import { db } from '~/system/firebase'
import { genericDataConverter, withoutAbsentFields } from '~/utils/firestore'
import { oneDocumentPerUserAndKey } from '~/utils/user-documents'

// Shared, naming nobody: one document per store chart, written whole by the
// chart pass once a month — fourteen in all.
const charts = () =>
  db().collection('acclaimed-charts').withConverter(genericDataConverter<AcclaimedChart>())

export const findChartsByIds = async (ids: readonly string[]): Promise<AcclaimedChart[]> => {
  if (ids.length === 0) return []
  const docs = await db().getAll(...ids.map((id) => charts().doc(id)))
  return docs.flatMap((doc) => (doc.exists ? [doc.data() as AcclaimedChart] : []))
}

export const saveChart = async (chart: AcclaimedChart): Promise<void> => {
  await charts()
    .doc(chart.id)
    .set(withoutAbsentFields({ ...chart, books: chart.books.map(withoutAbsentFields) }))
}

// Private: one document per reader and book turned down.
const dismissals = oneDocumentPerUserAndKey({
  collection: () =>
    db()
      .collection('acclaimed-dismissals')
      .withConverter(genericDataConverter<AcclaimedDismissal>()),
  keyOf: (dismissal) => dismissal.key,
})

export const {
  findAllByUser: findDismissals,
  save: saveDismissal,
  remove: removeDismissal,
  removeAllByUser,
} = dismissals
