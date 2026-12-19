import { AcclaimedUseCase } from '~/domain/acclaimed/use-case'

/** The monthly chart pass, called by Cloud Scheduler: every store chart of a
 *  genre read again, what it acclaims kept for « Populaires ». No model is
 *  called. Always answers 200 with the counts: a chart Amazon turns away keeps
 *  what it held and is read again the next month. */
export default defineEventHandler(() => AcclaimedUseCase.watchCharts())
