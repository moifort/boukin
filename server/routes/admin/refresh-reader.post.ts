import { z } from 'zod'
import { AnalyticsUseCase } from '~/domain/analytics/use-case'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import { UserId } from '~/domain/shared/primitives'

const Body = z.object({ userId: z.string(), quietSince: z.coerce.date() })

/** One reader's home and Découvrir worked out again, called by the Cloud Tasks
 *  queue `reader-refresh` about a minute after they last changed their library:
 *  their next opening reads what is kept instead of working it out.
 *
 *  Idempotent: what is fresh already is left alone, so a task run twice, or
 *  after the reader opened the app themselves, does nothing. */
export default defineEventHandler(async (event) => {
  const { userId: id, quietSince } = Body.parse(await readBody(event))
  const userId = UserId(id)
  const discovery = await DiscoveryUseCase.refreshReader(userId, quietSince)
  if (discovery === 'superseded') return { outcome: 'superseded' }
  return { ...discovery, dashboard: await AnalyticsUseCase.refresh(userId) }
})
