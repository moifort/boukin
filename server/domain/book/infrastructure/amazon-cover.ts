import { isbn10Of } from '~/domain/book/business-rules'
import { CoverUrl } from '~/domain/book/primitives'
import type { CoverUrl as CoverUrlType, Isbn13 } from '~/domain/book/types'
import type { KindleAsin } from '~/domain/kindle/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('amazon-cover')

/** A slow answer costs the reader a longer scan for a cosmetic field. */
const LOOKUP_TIMEOUT_MS = 3000

/** 500 px tall and around 20 KB, the weight of Open Library's medium cover. The
 *  usual `_SL500_` size suffix is ignored on this path, which then serves a
 *  160 px thumbnail that blurs on a Retina book sheet. */
const coverUrlOf = (asin: string) =>
  `https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`

/** Amazon's cover for an ASIN — an ISBN-10 or a Kindle title's — or undefined
 *  when it has none. A missing cover still answers 200, with a 43-byte
 *  transparent GIF: the content type tells the two apart without downloading
 *  the image. Never throws. */
const coverAtAsin = async (
  asin: string,
  context: Record<string, unknown>,
): Promise<CoverUrlType | undefined> => {
  const url = coverUrlOf(asin)
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    })
    // A 404 is a cover Amazon does not have, which is an answer, not a failure.
    if (!response.ok) {
      if (response.status !== 404)
        logger.warn('Amazon cover lookup failed', { ...context, status: response.status })
      return undefined
    }
    return response.headers.get('content-type')?.startsWith('image/jpeg')
      ? CoverUrl(url)
      : undefined
  } catch (error) {
    logger.warn('Amazon cover lookup failed', { ...context, error })
    return undefined
  }
}

/** Amazon's cover for an ISBN, or undefined when it has none.
 *
 *  The first source asked, for the quality of what it answers: the cover of the
 *  exact edition, at a size a Retina book sheet can draw. The URL pattern is
 *  undocumented and carries no promise of lasting, which is why Open Library
 *  stays behind it: a cover that later disappears fails to load, and the app
 *  falls back to its placeholder.
 *
 *  Never throws: a failed lookup is a book without a cover, not a failed scan. */
export const amazonCoverOf = async (isbn13: Isbn13): Promise<CoverUrlType | undefined> => {
  const asin = isbn10Of(isbn13)
  return asin ? coverAtAsin(asin, { isbn13 }) : undefined
}

/** Amazon's cover for a Kindle title, by its ASIN: what a Kindle import that
 *  predates the sync's covers never stored, and what no ISBN lookup finds, a
 *  Kindle edition having none (30 coverless records on 2026-12-14). Never
 *  throws. */
export const kindleCoverOf = (kindleAsin: KindleAsin): Promise<CoverUrlType | undefined> =>
  coverAtAsin(kindleAsin, { kindleAsin })
