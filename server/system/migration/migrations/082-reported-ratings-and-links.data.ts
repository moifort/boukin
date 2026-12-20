import type { PublicRating } from '~/domain/public-rating/types'

/** Public ratings a reader's report proved missing, keyed by the shared
 *  lookup's key (`ratingKeyOf`): Amazon's French search pages turned the
 *  lookup away on 2026-12-20 and amazon.com answered a page that listed
 *  nothing, kept as « no rating ». amazon.com's search of 2026-12-20 rates
 *  the French editions as below. Written only while the lookup holds none. */
export const FOUND_RATINGS: Record<string, PublicRating> = {
  'princesse-des-glaces--camilla-lackberg--fr': { stars: 4.2, count: 2791 },
  'predicateur--camilla-lackberg--fr': { stars: 4.3, count: 1844 },
}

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
    title: 'La Princesse des glaces',
    authors: ['Camilla Läckberg'],
    status: 'fixed',
    verdict:
      'Amazon answered a search page listing nothing, kept as no rating; the rating is now 4.2 from 2,791 ratings, and an empty page is asked again.',
  },
  {
    problem: 'other',
    title: 'OLYMPUS',
    authors: ['Gabriel Kerguelen'],
    status: 'fixed',
    verdict:
      'The French recording is sold on audible.com alone, which turns French visitors away; a recording the edition’s store never confirmed no longer offers an Audible link.',
  },
]

/** When the reports were read: a report filed later is not answered. */
export const READ_AT = '2026-12-20T14:00:00Z'
