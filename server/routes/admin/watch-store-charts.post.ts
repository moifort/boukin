import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'

/** The chart pass, called daily by Cloud Scheduler: each store chart not yet
 *  read this month read again, what it acclaims kept for « Populaires ». No
 *  model is called. Always answers 200 with the counts: a chart Amazon turns
 *  away keeps what it held and is asked again the next day. */
export default defineEventHandler(() => AcclaimedUseCase.watchCharts())
