import { request } from 'node:https'
import type { LookupFunction } from 'node:net'
import { createLogger } from '~/system/logger'
import { isTimeout } from '~/utils/fetch'

const logger = createLogger('dns-over-https')

/** Cloudflare's resolver, addressed by IP so that reaching it needs no name lookup. */
const CLOUDFLARE_DNS_URL = 'https://1.1.1.1/dns-query'

/** Cloudflare answers in tens of milliseconds; past this the platform's resolver is tried. */
const RESOLVE_TIMEOUT_MS = 2000

/** How long a resolved IPv4 address is reused in memory before asking Cloudflare again. */
const RESOLVE_CACHE_TTL_MS = 5 * 60 * 1000

/** An IPv4 address record in a DNS answer; aliases (CNAME, 5) come before it. */
const ADDRESS_RECORD = 1

type DnsJsonAnswer = { Answer?: { type: number; data: string }[] }

const resolvedAddresses = new Map<string, { address: string; expiresAt: number }>()

/** Forgets cached DNS-over-HTTPS answers, for tests. */
export const forgetResolvedAddresses = () => {
  resolvedAddresses.clear()
}

/** The IPv4 address Cloudflare's public resolver gives for a host name, asked
 *  over HTTPS; undefined when it has none or cannot be reached.
 *
 *  For the hosts whose name servers do not answer the platform's resolver: Cloud
 *  Run resolves through Google Public DNS, which the BnF's name servers leave
 *  unanswered most of the time.
 *
 *  Never throws: a missing address sends the caller back to the platform's resolver. */
export const addressFromCloudflare = async (hostname: string): Promise<string | undefined> => {
  const cached = resolvedAddresses.get(hostname)
  if (cached && Date.now() < cached.expiresAt) return cached.address
  const url = `${CLOUDFLARE_DNS_URL}?${new URLSearchParams({ name: hostname, type: 'A' })}`
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/dns-json' },
      signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
    })
    if (!response.ok) {
      logger.warn('Cloudflare name lookup failed', { status: response.status, hostname })
      return undefined
    }
    const { Answer } = (await response.json()) as DnsJsonAnswer
    const address = Answer?.find(({ type }) => type === ADDRESS_RECORD)?.data
    if (address)
      resolvedAddresses.set(hostname, { address, expiresAt: Date.now() + RESOLVE_CACHE_TTL_MS })
    return address
  } catch (error) {
    if (isTimeout(error)) logger.info('Cloudflare name lookup timed out', { hostname })
    else logger.warn('Cloudflare name lookup failed', { error, hostname })
    return undefined
  }
}

/** Whether the server dropped the connection before its whole answer came: closed, reset or
 *  cut midway, all three carry this code. */
const isDroppedConnection = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ECONNRESET'

/** A GET of an HTTPS URL at a known address, without resolving its host name.
 *  The TLS handshake still names the host and checks its certificate against
 *  it, so the address only says where to connect, never whom to trust.
 *
 *  Unlike `fetch`, it sends no header of its own: a server that refuses a request
 *  without a user agent, as the BnF does with a 403, needs one in `headers`.
 *
 *  Connections are kept from one request to the next, and a server may drop one just as it is
 *  used again. Like `fetch`, it then asks once more, on a new connection, within the same
 *  `timeoutMs`.
 *
 *  Fails like `fetch` on a timeout: a `DOMException` named `TimeoutError`. */
export const fetchFromAddress = async (
  url: string,
  address: string,
  { timeoutMs, headers }: { timeoutMs: number; headers: Record<string, string> },
): Promise<Response> => {
  const deadline = performance.now() + timeoutMs
  try {
    return await askedOnce(url, address, { timeoutMs, headers })
  } catch (error) {
    const remainingMs = deadline - performance.now()
    if (!isDroppedConnection(error) || remainingMs <= 0) throw error
    return askedOnce(url, address, { timeoutMs: remainingMs, headers, agent: false })
  }
}

/** One try of `fetchFromAddress`; `agent: false` opens a connection of its own. */
const askedOnce = (
  url: string,
  address: string,
  { timeoutMs, ...options }: { timeoutMs: number; headers: Record<string, string>; agent?: false },
): Promise<Response> =>
  new Promise((resolve, reject) => {
    // Node asks for every address when it may try several families in turn.
    const lookup = ((_hostname, { all }, callback) => {
      if (all) callback(null, [{ address, family: 4 }])
      else callback(null, address, 4)
    }) as LookupFunction
    const failed = (error: Error) => {
      clearTimeout(timer)
      reject(error)
    }
    const outgoing = request(url, { ...options, lookup }, (incoming) => {
      const chunks: Buffer[] = []
      incoming.on('data', (chunk: Buffer) => chunks.push(chunk))
      incoming.on('error', failed)
      incoming.on('end', () => {
        clearTimeout(timer)
        const status = incoming.statusCode ?? 502
        const bodyless = status === 204 || status === 304
        resolve(new Response(bodyless ? null : Buffer.concat(chunks), { status }))
      })
    })
    const timer = setTimeout(
      () => outgoing.destroy(new DOMException(`${url} took too long`, 'TimeoutError')),
      timeoutMs,
    )
    outgoing.on('error', failed)
    outgoing.end()
  })
