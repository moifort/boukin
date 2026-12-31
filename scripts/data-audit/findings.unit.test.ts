import { describe, expect, test } from 'bun:test'
import { finding, readersOnly, testAccountsOf } from './findings'

const now = Date.parse('2026-12-29T06:00:00Z')
const book = (id: string, userId: string, held: Record<string, unknown> = {}) => ({
  _id: id,
  _createdAt: '2026-01-01T00:00:00Z',
  userId,
  title: id,
  addedAt: '2026-01-01T00:00:00Z',
  ...held,
})

describe('the nightly audit', () => {
  test('counts what a reader holds and leaves the test accounts out', () => {
    const accounts = testAccountsOf([
      { _id: 'suite', source: 'test' },
      { _id: 'tester', source: 'testflight' },
    ])
    const kept = readersOnly(
      [book('a', 'suite'), book('b', 'reader'), book('c', 'tester')],
      accounts,
    )
    const { count, sample } = finding(
      kept.filter((b) => !b.genre),
      now,
    )
    expect(count).toBe(2)
    expect(sample.map(({ id }) => id)).toEqual(['b', 'c'])
  })

  test('dates a record by its document, not by the day an import says it was added', () => {
    const imported = book('today', 'reader', {
      _createdAt: '2026-12-29T01:00:00Z',
      addedAt: '2015-06-01T00:00:00Z',
    })
    const old = book('old', 'reader', { addedAt: '2026-12-29T01:00:00Z' })
    expect(finding([imported, old], now).last48h.map(({ id }) => id)).toEqual(['today'])
  })
})
