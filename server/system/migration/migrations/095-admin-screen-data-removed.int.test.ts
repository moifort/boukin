import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { adminScreenDataRemoved } =
  await import('~/system/migration/migrations/095-admin-screen-data-removed')

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => adminScreenDataRemoved.migrate({ db: fakeDb() })

describe('the admin screen data, removed', () => {
  test('deletes the projection and the monthly AI counters', async () => {
    fake.seed('admin-metrics', 'current', { totalUsers: 7 })
    fake.seed('ai-usage', '2026-11', { scans: 12 })
    fake.seed('ai-usage', '2026-12', { scans: 4 })

    expect(await run()).toEqual({ ok: true, transformed: 3 })

    expect(fake.data('admin-metrics', 'current')).toBeNull()
    expect(fake.data('ai-usage', '2026-11')).toBeNull()
    expect(fake.data('ai-usage', '2026-12')).toBeNull()
  })

  test('drops the admin flag and keeps the rest of the profile', async () => {
    fake.seed('users', 'maker', { userId: 'maker', firstName: 'Thibaut', admin: true })
    fake.seed('users', 'former', { userId: 'former', firstName: 'Alix', admin: false })
    fake.seed('users', 'reader', { userId: 'reader', firstName: 'Léa' })

    expect(await run()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('users', 'maker')).toEqual({ userId: 'maker', firstName: 'Thibaut' })
    expect(fake.data('users', 'former')).toEqual({ userId: 'former', firstName: 'Alix' })
    expect(fake.data('users', 'reader')).toEqual({ userId: 'reader', firstName: 'Léa' })
  })

  test('changes nothing on a database without any of it', async () => {
    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })

  test('changes nothing on a second run', async () => {
    fake.seed('admin-metrics', 'current', { totalUsers: 7 })
    await run()

    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })
})
