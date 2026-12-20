/** One volume a reader's report proved misfiled, keyed by the recording's
 *  public Audible ASIN within its saga: never by reader or record. */
export type VolumeCorrection = {
  /** `series.id` of the books concerned. */
  seriesId: string
  audibleAsin: string
  /** The volume the night read: replaced only while it still holds. */
  from: number
  to: number
}

/** Primal Hunter's French recording (Lizzie): tome 2 came out in April 2025,
 *  tome 3 in August 2025 (play.google.com and amazon.com listings,
 *  lizzie.audio). The series catalogue gives tome 3 the cover of B0DW94RXS2
 *  (51vhT5S1T-L) and the 2025-08-28 release, yet the import filed that
 *  recording at volume 2, next to the real tome 2 (B0DW94MXZ8). */
export const VOLUME_CORRECTIONS: VolumeCorrection[] = [
  {
    seriesId: 'primal-hunter--zogarth--audio~fr',
    audibleAsin: 'B0DW94RXS2',
    from: 2,
    to: 3,
  },
]

/** The reports this migration answers, selected by what they say of the
 *  page, never by document or reader. */
export type ReportAnswer = {
  problem: string
  title: string
  authors: string[]
  status: 'fixed' | 'dismissed'
  verdict: string
}

export const REPORT_ANSWERS: ReportAnswer[] = [
  {
    problem: 'other',
    title: 'Primal Hunter. Une aventure de LitRPG',
    authors: ['Zogarth'],
    status: 'fixed',
    verdict:
      'The French recording of tome 3 (B0DW94RXS2) was filed at volume 2 beside tome 2; it now sits at volume 3.',
  },
]

/** When the night read the reports: a report filed later is not answered. */
export const READ_AT = '2026-12-20T12:00:00Z'
