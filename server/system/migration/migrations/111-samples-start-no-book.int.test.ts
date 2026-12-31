import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { Timestamp } from 'firebase-admin/firestore'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { samplesStartNoBook } =
  await import('~/system/migration/migrations/111-samples-start-no-book')

const SAMPLED = new Date('2026-06-07T20:39:40.783Z')
const BOUGHT = new Date('2026-12-29T20:29:35.468Z')
const LATER = new Date('2026-12-30T20:00:00.000Z')

let fake = resetFakeFirestore()
const migrate = () => samplesStartNoBook.migrate({ db: fakeDb() as never })

const book = (id: string, overrides: Record<string, unknown> = {}) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    title: id,
    status: 'reading',
    addedAt: BOUGHT,
    startedAt: BOUGHT,
    statusChangedAt: BOUGHT,
    listenedAt: SAMPLED,
    listenedMinutes: 1,
    shelvedAt: SAMPLED,
    ...overrides,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'fr' })
})

describe('migration 111: samples start no book', () => {
  test('puts a book only sampled before its purchase on the pile, the day it was bought', async () => {
    book('sampled', { listeningRank: 2 })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    const sampled = fake.data('books', 'sampled')
    expect(sampled?.status).toBe('to-read')
    expect(sampled?.shelvedAt).toEqual(BOUGHT)
    expect(sampled).not.toHaveProperty('startedAt')
    expect(sampled).not.toHaveProperty('listeningRank')
    expect(fake.data('analytics', 'reader')?.stale).toBe(true)
    expect(fake.data('discovery-library-changes', 'reader')).toBeDefined()
    expect(fake.data('users', 'reader')?.libraryVersion).toBeString()
  })

  test('leaves the books the reader opened', async () => {
    book('heard since', { listenedAt: LATER })
    book('well into', { listenedMinutes: 5 })
    book('started by hand', { startedAt: LATER, statusChangedAt: LATER })
    book('read', { status: 'read', finishedAt: LATER })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('users', 'reader')?.libraryVersion).toBeUndefined()
  })

  test('reads the dates as Firestore hands them, as Timestamps', async () => {
    const bought = Timestamp.fromDate(BOUGHT)
    book('sampled', {
      addedAt: bought,
      startedAt: bought,
      statusChangedAt: bought,
      listenedAt: Timestamp.fromDate(SAMPLED),
    })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('books', 'sampled')?.status).toBe('to-read')
  })

  // The database with something happening right before a transaction opens.
  const racing = (before: () => void) => {
    const db = fakeDb()
    return new Proxy(db, {
      get: (target, key) =>
        key === 'runTransaction'
          ? (work: never) => {
              before()
              return target.runTransaction(work)
            }
          : Reflect.get(target, key),
    }) as never
  }

  test('leaves a book opened since the read as the reader made it', async () => {
    book('sampled')
    const db = racing(() => book('sampled', { listenedAt: LATER, listenedMinutes: 30 }))

    expect(await samplesStartNoBook.migrate({ db })).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('books', 'sampled')?.status).toBe('reading')
  })

  test('marks the readers already written stale when cut short', async () => {
    book('first')
    book('second')
    let calls = 0
    const db = racing(() => {
      calls++
      if (calls === 2) throw new Error('ABORTED')
    })

    await expect(samplesStartNoBook.migrate({ db })).rejects.toThrow('ABORTED')
    expect(fake.data('analytics', 'reader')?.stale).toBe(true)
  })

  test('writes nothing on a second run', async () => {
    book('sampled')
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
