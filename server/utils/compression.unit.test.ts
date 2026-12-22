import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { acceptsGzip, gzippedFor } from '~/utils/compression'

describe('acceptsGzip', () => {
  test.each([
    ['gzip, deflate, br', true],
    ['br;q=1.0, GZIP;q=0.5', true],
    ['*', true],
    ['gzip;q=0', false],
    ['*, gzip;q=0', false],
    ['br', false],
    ['identity', false],
    [undefined, false],
  ])('%p → %p', (header, expected) => {
    expect(acceptsGzip(header)).toBe(expected)
  })
})

describe('gzippedFor', () => {
  const long = JSON.stringify({ title: 'L’Été', rows: Array(500).fill('même ligne') })

  test('gives back the same text once decompressed, accents included', async () => {
    const body = await gzippedFor('gzip', long)
    expect(body && gunzipSync(body).toString('utf8')).toBe(long)
    expect(body?.byteLength).toBeLessThan(Buffer.byteLength(long) / 10)
  })

  test('leaves a short answer, or a client that takes no gzip, alone', async () => {
    expect(await gzippedFor('gzip', '{"data":null}')).toBeUndefined()
    expect(await gzippedFor('br', long)).toBeUndefined()
    expect(await gzippedFor(undefined, long)).toBeUndefined()
  })
})
