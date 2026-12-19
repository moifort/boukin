import * as repository from '~/domain/data-report/infrastructure/repository'
import type {
  DataProblem,
  DataReportNote,
  DataReportPlace,
  ReportedBook,
} from '~/domain/data-report/types'
import type { UserId } from '~/domain/shared/types'

export namespace DataReportCommand {
  /** Keep a reader's report for the nightly catch-up. `other` says nothing
   *  without its note: refused bare. */
  export const report = async (
    userId: UserId,
    input: {
      problem: DataProblem
      note?: DataReportNote
      place: DataReportPlace
      book: ReportedBook
    },
    now = new Date(),
  ): Promise<'reported' | 'note-required'> => {
    if (input.problem === 'other' && !input.note) return 'note-required'
    await repository.save({
      userId,
      problem: input.problem,
      ...(input.note ? { note: input.note } : {}),
      place: input.place,
      book: input.book,
      reportedAt: now,
      status: 'open',
    })
    return 'reported'
  }

  /** Erase a reader's reports with their account. */
  export const deleteAllForUser = (userId: UserId): Promise<void> =>
    repository.removeAllByUser(userId)
}
