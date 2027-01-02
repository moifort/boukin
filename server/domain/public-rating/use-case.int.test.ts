import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { clearPublicRatingCache } = await import('~/domain/public-rating/infrastructure/repository')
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

/** Goodreads' two searches of a title with no subtitle, then the store. */
const asked = 3

type Found = [title: string, author: string, stars: string, count: number]

const goodreads = (...books: Found[]) =>
  JSON.stringify(
    books.map(([title, name, avgRating, ratingsCount]) => ({
      title,
      avgRating,
      ratingsCount,
      author: { name },
    })),
  )

const hailMary = { title: 'Project Hail Mary', author: 'Andy Weir', language: 'en' as const }

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('what readers make of a book', () => {
  test('is what Goodreads’ readers make of it, Amazon left alone', async () => {
    const fetched = stores({
      'goodreads.com': goodreads(
        ['Project Hail Mary by Andy Weir: Study Guide', 'Quick Reads', '4.90', 5_000_000],
        ['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000],
      ),
      'amazon.com': page('Project Hail Mary', '4.7', '290,159'),
    })

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 4.5,
      count: 1_200_000,
      source: 'goodreads',
    })
    expect(fetched.mock.calls.map(([url]) => new URL(String(url)).hostname)).toEqual([
      'www.goodreads.com',
      'www.goodreads.com',
    ])
  })

  test('is Amazon’s when Goodreads knows only another author’s book of that title', async () => {
    stores({
      'goodreads.com': goodreads(['Project Hail Mary', 'Somebody Else', '3.10', 900]),
      'amazon.com': page('Project Hail Mary', '4.7', '290,159'),
    })

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })
  })

  // Each search meets its own five books: the famous one by its title alone.
  const goodreadsFor = (byTitle: Response) =>
    spyOn(globalThis, 'fetch').mockImplementation((async (input: string | URL | Request) => {
      const url = new URL(String(input))
      if (url.hostname !== 'www.goodreads.com') return new Response('', { status: 503 })
      return url.searchParams.get('q') === 'Project Hail Mary'
        ? byTitle
        : new Response(goodreads(['Project Hail Mary by Andy Weir', 'BookRags', '4.90', 90]))
    }) as typeof fetch)

  test('is that of the volume named, Amazon told of the saga by Goodreads, else nothing', async () => {
    const volume = {
      title: 'Hunger Games - Lever de soleil sur la moisson',
      author: 'Suzanne Collins',
      language: 'fr' as const,
    }
    const saga = goodreads(
      ['The Hunger Games (The Hunger Games, #1)', 'Suzanne Collins', '4.35', 10_489_869],
      ['Mockingjay (The Hunger Games, #3)', 'Suzanne Collins', '4.11', 3_977_914],
    )
    const firstVolume = page('Hunger Games - Tome 1', '4.7', '20,000')
    stores({ 'goodreads.com': saga, 'amazon.fr': firstVolume, 'amazon.com': firstVolume })
    expect((await PublicRatingUseCase.lookedUp(volume, day(1))).rating).toBeUndefined()

    stores({
      'goodreads.com': saga,
      'amazon.fr':
        firstVolume + page('Hunger Games - Lever de soleil sur la moisson', '4.8', '1,686'),
    })
    expect((await PublicRatingUseCase.lookedUp(volume, day(1))).rating).toEqual({
      stars: 4.8,
      count: 1_686,
      source: 'amazon',
    })
  })

  test('is no other volume’s while Goodreads cannot say the title opens on a saga', async () => {
    const volume = { title: 'Saga - Le Tome perdu', author: 'Somebody', language: 'fr' as const }
    const firstVolume = page('Saga', '4.7', '20,000')
    stores({ 'amazon.fr': firstVolume, 'amazon.com': firstVolume })
    const lookup = await PublicRatingUseCase.lookedUp(volume, day(1))
    expect(lookup.rating).toBeUndefined()
    expect(lookup.unreachable).toBe(true)
  })

  test('is found by the title alone when study guides fill the first search', async () => {
    goodreadsFor(new Response(goodreads(['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000])))

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 4.5,
      count: 1_200_000,
      source: 'goodreads',
    })
  })

  test('is asked again the next day when one search was turned away', async () => {
    goodreadsFor(new Response('', { status: 429 }))
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toBeUndefined()

    stores({ 'goodreads.com': goodreads(['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000]) })
    expect((await PublicRatingUseCase.ratingOf(hailMary, day(2)))?.count).toBe(1_200_000)
  })

  test('of a book without an author is asked again when Amazon could not be', async () => {
    const authorless = { title: 'Project Hail Mary', language: 'en' as const }
    stores({})
    expect(await PublicRatingUseCase.ratingOf(authorless, day(1))).toBeUndefined()

    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    expect((await PublicRatingUseCase.ratingOf(authorless, day(2)))?.count).toBe(290_159)
  })

  // A stray edition two readers rated is not the work.
  test('is Amazon’s when too few rated it on Goodreads, theirs when Amazon has none', async () => {
    const few = goodreads(['Project Hail Mary', 'Andy Weir', '3.00', 2])
    stores({ 'goodreads.com': few, 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })

    resetFakeFirestore()
    stores({ 'goodreads.com': few, 'amazon.com': page('Artemis', '4.2', '429') })
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 3,
      count: 2,
      source: 'goodreads',
    })
  })

  test('is the most rated edition the store of its language lists', async () => {
    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })
  })

  // Every reader who opens the book reads the one lookup: the store is asked
  // once, ever.
  test('is looked up once, for every reader and for good', async () => {
    const fetched = stores({
      'goodreads.com': goodreads(),
      'amazon.com': page('Project Hail Mary', '4.7', '290,159'),
    })
    await PublicRatingUseCase.ratingOf(hailMary, day(1))
    await PublicRatingUseCase.ratingOf(hailMary, new Date(Date.UTC(2030, 0, 1)))
    expect(fetched).toHaveBeenCalledTimes(asked)
  })

  // Amazon's few votes must not hide Goodreads' many for good.
  test('is Amazon’s for a day alone when Goodreads could not be asked', async () => {
    stores({ 'amazon.com': page('Project Hail Mary', '4.1', '30') })
    expect((await PublicRatingUseCase.ratingOf(hailMary, day(1)))?.source).toBe('amazon')

    stores({ 'goodreads.com': goodreads(['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000]) })
    expect((await PublicRatingUseCase.ratingOf(hailMary, day(1)))?.source).toBe('amazon')
    expect((await PublicRatingUseCase.ratingOf(hailMary, day(2)))?.source).toBe('goodreads')
  })

  test('says when no store could be asked, and is asked again at once by a pass', async () => {
    stores({})
    expect((await PublicRatingUseCase.lookupOf(hailMary, day(1))).unreachable).toBe(true)
    expect((await PublicRatingUseCase.lookupOf(hailMary, day(1))).unreachable).toBe(true)

    stores({ 'goodreads.com': goodreads(['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000]) })
    const again = await PublicRatingUseCase.lookupOf(hailMary, day(1), true)
    expect(again.rating?.count).toBe(1_200_000)
    expect(again.unreachable).toBeUndefined()
  })

  test('falls back on amazon.com when the store of its language turns the search away', async () => {
    stores({ 'amazon.com': page('Gagner la guerre', '4.6', '1,615') })

    expect(
      await PublicRatingUseCase.ratingOf(
        { title: 'Gagner la guerre', author: 'Jean-Philippe Jaworski', language: 'fr' },
        day(1),
      ),
    ).toEqual({ stars: 4.6, count: 1_615, source: 'amazon' })
  })

  // A store that could not be asked says nothing of the book: it is asked
  // again the next day rather than never.
  test('tries again the next day when no store answers', async () => {
    const fetched = stores({})
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toBeUndefined()
    await PublicRatingUseCase.ratingOf(hailMary, day(1))
    expect(fetched).toHaveBeenCalledTimes(asked)
    fetched.mockRestore()

    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    expect(await PublicRatingUseCase.ratingOf(hailMary, day(2))).toEqual({
      stars: 4.7,
      count: 290_159,
      source: 'amazon',
    })
  })

  test('is nothing when no store rates a book of that title', async () => {
    stores({ 'amazon.com': page('Artemis', '4.2', '429') })

    expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toBeUndefined()
  })

  test('reads zero documents while warm and one after a cold start', async () => {
    stores({ 'amazon.com': page('Project Hail Mary', '4.7', '290,159') })
    await PublicRatingUseCase.ratingOf(hailMary, day(1))
    const beforeWarm = fake.docReads

    await PublicRatingUseCase.ratingOf(hailMary, day(2))
    expect(fake.docReads - beforeWarm).toBe(0)

    clearPublicRatingCache()
    const beforeCold = fake.docReads
    await PublicRatingUseCase.ratingOf(hailMary, day(2))
    expect(fake.docReads - beforeCold).toBe(1)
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
        source: 'audible',
      })
      // The book keeps Amazon's readers: two questions, two lookups.
      expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
        stars: 4.7,
        count: 290_159,
        source: 'amazon',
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

      expect(rating).toEqual({ stars: 4.9, count: 319_399, source: 'audible' })
      expect(searched).toEqual([
        'Project Hail Mary: A Novel Andy Weir',
        'Project Hail Mary Andy Weir',
      ])
    })

    test('is never another volume’s, Goodreads telling the saga before Audible is asked', async () => {
      stores({
        'api.audible.fr': audible('Hunger Games', 4.8, 9_000),
        'api.audible.com': audible('Hunger Games', 4.8, 9_000),
        'goodreads.com': goodreads(
          ['The Hunger Games (The Hunger Games, #1)', 'Suzanne Collins', '4.35', 10_489_869],
          ['Mockingjay (The Hunger Games, #3)', 'Suzanne Collins', '4.11', 3_977_914],
        ),
        'amazon.fr': page('Hunger Games', '4.7', '20,000'),
        'amazon.com': page('Hunger Games', '4.7', '20,000'),
      })
      const title = 'Hunger Games - Lever de soleil sur la moisson'
      const volume = { title, author: 'Suzanne Collins', language: 'fr' as const, audio: true }
      expect(await PublicRatingUseCase.ratingOf(volume, day(1))).toBeUndefined()
    })

    test('is Goodreads’ readers when Audible sells none of that title', async () => {
      stores({
        'api.audible.com': audible('Artemis', 4.4, 60_000),
        'goodreads.com': goodreads(['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000]),
      })

      expect(await PublicRatingUseCase.ratingOf(recording, day(1))).toEqual({
        stars: 4.5,
        count: 1_200_000,
        source: 'goodreads',
      })
    })

    test('is Amazon’s readers when neither Audible nor Goodreads answers for it', async () => {
      stores({
        'api.audible.com': audible('Artemis', 4.4, 60_000),
        'amazon.com': page('Project Hail Mary', '4.7', '290,159'),
      })

      expect(await PublicRatingUseCase.ratingOf(recording, day(1))).toEqual({
        stars: 4.7,
        count: 290_159,
        source: 'amazon',
      })
    })
  })

  describe('in-memory cache and concurrency deduplication', () => {
    test('serves warm repeat lookups without re-reading Firestore', async () => {
      fake.seed('public-ratings', 'project-hail-mary--andy-weir--en', {
        key: 'project-hail-mary--andy-weir--en',
        lookedUpAt: day(1),
        rating: { stars: 4.5, count: 1_200_000, source: 'goodreads' },
      })

      for (let i = 0; i < 5; i++) {
        expect(await PublicRatingUseCase.ratingOf(hailMary, day(1))).toEqual({
          stars: 4.5,
          count: 1_200_000,
          source: 'goodreads',
        })
      }
      expect(fake.docReads).toBe(1)
    })

    test('shares one Firestore read and one store search across concurrent requests', async () => {
      const fetched = stores({
        'goodreads.com': goodreads(['Project Hail Mary', 'Andy Weir', '4.52', 1_200_000]),
      })

      const results = await Promise.all(
        Array.from({ length: 8 }, () => PublicRatingUseCase.ratingOf(hailMary, day(1))),
      )

      for (const rating of results) {
        expect(rating).toEqual({ stars: 4.5, count: 1_200_000, source: 'goodreads' })
      }
      expect(fake.docReads).toBe(1)
      expect(fetched).toHaveBeenCalledTimes(2)
    })
  })
})
