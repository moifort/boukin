/** The ending's sound effects, synthesised: hiccup, landings, cards, whoosh, pops and a chime. */
import {
  CAT_AT,
  COVER_FALL,
  COVER_STEP,
  COVERS,
  COVERS_AT,
  ENDING,
  ENDING_AT,
  HEROES,
  HOPS,
  LIFT,
  NAME_AT,
  RUMBLE,
  SETTLE,
  WORDS,
} from './timeline.js'

const RATE = 48_000
const TAU = Math.PI * 2

/** A stereo 16-bit WAV as long as the film, silent until the ending. */
export const effects = () => {
  const length = Math.ceil((ENDING_AT + ENDING) * RATE)
  const channels = [new Float32Array(length), new Float32Array(length)]
  let seed = 7
  const noise = () => {
    seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff
    return seed / 0x3fffffff - 1
  }
  const play = (at: number, seconds: number, pan: number, wave: (t: number) => number) => {
    const start = Math.round((ENDING_AT + at) * RATE)
    for (let i = 0; i < seconds * RATE && start + i < length; i++) {
      const value = wave(i / RATE) * Math.min(1, (seconds - i / RATE) * 200)
      channels[0][start + i] += value * Math.cos(((pan + 1) * Math.PI) / 4)
      channels[1][start + i] += value * Math.sin(((pan + 1) * Math.PI) / 4)
    }
  }
  const sweep = (from: number, to: number, seconds: number) => (t: number) =>
    Math.sin(TAU * (from * t + ((to - from) * t * t) / (2 * seconds)))
  const pop = (at: number, pitch: number, pan: number, volume: number) => {
    const tone = sweep(pitch, pitch * 2.1, 0.09)
    play(at, 0.12, pan, (t) => tone(t) * Math.exp(-t * 32) * volume)
  }
  const whoosh = (at: number, seconds: number, volume: number) => {
    let [low, band] = [0, 0]
    play(at, seconds, 0, (t) => {
      const swell = Math.sin((Math.PI * t) / seconds) ** 2
      const cut = 0.03 + 0.16 * swell
      low += cut * band
      band += cut * (noise() - low - 0.7 * band)
      return band * swell * volume
    })
  }
  const thud = (at: number, volume: number) => {
    const body = sweep(150, 55, 0.18)
    play(
      at,
      0.22,
      0,
      (t) => (body(t) * Math.exp(-t * 20) + noise() * Math.exp(-t * 190) * 0.55) * volume,
    )
  }

  // The hiccup: a gulp that climbs, then the jump.
  play(
    RUMBLE - 0.15,
    0.35,
    0,
    (t) => Math.sin(TAU * 52 * t) * Math.sin(TAU * 13 * t) * 0.35 * Math.min(1, t * 6),
  )
  const gulp = sweep(190, 620, 0.16)
  play(HOPS[0].at - 0.03, 0.18, 0, (t) => (gulp(t) + 0.3 * gulp(t) ** 3) * Math.exp(-t * 11) * 0.5)
  HOPS.forEach((hop, index) => thud(hop.at + hop.length, [0.9, 0.5, 0.28][index]))

  whoosh(LIFT.at, LIFT.length, 1.1)
  COVERS.forEach(({ column }, index) => {
    const at = COVERS_AT + index * COVER_STEP + COVER_FALL * 0.62
    let last = 0
    play(at, 0.05, (column - 2) * 0.25, (t) => {
      const grain = noise()
      const crisp = grain - last
      last = grain
      return crisp * Math.exp(-t * 110) * 0.35
    })
    pop(at, 340 * 2 ** (index / 12), (column - 2) * 0.25, 0.26)
  })
  whoosh(SETTLE.at, SETTLE.length, 0.7)
  for (const { at } of WORDS) thud(at + 0.08, 0.3)
  HEROES.forEach(({ at, side }, column) => {
    for (const row of [0, 1, 2])
      pop(at + 0.12 + row * 0.12, 300 + 70 * row + 40 * column, side === 'left' ? -0.6 : 0.6, 0.3)
  })
  pop(CAT_AT + 0.12, 620, 0, 0.42)
  for (const [index, pitch] of [1046.5, 1318.5, 1568, 2093].entries())
    play(
      NAME_AT + index * 0.06,
      1.4,
      (index - 1.5) * 0.3,
      (t) =>
        (Math.sin(TAU * pitch * t) + 0.25 * Math.sin(TAU * pitch * 2.01 * t)) *
        Math.exp(-t * 4.5) *
        0.11,
    )

  const wav = new DataView(new ArrayBuffer(44 + length * 4))
  const text = (at: number, value: string) =>
    [...value].forEach((letter, i) => wav.setUint8(at + i, letter.charCodeAt(0)))
  text(0, 'RIFF')
  wav.setUint32(4, 36 + length * 4, true)
  text(8, 'WAVEfmt ')
  wav.setUint32(16, 16, true)
  wav.setUint16(20, 1, true)
  wav.setUint16(22, 2, true)
  wav.setUint32(24, RATE, true)
  wav.setUint32(28, RATE * 4, true)
  wav.setUint16(32, 4, true)
  wav.setUint16(34, 16, true)
  text(36, 'data')
  wav.setUint32(40, length * 4, true)
  for (let i = 0; i < length; i++)
    for (const side of [0, 1])
      wav.setInt16(44 + i * 4 + side * 2, Math.tanh(channels[side][i]) * 32_000, true)
  return wav.buffer
}
