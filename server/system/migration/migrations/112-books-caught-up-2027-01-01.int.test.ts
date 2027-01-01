import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { booksCaughtUpOnJanuary1 } =
  await import('~/system/migration/migrations/112-books-caught-up-2027-01-01')
const { AUTHOR_PORTRAITS, BOOK_FACTS, RATINGS } =
  await import('~/system/migration/migrations/112-books-caught-up-2027-01-01.data')

/** The faces and shared ratings, written whatever the books. */
const SHARED = AUTHOR_PORTRAITS.length + Object.keys(RATINGS).length

let fake = resetFakeFirestore()
const migrate = () => booksCaughtUpOnJanuary1.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    subgenres: [],
    language: 'en',
    format: 'book',
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'en' })
})

describe('migration 112: books caught up on 2027-01-01', () => {
  test('fills every field it holds, none refused by its primitive', async () => {
    const works = Object.entries(BOOK_FACTS)
    for (const [key] of works) {
      const [title, author] = key.split(' | ')
      book(key, { title, authors: [author] })
    }

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED + works.length })

    for (const [key, facts] of works) {
      const written = fake.data('books', key)
      expect(written).toMatchObject({
        genre: facts.genre,
        firstPublishedIn: facts.year,
        pageCount: facts.pageCount,
      })
      expect(written?.publisher).toBe(facts.publisher as never)
      expect(written?.synopsis).toBe(facts.synopsis?.en as never)
      expect(written?.subgenres).toEqual(
        (facts.subgenres ?? []).map((label) => ({ label, language: 'en' })),
      )
    }
  })

  test('replaces nothing a book holds, and leaves another edition language alone', async () => {
    book('a', {
      title: 'Dune',
      authors: ['Frank Herbert'],
      genre: 'fantasy',
      pageCount: 592,
      synopsis: 'Kept.',
    })
    book('b', { title: 'Dune', authors: ['Frank Herbert'], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED + 1 })

    expect(fake.data('books', 'a')).toMatchObject({
      genre: 'fantasy',
      pageCount: 592,
      synopsis: 'Kept.',
      firstPublishedIn: 1965,
      publisher: 'Ace Books',
    })
    expect(fake.data('books', 'b')).not.toHaveProperty('genre')
  })

  test('gives an author a face, never over one a reader chose', async () => {
    fake.seed('authors', 'albert-camus', {
      key: 'albert-camus',
      name: 'Albert Camus',
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED - 1 })

    expect(fake.data('authors', 'albert-camus')?.portraitUrl).toBe('https://example.com/chosen.jpg')
    expect(fake.data('authors', 'bruno-fuligni')?.portraitUrl).toStartWith(
      'https://thumb.wikimedia.org/',
    )
  })

  test('gives the rating found to a book without one, and to no other', async () => {
    const own = { stars: 3, count: 12, source: 'amazon' }
    const work = { title: 'Too Cold for Comfort', authors: ['Nisha J. Tuli'] }
    book('bare', work)
    book('rated', { ...work, publicRating: own })

    await migrate()

    expect(fake.data('books', 'bare')?.publicRating).toEqual({
      stars: 3.8,
      count: 3787,
      source: 'goodreads',
    })
    expect(fake.data('books', 'rated')?.publicRating).toEqual(own)
  })

  test('a second run writes nothing', async () => {
    book('a', { title: 'Dune', authors: ['Frank Herbert'] })
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
