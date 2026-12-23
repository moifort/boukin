import { connect } from 'node:http2'

/** APNs answers in well under a second: past this, nothing is coming. The same
 *  wait as the Messaging client gives FCM. */
const ANSWER_TIMEOUT_MS = 15_000

/** Post one push to an APNs gateway, over a connection of its own, and answer
 *  what it said.
 *
 *  Settles whatever the gateway does. One that takes the connection and stays
 *  silent raises neither `end` nor `error`: without a deadline the push waits
 *  for ever, and with it the morning pass, whose readers after that one hear
 *  nothing. One that drops the line ends the stream with no status, which is a
 *  failure and not an answer. */
export const postOverHttp2 = (
  host: string,
  token: string,
  payload: string,
  headers: Record<string, string>,
  timeoutMs = ANSWER_TIMEOUT_MS,
): Promise<{ status: number; reason?: string }> => {
  const session = connect(host)
  let deadline: ReturnType<typeof setTimeout> | undefined
  const answered = new Promise<{ status: number; reason?: string }>((resolve, reject) => {
    deadline = setTimeout(() => reject(Error(`no answer from APNs in ${timeoutMs} ms`)), timeoutMs)
    session.on('error', reject)
    const request = session.request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      'content-type': 'application/json',
      ...headers,
    })
    let status = 0
    let body = ''
    request.setEncoding('utf8')
    request.on('response', (responseHeaders) => {
      status = Number(responseHeaders[':status'])
    })
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.on('end', () => {
      if (status === 0) reject(Error('connection to APNs closed before its answer'))
      else resolve({ status, reason: reasonIn(body) })
    })
    request.on('error', reject)
    request.end(payload)
  })
  return answered.finally(() => {
    clearTimeout(deadline)
    session.destroy()
  })
}

const reasonIn = (body: string): string | undefined => {
  try {
    return body ? (JSON.parse(body) as { reason?: string }).reason : undefined
  } catch {
    return undefined
  }
}
