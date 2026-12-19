import type { DataReport } from '~/domain/data-report/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import { deleteAllOwnedBy, genericDataConverter } from '~/utils/firestore'

// Flat, apart from the books and releases a report is about: those name no
// reader, or belong to another one. Random ids, since a reader may report one
// page several times.
const reports = () =>
  db().collection('data-reports').withConverter(genericDataConverter<DataReport>())

export const save = async (report: DataReport): Promise<void> => {
  await reports().doc().set(report)
}

export const removeAllByUser = (userId: UserId): Promise<void> =>
  deleteAllOwnedBy(reports(), userId)
