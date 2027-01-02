import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { askClaude, ClaudeSpendLimitReached } from '~/system/claude'

const globals = globalThis as unknown as Record<string, unknown>
const realFetch = globalThis.fetch

const LIMIT_REACHED =
  'You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.'

const refused = (status: number, type: string, message: string) =>
  Response.json({ type: 'error', error: { type, message } }, { status })
const answered = () => Response.json({ content: [{ type: 'text', text: 'ok' }] })

/** Claude giving these answers in turn; what is returned counts the requests sent. */
const claudeSaying = (...answers: (() => Response)[]) => {
  const sent: string[] = []
  globals.useRuntimeConfig = () => ({
    anthropicApiKey: 'sk-ant-test',
    googleApiKey: 'key',
    premiumUserIds: '',
    publicBaseUrl: 'https://boukin.test',
  })
  globalThis.fetch = (async (url: string) => {
    sent.push(url)
    const answer = answers[sent.length - 1]
    if (!answer) throw new Error('Claude was asked once too often')
    return answer()
  }) as unknown as typeof fetch
  return sent
}

const ask = () => askClaude({ model: 'claude-haiku-5-5', max_tokens: 10, messages: [] }, 1000)

// Each test sits on its own day, so that the pause one starts is long over for the next.
afterEach(() => {
  setSystemTime()
  globalThis.fetch = realFetch
  delete globals.useRuntimeConfig
  delete globals.useEvent
})

describe('once the money given to Claude is spent', () => {
  test.each([
    ['2026-02-01', 'the spend limit', 400, 'invalid_request_error', LIMIT_REACHED],
    [
      '2026-02-02',
      'the prepaid credit',
      400,
      'invalid_request_error',
      'Your credit balance is too low to access the Anthropic API.',
    ],
    ['2026-02-03', 'the billing', 402, 'billing_error', 'Payment required.'],
  ])('%s: %s fails with the one error Sentry groups', async (day, _, status, type, message) => {
    setSystemTime(new Date(`${day}T09:00:00Z`))
    claudeSaying(() => refused(status, type, message))

    const failure = await ask().catch((error) => error)

    expect(failure).toBeInstanceOf(ClaudeSpendLimitReached)
    expect(failure.fingerprint).toEqual(['claude-spend-limit'])
    expect(failure.message).toContain(message)
  })

  test('the calls that follow fail without asking Claude, for a while', async () => {
    setSystemTime(new Date('2026-02-04T09:00:00Z'))
    const sent = claudeSaying(
      () => refused(400, 'invalid_request_error', LIMIT_REACHED),
      () => answered(),
    )
    await expect(ask()).rejects.toBeInstanceOf(ClaudeSpendLimitReached)

    setSystemTime(new Date('2026-02-04T09:14:00Z'))
    await expect(ask()).rejects.toThrow('2027-01-01')
    expect(sent).toHaveLength(1)

    setSystemTime(new Date('2026-02-04T09:16:00Z'))
    expect((await ask()).content).toEqual([{ type: 'text', text: 'ok' }])
    expect(sent).toHaveLength(2)
  })

  test('a call held back is not taken from the reader’s day', async () => {
    setSystemTime(new Date('2026-02-05T09:00:00Z'))
    claudeSaying(() => refused(400, 'invalid_request_error', LIMIT_REACHED))
    let taken = 0
    globals.useEvent = () => ({
      context: {
        _isSubscriber: async () => true,
        _takePaidCall: async () => {
          taken += 1
          return true
        },
      },
    })

    await expect(ask()).rejects.toBeInstanceOf(ClaudeSpendLimitReached)
    await expect(ask()).rejects.toBeInstanceOf(ClaudeSpendLimitReached)

    expect(taken).toBe(1)
  })

  test.each([
    ['2026-02-06', 400, 'invalid_request_error', 'max_tokens: must be at least 1'],
    ['2026-02-07', 429, 'rate_limit_error', 'This request would exceed your rate limit.'],
    ['2026-02-08', 529, 'overloaded_error', 'Overloaded'],
  ])('%s: a %i of another kind holds nothing back', async (day, status, type, message) => {
    setSystemTime(new Date(`${day}T09:00:00Z`))
    const sent = claudeSaying(
      () => refused(status, type, message),
      () => answered(),
    )

    const failure = await ask().catch((error) => error)
    expect(failure).not.toBeInstanceOf(ClaudeSpendLimitReached)
    expect(failure.message).toContain(`Claude answered ${status}`)

    await ask()
    expect(sent).toHaveLength(2)
  })
})
