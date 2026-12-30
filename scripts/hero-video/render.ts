#!/usr/bin/env bun
/**
 * Films « Tous vos héros », the 9:16 video for TikTok and Reels: three shots made by shot.ts,
 * then an ending drawn frame by frame by film.js in headless Chrome, and the sound on top.
 *
 *   bun scripts/hero-video/render.ts                      # the film
 *   bun scripts/hero-video/render.ts --assemble           # the edit and the sound alone
 *   bun scripts/hero-video/render.ts --stills 0.4,3,8.1   # a sheet of stills of the ending
 *   bun scripts/hero-video/render.ts --serve              # plays the ending in a browser
 *
 * Everything lives in build/hero-video/, out of git: media/ holds the generated shots, pictures
 * and music, which were paid for and cannot be made again identically.
 */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { $ } from 'bun'
import { effects } from './sound'
import { ENDING, ENDING_AT, ENDING_FADE, FPS, SETTLE, SHOT_FADE, SHOTS } from './timeline.js'

const option = (name: string) => {
  const at = process.argv.indexOf(name)
  return at < 0 ? undefined : process.argv[at + 1]
}
const root = join(import.meta.dir, '../..')
const out = join(root, 'build/hero-video')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
/** Brings the mix to about -14 LUFS, what the phone apps play at. */
const GAIN = 3.2
const media = join(out, 'media')
await mkdir(out, { recursive: true })

const silent = join(out, 'silent.mp4')

/** Joins the shots, the drawn ending and the sound into the film. */
const assemble = async () => {
  const wav = join(out, 'effects.wav')
  await Bun.write(wav, effects())
  const film = join(out, 'boukin-tous-vos-heros-fr.mp4')
  const inputs = [
    ...SHOTS.map(({ file }) => join(media, file)),
    silent,
    wav,
    join(media, 'tiptoe.mp3'),
    join(media, 'chase.mp3'),
  ]
  const starts = SHOTS.map((_, index) =>
    SHOTS.slice(0, index).reduce((sum, { length }) => sum + length - SHOT_FADE, 0),
  )
  const milliseconds = (seconds: number) => Math.round(seconds * 1000)
  const chaseAt = starts[1] + 0.55
  const filters = [
    ...SHOTS.map(
      ({ length }, i) =>
        `[${i}:v]trim=0:${length},setpts=PTS-STARTPTS,fps=${FPS},scale=1080:1920:flags=lanczos,unsharp=5:5:0.4,setsar=1,format=yuv420p,settb=1/${FPS}[v${i}]`,
    ),
    `[3:v]fps=${FPS},setsar=1,format=yuv420p,settb=1/${FPS}[v3]`,
    `[v0][v1]xfade=duration=${SHOT_FADE}:offset=${starts[1]}[x1]`,
    `[x1][v2]xfade=duration=${SHOT_FADE}:offset=${starts[2]}[x2]`,
    `[x2][v3]xfade=duration=${ENDING_FADE}:offset=${ENDING_AT}[picture]`,
    ...SHOTS.map(
      ({ length }, i) =>
        `[${i}:a]atrim=0:${length},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.08,afade=t=out:st=${length - 0.25}:d=0.25,volume=0.9,adelay=${milliseconds(starts[i])}:all=1[a${i}]`,
    ),
    `[4:a]volume=0.9[a4]`,
    `[5:a]atrim=0:${chaseAt - 0.1},aresample=48000,afade=t=out:st=${chaseAt - 0.5}:d=0.4,volume=0.55[a5]`,
    `[6:a]asplit[chase][finale]`,
    `[chase]atrim=3.2:15.75,asetpts=PTS-STARTPTS,aresample=48000,afade=t=out:st=12.4:d=0.15,volume=0.55,adelay=${milliseconds(chaseAt)}:all=1[a6]`,
    `[finale]atrim=20.6:25.8,asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.05,volume=0.6,adelay=${milliseconds(ENDING_AT + SETTLE.at - 0.1)}:all=1[a7]`,
    `[a0][a1][a2][a4][a5][a6][a7]amix=inputs=7:normalize=0,volume=${GAIN}dB,alimiter=limit=0.71:level=0,apad,atrim=0:${ENDING_AT + ENDING}[sound]`,
  ]
  await $`ffmpeg -v error -y ${inputs.flatMap((input) => ['-i', input])} -filter_complex ${filters.join(';')} -map [picture] -map [sound] -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -ar 48000 -movflags +faststart ${film}`
  return film
}

if (process.argv.includes('--assemble')) {
  console.log(await assemble())
  process.exit()
}
const stills = option('--stills')
const serve = process.argv.includes('--serve')
const encoder =
  stills || serve
    ? undefined
    : Bun.spawn(
        [
          'ffmpeg',
          '-v',
          'error',
          '-y',
          '-f',
          'image2pipe',
          '-c:v',
          'mjpeg',
          '-framerate',
          `${FPS}`,
          '-i',
          '-',
        ]
          .concat([
            '-vf',
            'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
            '-c:v',
            'libx264',
            '-preset',
            'slow',
            '-crf',
            '16',
          ])
          .concat([
            '-colorspace',
            'bt709',
            '-color_primaries',
            'bt709',
            '-color_trc',
            'bt709',
            silent,
          ]),
        { stdin: 'pipe', stderr: 'inherit' },
      )

const finished = Promise.withResolvers<void>()
const server = Bun.serve({
  port: serve ? 4517 : 0,
  idleTimeout: 120,
  async fetch(request) {
    const { pathname } = new URL(request.url)
    if (request.method === 'GET') {
      const file = Bun.file(
        pathname.startsWith('/media/') ? join(out, pathname) : join(import.meta.dir, pathname),
      )
      return (await file.exists()) ? new Response(file) : new Response('', { status: 404 })
    }
    if (pathname.startsWith('/frame/')) {
      encoder?.stdin.write(await request.arrayBuffer())
      await encoder?.stdin.flush()
    } else if (pathname === '/stills')
      await Bun.write(join(out, 'stills.png'), await request.arrayBuffer())
    else if (pathname === '/done') finished.resolve()
    else if (pathname === '/failed') finished.reject(new Error(await request.text()))
    return new Response('ok')
  },
})
const page = `http://localhost:${server.port}/film.html`

if (serve) console.log(page)
else {
  const query = stills
    ? `at=${stills}&columns=${option('--columns') ?? 5}&width=${option('--width') ?? 400}`
    : 'render'
  const browser = Bun.spawn(
    [
      chrome,
      '--headless=new',
      '--hide-scrollbars',
      '--use-angle=metal',
      `--user-data-dir=${join(out, 'chrome')}`,
      '--remote-debugging-port=0',
      `${page}?${query}`,
    ],
    { stdout: 'ignore', stderr: 'ignore' },
  )
  try {
    await finished.promise
  } finally {
    browser.kill()
    server.stop(true)
  }
  if (encoder) {
    encoder.stdin.end()
    if ((await encoder.exited) !== 0) throw new Error('ffmpeg failed')
    console.log(await assemble())
  } else console.log(join(out, 'stills.png'))
}
