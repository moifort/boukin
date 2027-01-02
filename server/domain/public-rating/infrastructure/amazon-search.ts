import type { BookLanguage } from '~/domain/book/types'
import type { SearchedBook } from '~/domain/public-rating/types'
import { AMAZON_STORES } from '~/domain/shared/amazon-stores'
import { createLogger } from '~/system/logger'

const logger = createLogger('amazon-search')

/** The page waits for no rating: past this, the line is drawn on a later
 *  opening. */
const LOOKUP_TIMEOUT_MS = 4000

/** The language each store's pages are asked in, as its own readers' browsers
 *  ask them. */
const ACCEPT_LANGUAGES: Record<string, string> = {
  'amazon.fr': 'fr-FR,fr;q=0.9',
  'amazon.de': 'de-DE,de;q=0.9',
  'amazon.es': 'es-ES,es;q=0.9',
  'amazon.it': 'it-IT,it;q=0.9',
  'amazon.com.br': 'pt-BR,pt;q=0.9',
  'amazon.nl': 'nl-NL,nl;q=0.9',
  'amazon.pl': 'pl-PL,pl;q=0.9',
  'amazon.se': 'sv-SE,sv;q=0.9',
  'amazon.com.tr': 'tr-TR,tr;q=0.9',
  'amazon.co.jp': 'ja-JP,ja;q=0.9',
}

/** The store every language falls back on: the largest, and the one that
 *  lists the most editions of every language. */
export const FALLBACK_STORE = 'amazon.com'

/** The store that sells the books of a language, where its readers rate them. */
export const storeOf = (language: BookLanguage): string => AMAZON_STORES[language] ?? FALLBACK_STORE

/** The books a store's search lists for those words, each with its rating;
 *  a result nobody rated is left out. `unreachable` when the store turned the
 *  search away — a captcha, a 503 — or did not answer: that says nothing of
 *  the book. Never throws. */
export const searchAmazon = async (
  store: string,
  words: string,
): Promise<SearchedBook[] | 'unreachable'> => {
  const url = `https://www.${store}/s?${new URLSearchParams({ k: words, i: 'stripbooks' })}`
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      headers: {
        // Amazon serves nothing at all to a client that does not look like a
        // browser.
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        accept: 'text/html,application/xhtml+xml',
        // A search without a language is answered a 503.
        'accept-language': ACCEPT_LANGUAGES[store] ?? 'en-US,en;q=0.9',
      },
    })
    // A 202 with an empty page, a 500, a 503: Amazon turning a robot away,
    // which reads fine a little later.
    if (response.status !== 200) {
      logger.info('Amazon turned the search away', { store, status: response.status })
      return 'unreachable'
    }
    const html = await response.text()
    const results = searchedBooksIn(html)
    if (results === 'captcha') {
      logger.info('Amazon answered a captcha', { store })
      return 'unreachable'
    }
    if (results === 'unlisted') {
      logger.info('Amazon answered a page that lists nothing', { store })
      return 'unreachable'
    }
    return results
  } catch (error) {
    logger.info('Amazon search did not answer', { store, error })
    return 'unreachable'
  }
}

/** The rated books of a search page, in its order; `captcha` when Amazon
 *  answered its robot check instead, `unlisted` when the page lists no result
 *  at all — a degraded page Amazon serves a robot, which says nothing of the
 *  book and must not be kept as « no rating ». Exported for its tests: the
 *  parsing is where the page's habits show. */
export const searchedBooksIn = (html: string): SearchedBook[] | 'captcha' | 'unlisted' => {
  if (/validateCaptcha|opfcaptcha/.test(html)) return 'captcha'
  const items = html.split(/data-component-type="s-search-result"/).slice(1)
  if (items.length === 0) return 'unlisted'
  return items.flatMap((item) => {
    const title = titleIn(item)
    const stars = starsIn(item)
    const count = countIn(item)
    return title && stars !== undefined && count !== undefined ? [{ title, stars, count }] : []
  })
}

const titleIn = (item: string): string | undefined => {
  const raw =
    /<h2[^>]*aria-label="([^"]+)"/.exec(item)?.[1] ??
    /<h2[^>]*>[\s\S]*?<span[^>]*>([^<]+)<\/span>/.exec(item)?.[1]
  return raw ? decodeEntities(raw).trim() : undefined
}

/** "4.7 out of 5 stars", "4,7 sur 5 étoiles", "4,7 von 5 Sternen". */
const starsIn = (item: string): number | undefined => {
  const found = /(\d[.,]\d) (?:out of|sur|von|de|su|van|z|av|üzerinden) 5/.exec(item)?.[1]
  const stars = found ? Number(found.replace(',', '.')) : Number.NaN
  return stars > 0 && stars <= 5 ? stars : undefined
}

/** "290,159 ratings", "1 234 évaluations", "1.234 Sternebewertungen". */
const countIn = (item: string): number | undefined => {
  const found =
    /aria-label="([\d\s.,\u00a0\u202f]+) (?:ratings?|évaluations?|notes?|valutazioni|valoraciones|Sternebewertungen|Bewertungen|beoordelingen|oceny|betyg|değerlendirme)"/.exec(
      item,
    )?.[1]
  const count = found ? Number(found.replace(/\D/g, '')) : Number.NaN
  return Number.isInteger(count) && count > 0 ? count : undefined
}

const decodeEntities = (text: string) =>
  text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
