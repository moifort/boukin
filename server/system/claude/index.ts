import { aiOriginOf } from '~/system/ai-origin'
import { config } from '~/system/config'
import { requireSubscriber, takePaidCall } from '~/system/subscriber-gate'

/** The Anthropic Messages API, shared by every caller of Claude. Each caller
 *  keeps its own model, token ceiling, timeout and tools: this is the
 *  transport — the endpoint, the key, the headers and what a refusal throws. */
const apiUrl = () => `${aiOriginOf('https://api.anthropic.com')}/v1/messages`

export type ClaudeBlock = { type: string; text?: string }

export type ClaudeMessage = { role: 'user' | 'assistant'; content: string | ClaudeBlock[] }

type ClaudeAnswer = {
  content?: ClaudeBlock[]
  stop_reason?: string
  usage?: {
    input_tokens?: number
    output_tokens?: number
    server_tool_use?: { web_search_requests?: number }
  }
}

/** Whether Claude can be called at all: without a key, every feature that asks
 *  it is absent, and nothing else changes. */
export const isClaudeConfigured = () => config().anthropicApiKey !== undefined

/** Every Claude call refused for want of money: the workspace's or the
 *  organisation's spend limit reached, or its credit spent. Nothing a retry
 *  fixes until the limit is raised in the Claude Console or the month turns:
 *  the message keeps what Claude said, which names the day. */
export class ClaudeSpendLimitReached extends Error {
  /** Read by the logger: one issue for the limit, whichever caller hit it. */
  readonly fingerprint = ['claude-spend-limit']
  constructor(said: string) {
    super(`Claude spend limit reached: ${said}`)
    this.name = 'ClaudeSpendLimitReached'
  }
}

/** The first refusal holds back every call this instance makes for a while:
 *  each would cost its reader a call of their day and a wait, for the same
 *  answer. Short, as for Gemini's cap: a limit raised is told to nobody. */
const SPEND_LIMIT_PAUSE_MS = 15 * 60 * 1000
let pausedUntil = 0
let pausedOn = ''

/** A spend limit answers 400, the status of a malformed request too: only its
 *  words tell them apart. A billing problem has its own status, 402. */
const isSpendLimit = (status: number, said: string): boolean =>
  status === 402 ||
  (status === 400 && /reached your specified .*usage limits|credit balance is too low/i.test(said))

/** One call to the Messages API. Throws without a key, for a caller without Premium inside
 *  a request (`SubscriptionRequired`), without asking while the spend limit is known to be
 *  reached (`ClaudeSpendLimitReached`), and on any answer that is not a success, with the
 *  start of what Claude said: the caller decides what a failure means. */
export const askClaude = async (
  request: {
    model: string
    max_tokens: number
    messages: readonly ClaudeMessage[]
    tools?: readonly Record<string, unknown>[]
  },
  timeoutMs: number,
): Promise<ClaudeAnswer> => {
  const key = config().anthropicApiKey
  if (!key) throw new Error('Anthropic API key is not configured')
  // Every Claude call is paid: a subscriber's only, inside a request.
  await requireSubscriber()
  if (Date.now() < pausedUntil) throw new ClaudeSpendLimitReached(pausedOn)
  await takePaidCall()
  const response = await fetch(apiUrl(), {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    const said = (await response.text()).slice(0, 500)
    if (isSpendLimit(response.status, said)) {
      pausedUntil = Date.now() + SPEND_LIMIT_PAUSE_MS
      pausedOn = messageIn(said)
      throw new ClaudeSpendLimitReached(pausedOn)
    }
    throw new Error(`Claude answered ${response.status}: ${said}`)
  }
  return (await response.json()) as ClaudeAnswer
}

/** The sentence of a refusal, without the request id that differs each time. */
const messageIn = (said: string): string => {
  try {
    return (JSON.parse(said) as { error?: { message?: string } }).error?.message ?? said
  } catch {
    return said
  }
}

/** The text of an answer, every text block joined. */
export const textOf = (answer: ClaudeAnswer): string =>
  (answer.content ?? []).map((part) => part.text ?? '').join('')
