/** Everything timed in the film, in seconds, shared by the picture and the sound. */
export const FPS = 24
export const WIDTH = 1080
export const HEIGHT = 1920

/** The three filmed shots, each on the same locked camera, and what is kept of them. */
export const SHOTS = [
  { file: 'cat.mp4', length: 4.45 },
  { file: 'alice.mp4', length: 4.5 },
  { file: 'crowd.mp4', length: 8.42 },
]
export const SHOT_FADE = 4 / FPS
export const ENDING_FADE = 6 / FPS

/** When the drawn ending starts in the film: it fades in over the last frames of the crowd. */
export const ENDING_AT =
  SHOTS.reduce((sum, { length }) => sum + length, 0) - (SHOTS.length - 1) * SHOT_FADE - ENDING_FADE

/** The ending, on its own clock. */
export const ENDING = 8.4
export const RUMBLE = 0.25
export const HOPS = [
  { at: 0.45, length: 0.5, height: 210, turn: -0.07 },
  { at: 0.95, length: 0.3, height: 70, turn: 0.035 },
  { at: 1.25, length: 0.17, height: 20, turn: -0.012 },
]
export const LIGHT_UP = 1.45
export const LIFT = { at: 1.6, length: 0.85 }
export const COVERS_AT = 1.95
export const COVER_STEP = 0.058
export const COVER_FALL = 0.36
export const SETTLE = { at: 3.45, length: 0.6 }
export const WORDS = [
  { at: 3.8, text: 'Tous vos héros.' },
  { at: 4.35, text: 'Une seule bibliothèque.' },
]
export const HEROES = [
  { at: 4.0, side: 'left' },
  { at: 4.15, side: 'right' },
]
export const CAT_AT = 4.75
export const NAME_AT = 5.2

/** The capture's covers: five columns, then one alone, then the month before. */
export const COVERS = [
  ...[594, 954.5, 1315].flatMap((y) => [0, 1, 2, 3, 4].map((column) => ({ column, y }))),
  { column: 0, y: 1675 },
]
