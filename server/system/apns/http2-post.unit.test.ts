import { afterEach, describe, expect, test } from 'bun:test'
import { createServer as createHttp2Server, type ServerHttp2Stream } from 'node:http2'
import { type AddressInfo, createServer, type Server, type Socket } from 'node:net'
import { postOverHttp2 } from '~/system/apns/http2-post'

const running: Server[] = []
const listening = async (server: Server): Promise<string> => {
  running.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
const post = (host: string, timeoutMs?: number) =>
  postOverHttp2(host, 'abc', '{"aps":{}}', { 'apns-topic': 'app' }, timeoutMs)

afterEach(() => {
  for (const server of running.splice(0)) server.close()
})

describe('a push posted to APNs', () => {
  test('answers the status and the reason of a refusal', async () => {
    const asked: unknown[] = []
    const server = createHttp2Server()
    server.on('stream', (stream: ServerHttp2Stream, headers) => {
      asked.push([headers[':method'], headers[':path'], headers['apns-topic']])
      stream.respond({ ':status': 410 })
      stream.end('{"reason":"Unregistered"}')
    })

    expect(await post(await listening(server as unknown as Server))).toEqual({
      status: 410,
      reason: 'Unregistered',
    })
    expect(asked).toEqual([['POST', '/3/device/abc', 'app']])
  })

  test('answers a push taken, which has no body', async () => {
    const server = createHttp2Server()
    server.on('stream', (stream: ServerHttp2Stream) => {
      stream.respond({ ':status': 200 })
      stream.end()
    })

    expect(await post(await listening(server as unknown as Server))).toEqual({
      status: 200,
      reason: undefined,
    })
  })

  test('gives up on a gateway that stays silent', async () => {
    const host = await listening(createServer(() => {}))

    await expect(post(host, 50)).rejects.toThrow('no answer from APNs in 50 ms')
  })

  test('gives up at once on a connection dropped halfway', async () => {
    const host = await listening(
      createServer((socket: Socket) => socket.on('data', () => socket.destroy())),
    )

    // The drop reaches the client either as a stream ended with no status or
    // as a reset of the session, by a race of the two events: both give up at
    // once, never by the deadline.
    await expect(post(host)).rejects.toThrow(/closed before its answer|ECONNRESET/)
  })

  test('gives up at once on a gateway nobody can reach', async () => {
    const server = createServer()
    const host = await listening(server)
    server.close()

    await expect(post(host)).rejects.toThrow()
  })
})
