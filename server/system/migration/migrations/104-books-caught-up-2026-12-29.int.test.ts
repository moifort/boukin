import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/migration/migrations/104-books-caught-up-2026-12-29.data', () => ({
  NARRATOR_PORTRAITS: [['Jeff Hays', 'https://example.com/jeff.jpg']],
  RATINGS: { 'uzumaki--junji-ito--fr': { stars: 4.4, count: 900, source: 'goodreads' } },
  BOOK_FACTS: {
    'Twelve | H. M. Wolfe | en | book': {
      genre: 'romance',
      subgenres: ['Gothic Romance', 'Dark Romance', 'Murder Mystery'],
      year: 2026,
      synopsis: { en: 'A blizzard traps guests in Hollowmere Manor.' },
      isbn13: '9780349006574',
      pageCount: 377,
      publisher: 'Test Press',
    },
    'Le mensonge suffit | Christopher Bouix | fr | audiobook': {
      subgenres: ['Thriller technologique'],
      year: 2025,
      publisher: 'Editions Theleme',
    },
    'Old | Someone | fr | book': { year: 1314, genre: 'not-a-genre', pageCount: 0 },
  },
}))

const { booksCaughtUpOnDecember29 } =
  await import('~/system/migration/migrations/104-books-caught-up-2026-12-29')

const UZUMAKI = 'uzumaki--junji-ito--fr'

let fake = resetFakeFirestore()
const migrate = () => booksCaughtUpOnDecember29.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader-en', subgenres: [], ...fields })

const twelve = { title: 'Twelve', authors: ['H. M. Wolfe'], language: 'en' }

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader-en', { language: 'en' })
  fake.seed('users', 'reader-fr', { language: 'fr' })
  // The face and the rating are held already, but in their own test.
  fake.seed('narrators', 'jeff-hays', {
    key: 'jeff-hays',
    name: 'Jeff Hays',
    portraitUrl: 'https://example.com/chosen.jpg',
    corrected: ['portraitUrl'],
  })
  fake.seed('public-ratings', UZUMAKI, { key: UZUMAKI, rating: { stars: 4, count: 50 } })
})

describe('migration 104: books caught up on 2026-12-29', () => {
  test('fills what a book lacks, the synopsis in its reader’s language', async () => {
    book('a', { ...twelve, format: 'book' })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    expect(fake.data('books', 'a')).toMatchObject({
      genre: 'romance',
      subgenres: [
        { label: 'Gothic Romance', language: 'en' },
        { label: 'Dark Romance', language: 'en' },
        { label: 'Murder Mystery', language: 'en' },
      ],
      firstPublishedIn: 2026,
      synopsis: 'A blizzard traps guests in Hollowmere Manor.',
      isbn13: '9780349006574',
      pageCount: 377,
      publisher: 'Test Press',
    })
  })

  test('replaces nothing a record holds', async () => {
    book('a', {
      ...twelve,
      format: 'book',
      userId: 'reader-fr',
      genre: 'thriller',
      pageCount: 400,
      publisher: 'Existing Press',
    })

    await migrate()

    const stored = fake.data('books', 'a')
    expect(stored).toMatchObject({
      genre: 'thriller',
      pageCount: 400,
      publisher: 'Existing Press',
    })
    expect(stored?.synopsis).toBeUndefined()
    expect(stored?.firstPublishedIn).toBe(2026)
  })

  test('gives a recording no publisher, and drops what its primitive refuses', async () => {
    book('r', {
      title: 'Le mensonge suffit',
      authors: ['Christopher Bouix'],
      language: 'fr',
      format: 'audiobook',
    })
    book('o', { title: 'Old', authors: ['Someone'], language: 'fr', format: 'book' })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    const recording = fake.data('books', 'r')
    expect(recording).toMatchObject({
      firstPublishedIn: 2025,
      subgenres: [{ label: 'Thriller Technologique', language: 'fr' }],
    })
    expect(recording?.publisher).toBeUndefined()
    expect(fake.data('books', 'o')).not.toHaveProperty('genre')
    expect(fake.data('books', 'o')).not.toHaveProperty('firstPublishedIn')
  })

  test('leaves a work it has no facts for untouched', async () => {
    book('k', { title: 'Unknown', authors: ['Nobody'], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('a second run writes nothing', async () => {
    book('a', { ...twelve, format: 'book' })
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('gives a face and a rating where there is none, once', async () => {
    fake = resetFakeFirestore()
    const rating = { stars: 4.4, count: 900, source: 'goodreads' }
    const uzumaki = { title: 'Uzumaki', authors: ['Junji Ito'], language: 'fr', format: 'manga' }
    book('u', uzumaki)
    book('k', { ...uzumaki, publicRating: { stars: 1, count: 30 } })

    expect(await migrate()).toEqual({ ok: true, transformed: 3 })

    expect(fake.data('narrators', 'jeff-hays')?.portraitUrl).toBe('https://example.com/jeff.jpg')
    expect(fake.data('books', 'u')?.publicRating).toEqual(rating)
    expect(fake.data('books', 'k')?.publicRating).toEqual({ stars: 1, count: 30 })
    expect(fake.data('public-ratings', UZUMAKI)?.rating).toEqual(rating)
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('replaces neither a face nor a rating', async () => {
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    expect(fake.data('narrators', 'jeff-hays')?.portraitUrl).toBe('https://example.com/chosen.jpg')
    expect(fake.data('public-ratings', UZUMAKI)?.rating).toEqual({ stars: 4, count: 50 })
  })
})
