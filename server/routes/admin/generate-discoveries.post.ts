import { SuggestionUseCase } from '~/domain/suggestion/use-case'

/** The first of the month's discoveries pass, called by Cloud Scheduler: the
 *  month's selection made through the night for a few readers a run who had one
 *  before, each told once it is, from ten in the morning. Always answers 200
 *  with the counts: a reader whose generation failed is logged, and the next
 *  run takes the others. */
export default defineEventHandler(async () => SuggestionUseCase.generateForEveryReader())
