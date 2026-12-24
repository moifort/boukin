import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import type { RecommenderKey } from '~/domain/book/types'

const written: { path: string; bytes: number; type: string }[] = []
mock.module('~/system/object-store', () => ({
  objectStore: () => ({
    write: async (path: string, body: Buffer, type: string) => {
      written.push({ path, bytes: body.length, type })
    },
  }),
}))

const { copiedAvatar } = await import('~/domain/influencer/infrastructure/avatar')

const key = '@lecturesdelea' as RecommenderKey
const realFetch = globalThis.fetch
let asked: string[] = []

const answering = (answer: (url: string) => Response) => {
  const fetched = async (url: string, init?: RequestInit): Promise<Response> => {
    asked.push(url)
    const response = answer(url)
    const location = response.headers.get('location')
    return location && init?.redirect !== 'manual' ? fetched(location, init) : response
  }
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    fetched(String(input), init)) as typeof fetch
}

const image = (bytes: number) =>
  new Response(new Uint8Array(bytes), { headers: { 'content-type': 'image/jpeg; charset=x' } })

beforeEach(() => {
  asked = []
  written.length = 0
})
afterEach(() => {
  globalThis.fetch = realFetch
})

describe('the picture copied for an account', () => {
  test('is the first a source serves', async () => {
    answering((url) => (url.includes('tiktok') ? new Response('{}', { status: 404 }) : image(10)))

    const path = await copiedAvatar(key, ['https://a.example/tiktok', 'https://a.example/x'])

    expect(written).toEqual([{ path: String(path), bytes: 10, type: 'image/jpeg' }])
  })

  test('is never asked of an address only the server can reach', async () => {
    answering(() => image(10))

    const path = await copiedAvatar(key, [
      'http://169.254.169.254/computeMetadata/v1/',
      'http://metadata.google.internal/',
      'http://localhost:3000/a.png',
    ])

    expect(path).toBeUndefined()
    expect(asked).toEqual([])
  })

  test('is not followed from a public address to a private one', async () => {
    answering((url) =>
      url.includes('10.0.0.1')
        ? image(10)
        : new Response(null, { status: 302, headers: { location: 'http://10.0.0.1/a.png' } }),
    )

    expect(await copiedAvatar(key, ['https://a.example/a.png'])).toBeUndefined()
    expect(asked).toEqual(['https://a.example/a.png'])
  })

  test('is given up on once too large, without reading the rest', async () => {
    let pieces = 0
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        pieces += 1
        if (pieces > 100) controller.close()
        else controller.enqueue(new Uint8Array(500_000))
      },
    })
    answering(() => new Response(endless, { headers: { 'content-type': 'image/png' } }))

    expect(await copiedAvatar(key, ['https://a.example/endless.png'])).toBeUndefined()
    expect(written).toEqual([])
    expect(pieces).toBeLessThan(10)
  })
})
