import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { PublicRatingUseCase } = await import('~/domain/public-rating/use-case')

const day = (n: number) => new Date(Date.UTC(2026, 11, n))

const page = (title: string, stars: string, count: string) =>
  `<div data-component-type="s-search-result"><h2 aria-label="${title}"></h2>` +
  `<span class="a-icon-alt">${stars} out of 5 stars</span><a aria-label="${count} ratings"></a></div>`

/** Answers each store's search from the map; a store not in it turns the
 *  search away, as Amazon's robot check does. */
const stores = (answers: Record<string, string>) =>
  spyOn(globalThis, 'fetch').mockImplementation((async (input: string | URL | Request) => {
    const store = new URL(String(input)).hostname.replace('www.', '')
    const html = answers[store]
    return html === undefined
      ? new Response('', { status: 503 })
      : new Response(html, { status: 200 })
  }) as typeof fetch)

const hailMary = { title: 'Project Hail Mary', author: 'Andy Weir', language: 'en' as const }

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('what readers make of a book', () => {
  test('is the most rated edition the store of its language lists', async () => {
    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 4.7,
      count: 290_159,
    })
  })

  // Every reader who opens the book reads the one lookup: the store is asked
  // once, ever.
  test('is looked up once, for every reader and for good', async () => {
    const fetched = stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    await PublicRatingUseCase.ratingOf(hailMary, day(1))
    await PublicRatingUseCase.ratingOf(hailMary, new Date(Date.UTC(2030, 0, 1)))
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  test('falls back on amazon.com when the store of its language turns the search away', async () => {
    stores({ 'amazon.com': page('Gagner la guerre', '4.6', '1,615') })

    expect(
      await PublicRatingUseCase.ratingOf(
        { title: 'Gagner la guerre', author: 'Jean-Philippe Jaworski', language: 'fr' },
        day(1),
      ),
    ).toEqual({ stars: 4.6, count: 1_615 })
  })

  // A store that could not be asked says nothing of the book: it is asked
  // again the next day rather than never.
  test('tries again the next day when no store answers', async () => {
    const fetched = stores({})
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toBeUndefined()
    await PublicRatingUseCase.ratingOf(hailMary, day(1))
    expect(fetched).toHaveBeenCalledTimes(1)
    fetched.mockRestore()

    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(2))).toEqual({
      stars: 4.7,
      count: 290_159,
    })
  })

  test('is nothing when no store rates a book of that title', async () => {
    stores({ 'amazon.com': page('Artemis', '4.2', '429') })

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toBeUndefined()
  })

  test('reads one document while kept', async () => {
    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    await PublicRatingUseCase.ratingOf(hailMary, day(1))
    const before = fake.docReads

    await PublicRatingUseCase.ratingOf(hailMary, day(2))
    expect(fake.docReads - before).toBe(1)
  })

  describe('of a recording', () => {
    const audible = (title: string, rating: number, count: number) =>
      JSON.stringify({
        products: [
          {
            title,
            language: 'english',
            rating: { overall_distribution: { average_rating: rating, num_ratings: count } },
          },
        ],
      })
    const recording = { ...hailMary, audio: true }

    test('is what Audible’s listeners make of it', async () => {
      stores({
        'api.audible.com': audible('Project Hail Mary', 4.87, 319_399),
        'amazon.com': page('Project Hail Mary', '4.7', '290,159'),
      })

      expect(await PublicRatingUseCase.ratingOf(recording, day(1))).toEqual({
        stars: 4.9,
        count: 319_399,
      })
      // The book keeps Amazon's readers: two questions, two lookups.
      expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
        stars: 4.7,
        count: 290_159,
      })
    })

    // Audible finds nothing for "Malice - Le Livre des Terres Bannies - Tome 1".
    test('is found by its main title when the whole one finds nothing', async () => {
      const searched: string[] = []
      spyOn(globalThis, 'fetch').mockImplementation((async (input: string | URL | Request) => {
        const url = new URL(String(input))
        const words = url.searchParams.get('keywords') ?? ''
        if (url.hostname === 'api.audible.com') searched.push(words)
        return url.hostname === 'api.audible.com' && words === 'Project Hail Mary Andy Weir'
          ? new Response(audible('Project Hail Mary', 4.87, 319_399), { status: 200 })
          : new Response(JSON.stringify({ products: [] }), { status: 200 })
      }) as typeof fetch)

      const rating = await PublicRatingUseCase.ratingOf(
        { ...recording, title: 'Project Hail Mary: A Novel' },
        day(1),
      )

      expect(rating).toEqual({ stars: 4.9, count: 319_399 })
      expect(searched).toEqual([
        'Project Hail Mary: A Novel Andy Weir',
        'Project Hail Mary Andy Weir',
      ])
    })

    test('is Amazon’s readers when Audible sells none of that title', async () => {
      stores({
        'api.audible.com': audible('Artemis', 4.4, 60_000),
        'amazon.com': page('Project Hail Mary', '4.7', '290,159'),
      })

      expect(await PublicRatingUseCase.ratingOf(recording, day(1))).toEqual({
        stars: 4.7,
        count: 290_159,
      })
    })
  })
})
