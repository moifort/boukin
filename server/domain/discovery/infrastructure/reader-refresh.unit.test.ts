import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'

type Task = { name: string; body: unknown; delaySeconds: number; queue: string }
const queued: Task[] = []
let refuses = false
let queue: string | undefined = 'queues/reader-refresh'
const { taskNameOf } = await import('~/system/cloud-tasks')
mock.module('~/system/cloud-tasks', () => ({
  taskNameOf,
  enqueue: async (task: Task) => {
    if (refuses) throw new Error('Cloud Tasks answered 503')
    queued.push(task)
    return 'enqueued'
  },
}))
mock.module('~/system/config', () => ({ config: () => ({ discoveryTasksQueue: queue }) }))

const { queueReaderRefresh, windowEndOf } =
  await import('~/domain/discovery/infrastructure/reader-refresh')

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 22, 10, 0, seconds))

beforeEach(() => {
  queued.length = 0
  refuses = false
  queue = 'queues/reader-refresh'
})

describe('the refresh queued after a change', () => {
  test('is one task for all the changes of a window, run a window after it ends', async () => {
    const reader = 'burst' as UserId
    for (const seconds of [5, 12, 29]) await queueReaderRefresh(reader, at(seconds))

    expect(queued).toHaveLength(1)
    expect(queued[0]).toMatchObject({
      body: { userId: reader, quietSince: at(30).toISOString() },
      delaySeconds: 55,
      queue: 'queues/reader-refresh',
    })
  })

  test('is another task, under another name, for the next window', async () => {
    const reader = 'later' as UserId
    await queueReaderRefresh(reader, at(29))
    await queueReaderRefresh(reader, at(30))

    expect(new Set(queued.map((task) => task.name)).size).toBe(2)
    expect(windowEndOf(at(30))).toEqual(at(60))
  })

  test('never fails the mutation, and is asked again after a refusal', async () => {
    const reader = 'refused' as UserId
    refuses = true
    await queueReaderRefresh(reader, at(1))
    refuses = false
    await queueReaderRefresh(reader, at(2))

    expect(queued).toHaveLength(1)
  })

  test('is not asked on a server without the queue', async () => {
    queue = undefined
    await queueReaderRefresh('local' as UserId, at(1))

    expect(queued).toEqual([])
  })
})
