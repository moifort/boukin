import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from 'bun:test'
import http from 'node:http'
import https from 'node:https'
import { type AddressInfo, createServer, type Socket } from 'node:net'
import {
  addressFromCloudflare,
  fetchFromAddress,
  forgetResolvedAddresses,
} from '~/utils/dns-over-https'

const cloudflareAnswers = (body: unknown) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch,
  )

afterEach(() => {
  forgetResolvedAddresses()
  ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('addressFromCloudflare', () => {
  test('takes the address past the aliases and caches it for subsequent lookups', async () => {
    const asked = cloudflareAnswers({
      Status: 0,
      Answer: [
        { type: 5, data: 'front.example.org.' },
        { type: 1, data: '192.0.2.7' },
      ],
    })

    expect(await addressFromCloudflare('www.example.org')).toBe('192.0.2.7')
    expect(await addressFromCloudflare('www.example.org')).toBe('192.0.2.7')
    expect(asked).toHaveBeenCalledTimes(1)
  })

  test('has no address for a name Cloudflare could not resolve', async () => {
    cloudflareAnswers({ Status: 2 })

    expect(await addressFromCloudflare('www.example.org')).toBeUndefined()
  })

  test('has no address when Cloudflare cannot be reached', async () => {
    spyOn(globalThis, 'fetch').mockImplementation((async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch)

    expect(await addressFromCloudflare('www.example.org')).toBeUndefined()
  })
})

describe('fetchFromAddress', () => {
  // The same client without TLS, so that a local server can drop real connections.
  beforeAll(() => {
    mock.module('node:https', () => ({ ...https, request: http.request, default: https }))
  })
  afterAll(() => {
    mock.module('node:https', () => ({ ...https, default: https }))
  })

  const ANSWER = 'HTTP/1.1 200 OK\r\ncontent-length: 2\r\nconnection: keep-alive\r\n\r\nok'

  /** A server handing each request, numbered from 1, to `answer`. */
  const serving = async (answer: (request: number, socket: Socket) => void) => {
    const asked = { requests: 0, connections: 0 }
    const sockets = new Set<Socket>()
    const server = createServer((socket) => {
      asked.connections += 1
      sockets.add(socket)
      socket.on('error', () => {})
      socket.on('data', () => {
        asked.requests += 1
        answer(asked.requests, socket)
      })
    })
    await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening))
    const { port } = server.address() as AddressInfo
    return {
      asked,
      get: (timeoutMs = 2000) =>
        fetchFromAddress(`http://catalogue.localhost:${port}/`, '127.0.0.1', {
          timeoutMs,
          headers: {},
        }),
      [Symbol.dispose]: () => {
        for (const socket of sockets) socket.destroy()
        server.close()
      },
    }
  }

  const drops: [string, (socket: Socket) => void][] = [
    ['closed', (socket) => socket.end()],
    ['reset', (socket) => socket.resetAndDestroy()],
    [
      'cut in the middle of an answer',
      (socket) => socket.end('HTTP/1.1 200 OK\r\ncontent-length: 9\r\n\r\nok'),
    ],
  ]
  test.each(drops)('asks again on a new connection when a kept one is %s', async (_, drop) => {
    using server = await serving((request, socket) =>
      request === 2 ? drop(socket) : socket.write(ANSWER),
    )
    await server.get()

    const response = await server.get()

    expect(await response.text()).toBe('ok')
    expect(server.asked).toEqual({ requests: 3, connections: 2 })
  })

  test('gives up when the second connection is dropped too', async () => {
    using server = await serving((_, socket) => socket.end())

    await expect(server.get()).rejects.toMatchObject({ code: 'ECONNRESET' })
    expect(server.asked.requests).toBe(2)
  })

  test('never asks again after a timeout, and keeps both tries within it', async () => {
    using silent = await serving(() => {})
    await expect(silent.get(100)).rejects.toMatchObject({ name: 'TimeoutError' })
    expect(silent.asked.requests).toBe(1)

    using stalled = await serving((_, socket) =>
      socket.write('HTTP/1.1 200 OK\r\ncontent-length: 9\r\n\r\nok'),
    )
    await expect(stalled.get(100)).rejects.toMatchObject({ name: 'TimeoutError' })
    expect(stalled.asked.requests).toBe(1)

    using dropping = await serving((request, socket) => {
      if (request === 1) setTimeout(() => socket.end(), 200)
    })
    const startedAt = performance.now()
    await expect(dropping.get(400)).rejects.toMatchObject({ name: 'TimeoutError' })
    expect(dropping.asked.requests).toBe(2)
    expect(performance.now() - startedAt).toBeLessThan(550)
  })
})
