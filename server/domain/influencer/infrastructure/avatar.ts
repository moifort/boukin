import { createHash } from 'node:crypto'
import type { RecommenderKey } from '~/domain/book/types'
import { createLogger } from '~/system/logger'
import { objectStore } from '~/system/object-store'
import { ContentType, ObjectPath } from '~/system/object-store/primitives'
import type { ObjectPath as ObjectPathValue } from '~/system/object-store/types'
import { USER_AGENT } from '~/utils/fetch'

const logger = createLogger('influencer')

/** Past this, an answer is no profile picture. */
const MAX_BYTES = 2_000_000
const TIMEOUT_MS = 8_000

/** The first picture one of `sources` serves, copied into the app's storage
 *  under the account's key, and `variant`'s hash when given, so a picture the
 *  reader chose gets an address of its own that no cached copy of the old one
 *  answers for: a network's own link expires within days. Nil when
 *  none answers with an image; each failure is expected (a private account, a
 *  network that refuses) and logged at info. */
export const copiedAvatar = async (
  key: RecommenderKey,
  sources: readonly string[],
  variant?: string,
): Promise<ObjectPathValue | undefined> => {
  const hash = (text: string) => createHash('sha1').update(text).digest('hex')
  for (const source of sources) {
    try {
      const response = await fetch(source, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'follow',
      })
      const type = response.headers.get('content-type') ?? ''
      if (!response.ok || !type.startsWith('image/')) {
        logger.info('influencer avatar not served', {
          host: new URL(source).host,
          status: response.status,
        })
        continue
      }
      const body = Buffer.from(await response.arrayBuffer())
      if (body.length === 0 || body.length > MAX_BYTES) continue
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
