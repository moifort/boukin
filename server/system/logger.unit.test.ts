import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createLogger, type LogContext, reportToSentry, structuredLine } from '~/system/logger'

const recorded = () => {
  const reports: { level: string; tag: string; message: string; context: LogContext }[] = []
  const logger = createLogger(
    'scan',
    (level, tag, message, context) => reports.push({ level, tag, message, context }),
    () => {},
  )
  return { logger, reports }
}

describe('the logger', () => {
  // A problem the code recovers from is still one somebody has to hear about.
  test('reports every warning and error, with its error and context', () => {
    const { logger, reports } = recorded()
    const cause = new Error('Gemini returned no content')

    logger.warn('catalogue failed', { error: cause, series: 'Dune' })
    logger.error('scan failed')

    expect(reports).toEqual([
      {
        level: 'warning',
        tag: 'scan',
        message: 'catalogue failed',
        context: { error: cause, series: 'Dune' },
      },
      { level: 'error', tag: 'scan', message: 'scan failed', context: {} },
    ])
  })

  test('reports nothing for information', () => {
    const { logger, reports } = recorded()

    logger.info('usage recorded', { tokens: 12 })

    expect(reports).toEqual([])
  })
})

describe('how Sentry groups what is reported', () => {
  /** The fingerprint one report leaves on its scope; none leaves Sentry to its own grouping. */
  const fingerprintOf = (tag: string, message: string, context: LogContext) => {
    let fingerprint: string[] | undefined
    const scope = {
      setLevel: () => {},
      setTag: () => {},
      setExtra: () => {},
      setExtras: () => {},
      setFingerprint: (value: string[]) => {
        fingerprint = value
      },
    }
    const Sentry = {
      withScope: (report: (current: typeof scope) => void) => report(scope),
      captureException: () => {},
      captureMessage: () => {},
    } as unknown as typeof import('@sentry/bun')
    reportToSentry(Sentry, 'warning', tag, message, context)
    return fingerprint
  }

  // Without an error, the only stack is the logger's own, the same for every message.
  test('a line without an error is grouped by its logger and message', () => {
    const bnf = fingerprintOf('bnf', 'BnF lookup failed', { status: 502, title: 'Dune' })
    const openLibrary = fingerprintOf('open-library', 'Open Library cover lookup failed', {
      status: 502,
    })

    expect(bnf).toEqual(['bnf', 'BnF lookup failed'])
    expect(openLibrary).not.toEqual(bnf)
    expect(fingerprintOf('bnf', 'BnF lookup failed', { status: 503, title: 'Emma' })).toEqual(bnf)
  })

  test('something thrown that is not an Error has no stack either', () => {
    expect(fingerprintOf('scan', 'odd', { error: 'gone' })).toEqual(['scan', 'odd'])
  })

  test('an error keeps the grouping of its own stack', () => {
    expect(fingerprintOf('scan', 'scan failed', { error: new Error('gone') })).toBeUndefined()
  })

  // The platform throws a fetch's timeout with an empty stack: left to Sentry, the timeout of
  // every outside source is one issue.
  test('an error without a stack is grouped by its logger, message and kind', async () => {
    const timeout = await new Promise<unknown>((resolve) => {
      const signal = AbortSignal.timeout(1)
      signal.addEventListener('abort', () => resolve(signal.reason))
    })
    const cover = fingerprintOf('amazon-cover', 'Amazon cover lookup failed', { error: timeout })

    expect(timeout).toBeInstanceOf(DOMException)
    expect(cover).toEqual(['amazon-cover', 'Amazon cover lookup failed', 'TimeoutError'])
    expect(fingerprintOf('award', 'award winners query failed', { error: timeout })).not.toEqual(
      cover,
    )
  })

  test('an error naming its fingerprint is grouped by it', () => {
    const error = Object.assign(new Error('spent'), { fingerprint: ['gemini-spend-cap'] })

    expect(fingerprintOf('scan', 'scan failed', { error })).toEqual(['gemini-spend-cap'])
  })
})

describe('a structured log line', () => {
  // Cloud Logging reads one JSON object per line: severity drives `severity>=WARNING`,
  // and every context key becomes a `jsonPayload` field.
  test('carries the severity, the tagged message and the context as fields', () => {
    const line = structuredLine('INFO', 'scan', 'gemini usage', { step: 'cover', searches: 4 })

    expect(line).not.toContain('\n')
    expect(JSON.parse(line)).toEqual({
      step: 'cover',
      searches: 4,
      severity: 'INFO',
      message: '[scan] gemini usage',
      tag: 'scan',
    })
  })

  test('keeps the error and its stack in the one entry', () => {
    const cause = new TypeError('fetch failed')

    const entry = JSON.parse(structuredLine('ERROR', 'scan', 'scan failed', { error: cause }))

    expect(entry.severity).toBe('ERROR')
    expect(entry.error).toEqual({ name: 'TypeError', message: 'fetch failed', stack: cause.stack })
  })

  test('writes an error that is not an Error as text', () => {
    const entry = JSON.parse(structuredLine('WARNING', 'scan', 'odd', { error: 404 }))

    expect(entry.error).toBe('404')
  })

  test('never lets the context overwrite the severity or the message', () => {
    const entry = JSON.parse(
      structuredLine('WARNING', 'scan', 'odd', { severity: 'DEBUG', message: 'other' }),
    )

    expect(entry).toMatchObject({ severity: 'WARNING', message: '[scan] odd' })
  })

  test('still logs the message when the context cannot be serialized', () => {
    const cycle: Record<string, unknown> = {}
    cycle.self = cycle

    expect(JSON.parse(structuredLine('INFO', 'scan', 'loop', { cycle }))).toEqual({
      severity: 'INFO',
      message: '[scan] loop',
      tag: 'scan',
    })
  })
})

describe('the logger writing', () => {
  test('writes every level with its severity', () => {
    const written: string[] = []
    const logger = createLogger(
      'scan',
      () => {},
      (severity, tag, message) => written.push(`${severity} ${tag} ${message}`),
    )

    logger.info('a')
    logger.warn('b')
    logger.error('c')

    expect(written).toEqual(['INFO scan a', 'WARNING scan b', 'ERROR scan c'])
  })
})

describe('what a person typed', () => {
  test('stays in our own logs and never leaves for Sentry', () => {
    const extras: Record<string, unknown> = {}
    const scope = {
      setLevel: () => {},
      setTag: () => {},
      setFingerprint: () => {},
      setExtra: (key: string, value: unknown) => Object.assign(extras, { [key]: value }),
      setExtras: (values: Record<string, unknown>) => Object.assign(extras, values),
    }
    const sentry = {
      withScope: (run: (current: typeof scope) => void) => run(scope),
      captureException: () => {},
      captureMessage: () => {},
    } as unknown as typeof import('@sentry/bun')
    const context: LogContext = { status: 502, typed: { title: 'Le carnet de mamie' } }

    reportToSentry(sentry, 'warning', 'bnf', 'BnF lookup failed', context)

    expect(extras).toMatchObject({ status: 502 })
    expect(JSON.stringify(extras)).not.toContain('mamie')
    expect(structuredLine('WARNING', 'bnf', 'BnF lookup failed', context)).toContain('mamie')
  })
})

describe('the health guide', () => {
  const guide = readFileSync(join(import.meta.dir, '../../docs/daily-health.md'), 'utf8')

  // A filter on the wrong field matches nothing, which reads as a day without a paid call.
  test('looks for the model calls in the fields a production line carries', () => {
    const line = JSON.parse(structuredLine('INFO', 'scan', 'gemini usage', { searches: 2 }))
    const filtered = [...guide.matchAll(/'jsonPayload\.(\w+)>=0'/g)].map(([, field]) => field)
    expect(filtered).toEqual(['searches'])
    expect(line).toMatchObject({ searches: 2 })
    expect(guide).not.toContain('textPayload')
  })
})
