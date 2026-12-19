import { make } from 'ts-brand'
import { z } from 'zod'
import type { DataReportNote as DataReportNoteType } from '~/domain/data-report/types'

/** How much a reader may write of a problem: a few sentences. */
export const MAX_REPORT_NOTE_LENGTH = 1000

export const DataReportNote = (value: unknown) => {
  const v = z.string().trim().min(1).max(MAX_REPORT_NOTE_LENGTH).parse(value)
  return make<DataReportNoteType>()(v)
}
