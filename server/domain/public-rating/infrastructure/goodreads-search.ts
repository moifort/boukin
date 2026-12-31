import type { SearchedBook } from '~/domain/public-rating/types'
import { createLogger } from '~/system/logger'
import { USER_AGENT } from '~/utils/fetch'

const logger = createLogger('goodreads-search')

/** The page waits for no rating: past this, Amazon is asked instead. */
const SEARCH_TIMEOUT_MS = 4000

type FoundBook = {
  title?: unknown
  avgRating?: unknown
  ratingsCount?: unknown
  author?: { name?: unknown } | null
}

/** The books Goodreads' own search box suggests for those words, each with its
 *  author and its readers' rating, every edition and translation of a work
 *  pooled; a book nobody rated is left out. `unreachable` when it could not be
 *  asked. The address is the site's, undocumented: one that refuses us or
 *  answers something else is reported, since every book then falls back on
 *  Amazon in silence. Never throws. */
export const searchGoodreads = async (words: string): Promise<SearchedBook[] | 'unreachable'> => {
  const url = `https://www.goodreads.com/book/auto_complete?${new URLSearchParams({ format: 'json', q: words })}`
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT },
    })
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      logger.warn('Goodreads refuses the search', { status: response.status })
      return 'unreachable'
    }
    if (response.status !== 200) {
      logger.info('Goodreads turned the search away', { status: response.status })
      return 'unreachable'
    }
    const found: unknown = await response.json().catch((error) => {
      if (error instanceof SyntaxError) return undefined
      throw error
    })
    if (!Array.isArray(found)) {
      logger.warn('Goodreads answered no list of books')
      return 'unreachable'
    }
    return ratedBooksIn(found)
  } catch (error) {
    logger.info('Goodreads search did not answer', { error })
    return 'unreachable'
  }
}

/** The rated books of an answer, to one decimal, in its order. */
export const ratedBooksIn = (found: readonly (FoundBook | null)[]): SearchedBook[] =>
  found.flatMap((book) => {
    const { title, avgRating, ratingsCount, author } = book ?? {}
    const stars = Math.round(Number(avgRating) * 10) / 10
    const count = Number(ratingsCount)
    if (
      typeof title !== 'string' ||
      !title ||
      !(stars > 0 && stars <= 5) ||
      !Number.isInteger(count) ||
      count <= 0
    )
      return []
    return [{ title, author: typeof author?.name === 'string' ? author.name : '', stars, count }]
  })
