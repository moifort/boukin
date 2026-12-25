import { describe, expect, test } from 'bun:test'
import { daysFromRelease } from '~/domain/shared/release-date'

describe('daysFromRelease', () => {
  test('counts the days on either side of a full date', () => {
    expect(daysFromRelease('2026-12-11', '2026-12-11')).toBe(0)
    expect(daysFromRelease('2026-12-01', '2026-12-11')).toBe(10)
    expect(daysFromRelease('2027-01-01', '2026-12-31')).toBe(1)
  })

  test('is none anywhere in the month or the year of a partial date', () => {
    expect(daysFromRelease('2026-02-28', '2026-02')).toBe(0)
    expect(daysFromRelease('2026-03-01', '2026-02')).toBe(1)
    expect(daysFromRelease('2026-12-31', '2026')).toBe(0)
    expect(daysFromRelease('2025-12-30', '2026')).toBe(2)
  })
})
