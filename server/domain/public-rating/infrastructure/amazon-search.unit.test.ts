import { describe, expect, test } from 'bun:test'
import { searchedBooksIn } from '~/domain/public-rating/infrastructure/amazon-search'

/** One result as amazon.com lists it, cut down to what is read. */
const result = (title: string, stars: string, count: string) =>
  `<div data-component-type="s-search-result" data-asin="X">` +
  `<h2 aria-label="${title}" class="a-size-medium"><span>${title}</span></h2>` +
  `<span data-a-popover="{&quot;popoverLabel&quot;:&quot;${stars} out of 5 stars, rating details&quot;}">` +
  `<span class="a-icon-alt">${stars} out of 5 stars</span></span>` +
  `<a aria-label="${count} ratings" href="/dp/X#customerReviews"></a></div>`

describe('a store’s search page', () => {
  test('lists each rated book with its stars and its count', () => {
    const html = `<html>${result('Project Hail Mary', '4.7', '290,159')}${result('Artemis', '4.2', '1')}</html>`

    expect(searchedBooksIn(html)).toEqual([
      { title: 'Project Hail Mary', stars: 4.7, count: 290_159 },
      { title: 'Artemis', stars: 4.2, count: 1 },
    ])
  })

  test('reads a French store’s decimal comma and spaced thousands', () => {
    const html =
      `<div data-component-type="s-search-result"><h2 aria-label="Gagner la guerre"></h2>` +
      `<span class="a-icon-alt">4,6 sur 5 étoiles</span>` +
      `<a aria-label="1 615 évaluations"></a></div>`

    expect(searchedBooksIn(html)).toEqual([{ title: 'Gagner la guerre', stars: 4.6, count: 1_615 }])
  })

  test('leaves out a book nobody rated', () => {
    const html = `<div data-component-type="s-search-result"><h2 aria-label="Le Sablier Noir - Tome 2"></h2></div>`

    expect(searchedBooksIn(html)).toEqual([])
  })

  test('decodes the entities of a title', () => {
    const html = result('Zoe&#39;s Tale &amp; more', '4.2', '8,892')

    expect(searchedBooksIn(html)).toEqual([
      { title: "Zoe's Tale & more", stars: 4.2, count: 8_892 },
    ])
  })

  test('tells a page that lists no result apart from one whose results nobody rated', () => {
    expect(searchedBooksIn('<html><body><div id="search"></div></body></html>')).toBe('unlisted')
  })

  test('tells Amazon’s robot check apart', () => {
    expect(searchedBooksIn('<form action="/errors/validateCaptcha">')).toBe('captcha')
  })
})
