/**
 * Gemini and Claude, simulated on this machine for the local stack (scripts/local.ts): free, offline,
 * the same answer every time. How they behave can be changed while the server runs:
 *
 *   curl -X POST http://127.0.0.1:<port>/mode/<mode>
 *
 * - normal: answers at once
 * - slow: answers after eight seconds, the time of a real search
 * - down: overloaded, 503
 * - garbled: an answer no JSON can be read from
 * - refused: the spending cap is reached; the server then asks nothing for fifteen minutes
 *
 * Alone, for a server started another way (`bun run dev`, scripts/e2e.sh) with
 * NITRO_AI_SIMULATOR_URL=http://127.0.0.1:<port>:
 *
 *   bun scripts/local/ai.ts <port>
 */
import { answerTo, type Schema, schemaIn } from './ai-answers'

export const AI_MODES = ['normal', 'slow', 'down', 'garbled', 'refused'] as const
export type AiMode = (typeof AI_MODES)[number]

export const isAiMode = (value: string | undefined): value is AiMode =>
  AI_MODES.some((mode) => mode === value)

type GeminiRequest = {
  contents: { parts: { text?: string }[] }[]
  generationConfig?: { responseSchema?: Schema }
}
type ClaudeRequest = { messages: { content: string | { text?: string }[] }[] }

const SLOW_MS = 8_000

export const startAi = (port: number, startMode: AiMode = 'normal') => {
  let mode = startMode

  const answered = async (prompt: string, schema: Schema | undefined) => {
    if (mode === 'slow') await Bun.sleep(SLOW_MS)
    return mode === 'garbled' ? 'Voici {"title": ' : JSON.stringify(answerTo(prompt, schema))
  }

  return Bun.serve({
    port,
    hostname: '127.0.0.1',
    idleTimeout: 30,
    async fetch(request) {
      const { pathname } = new URL(request.url)
      const asked = pathname.match(/^\/mode\/(\w+)$/)?.[1]
      if (asked) {
        if (!isAiMode(asked))
          return new Response(`modes: ${AI_MODES.join(', ')}\n`, { status: 400 })
        mode = asked
        return new Response(`${mode}\n`)
      }
      if (mode === 'down')
        return Response.json({ error: { message: 'The model is overloaded.' } }, { status: 503 })

      if (pathname.endsWith(':generateContent')) {
        if (mode === 'refused')
          return Response.json(
            { error: { message: 'Your project has exceeded its monthly spending cap.' } },
            { status: 429 },
          )
        const { contents, generationConfig } = (await request.json()) as GeminiRequest
        const prompt = contents.flatMap(({ parts }) => parts.map(({ text }) => text ?? '')).join('')
        const text = await answered(prompt, generationConfig?.responseSchema ?? schemaIn(prompt))
        return Response.json({
          candidates: [{ content: { parts: [{ text }] } }],
          usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 },
        })
      }

      if (pathname === '/v1/messages') {
        if (mode === 'refused')
          return Response.json(
            { error: { message: 'Your credit balance is too low.' } },
            { status: 400 },
          )
        const { messages } = (await request.json()) as ClaudeRequest
        const prompt = messages
          .flatMap(({ content }) =>
            typeof content === 'string' ? content : content.map(({ text }) => text ?? ''),
          )
          .join('\n')
        const text = await answered(prompt, schemaIn(prompt))
        return Response.json({
          content: [{ type: 'text', text }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 100, output_tokens: 50 },
        })
      }
      return new Response('unknown address\n', { status: 404 })
    },
  })
}

if (import.meta.main) {
  const port = Number(process.argv[2])
  if (!port) throw new Error('usage: bun scripts/local/ai.ts <port>')
  startAi(port)
  console.log(`simulated models on http://127.0.0.1:${port}`)
}
