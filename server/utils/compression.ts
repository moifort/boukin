import { promisify } from 'node:util'
import { gzip } from 'node:zlib'

const gzipped = promisify(gzip)

/** Under this, an answer already fits the first packets: nothing to win. */
const WORTH_COMPRESSING_BYTES = 1024

/** Whether an `Accept-Encoding` header takes gzip: named, or by `*`, and not refused with
 *  `q=0`. A header that names gzip decides alone, whatever `*` says. */
export const acceptsGzip = (acceptEncoding: string | undefined): boolean => {
  if (!acceptEncoding) return false
  const weights = new Map(
    acceptEncoding.split(',').map((entry) => {
      const [coding, ...parameters] = entry.split(';').map((part) => part.trim().toLowerCase())
      const weight = parameters.find((parameter) => parameter.startsWith('q='))
      return [coding, weight ? Number(weight.slice(2)) : 1] as const
    }),
  )
  return (weights.get('gzip') ?? weights.get('*') ?? 0) > 0
}

/** The body gzipped when the client takes it and it is worth it, else undefined: Cloud Run
 *  compresses nothing itself. gzip rather than Brotli, the one coding both URLSession and
 *  OkHttp ask for and decode on their own, so installed builds benefit without an update. */
export const gzippedFor = async (
  acceptEncoding: string | undefined,
  body: string,
): Promise<Buffer | undefined> => {
  if (!acceptsGzip(acceptEncoding)) return undefined
  const bytes = Buffer.from(body, 'utf8')
  return bytes.byteLength < WORTH_COMPRESSING_BYTES ? undefined : gzipped(bytes)
}
