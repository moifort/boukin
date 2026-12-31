import { SellerName } from '~/domain/discovery/primitives'
import type {
  NamedSeller,
  SellerName as SellerNameType,
  SellerPage,
} from '~/domain/discovery/types'
import { plainTextOf } from '~/domain/shared/plain-text'
import { isPresent, optionally } from '~/utils/input'
import { slugify } from '~/utils/slug'

/** The sites that sell nothing of their own: readers' catalogues, social
 *  networks, encyclopedias. Audible, Amazon and Apple Books are asked by their
 *  own means, an ASIN, an ISBN and Apple's search: a page of theirs a model
 *  names may be another country's, or another edition's. */
const NOT_SELLERS =
  /(^|\.)(amazon|audible|apple|goodreads|babelio|thestorygraph|librarything|fantasticfiction|openlibrary|bookbub|hardcover|booknode|livraddict|bedetheque|manga-news|nautiljon|wikipedia|fandom|facebook|instagram|tiktok|youtube|reddit|twitter|x|threads|pinterest|linktr|google|bing)\.[a-z.]+$/

/** What a page is asked to be of. */
export type SoughtBook = {
  title: string
  author?: string
  isbn13?: string
  publisher?: string
}

/** Whether an address may be a book's page at a seller's: not a site that sells
 *  nothing, and not its home page, where a page taken down often leads. */
export const mayBeSellerPage = (address: string): boolean => {
  const { hostname, pathname } = new URL(address)
  return !NOT_SELLERS.test(hostname) && pathname.replace(/\/+$/, '') !== ''
}

/** Whose page this is, once it is the book's: its heading names the title, it
 *  names the author, and it says of itself that it is a book or a product. An
 *  article that announces the book names both and is neither; the page of
 *  another volume names another title. A site that is not the publisher's own
 *  must sell it, at a price: some only list what is coming. */
export const sellerNameFrom = (
  html: string,
  { name, page }: NamedSeller,
  sought: SoughtBook,
): SellerNameType | undefined => {
  const headings = headingsOf(html).map(slugify)
  const title = slugify(sought.title)
  if (!title || !headings.some((heading) => `-${heading}-`.includes(`-${title}-`))) return undefined
  if (!isByAuthor(html, sought.author)) return undefined
  if (!isOfAProduct(html, sought.isbn13)) return undefined
  const isPublishers = isNamedIn([new URL(page).hostname], sought.publisher)
  return isPublishers || hasAPrice(html) ? nameOnPage(html, page, name) : undefined
}

/** Whether a page names the author, as it may write them: a middle name more or
 *  less (« Ursula Le Guin »), initials run together (« JRR Tolkien »), the
 *  surname first. A surname alone is not enough: Martin is also a street. */
const isByAuthor = (html: string, author: string | undefined): boolean => {
  const names = slugify(author ?? '')
    .replace(/-(?:jr|sr)$/, '')
    .split('-')
    .filter(Boolean)
  const [first, last] = [names[0], names.at(-1)]
  if (!first || !last) return true
  const text = `-${slugify(withoutEntities(html))}-`
  if (names.length === 1) return text.includes(`-${first}-`)
  return new RegExp(
    [
      `-${names.join('-?')}-`,
      `-${first}(?:-[a-z0-9]+){0,2}-${last}-`,
      `-${last}-${names.slice(0, -1).join('-?')}-`,
    ].join('|'),
  ).test(text)
}

/** A page's letters as they read: « &eacute; », « &#233; » and « \u00e9 » are
 *  all an é, of which only the letter counts here. */
const withoutEntities = (html: string): string =>
  html
    .replace(/&([a-z])(?:acute|grave|circ|uml|cedil|tilde|ring|slash|caron);/gi, '$1')
    .replace(/&#(?:x([0-9a-f]{1,5})|(\d{1,6}));|\\u([0-9a-f]{4})/gi, (_, hex, decimal, escaped) =>
      String.fromCodePoint(decimal ? Number(decimal) : Number.parseInt(hex ?? escaped, 16)),
    )

/** What a page calls itself. Every search in a page is bounded: one built to
 *  hold an endless tag must not hold the server. */
const headingsOf = (html: string): string[] =>
  [
    ...['og:title', 'twitter:title'].map((property) => metaOf(html, property)),
    ...[...html.matchAll(/<(title|h1)\b[^<>]{0,1000}>([\s\S]{0,600}?)<\/\1>/gi)].map(
      (match) => match[2],
    ),
  ]
    .map(plainTextOf)
    .filter(isPresent)

const metaOf = (html: string, property: string): string | undefined => {
  const tag = [...html.matchAll(/<meta\s[^<>]{0,4000}>/gi)]
    .map(([found]) => found)
    .find((found) => new RegExp(`(?:property|name)=["']${property}["']`, 'i').test(found))
  return tag
    ?.match(/content=(?:"([^"]*)"|'([^']*)')/i)
    ?.slice(1)
    .find(isPresent)
}

/** What a shop's or a publisher's page says of itself, in the structured data
 *  the search engines read, or in its sharing tags. */
const isOfAProduct = (html: string, isbn13: string | undefined): boolean =>
  /"@type"\s*:\s*(?:\[[^\]]{0,200})?"(?:Book|Product|ProductGroup|Audiobook|IndividualProduct)"/.test(
    html,
  ) ||
  /itemtype=["']https?:\/\/schema\.org\/(?:Book|Product|Audiobook)["']/i.test(html) ||
  /^(?:book|books\.book|product|og:product|product\.item)$/i.test(metaOf(html, 'og:type') ?? '') ||
  (isbn13 !== undefined && html.replace(/(\d)[-\s](?=\d)/g, '$1').includes(isbn13))

const hasAPrice = (html: string): boolean =>
  /"offers"\s*:|"price"\s*:|itemprop=["']price["']|(?:product|og):price:amount/i.test(html)

/** The name of a page's site: the model's once the address or the site's own
 *  name bears it out, so that a button never names a shop it does not open, else
 *  the one the page gives itself. A title ends with its site's name: whatever
 *  comes before is the book's, its publisher included. */
const nameOnPage = (
  html: string,
  page: SellerPage,
  named: SellerNameType | undefined,
): SellerNameType | undefined => {
  const site = metaOf(html, 'og:site_name')
  const [, title = ''] = /<title\b[^<>]{0,1000}>([\s\S]{0,600}?)<\/title>/i.exec(html) ?? []
  const signature =
    title
      .split(/\s[-–—|:•·]\s/)
      .slice(1)
      .at(-1) ?? ''
  return isNamedIn([new URL(page).hostname, site ?? '', signature], named)
    ? named
    : optionally(plainTextOf(site), SellerName)
}

/** The words that name a trade rather than a house. */
const TRADE_WORDS =
  /\b(?:the|editions?|editeur|publishing|publishers?|press|books?|livres?|librairie|bookshop|bookstore|house|group|groupe|audio|verlag|editorial)\b/g

/** Whether one of these texts bears a house's name, by what is its own in it:
 *  « Penguin Books » is penguin.co.uk's. */
const isNamedIn = (texts: readonly string[], name: string | undefined): boolean => {
  const own = slugify(name ?? '')
    .replaceAll('-', ' ')
    .replace(TRADE_WORDS, '')
    .replaceAll(' ', '')
  return own.length > 1 && texts.some((text) => slugify(text).replaceAll('-', '').includes(own))
}
