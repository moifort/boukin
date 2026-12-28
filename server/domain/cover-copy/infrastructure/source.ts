import { BLANK_IMAGE_BYTES, imageTypeOf } from '~/domain/cover-copy/business-rules'
import type { SourceAnswer, SourceUrl } from '~/domain/cover-copy/types'
import { createLogger } from '~/system/logger'
import { bodyWithin, USER_AGENT } from '~/utils/fetch'
import { fetchPublic } from '~/utils/public-url'

const logger = createLogger('cover-copy')

const DOWNLOAD_TIMEOUT_MS = 10_000
const CHECK_TIMEOUT_MS = 5_000

/** Past this, an answer is no cover. */
const MAX_BYTES = 5_000_000

const asked = (url: SourceUrl, method: 'GET' | 'HEAD', timeoutMs: number) =>
  // An address may be one a reader pasted: only public hosts, on every redirect.
  fetchPublic(url, {
    method,
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  })

/** The image an address serves, or undefined when it serves none: a refusal, an
 *  error page, a blank stand-in. Never throws. */
export const imageAt = async (
  url: SourceUrl,
): Promise<{ body: Buffer; type: string } | undefined> => {
  const { host } = new URL(url)
  try {
    const response = await asked(url, 'GET', DOWNLOAD_TIMEOUT_MS)
    if (!response?.ok) {
      await response?.body?.cancel()
      logger.info('cover not copied', { host, status: response?.status })
      return undefined
    }
    const body = await bodyWithin(response, MAX_BYTES)
    const type = body && imageTypeOf(body)
    if (!body || !type || body.length < BLANK_IMAGE_BYTES) {
      logger.info('cover not copied', { host, status: response.status, bytes: body?.length })
      return undefined
    }
    return { body, type }
  } catch (error) {
    logger.info('cover not copied', { host, error })
    return undefined
  }
}

/** Whether a source still serves an image, its headers alone read, asked with
 *  GET where HEAD is refused. A host that cannot be reached is failing too: a
 *  server gone for good answers nothing at all. Never throws. */
export const sourceAnswerOf = async (url: SourceUrl): Promise<SourceAnswer> => {
  try {
    const head = await asked(url, 'HEAD', CHECK_TIMEOUT_MS)
    // Asked too fast: a second request would only make it worse.
    if (head?.status === 429) return 'unsure'
    const response = head && !head.ok ? await asked(url, 'GET', CHECK_TIMEOUT_MS) : head
    await response?.body?.cancel()
    if (response?.status === 429) return 'unsure'
    if (!response?.ok) return 'failing'
    const type = response.headers.get('content-type') ?? ''
    const length = Number(response.headers.get('content-length') ?? Number.NaN)
    return type.startsWith('text/') || length < BLANK_IMAGE_BYTES ? 'failing' : 'served'
  } catch {
    return 'failing'
  }
}
