import { describe, expect, test } from 'bun:test'
import { NarratorKey, narratorKeyOf } from '~/domain/narrator/primitives'

describe('NarratorKey', () => {
  test('accepts a normal narrator key', () => {
    expect(String(NarratorKey('bernard-gabay'))).toBe('bernard-gabay')
    expect(String(NarratorKey('村上春樹'))).toBe('村上春樹')
  })

  test('refuses Firestore path separators and dot segments', () => {
    expect(() => NarratorKey('a/b')).toThrow()
    expect(() => NarratorKey('a/sub/doc')).toThrow()
    expect(() => NarratorKey('.')).toThrow()
    expect(() => NarratorKey('..')).toThrow()
  })
})

describe('narratorKeyOf', () => {
  test('keeps valid Latin and non-Latin keys unchanged', () => {
    expect(String(narratorKeyOf('Bernard Gabay'))).toBe('bernard-gabay')
    expect(String(narratorKeyOf('村上春樹'))).toBe('村上春樹')
  })

  test('returns a valid key for names with slashes or dot segments', () => {
    const latinSlashed = narratorKeyOf('a/b')
    expect(NarratorKey(latinSlashed)).toBe(latinSlashed)

    const nonLatinSlashed = narratorKeyOf('村上/春樹')
    expect(String(nonLatinSlashed)).toBe('村上-春樹')
    expect(NarratorKey(nonLatinSlashed)).toBe(nonLatinSlashed)

    const singleDot = narratorKeyOf('.')
    expect(String(singleDot)).not.toBe('.')
    expect(NarratorKey(singleDot)).toBe(singleDot)

    const doubleDot = narratorKeyOf('..')
    expect(String(doubleDot)).not.toBe('..')
    expect(NarratorKey(doubleDot)).toBe(doubleDot)
  })
})
