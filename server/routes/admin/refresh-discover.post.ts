import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'

/** Per-hour time budgets so the hourly pass stays near 10–15 s even when a
 *  weekly batch of sagas or editions comes due; deferred items are picked up
 *  an hour later, with projections always given a few seconds to refresh. */
const EDITIONS_BUDGET_MS = 6_000
const WATCH_BUDGET_MS = 10_000
const PROJECTIONS_BUDGET_MS = 14_000

/** The hourly Découvrir pass, called by Cloud Scheduler: first every edition a
 *  reader awaits whose watch is never looked up or a week old, then every
 *  reader's sagas worked out again once a day, then every saga anybody follows
 *  looked up on the web once a week, the ones never looked up first, until the
 *  budget is spent — one budget for both, from the start of the run. What is
 *  found is written into the sagas' catalogues. Last, the Découvrir tabs it
 *  changed, and the ones the new day made stale, are worked out again.
 *
 *  Always answers 200 with the counts, like the Audible sync: one failure is
 *  logged, and a retry would re-run everybody for it. */
export default defineEventHandler(async () => {
  const now = new Date()
  const startedAt = Date.now()
  const { changedReaders: awaiting, ...editions } = await AwaitedEditionUseCase.watchDue(
    now,
    EDITIONS_BUDGET_MS,
    startedAt,
  )
  const { changedReaders: following, ...sagas } = await DiscoveryUseCase.watchDueSagas(
    now,
    WATCH_BUDGET_MS,
    startedAt,
  )
  const projections = await DiscoveryUseCase.refreshProjections(
    [...awaiting, ...following],
    now,
    PROJECTIONS_BUDGET_MS,
    startedAt,
  )
  return { ...sagas, editions, projections }
})
