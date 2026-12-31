#!/usr/bin/env bun
/**
 * Asks Google for one picture or one shot of the « Tous vos héros » film. Paid on every run:
 * about $0.13 a picture (Nano Banana Pro, 2K), $0.10 a second of video (Omni).
 *
 *   bun scripts/hero-video/shot.ts image out.png prompts/cat-frame.txt room.png avatar.jpg
 *   bun scripts/hero-video/shot.ts video out.mp4 6 prompts/cat-shot.txt first.png last.png
 *
 * Every shot starts from the same photographed room and ends on it with the phone switched off,
 * which is what lets the shots cut together. The key is read from GEMINI_API_KEY.
 */
import { $ } from 'bun'

const API = 'https://generativelanguage.googleapis.com/v1beta'
type Block = { type: string; data?: string }
type Answer = {
  candidates?: { content?: { parts?: { inlineData?: { data: string } }[] } }[]
  steps?: { type: string; content: Block[] }[]
}

const key = process.env.GEMINI_API_KEY
if (!key) throw new Error('GEMINI_API_KEY is missing')
const [kind, out, ...rest] = process.argv.slice(2)
const seconds = kind === 'video' ? rest.shift() : undefined
const [prompt, ...pictures] = rest
if (!out || !prompt) throw new Error('shot.ts image|video <out> [seconds] <prompt> [pictures…]')

const text = await Bun.file(prompt).text()
const references = await Promise.all(
  pictures.map(async (path) => ({
    type: path.endsWith('.png') ? 'image/png' : 'image/jpeg',
    data: Buffer.from(await Bun.file(path).arrayBuffer()).toString('base64'),
  })),
)
const ask = async (path: string, body: object) => {
  const response = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 600)}`)
  return (await response.json()) as Answer
}
const save = async (path: string, data: string | undefined) => {
  if (!data) throw new Error('Google answered without a result')
  await Bun.write(path, Buffer.from(data, 'base64'))
}

if (kind === 'image') {
  const answer = await ask('models/gemini-3-pro-image:generateContent', {
    contents: [
      {
        parts: [
          ...references.map(({ type, data }) => ({ inlineData: { mimeType: type, data } })),
          { text },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: '9:16', imageSize: '2K' },
    },
  })
  const parts = answer.candidates?.[0]?.content?.parts ?? []
  await save(`${out}.raw`, parts.filter(({ inlineData }) => inlineData).at(-1)?.inlineData?.data)
  await $`ffmpeg -v error -y -i ${`${out}.raw`} ${out}`
} else {
  const answer = await ask('interactions', {
    model: 'gemini-omni-1.2-flash',
    input: [
      ...references.map(({ type, data }) => ({ type: 'image', mime_type: type, data })),
      { type: 'text', text },
    ],
    response_format: { type: 'video', aspect_ratio: '9:16', duration: `${seconds}s` },
  })
  const blocks = (answer.steps ?? [])
    .filter(({ type }) => type === 'model_output')
    .flatMap(({ content }) => content)
  await save(out, blocks.find(({ type }) => type === 'video')?.data)
}
console.log(out)
