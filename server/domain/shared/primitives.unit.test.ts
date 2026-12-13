import { describe, expect, test } from 'bun:test'
import { AuthorName, BookTitle, Day, UserId } from '~/domain/shared/primitives'

describe('UserId', () => {
  test('accepts a normal user id up to 128 characters', () => {
    expect(String(UserId('abc'))).toBe('abc')
    expect(String(UserId('saga--author~fr'))).toBe('saga--author~fr')
    expect(String(UserId('a'.repeat(128)))).toBe('a'.repeat(128))
  })

  test('refuses Firestore path separators, dot segments and ids past 128 characters', () => {
    expect(() => UserId('a/b')).toThrow()
    expect(() => UserId('.')).toThrow()
    expect(() => UserId('..')).toThrow()
    expect(() => UserId('a'.repeat(129))).toThrow()
  })
})

describe('a calendar day', () => {
  test('is a dashed year, month and day', () => {
    expect(Day('2026-10-04') as string).toBe('2026-10-04')
  })

  test('refuses a month or a day written another way', () => {
    expect(() => Day('2026-10')).toThrow()
    expect(() => Day('04/10/2026')).toThrow()
  })
})

describe('a title or an author', () => {
  test('is written with single spaces', () => {
    expect(BookTitle('  La Horde  du\tContrevent\n') as string).toBe('La Horde du Contrevent')
    expect(AuthorName('Alain   Damasio') as string).toBe('Alain Damasio')
  })

  test('refuses nothing but spaces', () => {
    expect(() => BookTitle(' \n\t ')).toThrow()
  })
})
