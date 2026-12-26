import { describe, expect, test } from 'bun:test'
import { isTimeout } from '~/utils/fetch'

const timedOut = () => new DOMException('The operation timed out.', 'TimeoutError')

describe('isTimeout', () => {
  test('a deadline that ran out, bare or wrapped by $fetch', () => {
    expect(isTimeout(timedOut())).toBe(true)
    expect(isTimeout(new Error('fetch failed', { cause: timedOut() }))).toBe(true)
  })

  test('any other failure is not one', () => {
    expect(isTimeout(new Error('fetch failed', { cause: new Error('ECONNREFUSED') }))).toBe(false)
    expect(isTimeout(new DOMException('Aborted', 'AbortError'))).toBe(false)
    expect(isTimeout('TimeoutError')).toBe(false)
  })

  test('a cause that loops ends', () => {
    const error = new Error('fetch failed')
    error.cause = error
    expect(isTimeout(error)).toBe(false)
  })
})
