import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { sellerOf } from '~/domain/discovery/infrastructure/seller-pages'
import { SellerName, SellerPage } from '~/domain/discovery/primitives'

const kobo = {
  name: SellerName('Kobo'),
  page: SellerPage('https://www.kobo.com/fr/ebook/carl-4'),
}
const sought = { title: 'Carl 4', author: 'Matt Dinniman' }

const carl = `<title>Carl 4 | Kobo</title><h1>Carl 4</h1><p>Matt Dinniman</p>
  <script type="application/ld+json">{"@type":"Book","offers":{"price":"9.99"}}</script>`
const html = { 'content-type': 'text/html; charset=utf-8' }

/** Answers each address; one left out cannot be reached. */
const pagesAnswer = (answers: Record<string, () => Response>) =>
  spyOn(globalThis, 'fetch').mockImplementation((async (address: string) => {
    const answer = answers[address]
    if (!answer) throw new Error('unable to connect')
    return answer()
  }) as unknown as typeof fetch)

/** What a look makes of the page Kobo's address answers. */
const lookAt = (answer: () => Response) => {
  pagesAnswer({ [kobo.page]: answer })
  return sellerOf(kobo, sought)
}

afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('a seller’s page', () => {
  test('is kept once it is the book’s', async () => {
    const seller = await lookAt(() => new Response(carl, { headers: html }))

    const { page } = kobo
    expect(seller as object).toEqual({
      name: 'Kobo',
      pages: { fr: page, en: page, de: page, es: page, it: page, pt: page },
    })
  })

  test('is the one the address leads to, without its tracking', async () => {
    const led = 'https://www.kobo.com/fr/ebook/carl-4-l-oeil?utm_source=x&edition=2&srsltid=y#avis'
    pagesAnswer({
      [kobo.page]: () => new Response(null, { status: 301, headers: { location: led } }),
      [led]: () => {
        const response = new Response(carl, { headers: html })
        Object.defineProperty(response, 'url', { value: led })
        return response
      },
    })

    expect(await sellerOf(kobo, sought)).toMatchObject({
      pages: { fr: 'https://www.kobo.com/fr/ebook/carl-4-l-oeil?edition=2' },
    } as never)
  })

  test('gone, or sent back to the home page, is not one', async () => {
    expect(await lookAt(() => new Response('', { status: 404 }))).toBe('unknown')
    expect(await lookAt(() => new Response('', { status: 410 }))).toBe('unknown')

    const home = 'https://www.kobo.com/'
    pagesAnswer({
      [kobo.page]: () => new Response(null, { status: 302, headers: { location: home } }),
      [home]: () => {
        const response = new Response(carl, { headers: html })
        Object.defineProperty(response, 'url', { value: home })
        return response
      },
    })
    expect(await sellerOf(kobo, sought)).toBe('unknown')
  })

  test('that does not answer, or refuses, says nothing of the book', async () => {
    expect(await lookAt(() => new Response('', { status: 503 }))).toBe('unreachable')
    expect(await lookAt(() => new Response('', { status: 403 }))).toBe('unreachable')
    pagesAnswer({})
    expect(await sellerOf(kobo, sought)).toBe('unreachable')
  })

  test('too big, or no page at all, is given up on unread', async () => {
    let cancelled = false
    const pdf = new ReadableStream({
      pull: (stream) => stream.enqueue(new Uint8Array(1024)),
      cancel: () => {
        cancelled = true
      },
    })
    const asPdf = { headers: { 'content-type': 'application/pdf' } }
    expect(await lookAt(() => new Response(pdf, asPdf))).toBe('unknown')
    expect(cancelled).toBe(true)

    const endless = `${carl}${' '.repeat(4_000_001)}`
    expect(await lookAt(() => new Response(endless, { headers: html }))).toBe('unknown')
  })

  test('is never asked of a store with its own link', async () => {
    const asked = pagesAnswer({})
    const amazon = { page: SellerPage('https://www.amazon.fr/dp/2226488176') }

    expect(await sellerOf(amazon, sought)).toBe('unknown')
    expect(asked).not.toHaveBeenCalled()
  })
})
