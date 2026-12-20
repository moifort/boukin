import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { primalHunterVolumeCorrected } = await import(
  '~/system/migration/migrations/081-primal-hunter-volume-corrected'
)

let fake = resetFakeFirestore()
const migrate = () => primalHunterVolumeCorrected.migrate({ db: fakeDb() as never })

const SERIES = 'primal-hunter--zogarth--audio~fr'

const recording = (id: string, audibleAsin: string, volume: number) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    title: 'Primal Hunter. Une aventure de LitRPG',
    audibleAsin,
    series: { id: SERIES, name: 'Primal Hunter', volume, kind: 'main' },
  })

const report = (id: string, fields: Record<string, unknown> = {}) =>
  fake.seed('data-reports', id, {
    userId: 'reader',
    problem: 'other',
    place: 'discovery',
    status: 'open',
    reportedAt: new Date('2026-12-19T22:45:16Z'),
    book: { title: 'Primal Hunter. Une aventure de LitRPG', authors: ['Zogarth'] },
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 81: Primal Hunter volume corrected', () => {
  test('moves the misfiled recording to its volume and closes the report', async () => {
    recording('tome-2', 'B0DW94MXZ8', 2)
    recording('tome-3', 'B0DW94RXS2', 2)
    report('r')

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'tome-3')?.series).toMatchObject({ id: SERIES, volume: 3 })
    expect(fake.data('books', 'tome-2')?.series).toMatchObject({ volume: 2 })
    expect(fake.data('data-reports', 'r')).toMatchObject({ status: 'fixed', userId: 'reader' })
    expect(fake.data('data-reports', 'r')?.verdict).toContain('volume 3')
    expect(fake.data('data-reports', 'r')?.handledAt).toBeInstanceOf(Date)
  })

  test('leaves a volume a reader changed since the night read it', async () => {
    recording('tome-3', 'B0DW94RXS2', 4)

    await migrate()

    expect(fake.data('books', 'tome-3')?.series).toMatchObject({ volume: 4 })
  })

  test('leaves the other reports open', async () => {
    report('olympus', { book: { title: 'OLYMPUS', authors: ['Gabriel Kerguelen'] } })
    report('later', { reportedAt: new Date('2026-12-21T08:00:00Z') })
    report('closed', { status: 'dismissed' })

    await migrate()

    expect(fake.data('data-reports', 'olympus')).toMatchObject({ status: 'open' })
    expect(fake.data('data-reports', 'olympus')?.verdict).toBeUndefined()
    expect(fake.data('data-reports', 'later')).toMatchObject({ status: 'open' })
    expect(fake.data('data-reports', 'closed')?.verdict).toBeUndefined()
  })

  test('a second run writes nothing', async () => {
    recording('tome-3', 'B0DW94RXS2', 2)
    report('r')

    await migrate()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
