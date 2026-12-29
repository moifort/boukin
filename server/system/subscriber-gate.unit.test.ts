import { describe, expect, test } from 'bun:test'
import {
  isRefusedThoughPremium,
  isSubscriptionRequired,
  isTestAccountRefused,
  requireSubscriber,
  takePaidCall,
} from '~/system/subscriber-gate'

describe('the paid model calls of a request', () => {
  test('are let through for a subscriber', async () => {
    await requireSubscriber({ _isSubscriber: async () => true })
  })

  test('are refused for a caller without Premium', async () => {
    const refusal = await requireSubscriber({ _isSubscriber: async () => false }).catch(
      (error) => error,
    )
    expect(isSubscriptionRequired(refusal)).toBe(true)
    expect(isTestAccountRefused(refusal)).toBe(false)
  })

  // On 2026-12-27 a day of replayed end-to-end runs billed 27 web searches.
  test('are refused for a test account, Premium as it is', async () => {
    const refusal = await requireSubscriber({
      _isSubscriber: async () => true,
      _isTestAccount: true,
    }).catch((error) => error)
    expect(isTestAccountRefused(refusal)).toBe(true)
    // Handled wherever a refusal is: not reported, nothing remembered as missing.
    expect(isSubscriptionRequired(refusal)).toBe(true)
  })

  test('are let through outside a request, where the passes choose their readers', async () => {
    await requireSubscriber({})
    await requireSubscriber(undefined)
  })
})

describe('the paid model calls of an account’s day', () => {
  test('are each counted, and refused as the AI being unavailable once spent', async () => {
    let left = 1
    const context = { _takePaidCall: async () => left-- > 0 }

    await takePaidCall(context)
    const refusal = await takePaidCall(context).catch((error) => error)

    expect(isRefusedThoughPremium(refusal)).toBe(true)
    expect(isTestAccountRefused(refusal)).toBe(false)
    expect(isSubscriptionRequired(refusal)).toBe(true)
  })

  test('are not counted outside a request', async () => {
    await takePaidCall({})
    await takePaidCall(undefined)
  })
})
