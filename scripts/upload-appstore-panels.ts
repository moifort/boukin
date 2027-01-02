#!/usr/bin/env bun
/**
 * Uploads the App Store panels to the editable version of the app, the iPhone's from
 * docs/screenshots/appstore/<lang>/ and the iPad's from docs/screenshots/appstore/ipad/<lang>/,
 * one language at a time. The release workflow runs it before the submission: a version
 * in review refuses new screenshots, and an app that runs on the iPad is refused without
 * the 13" ones. APP_VERSION names the version to open when the store has no editable one.
 *
 * It replaces rather than adds: each set of each locale is emptied first, the
 * panels go up in filename order, and the run ends by counting what the store
 * actually holds. That counting is the point — `fastlane deliver` once put every
 * Vinarium panel up twice, on a run it reported as green.
 *
 *   bun scripts/upload-appstore-panels.ts           # upload
 *   bun scripts/upload-appstore-panels.ts --check   # count only
 */
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import {
  api,
  type Collection,
  editableVersion,
  patch,
  post,
  putParts,
  type Single,
  type UploadOperation,
} from './appstore/connect'

/** One set of panels a device family, each in the one size the store scales down from. */
type Family = { name: string; displayType: string; folder: string; width: number; height: number }

const FAMILIES: Family[] = [
  // App Store Connect files the 6.9" size under the 6.7" display type, which covers
  // every large iPhone.
  { name: 'iPhone', displayType: 'APP_IPHONE_67', folder: '', width: 1320, height: 2868 },
  // And the 13" size under the 12.9" type of the third generation, for every iPad.
  { name: 'iPad', displayType: 'APP_IPAD_PRO_3GEN_129', folder: 'ipad', width: 2064, height: 2752 },
]

/** The App Store locales the listing is written in, each with the language of its captures:
 *  Spain and Latin America are two listings of the one Spanish. */
const LOCALES: Record<string, string> = {
  'fr-FR': 'fr',
  'en-US': 'en',
  'de-DE': 'de',
  'es-ES': 'es',
  'es-MX': 'es',
  it: 'it',
  'pt-BR': 'pt',
}

type Screenshot = {
  fileName: string
  assetDeliveryState?: { state: string; errors?: { code: string; description: string }[] }
}

/** The size a PNG declares in its header. */
const sizeOf = async (path: string) => {
  const header = Buffer.from(await Bun.file(path).slice(0, 24).arrayBuffer())
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) }
}

const panelsOf = async (family: Family, language: string) => {
  const folder = join('docs/screenshots/appstore', family.folder, language)
  const directory = join(import.meta.dir, '..', folder)
  const panels = (await readdir(directory).catch(() => []))
    .filter((file) => file.endsWith('.png'))
    .sort()
    .map((panel) => join(directory, panel))
  if (panels.length === 0)
    throw new Error(`No panels in ${folder}: run \`bun scripts/appstore-panels.ts\` first`)
  for (const panel of panels) {
    const { width, height } = await sizeOf(panel)
    if (width !== family.width || height !== family.height)
      throw new Error(
        `${folder}/${basename(panel)} is ${width}x${height}, not ${family.width}x${family.height}`,
      )
  }
  return panels
}

const screenshotSet = async (localizationId: string, displayType: string, create: boolean) => {
  const sets = await api<Collection<{ screenshotDisplayType: string }>>(
    `/v1/appStoreVersionLocalizations/${localizationId}/appScreenshotSets`,
  )
  const existing = sets.data.find((s) => s.attributes.screenshotDisplayType === displayType)
  if (existing || !create) return existing?.id
  const created = await post<Single<unknown>>('/v1/appScreenshotSets', {
    type: 'appScreenshotSets',
    attributes: { screenshotDisplayType: displayType },
    relationships: {
      appStoreVersionLocalization: {
        data: { type: 'appStoreVersionLocalizations', id: localizationId },
      },
    },
  })
  return created.data.id
}

const screenshotsIn = async (setId: string) =>
  (await api<Collection<Screenshot>>(`/v1/appScreenshotSets/${setId}/appScreenshots?limit=50`)).data

const upload = async (setId: string, path: string) => {
  const bytes = await readFile(path)
  const reserved = await post<Single<{ uploadOperations: UploadOperation[] }>>(
    '/v1/appScreenshots',
    {
      type: 'appScreenshots',
      attributes: { fileSize: bytes.length, fileName: basename(path) },
      relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: setId } } },
    },
  )
  // The store hands back the byte ranges it wants and where to PUT each of them.
  await putParts(
    reserved.data.attributes.uploadOperations,
    bytes,
    (operation) => `${operation.method} ${basename(path)}`,
  )
  await patch(`/v1/appScreenshots/${reserved.data.id}`, {
    type: 'appScreenshots',
    id: reserved.data.id,
    attributes: {
      uploaded: true,
      sourceFileChecksum: createHash('md5').update(bytes).digest('hex'),
    },
  })
  return reserved.data.id
}

/** Apple processes a panel after its upload, and refuses a submission that comes sooner. */
const processed = async (setId: string) => {
  for (let attempt = 0; attempt < 60; attempt++) {
    const panels = (await screenshotsIn(setId)).map(({ attributes }) => attributes)
    const failed = panels.filter((p) => p.assetDeliveryState?.state === 'FAILED')
    if (failed.length > 0)
      throw new Error(
        `Refused by the store: ${failed.map((p) => `${p.fileName} ${JSON.stringify(p.assetDeliveryState?.errors ?? [])}`).join(', ')}`,
      )
    if (panels.every((p) => p.assetDeliveryState?.state === 'COMPLETE')) return
    await Bun.sleep(10_000)
  }
  throw new Error('The store has not processed the panels after ten minutes')
}

// Every panel is read before the store is touched: a missing or misshapen one leaves
// the version as it was.
const batches: { family: Family; locale: string; panels: string[] }[] = []
for (const family of FAMILIES)
  for (const [locale, language] of Object.entries(LOCALES))
    batches.push({ family, locale, panels: await panelsOf(family, language) })

const checkOnly = process.argv.includes('--check')
const version = await editableVersion(checkOnly ? undefined : process.env.APP_VERSION)
console.log(`Version ${version.attributes.versionString} (${version.attributes.appStoreState})`)

const localizations = await api<Collection<{ locale: string }>>(
  `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`,
)

for (const locale of Object.keys(LOCALES))
  if (!localizations.data.some((l) => l.attributes.locale === locale))
    throw new Error(`The version has no ${locale} localization`)

let missing = false
for (const { family, locale, panels } of batches) {
  const label = `${family.name} ${locale}`
  const localization = localizations.data.find((l) => l.attributes.locale === locale)
  if (!localization) throw new Error(`The version has no ${locale} localization`)
  const setId = await screenshotSet(localization.id, family.displayType, !checkOnly)

  if (checkOnly) {
    const held = setId ? (await screenshotsIn(setId)).length : 0
    console.log(`${label}: ${held} on the store, ${panels.length} in the repository`)
    if (held !== panels.length) missing = true
    continue
  }
  if (!setId) throw new Error(`No screenshot set for ${label}`)

  for (const screenshot of await screenshotsIn(setId))
    await api(`/v1/appScreenshots/${screenshot.id}`, { method: 'DELETE' })

  const uploaded: string[] = []
  for (const panel of panels) uploaded.push(await upload(setId, panel))

  // Order is the reading order in the store, and it is not the upload order.
  await patch(
    `/v1/appScreenshotSets/${setId}/relationships/appScreenshots`,
    uploaded.map((id) => ({ type: 'appScreenshots', id })),
  )

  const names = (await screenshotsIn(setId)).map((s) => s.attributes.fileName)
  if (names.length !== panels.length)
    throw new Error(
      `${label}: ${names.length} screenshots on the store for ${panels.length} panels`,
    )
  await processed(setId)
  console.log(`${label}: ${names.join(' ')}`)
}

if (missing) {
  console.error(
    'The version does not hold its panels: run `bun scripts/upload-appstore-panels.ts`.',
  )
  process.exit(1)
}
