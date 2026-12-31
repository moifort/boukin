/** Whether a fetch failed because its `AbortSignal.timeout` ran out, rather than
 *  because the host could not be reached or answered badly. The platform throws a
 *  `DOMException` named `TimeoutError`; `$fetch` wraps it in a `FetchError` whose
 *  own name says nothing, so the causes are read too. */
export const isTimeout = (error: unknown): boolean => {
  let current = error
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current.name === 'TimeoutError') return true
    current = current.cause
  }
  return false
}

/** An answer that is not a success, thrown by `fetchJson` with its status. */
class RefusedRequest extends Error {
  constructor(
    host: string,
    readonly status: number,
  ) {
    super(`${host} answered ${status}`)
  }
}

/** Whether `fetchJson` failed because the host asks for fewer requests (429). */
export const isThrottled = (error: unknown): boolean =>
  error instanceof RefusedRequest && error.status === 429

/** Who the server says it is to the free APIs it calls — Open Library,
 *  Wikimedia, the BnF — which ask every client to name itself, and throttle or
 *  refuse those that don't. */
export const USER_AGENT = 'Boukin/1.0 (https://github.com/moifort/boukin)'

/** The body, or undefined past `maxBytes`: read piece by piece and given up on
 *  there, so an address that streams without end never fills the memory. */
export const bodyWithin = async (
  response: Response,
  maxBytes: number,
): Promise<Buffer | undefined> => {
  const pieces: Uint8Array[] = []
  let length = 0
  for await (const piece of response.body ?? []) {
    length += piece.length
    // Leaving the loop cancels the stream.
    if (length > maxBytes) return undefined
    pieces.push(piece)
  }
  return Buffer.concat(pieces)
}

/** A JSON answer fetched under the server's name. Throws on an answer that is not a
 *  success, naming the host and the status; the caller decides what a failure
 *  means, and gives the timeout as `signal`. */
export const fetchJson = async <T>(
  url: string,
  { signal, headers }: { signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<T> => {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, ...headers },
    signal,
  })
  if (!response.ok) throw new RefusedRequest(new URL(url).host, response.status)
  return (await response.json()) as T
}
