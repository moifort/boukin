import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { reportedRatingsAndLinks } =
  await import('~/system/migration/migrations/082-reported-ratings-and-links')

let fake = resetFakeFirestore()
const migrate = () => reportedRatingsAndLinks.migrate({ db: fakeDb() as never })

const PRINCESS = 'princesse-des-glaces--camilla-lackberg--fr'
const lookup = (key: string, fields: Record<string, unknown> = {}) =>
  fake.seed('public-ratings', key, { key, lookedUpAt: new Date('2026-12-20T11:34:53Z'), ...fields })

const report = (
  id: string,
  title: string,
  authors: string[],
  fields: Record<string, unknown> = {},
) =>
  fake.seed('data-reports', id, {
    userId: 'reader',
    problem: 'other',
    place: 'discovery',
    status: 'open',
    reportedAt: new Date('2026-12-20T11:36:47Z'),
    book: { title, authors },
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 82: reported ratings and links', () => {
  test('writes the rating a report proved missing and closes the reports', async () => {
    lookup(PRINCESS)
    report('princess', 'La Princesse des glaces', ['Camilla Läckberg'])
    report('olympus', 'OLYMPUS', ['Gabriel Kerguelen'])

    expect(await migrate()).toEqual({ ok: true, transformed: 3 })
    expect(fake.data('public-ratings', PRINCESS)?.rating).toEqual({ stars: 4.2, count: 2791 })
    expect(fake.data('data-reports', 'princess')).toMatchObject({
      status: 'fixed',
      userId: 'reader',
    })
    expect(fake.data('data-reports', 'olympus')?.verdict).toContain('audible.com')
    expect(fake.data('data-reports', 'olympus')?.handledAt).toBeInstanceOf(Date)
  })

  test('drops a lookup kept as no rating, so the book is asked again', async () => {
    lookup('dune--frank-herbert--fr')
    await migrate()
    expect(fake.data('public-ratings', 'dune--frank-herbert--fr')).toBeNull()
  })

  test('replaces no rating found since, and keeps an unreachable store’s lookup', async () => {
    lookup(PRINCESS, { rating: { stars: 4.4, count: 3000 } })
    lookup('dune--frank-herbert--fr', { unreachable: true })
    await migrate()
    expect(fake.data('public-ratings', PRINCESS)?.rating).toEqual({ stars: 4.4, count: 3000 })
    expect(fake.data('public-ratings', 'dune--frank-herbert--fr')).toMatchObject({
      unreachable: true,
    })
  })

  test('leaves the other reports open', async () => {
    report('other', 'Dune', ['Frank Herbert'])
    report('later', 'OLYMPUS', ['Gabriel Kerguelen'], {
      reportedAt: new Date('2026-12-21T08:00:00Z'),
    })
    await migrate()
    expect(fake.data('data-reports', 'other')).toMatchObject({ status: 'open' })
    expect(fake.data('data-reports', 'later')?.verdict).toBeUndefined()
  })

  test('a second run writes nothing', async () => {
    lookup(PRINCESS)
    lookup('dune--frank-herbert--fr')
    report('princess', 'La Princesse des glaces', ['Camilla Läckberg'])
    await migrate()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
