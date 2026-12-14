import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { watchesDatedForAlerts } = await import(
  '~/system/migration/migrations/068-watches-dated-for-alerts'
)

let fake = resetFakeFirestore()
const migrate = () => watchesDatedForAlerts.migrate({ db: fakeDb() as never })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 68: watches dated for alerts', () => {
  test('every watch takes the full days of its volumes or works, once', async () => {
    fake.seed('saga-watches', 'carl--fr', {
      key: 'carl--fr',
      volumes: [
        { number: 1, date: '2024-05-02' },
        { number: 2, date: '2027-02' },
        { number: 3 },
        { number: 4, date: '2024-05-02' },
      ],
    })
    fake.seed('author-watches', 'dinniman--book--fr', {
      key: 'dinniman--book--fr',
      works: [
        { title: 'B', date: '2026-12-01' },
        { title: 'A', date: '2025-01-15' },
      ],
    })
    fake.seed('narrator-watches', 'jeff-hays--fr', { key: 'jeff-hays--fr', works: [] })

    expect(await migrate()).toEqual({ ok: true, transformed: 3 })
    expect(fake.data('saga-watches', 'carl--fr')?.releaseDays).toEqual(['2024-05-02'])
    expect(fake.data('author-watches', 'dinniman--book--fr')?.releaseDays).toEqual([
      '2025-01-15',
      '2026-12-01',
    ])
    expect(fake.data('narrator-watches', 'jeff-hays--fr')?.releaseDays).toEqual([])

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
