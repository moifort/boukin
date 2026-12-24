import { createHash } from 'node:crypto'
import type { RecommenderKey } from '~/domain/book/types'
import { createLogger } from '~/system/logger'
import { objectStore } from '~/system/object-store'
import { ContentType, ObjectPath } from '~/system/object-store/primitives'
import type { ObjectPath as ObjectPathValue } from '~/system/object-store/types'
import { USER_AGENT } from '~/utils/fetch'
import { fetchPublic } from '~/utils/public-url'

const logger = createLogger('influencer')

/** Past this, an answer is no profile picture. */
const MAX_BYTES = 2_000_000
const TIMEOUT_MS = 8_000

/** The body, or undefined past `MAX_BYTES`: read piece by piece and given up on
 *  there, so an address that streams without end never fills the memory. */
const bodyOf = async (response: Response): Promise<Buffer | undefined> => {
  const pieces: Uint8Array[] = []
  let length = 0
  for await (const piece of response.body ?? []) {
    length += piece.length
    // Leaving the loop cancels the stream.
    if (length > MAX_BYTES) return undefined
    pieces.push(piece)
  }
  return Buffer.concat(pieces)
}

/** The first picture one of `sources` serves, copied into the app's storage
 *  under the account's key, and `variant`'s hash when given, so a picture the
 *  reader chose gets an address of its own that no cached copy of the old one
 *  answers for: a network's own link expires within days. Nil when
 *  none answers with an image; each failure is expected (a private account, a
 *  network that refuses) and logged at info. A source may be an address a
 *  reader pasted or the model gave: only public hosts are asked, on every
 *  redirect (`fetchPublic`). */
export const copiedAvatar = async (
  key: RecommenderKey,
  sources: readonly string[],
  variant?: string,
): Promise<ObjectPathValue | undefined> => {
  const hash = (text: string) => createHash('sha1').update(text).digest('hex')
  for (const source of sources) {
    try {
      const response = await fetchPublic(source, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response) continue
      const type = response.headers.get('content-type') ?? ''
      if (!response.ok || !type.startsWith('image/')) {
        logger.info('influencer avatar not served', {
          host: new URL(source).host,
          status: response.status,
        })
        await response.body?.cancel()
        continue
      }
      const body = await bodyOf(response)
      if (!body || body.length === 0) continue
      const suffix = variant === undefined ? '' : `-${hash(variant).slice(0, 12)}`
      const path = ObjectPath(`influencers/${hash(key)}${suffix}`)
      await objectStore().write(path, body, ContentType(type.split(';')[0]))
      return path
    } catch (error) {
      logger.info('influencer avatar lookup failed', { error, host: new URL(source).host })
    }
  }
  return undefined
}
