import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import {
  ratedBooksIn,
  searchGoodreads,
} from '~/domain/public-rating/infrastructure/goodreads-search'

const answering = (response: () => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation((async () => response()) as unknown as typeof fetch)

afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('a Goodreads search', () => {
  test('lists the rated books with their author, to one decimal', () => {
    expect(
      ratedBooksIn([
        {
          title: 'Red Rising (Red Rising Saga, #1)',
          avgRating: '4.27',
          ratingsCount: 1_076_736,
          author: { name: 'Pierce Brown' },
        },
      ]),
    ).toEqual([
      {
        title: 'Red Rising (Red Rising Saga, #1)',
        author: 'Pierce Brown',
        stars: 4.3,
        count: 1_076_736,
      },
    ])
  })

  test('leaves out a book nobody rated', () => {
    expect(
      ratedBooksIn([{ title: 'Lesson Plan Solaris', avgRating: '0.0', ratingsCount: 0 }]),
    ).toEqual([])
  })

  test('leaves out what is no book', () => {
    expect(
      ratedBooksIn([null, { title: 12, avgRating: '4.0', ratingsCount: 30, author: null }]),
    ).toEqual([])
  })

  test('finds nothing when the list is empty', async () => {
    answering(() => Response.json([]))
    expect(await searchGoodreads('nothing')).toEqual([])
  })

  test('is unreachable when refused, or answered something else than a list', async () => {
    answering(() => new Response('', { status: 403 }))
    expect(await searchGoodreads('Dune')).toBe('unreachable')
    answering(() => new Response('<html>', { status: 200 }))
    expect(await searchGoodreads('Dune')).toBe('unreachable')
    answering(() => {
      throw new Error('no network')
    })
    expect(await searchGoodreads('Dune')).toBe('unreachable')
  })
})
