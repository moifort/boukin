import { describe, expect, test } from 'bun:test'
import { AuthorKey, authorKeyOf } from '~/domain/author/primitives'

describe('AuthorKey', () => {
  test('accepts a normal author key', () => {
    expect(String(AuthorKey('patrick-rothfuss'))).toBe('patrick-rothfuss')
    expect(String(AuthorKey('村上春樹'))).toBe('村上春樹')
  })

  test('refuses Firestore path separators and dot segments', () => {
    expect(() => AuthorKey('a/b')).toThrow()
    expect(() => AuthorKey('a/sub/doc')).toThrow()
    expect(() => AuthorKey('.')).toThrow()
    expect(() => AuthorKey('..')).toThrow()
  })
})

describe('authorKeyOf', () => {
  test('keeps valid Latin and non-Latin keys unchanged', () => {
    expect(String(authorKeyOf('Haruki Murakami'))).toBe('haruki-murakami')
    expect(String(authorKeyOf('村上春樹'))).toBe('村上春樹')
  })

  test('folds slashes and dot segments in fallback names into valid keys', () => {
    const slashed = authorKeyOf('村上/春樹')
    expect(String(slashed)).toBe('村上-春樹')
    expect(AuthorKey(slashed)).toBe(slashed)

    const singleDot = authorKeyOf('.')
    expect(String(singleDot)).not.toBe('.')
    expect(AuthorKey(singleDot)).toBe(singleDot)

    const doubleDot = authorKeyOf('..')
    expect(String(doubleDot)).not.toBe('..')
    expect(AuthorKey(doubleDot)).toBe(doubleDot)

    const slashOnly = authorKeyOf('/')
    expect(AuthorKey(slashOnly)).toBe(slashOnly)
  })
})
