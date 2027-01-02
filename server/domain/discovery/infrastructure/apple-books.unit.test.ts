import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { soldOnAppleBooks } from '~/domain/discovery/infrastructure/apple-books'
import { SellerName, SellerPage } from '~/domain/discovery/primitives'
import type { Seller } from '~/domain/discovery/types'
import { ReleaseDate } from '~/domain/series/primitives'
import { BookTitle } from '~/domain/shared/primitives'

const today = '2026-12-27'
const seven = { title: BookTitle('Seven and the Swift'), date: ReleaseDate('2027-03-02') }

const product = (store: string, extra: Record<string, unknown> = {}) => ({
  trackName: 'Seven and the Swift (Book Two)',
  artistName: 'Jenna Moreci',
  trackViewUrl: `https://books.apple.com/${store}/book/seven/id1?uo=4`,
  releaseDate: '2027-03-02T08:00:00Z',
  ...extra,
})

/** Answers each of Apple's stores with its products; one left out is down. */
const storesSell = (stores: Record<string, unknown[]>) =>
  spyOn(globalThis, 'fetch').mockImplementation((async (address: string) => {
    const products = stores[new URL(address).searchParams.get('country') ?? '']
    return products ? Response.json({ results: products }) : new Response('', { status: 503 })
  }) as unknown as typeof fetch)

const pagesOf = async (stores: Record<string, unknown[]>, edition = seven, known?: Seller) => {
  storesSell(stores)
  const sought = { author: 'Jenna Moreci', format: 'book', language: 'en', today } as const
  const seller = await soldOnAppleBooks(edition, sought, known)
  return seller?.pages as Record<string, string> | undefined
}

afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('an edition on Apple Books', () => {
  test('is sold on the page of each reader’s own store', async () => {
    expect(await pagesOf({ fr: [product('fr')], us: [product('us')] })).toEqual({
      fr: 'https://books.apple.com/fr/book/seven/id1',
      en: 'https://books.apple.com/us/book/seven/id1',
    })
    expect(await pagesOf({ fr: [], us: [product('us')] })).toEqual({
      en: 'https://books.apple.com/us/book/seven/id1',
    })
  })

  test('heard, is sought among the recordings, which Apple names otherwise', async () => {
    const asked = storesSell({
      us: [
        {
          collectionName: 'Seven and the Swift (Unabridged)',
          artistName: 'Jenna Moreci',
          collectionViewUrl: 'https://books.apple.com/us/audiobook/seven/id2?uo=4',
          releaseDate: '2027-03-09T08:00:00Z',
        },
      ],
      fr: [],
    })
    const sought = { author: 'Jenna Moreci', format: 'audiobook', language: 'en', today } as const

    const seller = await soldOnAppleBooks(seven, sought)

    expect(seller?.pages as object).toEqual({
      en: 'https://books.apple.com/us/audiobook/seven/id2',
    })
    expect(String(asked.mock.calls[0]?.[0])).toContain('media=audiobook')
  })

  test('is asked of its own language’s store alone while that one does not sell it', async () => {
    const asked = storesSell({ fr: [product('fr')], us: [] })
    const sought = { author: 'Jenna Moreci', format: 'book', language: 'en', today } as const

    expect(await soldOnAppleBooks(seven, sought)).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(1)
  })

  test('is asked of its own language’s store, then of the French and American ones alone', async () => {
    const asked = storesSell({ de: [product('de')], fr: [], us: [product('us')] })
    const sought = { author: 'Jenna Moreci', format: 'book', language: 'de', today } as const

    expect((await soldOnAppleBooks(seven, sought))?.pages as object).toEqual({
      de: 'https://books.apple.com/de/book/seven/id1',
      en: 'https://books.apple.com/us/book/seven/id1',
    })
    expect(asked).toHaveBeenCalledTimes(3)
  })

  test('is not a namesake, another title nor an edition out another year', async () => {
    const others = [
      product('us', { artistName: 'Jenna Morecini' }),
      product('us', { trackName: 'Seven and the Swift Returns' }),
      product('us', { releaseDate: '2024-03-02T08:00:00Z' }),
    ]

    expect(await pagesOf({ fr: [], us: others })).toBeUndefined()
  })

  test('announced with no day, is only one still to come', async () => {
    const undated = { title: seven.title } as typeof seven

    expect(await pagesOf({ fr: [], us: [product('us')] }, undated)).toBeDefined()
    expect(
      await pagesOf({ fr: [], us: [product('us', { releaseDate: '2026-11-02' })] }, undated),
    ).toBeUndefined()
  })

  test('keeps the page known of a store that is down', async () => {
    const known = {
      name: SellerName('Apple Books'),
      pages: { fr: SellerPage('https://books.apple.com/fr/book/seven/id9') },
    }

    expect(await pagesOf({ us: [product('us')] }, seven, known)).toEqual({
      fr: 'https://books.apple.com/fr/book/seven/id9',
      en: 'https://books.apple.com/us/book/seven/id1',
    })
    expect(await pagesOf({ fr: [], us: [] }, seven, known)).toBeUndefined()
  })
})
