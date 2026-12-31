/**
 * Google Play's store listing (texts, icon, feature graphic, phone screenshots) as `infra/play/`
 * holds it, refused here when Play would refuse it. `play-release.ts` sends it.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** What Play accepts at most, in characters. */
const LIMITS = { title: 30, shortDescription: 80, fullDescription: 4000 }
const MAX_MEGABYTES = { icon: 1, featureGraphic: 8, phoneScreenshots: 8 }
const OPAQUE = 2 // PNG colour type: RGB, no alpha channel

export type Texts = Record<keyof typeof LIMITS, string>
export type ImageType = 'icon' | 'featureGraphic' | 'phoneScreenshots'
export type Listing = {
  locale: string
  texts: Texts
  images: { type: ImageType; files: Buffer[] }[]
}

const refusalOf = (type: ImageType, file: Buffer) => {
  if (file.toString('latin1', 1, 4) !== 'PNG') return 'not a PNG'
  if (file.length > MAX_MEGABYTES[type] * 1024 * 1024)
    return `${file.length} bytes, ${MAX_MEGABYTES[type]} MB at most`
  const [width, height, colour] = [file.readUInt32BE(16), file.readUInt32BE(20), file[25]]
  const size = `${width}x${height}`
  if (type === 'icon') return size === '512x512' ? undefined : `${size}, not 512x512`
  if (colour !== OPAQUE) return 'not a 24-bit PNG without an alpha channel'
  if (type === 'featureGraphic') return size === '1024x500' ? undefined : `${size}, not 1024x500`
  const [short, long] = [Math.min(width, height), Math.max(width, height)]
  return short < 320 || long > 3840 || long > 2 * short
    ? `${size}, Play takes sides of 320 to 3840, the long one at most twice the short one`
    : undefined
}

/** The locales the repository holds a listing for. */
export const localesIn = async (folder: string) => {
  const locales = (await readdir(join(folder, 'listings'), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .sort()
  if (locales.length === 0) throw new Error(`No listing in ${folder}`)
  return locales
}

export const listingOf = async (locale: string, folder: string): Promise<Listing> => {
  const text = async (name: string) =>
    (await readFile(join(folder, 'listings', locale, `${name}.txt`), 'utf8')).trim()
  const texts: Texts = {
    title: await text('title'),
    shortDescription: await text('short_description'),
    fullDescription: await text('full_description'),
  }
  for (const [field, limit] of Object.entries(LIMITS)) {
    const { length } = texts[field as keyof Texts]
    if (length === 0 || length > limit)
      throw new Error(`${locale} ${field}: ${length} characters, Play takes 1 to ${limit}`)
  }

  const image = async (type: ImageType, ...path: string[]) => {
    const file = await readFile(join(folder, 'graphics', ...path))
    const refusal = refusalOf(type, file)
    if (refusal) throw new Error(`${path.join('/')}: ${refusal}`)
    return file
  }
  // Their names carry their order on the store.
  const screenshots = (await readdir(join(folder, 'graphics', locale, 'phone')))
    .filter((name) => name.endsWith('.png'))
    .sort()
  if (screenshots.length < 2 || screenshots.length > 8)
    throw new Error(`${locale}: ${screenshots.length} phone screenshots, Play takes 2 to 8`)
  return {
    locale,
    texts,
    images: [
      { type: 'icon', files: [await image('icon', 'icon-512.png')] },
      {
        type: 'featureGraphic',
        files: [await image('featureGraphic', `feature-graphic-${locale}.png`)],
      },
      {
        type: 'phoneScreenshots',
        files: await Promise.all(
          screenshots.map((name) => image('phoneScreenshots', locale, 'phone', name)),
        ),
      },
    ],
  }
}
