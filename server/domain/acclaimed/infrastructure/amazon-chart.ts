import type { ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('amazon-chart')

/** A chart page is read by the monthly pass, nobody waits on it. */
const PAGE_TIMEOUT_MS = 10_000

/** The two pages a chart lists its fifty best-sellers on. */
const CHART_PAGES = [1, 2] as const

const ACCEPT_LANGUAGES: Record<string, string> = {
  'amazon.fr': 'fr-FR,fr;q=0.9',
  'amazon.com': 'en-US,en;q=0.9',
}

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

/** The cookies each store handed its home page, sent with every chart page:
 *  a visitor who arrives on a chart with no session at all is what Amazon
 *  answers with a captcha. One session a store for the pass. */
const sessions = new Map<string, Promise<string | undefined>>()

/** Drops the sessions, so the next chart opens a fresh one. */
export const forgetSessions = () => sessions.clear()

const sessionOf = (store: string): Promise<string | undefined> => {
  const known = sessions.get(store)
  if (known) return known
  const opened = openSession(store)
  sessions.set(store, opened)
  return opened
}

const openSession = async (store: string): Promise<string | undefined> => {
  try {
    const response = await fetch(`https://www.${store}/`, {
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      headers: browserHeaders(store),
    })
    await response.body?.cancel()
    const cookies = response.headers
      .getSetCookie()
      .map((cookie) => cookie.split(';')[0])
      .filter((cookie): cookie is string => !!cookie)
    return cookies.length > 0 ? cookies.join('; ') : undefined
  } catch (error) {
    logger.info('Amazon home page did not answer', { store, error })
    return undefined
  }
}

/** What Safari sends for a page opened in its window. */
const browserHeaders = (store: string): Record<string, string> => ({
  'user-agent': USER_AGENT,
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': ACCEPT_LANGUAGES[store] ?? 'en-US,en;q=0.9',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'upgrade-insecure-requests': '1',
})

/** The books a chart lists, rated, in its order: its two pages. `unreachable`
 *  when Amazon turned the first page away — a captcha, a 503 — or did not
 *  answer, so the chart kept stays as it was. Never throws. */
export const readChart = async (chart: StoreChart): Promise<ChartedBook[] | 'unreachable'> => {
  const books: ChartedBook[] = []
  for (const page of CHART_PAGES) {
    const read = await readPage(chart, page)
    if (read === 'unreachable') {
      if (page === 1) return 'unreachable'
      break
    }
    books.push(...read)
  }
  return books
}

const readPage = async (
  chart: StoreChart,
  page: number,
): Promise<ChartedBook[] | 'unreachable'> => {
  const url = `https://www.${chart.store}/gp/bestsellers/books/${chart.node}?pg=${page}`
  try {
    const cookie = await sessionOf(chart.store)
    const response = await fetch(url, {
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      // Amazon serves nothing at all to a client that does not look like a
      // browser: Safari's headers, the session, the store it came from.
      headers: {
        ...browserHeaders(chart.store),
        referer: `https://www.${chart.store}/`,
        'sec-fetch-site': 'same-origin',
        ...(cookie ? { cookie } : {}),
      },
    })
    if (response.status !== 200) {
      logger.info('Amazon turned the chart away', {
        chart: chart.id,
        page,
        status: response.status,
      })
      return 'unreachable'
    }
    const books = chartedBooksIn(await response.text())
    if (books === 'captcha') {
      logger.info('Amazon answered a captcha', { chart: chart.id, page })
      return 'unreachable'
    }
    return books
  } catch (error) {
    logger.info('Amazon chart did not answer', { chart: chart.id, page, error })
    return 'unreachable'
  }
}

/** The books of a chart page, in its order, each with what its card says, or
 *  `captcha` when Amazon answered its robot check instead. A book nobody rated
 *  is listed with no rating. Exported for its tests: the parsing is where the
 *  page's habits show. */
export const chartedBooksIn = (html: string): ChartedBook[] | 'captcha' => {
  if (/validateCaptcha|opfcaptcha/.test(html)) return 'captcha'
  return html
    .split(/id="p13n-asin-index-\d+"/)
    .slice(1)
    .flatMap((card): ChartedBook[] => {
      const asin = /data-asin="([0-9A-Z]{10})"/i.exec(card)?.[1]
      const title = /<img alt="([^"]+)"/.exec(card)?.[1]
      if (!asin || !title) return []
      const rating = ratingIn(card)
      const author = linesIn(card)[1]
      const binding = /a-color-secondary a-text-normal">([^<]+)</.exec(card)?.[1]
      const imageUrl = /<img alt="[^"]*" src="([^"]+)"/.exec(card)?.[1]
      return [
        {
          asin,
          title: decodeEntities(title).trim(),
          ...(author ? { author: decodeEntities(author).trim() } : {}),
          ...(binding ? { binding: decodeEntities(binding).trim() } : {}),
          stars: rating?.stars ?? 0,
          count: rating?.count ?? 0,
          ...(imageUrl ? { imageUrl } : {}),
        },
      ]
    })
}

/** The title and the author, the two clamped lines of a card. */
const linesIn = (card: string): string[] =>
  [...card.matchAll(/line-clamp-\d[^"]*">([^<]*)</g)].map((match) => match[1] ?? '')

/** "4,7 sur 5 étoiles, 3 216 évaluations", "4.6 out of 5 stars, 136,901
 *  ratings": Amazon writes the spaces as non-breaking ones. */
const ratingIn = (card: string): { stars: number; count: number } | undefined => {
  const found = /aria-label="(\d[.,]\d) (?:out of|sur)\s5\s[^,"]*,\s([\d\s.,\u00a0\u202f]+)\s/.exec(
    card,
  )
  if (!found?.[1] || !found[2]) return undefined
  const stars = Number(found[1].replace(',', '.'))
  const count = Number(found[2].replace(/\D/g, ''))
  return stars > 0 && stars <= 5 && Number.isInteger(count) && count > 0
    ? { stars, count }
    : undefined
}

const decodeEntities = (text: string) =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
