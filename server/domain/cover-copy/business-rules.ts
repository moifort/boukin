import { createHash } from 'node:crypto'
import { CoverCopyId } from '~/domain/cover-copy/primitives'
import type { CoverCopy, CoverCopyId as CoverCopyIdType } from '~/domain/cover-copy/types'
import { ObjectPath } from '~/system/object-store/primitives'

const HOUR_MS = 3_600_000

/** How long a source fails before its image is drawn from the copy: the third
 *  nightly check in a row. A night's outage changes nothing. */
const LOST_AFTER_MS = 40 * HOUR_MS

/** How long a copy nothing draws any more is kept. */
const UNUSED_KEPT_MS = 30 * 24 * HOUR_MS

/** Below this, an image is a source's blank stand-in — Amazon's is a 43-byte
 *  transparent GIF — rather than a cover. */
export const BLANK_IMAGE_BYTES = 1000

export const copyIdOf = (url: string): CoverCopyIdType =>
  CoverCopyId(createHash('sha256').update(url).digest('hex').slice(0, 32))

export const copyPathOf = (id: CoverCopyIdType) => ObjectPath(`cover-copies/${id}`)

const OWN_PATH = '/covers/'

/** The server's own address for a copy. It never expires, unlike the signed
 *  one it leads to: an app may hand it back as the cover of a book it adds. */
export const copyAddressOf = (serverUrl: string, id: CoverCopyIdType): string =>
  `${serverUrl}${OWN_PATH}${id}`

/** The copy an address stands for when it is one of the server's own. */
export const copyBehind = (serverUrl: string, url: string): CoverCopyIdType | undefined => {
  const prefix = `${serverUrl}${OWN_PATH}`
  if (!url.startsWith(prefix)) return undefined
  const id = url.slice(prefix.length)
  return /^[0-9a-f]{32}$/.test(id) ? CoverCopyId(id) : undefined
}

/** Whether a source is asked for one image at a time: Wikimedia answers 429 to
 *  four requests at once from Cloud Run, on whichever of its hosts. */
export const isAskedSlowly = (url: string): boolean =>
  `.${new URL(url).hostname}`.endsWith('.wikimedia.org')

export const isLost = (copy: Pick<CoverCopy, 'failingSince'>, now: Date): boolean =>
  copy.failingSince !== undefined && now.getTime() - copy.failingSince.getTime() >= LOST_AFTER_MS

/** A copy once a pass knows whether anything still draws it: marked unused from
 *  the first pass that finds nothing, `expired` a month later. A month, so that
 *  a list read wrong one night costs no copy. */
export const afterUse = (copy: CoverCopy, used: boolean, now: Date): CoverCopy | 'expired' => {
  if (used) return copy.unusedSince ? { ...copy, unusedSince: undefined } : copy
  if (!copy.unusedSince) return { ...copy, unusedSince: now }
  return now.getTime() - copy.unusedSince.getTime() >= UNUSED_KEPT_MS ? 'expired' : copy
}

/** What the bytes are, told by how they begin: some sources serve a JPEG as
 *  `application/octet-stream`, and others an error page as an image. */
export const imageTypeOf = (bytes: Buffer): string | undefined => {
  const starts = (signature: string, at = 0) =>
    bytes.toString('latin1', at, at + signature.length) === signature
  if (starts('\xff\xd8\xff')) return 'image/jpeg'
  if (starts('\x89PNG')) return 'image/png'
  if (starts('GIF8')) return 'image/gif'
  if (starts('RIFF') && starts('WEBP', 8)) return 'image/webp'
  if (starts('ftypavif', 4)) return 'image/avif'
  return undefined
}

/** An answer with every lost image drawn from its copy, wherever it stands in
 *  it. Rewritten in place: the answer was built for this request alone. */
export const drawFromCopies = (
  answer: unknown,
  lost: ReadonlySet<CoverCopyIdType>,
  serverUrl: string,
): void => {
  if (!answer || typeof answer !== 'object') return
  const fields = answer as Record<string, unknown>
  for (const key of Object.keys(fields)) {
    const value = fields[key]
    if (typeof value !== 'string') drawFromCopies(value, lost, serverUrl)
    else if (value.startsWith('http')) {
      const id = copyIdOf(value)
      if (lost.has(id)) fields[key] = copyAddressOf(serverUrl, id)
    }
  }
}
