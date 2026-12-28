import { describe, expect, test } from 'bun:test'
import { SellerName, SellerPage } from '~/domain/discovery/primitives'
import { mayBeSellerPage, sellerNameFrom } from '~/domain/discovery/seller-page'

const sought = { title: 'Le Sang des rois', author: 'Anna Benning', publisher: 'Lumen' }
const kobo = {
  name: SellerName('Kobo'),
  page: SellerPage('https://www.kobo.com/fr/fr/ebook/le-sang-des-rois'),
}

/** A shop's page of a book, as the search engines read it. */
const shopPage = ({
  title = 'Le Sang des rois, tome 2',
  author = 'Anna Benning',
  type = 'Product',
  offers = '"offers":{"@type":"Offer","price":"9.99"}',
  site = 'Kobo.com',
} = {}) => `<html><head><title>${title}</title>
  <meta property="og:site_name" content="${site}">
  <script type="application/ld+json">{"@type":"${type}","name":"${title}",${offers}}</script>
  </head><body><h1>${title}</h1><a>${author}</a></body></html>`

const nameOf = (
  html: string,
  named: Parameters<typeof sellerNameFrom>[1] = kobo,
  book: Parameters<typeof sellerNameFrom>[2] = sought,
) => sellerNameFrom(html, named, book) as string | undefined

describe('an address that may be a seller’s page', () => {
  test('is neither a shop with its own link, a readers’ catalogue nor a home page', () => {
    expect(mayBeSellerPage('https://www.kobo.com/fr/fr/ebook/carl')).toBe(true)
    expect(mayBeSellerPage('https://www.amazon.fr/dp/2226488176')).toBe(false)
    expect(mayBeSellerPage('https://www.audible.co.uk/pd/B0DM67WR2V')).toBe(false)
    expect(mayBeSellerPage('https://books.apple.com/us/book/carl/id1')).toBe(false)
    expect(mayBeSellerPage('https://www.babelio.com/livres/carl')).toBe(false)
    expect(mayBeSellerPage('https://www.bragelonne.fr/')).toBe(false)
  })
})

describe('a seller’s page', () => {
  test('that sells the book is kept under the name the model gave it', () => {
    expect(nameOf(shopPage())).toBe('Kobo')
  })

  test('of another volume, another author or an article is not the book’s', () => {
    expect(nameOf(shopPage({ title: 'Le Sang des reines' }))).toBeUndefined()
    expect(nameOf(shopPage({ author: 'Léa Martin' }))).toBeUndefined()
    expect(nameOf(shopPage({ type: 'NewsArticle' }))).toBeUndefined()
  })

  test('names the author as shops write them, and not a namesake', () => {
    const writes = (author: string, shown: string) =>
      nameOf(shopPage({ author: shown }), kobo, { ...sought, author }) !== undefined

    expect(writes('Ursula K. Le Guin', 'Ursula Le Guin')).toBe(true)
    expect(writes('George Martin', 'George R. R. Martin')).toBe(true)
    expect(writes('J.R.R. Tolkien', 'JRR Tolkien')).toBe(true)
    expect(writes('J.R.R. Tolkien', 'Tolkien, J. R. R.')).toBe(true)
    expect(writes('Émile Zola', '&Eacute;mile Zola')).toBe(true)
    expect(writes('Émile Zola', '\\u00c9mile Zola')).toBe(true)
    expect(writes('Robert Downey Jr.', 'Robert Downey')).toBe(true)
    expect(writes('Homère', 'Hom&#232;re')).toBe(true)

    expect(writes('George Martin', 'Léa Martin')).toBe(false)
    expect(writes('George Martin', 'George Martinez')).toBe(false)
    expect(writes('Homère', 'Homèrele')).toBe(false)
  })

  test('that sells nothing is kept only at the publisher’s own', () => {
    const page = shopPage({ offers: '"url":"/"', site: 'Lumen' })
    const publishers = {
      name: SellerName('Éditions Lumen'),
      page: SellerPage('https://www.editions-lumen.com/le-sang-des-rois'),
    }

    expect(nameOf(page)).toBeUndefined()
    expect(nameOf(page, publishers)).toBe('Éditions Lumen')
  })

  test('takes the site’s own name when the model’s is not on it', () => {
    expect(nameOf(shopPage(), { ...kobo, name: SellerName('Fnac') })).toBe('Kobo.com')
    expect(nameOf(shopPage({ site: '' }), { page: kobo.page })).toBeUndefined()
  })

  test('is not the publisher’s because its heading names the publisher', () => {
    const bragelonne = { ...kobo, name: SellerName('Bragelonne') }
    const title = 'Le Sang des rois - Bragelonne'

    expect(nameOf(shopPage({ title: `${title} - Fnac`, site: 'Fnac' }), bragelonne)).toBe('Fnac')
    // The site signs its titles: the name is its own.
    expect(nameOf(shopPage({ title, site: '' }), bragelonne)).toBe('Bragelonne')
  })

  test('built to hold a search in it does not hold the server', () => {
    const endless = ['"@type":[', '<meta ', '<title ', '<h1>'].map((part) => part.repeat(200_000))

    expect(nameOf(`${shopPage({ type: 'WebPage' })}${endless.join('')}`)).toBeUndefined()
  })

  test('is a house’s by what is its own in the name', () => {
    const penguin = {
      name: SellerName('Penguin Books'),
      page: SellerPage('https://www.penguin.co.uk/books/le-sang-des-rois'),
    }

    expect(nameOf(shopPage({ site: 'Penguin' }), penguin)).toBe('Penguin Books')
  })
})
