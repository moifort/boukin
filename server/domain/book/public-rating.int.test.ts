import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { BookUseCase } = await import('~/domain/book/use-case')
const { BookCommand } = await import('~/domain/book/command')
const { BookQuery } = await import('~/domain/book/query')
const { PublicRatingUseCase } = await import('~/domain/public-rating/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
const now = new Date('2026-12-19T10:00:00Z')

/** Amazon's page whoever is asked: no list of books to Goodreads' search. */
const amazon = () =>
  spyOn(globalThis, 'fetch').mockImplementation(
    (async () =>
      new Response(
        '<div data-component-type="s-search-result"><h2 aria-label="Project Hail Mary"></h2>' +
          '<span>4.7 out of 5 stars</span><a aria-label="290,159 ratings"></a></div>',
        { status: 200 },
      )) as unknown as typeof fetch,
  )

const hailMary = {
  title: BookTitle('Project Hail Mary'),
  authors: [AuthorName('Andy Weir')],
  language: 'en' as const,
}

beforeEach(() => {
  resetFakeFirestore()
})

afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe("a book's public rating", () => {
  test('is looked up once when its page asks, and written on the record', async () => {
    const fetched = amazon()
    const book = await BookCommand.add(reader, hailMary, now)

    expect(await BookUseCase.publicRatingOf(reader, book.id)).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })
    expect(await BookUseCase.publicRatingOf(reader, book.id)).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })
    expect((await BookQuery.byId(reader, book.id))?.publicRating).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })
    // Goodreads' two searches, then Amazon's.
    expect(fetched).toHaveBeenCalledTimes(3)
  })

  test('is the one the scan found, carried onto the book added after it', async () => {
    amazon()
    await PublicRatingUseCase.ratingOf(
      { title: hailMary.title, author: hailMary.authors[0], language: 'en' },
      now,
    )

    const book = await BookUseCase.add(reader, { ...hailMary, format: 'book' })

    expect(book.publicRating).toEqual({ stars: 4.7, count: 290_159, source: 'amazon' })
  })

  test('is never asked of a store when a book is added', async () => {
    const fetched = amazon()

    const book = await BookUseCase.add(reader, { ...hailMary, format: 'book' })

    expect(book.publicRating).toBeUndefined()
    expect(fetched).not.toHaveBeenCalled()
  })

  test('is none for a book the reader does not own', async () => {
    const fetched = amazon()
    const book = await BookCommand.add(reader, hailMary, now)

    expect(await BookUseCase.publicRatingOf('reader-2' as UserId, book.id)).toBeUndefined()
    expect(fetched).not.toHaveBeenCalled()
  })
})
