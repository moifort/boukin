import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'

/** The monthly chart pass, called by Cloud Scheduler on the 1st: each store
 *  chart not yet read this month read again, what it acclaims kept for
 *  « Populaires ». No model is called. Always answers 200 with the counts: a
 *  chart Amazon turns away twice keeps what it held, and a run forced the same
 *  month asks only the charts still missing. */
export default defineEventHandler(() => AcclaimedUseCase.watchCharts())
