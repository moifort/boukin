import { describe, expect, test } from 'bun:test'
import { AwardWorkKey } from '~/domain/award/primitives'

describe('AwardWorkKey', () => {
  test('accepts a real award winner key', () => {
    expect(String(AwardWorkKey('dune--frank-herbert'))).toBe('dune--frank-herbert')
    expect(String(AwardWorkKey('everlasting--alix-e-harrow'))).toBe('everlasting--alix-e-harrow')
  })

  test('refuses Firestore path separators, dot segments, empty and overlong keys', () => {
    expect(() => AwardWorkKey('a/b')).toThrow()
    expect(() => AwardWorkKey('a/sub/doc')).toThrow()
    expect(() => AwardWorkKey('.')).toThrow()
    expect(() => AwardWorkKey('..')).toThrow()
    expect(() => AwardWorkKey('')).toThrow()
    expect(() => AwardWorkKey('a'.repeat(503))).toThrow()
  })
})
