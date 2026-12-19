import { describe, expect, test } from 'bun:test'
import { chartedBooksIn } from '~/domain/acclaimed/infrastructure/amazon-chart'

const NBSP = '\u00a0'

/** One card of a chart page, as Amazon writes it, trimmed of what the parsing
 *  never reads. */
const card = (
  index: number,
  asin: string,
  title: string,
  author: string,
  rating: string,
  binding: string,
) =>
  `<div id="p13n-asin-index-${index}" class="a-cardui"><div data-asin="${asin}">` +
  `<a aria-hidden="true" href="/dp/${asin}"><img alt="${title}" src="https://images-eu.ssl-images-amazon.com/images/I/61HLU-TCZ8L._AC_UL300_SR300,200_.jpg" class="a-dynamic-image"/></a>` +
  `<a href="/dp/${asin}"><span><div class="_cDEzb_p13n-sc-css-line-clamp-1_1Fn1y">${title}</div></span></a>` +
  `<div class="a-row a-size-small"><a href="/e/B000"><div class="_cDEzb_p13n-sc-css-line-clamp-1_1Fn1y">${author}</div></a></div>` +
  (rating
    ? `<div class="a-icon-row"><a aria-label="${rating}" class="a-link-normal" href="/product-reviews/${asin}"></a></div>`
    : '') +
  `<div class="a-row a-size-small"><span class="a-size-small a-color-secondary a-text-normal">${binding}</span></div></div></div>`

describe('a chart page', () => {
  test('lists each book with its rating, in French', () => {
    const html = `<ol>${card(0, '2266320483', 'Dune - tome 1 : Dune', 'Frank Herbert', `4,7 sur 5${NBSP}étoiles, 3${NBSP}216${NBSP}évaluations`, 'Poche')}${card(1, '2330181051', 'Le Probl&#xE8;me &#xE0; trois corps', 'Cixin Liu', '', 'Poche')}</ol>`
    expect(chartedBooksIn(html)).toEqual([
      {
        asin: '2266320483',
        title: 'Dune - tome 1 : Dune',
        author: 'Frank Herbert',
        binding: 'Poche',
        stars: 4.7,
        count: 3216,
        imageUrl:
          'https://images-eu.ssl-images-amazon.com/images/I/61HLU-TCZ8L._AC_UL300_SR300,200_.jpg',
      },
      expect.objectContaining({ title: 'Le Problème à trois corps', stars: 0, count: 0 }),
    ])
  })

  test('lists each book with its rating, in English', () => {
    const html = card(
      0,
      'B08V8877BY',
      'Dungeon Crawler Carl',
      'Matt Dinniman',
      '4.6 out of 5 stars, 136,901 ratings',
      'Audible Audiobook',
    )
    expect(chartedBooksIn(html)).toEqual([
      expect.objectContaining({
        asin: 'B08V8877BY',
        stars: 4.6,
        count: 136_901,
        binding: 'Audible Audiobook',
      }),
    ])
  })

  test('is a captcha when Amazon checks for a robot', () => {
    expect(chartedBooksIn('<form action="/errors/validateCaptcha">')).toBe('captcha')
  })
})
