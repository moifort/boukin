import { describe, expect, test } from 'bun:test'
import type { Book } from '~/domain/book/types'
import {
  platformsAfter,
  profileLinkOf,
  profileLinksOf,
  recommendationsRead,
} from '~/domain/influencer/business-rules'

const aBook = (overrides: Record<string, unknown> = {}): Book =>
  ({
    id: 'book-1',
    userId: 'reader-1',
    title: 'Dune',
    authors: ['Frank Herbert'],
    format: 'book',
    subgenres: [],
    status: 'to-read',
    hidden: false,
    addedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }) as unknown as Book

describe('the address of an account', () => {
  test('is built per network from the handle, with or without its @', () => {
    expect(profileLinkOf('tiktok', '@lecturesdelea')).toBe('https://www.tiktok.com/@lecturesdelea')
    expect(profileLinkOf('instagram', 'lecturesdelea')).toBe(
      'https://www.instagram.com/lecturesdelea/',
    )
    expect(profileLinkOf('youtube', '@lea')).toBe('https://www.youtube.com/@lea')
    expect(profileLinkOf('bluesky', '@lea.bsky.social')).toBe(
      'https://bsky.app/profile/lea.bsky.social',
    )
  })

  test('is none for a display name, an empty handle or an unknown network', () => {
    expect(profileLinkOf('youtube', 'Les lectures de Léa')).toBeUndefined()
    expect(profileLinkOf('tiktok', '@')).toBeUndefined()
    expect(profileLinkOf('other', '@lea')).toBeUndefined()
  })

  test('lists only the networks that have one, in the order they were met', () => {
    expect(profileLinksOf(['instagram', 'other', 'tiktok'], '@lea')).toEqual([
      { platform: 'instagram', url: 'https://www.instagram.com/lea/' },
      { platform: 'tiktok', url: 'https://www.tiktok.com/@lea' },
    ])
  })
})

describe('the networks an account is known on', () => {
  test('grow by the one it is seen on, once, and keep their order', () => {
    expect(platformsAfter([], 'tiktok')).toEqual(['tiktok'])
    expect(platformsAfter(['tiktok'], 'instagram')).toEqual(['tiktok', 'instagram'])
    expect(platformsAfter(['tiktok', 'instagram'], 'tiktok')).toEqual(['tiktok', 'instagram'])
    expect(platformsAfter(['tiktok'], undefined)).toEqual(['tiktok'])
  })
})

describe('the recommended books as the page reads them', () => {
  test('splits what is still to come from what was finished, latest first', () => {
    const books = [
      aBook({ id: 'old-pile', addedAt: new Date('2026-01-01') }),
      aBook({ id: 'open', status: 'reading', addedAt: new Date('2026-03-01') }),
      aBook({ id: 'read-1', status: 'read', finishedAt: new Date('2026-02-01') }),
      aBook({ id: 'read-2', status: 'read', finishedAt: new Date('2026-04-01') }),
      aBook({ id: 'dropped', status: 'dropped' }),
    ]

    const { toRead, read } = recommendationsRead(books)

    expect(toRead.map((book) => String(book.id))).toEqual(['open', 'old-pile'])
    expect(read.map((book) => String(book.id))).toEqual(['read-2', 'read-1'])
  })

  test('averages the ratings to one decimal, dropped books included, and none without any', () => {
    const books = [
      aBook({ status: 'read', rating: 5 }),
      aBook({ status: 'read', rating: 4 }),
      aBook({ status: 'dropped', rating: 2 }),
      aBook(),
    ]

    expect(recommendationsRead(books).averageRating).toBe(3.7)
    expect(recommendationsRead([aBook()]).averageRating).toBeUndefined()
  })
})
