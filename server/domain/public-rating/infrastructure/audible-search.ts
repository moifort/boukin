import type { BookLanguage } from '~/domain/book/types'
import type { SearchedBook } from '~/domain/public-rating/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('public-rating')

const SEARCH_TIMEOUT_MS = 4000

/** Audible's public catalogue for each language a recording is sold in: the
 *  one its own apps read, which needs no account. */
const AUDIBLE_DOMAINS: Partial<Record<BookLanguage, string>> = {
  fr: 'api.audible.fr',
  de: 'api.audible.de',
  es: 'api.audible.es',
  it: 'api.audible.it',
  pt: 'api.audible.com.br',
  ja: 'api.audible.co.jp',
}

export const FALLBACK_AUDIBLE = 'api.audible.com'

/** How Audible names each language on a product. */
const AUDIBLE_LANGUAGES: Partial<Record<BookLanguage, string>> = {
  fr: 'french',
  en: 'english',
  de: 'german',
  es: 'spanish',
  it: 'italian',
  pt: 'portuguese',
  ja: 'japanese',
}

export const audibleOf = (language: BookLanguage): string =>
  AUDIBLE_DOMAINS[language] ?? FALLBACK_AUDIBLE

type Product = {
  title?: string
  language?: string
  rating?: { overall_distribution?: { average_rating?: number; num_ratings?: number } }
}

/** The recordings an Audible catalogue lists for those words, in that
 *  language, with their listeners' rating; `unreachable` when it could not be
 *  asked. A recording nobody rated is left out. */
export const searchAudible = async (
  domain: string,
  words: string,
  language: BookLanguage,
): Promise<SearchedBook[] | 'unreachable'> => {
  const url =
    `https://${domain}/1.0/catalog/products?keywords=${encodeURIComponent(words)}` +
    '&num_results=20&response_groups=rating,product_desc,product_attrs'
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS) })
    if (!response.ok) {
      logger.info('Audible search turned away', { domain, status: response.status })
      return 'unreachable'
    }
    const { products } = (await response.json()) as { products?: Product[] }
    return recordingsIn(products ?? [], language)
  } catch (error) {
    logger.info('Audible search turned away', { domain, error })
    return 'unreachable'
  }
}

/** The rated recordings of an answer, in the language asked. */
export const recordingsIn = (products: Product[], language: BookLanguage): SearchedBook[] => {
  const expected = AUDIBLE_LANGUAGES[language]
  return products.flatMap((product) => {
    const overall = product.rating?.overall_distribution
    const stars = overall?.average_rating ?? 0
    const count = overall?.num_ratings ?? 0
    if (!product.title || stars <= 0 || count <= 0) return []
    if (expected && product.language && product.language !== expected) return []
    return [{ title: product.title, stars: Math.round(stars * 10) / 10, count }]
  })
}
