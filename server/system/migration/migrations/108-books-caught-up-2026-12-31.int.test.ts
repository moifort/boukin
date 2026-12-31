import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { booksCaughtUpOnDecember31 } =
  await import('~/system/migration/migrations/108-books-caught-up-2026-12-31')
const { AUTHOR_PORTRAITS, RATINGS } =
  await import('~/system/migration/migrations/108-books-caught-up-2026-12-31.data')

/** The faces and shared ratings, written whatever the books. */
const SHARED = AUTHOR_PORTRAITS.length + Object.keys(RATINGS).length

let fake = resetFakeFirestore()
const migrate = () => booksCaughtUpOnDecember31.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    subgenres: [],
    language: 'fr',
    format: 'book',
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'fr' })
})

describe('migration 108: books caught up on 2026-12-31', () => {
  test('fills every missing field of a book, each value through its primitive', async () => {
    book('a', { title: 'Samsara', authors: ['Patrick Deville'] })

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED + 1 })

    expect(fake.data('books', 'a')).toMatchObject({
      genre: 'literary-fiction',
      subgenres: [
        { label: 'Roman Historique', language: 'fr' },
        { label: 'Inde Coloniale', language: 'fr' },
      ],
      firstPublishedIn: 2023,
      pageCount: 187,
      synopsis: expect.stringContaining('Pandurang Khankhoje'),
    })
  })

  test('replaces nothing a book holds, and leaves another edition language alone', async () => {
    book('a', {
      title: 'Les alchimies',
      authors: ['Sarah Chiche'],
      genre: 'crime',
      pageCount: 240,
      synopsis: 'Kept.',
    })
    book('b', { title: 'Les alchimies', authors: ['Sarah Chiche'], language: 'es' })

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED + 1 })

    expect(fake.data('books', 'a')).toMatchObject({
      genre: 'crime',
      pageCount: 240,
      synopsis: 'Kept.',
      firstPublishedIn: 2023,
    })
    expect(fake.data('books', 'b')).not.toHaveProperty('genre')
  })

  test('writes no page count on a recording', async () => {
    book('a', { title: "L'Engrenage", authors: ['Sergueï Jirnov'], format: 'audiobook' })

    await migrate()

    expect(fake.data('books', 'a')).not.toHaveProperty('pageCount')
  })

  test('gives an author a face, never over one a reader chose', async () => {
    fake.seed('authors', 'pierre-loti', {
      key: 'pierre-loti',
      name: 'Pierre Loti',
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED - 1 })

    expect(fake.data('authors', 'pierre-loti')?.portraitUrl).toBe('https://example.com/chosen.jpg')
    expect(fake.data('authors', 'lydie-salvayre')?.portraitUrl).toStartWith(
      'https://thumb.wikimedia.org/',
    )
  })

  test('gives the rating found to a book without one, and to no other', async () => {
    const own = { stars: 3, count: 12, source: 'amazon' }
    book('dune', { title: 'Dune', authors: ['Frank Herbert'], language: 'en' })
    book('martian', {
      title: 'The Martian',
      authors: ['Andy Weir'],
      language: 'en',
      publicRating: own,
    })

    await migrate()

    expect(fake.data('books', 'dune')?.publicRating).toEqual({
      stars: 4.3,
      count: 1749335,
      source: 'goodreads',
    })
    expect(fake.data('books', 'martian')?.publicRating).toEqual(own)
  })

  test('a second run writes nothing', async () => {
    book('a', { title: 'Samsara', authors: ['Patrick Deville'] })
    book('dune', { title: 'Dune', authors: ['Frank Herbert'], language: 'en' })
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
