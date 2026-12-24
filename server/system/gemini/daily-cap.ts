import { todayOf } from '~/domain/shared/release-date'
import { takeDailyCall } from '~/system/gemini/repository'
import { createLogger } from '~/system/logger'

const logger = createLogger('ai-cap')

/** Whether a paid step may call the model once more today: each call takes one
 *  of the step's `cap` for the day. Past it, the step logs an error, which the
 *  daily health pass reports, and the caller goes without. */
export const withinDailyCap = async (step: string, cap: number, now = new Date()) => {
  const taken = await takeDailyCall(step, todayOf(now), cap)
  if (!taken) logger.error('daily AI cap reached', { step, cap })
  return taken
}
