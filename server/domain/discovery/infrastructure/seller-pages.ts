import { SellerPage } from '~/domain/discovery/primitives'
import { mayBeSellerPage, sellerNameFrom, type SoughtBook } from '~/domain/discovery/seller-page'
import type { NamedSeller, Seller } from '~/domain/discovery/types'
import { SUPPORTED_LANGUAGES } from '~/domain/shared/language'
import { createLogger } from '~/system/logger'
import { bodyWithin, USER_AGENT } from '~/utils/fetch'
import { optionally } from '~/utils/input'
import { fetchPublic } from '~/utils/public-url'

const logger = createLogger('discovery')

const LOOKUP_TIMEOUT_MS = 5000

/** A shop's page runs to a megabyte or two of markup; past this it is no
 *  book's. */
const MAX_BYTES = 4_000_000

/** The seller a model named, its page read: `unknown` when the page is gone, or
 *  is not the book's, `unreachable` when it could not be read, which says
 *  nothing of it. The page kept is the one the address leads to. Free. */
export const sellerOf = async (
  named: NamedSeller,
  sought: SoughtBook,
): Promise<Seller | 'unknown' | 'unreachable'> => {
  if (!mayBeSellerPage(named.page)) return 'unknown'
  const host = new URL(named.page).host
  try {
    const response = await fetchPublic(named.page, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
    })
    if (!response) return 'unknown'
    const page = optionally(withoutTracking(response.url || named.page), SellerPage)
    const type = response.headers.get('content-type')
    const isPage = page && mayBeSellerPage(page) && (!type || /html/i.test(type))
    if (!response.ok || !isPage) {
      // Nothing of the body is wanted: the connection is given back.
      await response.body?.cancel()
      if (response.ok || response.status === 404 || response.status === 410) return 'unknown'
      logger.info('seller page not read', { host, status: response.status })
      return 'unreachable'
    }
    const html = (await bodyWithin(response, MAX_BYTES))?.toString('utf8')
    const name = html && sellerNameFrom(html, { ...named, page }, sought)
    if (name)
      return {
        name,
        pages: Object.fromEntries(SUPPORTED_LANGUAGES.map((reader) => [reader, page])),
      }
    logger.info('seller page not confirmed', { host, title: sought.title })
    return 'unknown'
  } catch (error) {
    // A shop that is slow or down is its own affair: nobody here can mend it.
    logger.info('seller page not read', { host, error })
    return 'unreachable'
  }
}

/** The address without what a search engine or a campaign added to it. */
const withoutTracking = (address: string): string => {
  const url = new URL(address)
  for (const name of [...url.searchParams.keys()])
    if (/^(utm_|srsltid$|gclid$|fbclid$)/.test(name)) url.searchParams.delete(name)
  url.hash = ''
  return url.href
}
