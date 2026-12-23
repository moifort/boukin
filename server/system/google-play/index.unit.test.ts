import { afterEach, describe, expect, mock, test } from 'bun:test'
import type { PlaySubscription } from '~/system/google-play/types'

mock.module('~/system/google-token', () => ({ scopedAccessToken: async () => 'token' }))
const { GooglePlay } = await import('~/system/google-play')

const realFetch = globalThis.fetch
let signals: (AbortSignal | null | undefined)[] = []
const fetchAnswers = (answer: () => Promise<Response>) => {
  globalThis.fetch = Object.assign(
    (_input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      signals.push(init?.signal)
      return answer()
    },
    { preconnect: realFetch.preconnect },
  )
}
afterEach(() => {
  globalThis.fetch = realFetch
  signals = []
})

const subscription = { productId: 'premium', purchaseToken: 'bought' } as PlaySubscription
const silent = () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))

describe('asking Google Play', () => {
  test('waits on neither call for ever', async () => {
    fetchAnswers(async () => new Response(null, { status: 404 }))

    await GooglePlay.verifySubscription('bought')
    await GooglePlay.acknowledge(subscription)

    expect(signals.map((signal) => signal instanceof AbortSignal)).toEqual([true, true])
  })

  // The purchase is recorded by then, and acknowledged on the next sync.
  test('does not fail a grant when the acknowledgement gets no answer', async () => {
    fetchAnswers(silent)

    expect(await GooglePlay.acknowledge(subscription)).toBeUndefined()
  })

  test('fails the check of a purchase Google does not answer for', async () => {
    fetchAnswers(silent)

    await expect(GooglePlay.verifySubscription('bought')).rejects.toThrow('timed out')
  })
})
