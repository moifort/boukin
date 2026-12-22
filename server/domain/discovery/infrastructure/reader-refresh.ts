import type { UserId } from '~/domain/shared/types'
import { enqueue, taskNameOf } from '~/system/cloud-tasks'
import { config } from '~/system/config'
import { createLogger } from '~/system/logger'

const logger = createLogger('discovery')

/** A reader changes their library in bursts — ten ratings in a row. Every
 *  change of one window shares one task, which runs a window later and leaves
 *  the work to the next one's when the reader was still at it. */
const WINDOW_MS = 30_000

/** The mutation waits on the queue's answer: never long. */
const QUEUE_TIMEOUT_MS = 2_000

const MAX_REMEMBERED_READERS = 512

/** The window this instance last queued a task for, by reader: the other
 *  changes of that window ask the queue nothing. */
const lastQueued = new Map<UserId, number>()

/** The end of the window a change falls in. */
export const windowEndOf = (changedAt: Date): Date =>
  new Date((Math.floor(changedAt.getTime() / WINDOW_MS) + 1) * WINDOW_MS)

/** Have the reader's stale screens worked out again once they stopped changing
 *  their library. Best effort: without the task, their next opening or the
 *  hourly pass does the work. */
export const queueReaderRefresh = async (userId: UserId, changedAt: Date): Promise<void> => {
  const { discoveryTasksQueue: queue } = config()
  if (!queue) return
  const quietSince = windowEndOf(changedAt)
  if (lastQueued.get(userId) === quietSince.getTime()) return
  lastQueued.delete(userId)
  lastQueued.set(userId, quietSince.getTime())
  if (lastQueued.size > MAX_REMEMBERED_READERS)
    lastQueued.delete(lastQueued.keys().next().value as UserId)
  try {
    await enqueue({
      name: taskNameOf('reader-refresh', userId, quietSince.toISOString()),
      path: '/admin/refresh-reader',
      body: { userId, quietSince: quietSince.toISOString() },
      delaySeconds: (quietSince.getTime() + WINDOW_MS - changedAt.getTime()) / 1000,
      now: changedAt,
      queue,
      timeoutMs: QUEUE_TIMEOUT_MS,
    })
  } catch (error) {
    lastQueued.delete(userId)
    logger.info('reader refresh not queued', { error, userId })
  }
}
