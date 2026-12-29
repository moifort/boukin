import { describe, expect, test } from 'bun:test'
import { freeSearchesSpent, summedUsage } from '~/system/gemini/usage'

describe("when Gemini's free searches are spent", () => {
  // 4.3 searches a call: 1,046 calls is 4,498 searches, 1,047 is 4,502.
  test('not before the margin under the 5,000 free', () => {
    expect(freeSearchesSpent(0)).toBe(false)
    expect(freeSearchesSpent(1046)).toBe(false)
  })

  test('nor at the 900 calls that billed 3,771 searches in December 2026', () => {
    expect(freeSearchesSpent(900)).toBe(false)
  })

  test('from the margin on, and for the rest of the month', () => {
    expect(freeSearchesSpent(1047)).toBe(true)
    expect(freeSearchesSpent(2000)).toBe(true)
  })
})

describe('summedUsage', () => {
  const usage = { promptTokens: 10, outputTokens: 5, thinkingTokens: 2, searches: 1 }

  test('adds two calls made for one step', () => {
    expect(summedUsage(usage, usage)).toEqual({
      promptTokens: 20,
      outputTokens: 10,
      thinkingTokens: 4,
      searches: 2,
    })
  })

  test('keeps the one call that reported its usage', () => {
    expect(summedUsage(usage, undefined)).toEqual(usage)
    expect(summedUsage(undefined, usage)).toEqual(usage)
    expect(summedUsage(undefined, undefined)).toBeUndefined()
  })
})
