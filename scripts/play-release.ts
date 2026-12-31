#!/usr/bin/env bun
/**
 * A release on Google Play: the bundle, its R8 mapping, its notes and, in production, the store
 * listing of `infra/play/`.
 *
 *   bun scripts/play-release.ts --version 1.6 --code 1002 --track production --status completed \
 *     --bundle app-release.aab --mapping mapping.txt --notes <folder of whatsnew-<locale>> [--again]
 *
 * Everything goes into one Play edit, committed once: it all reaches the store or none of it
 * does. The credentials are the ones GOOGLE_APPLICATION_CREDENTIALS names.
 */
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { type ImageType, type Listing, listingOf, localesIn, type Texts } from './play-listing'

const PACKAGE = 'com.polyforms.shiori.app'
const API = 'https://androidpublisher.googleapis.com'
const ATTEMPTS = 3

type Send = (url: string, init: RequestInit) => Promise<Response>
type Upload = { type: string; content: Blob }
type TrackRelease = { name?: string; status: string }

export type Release = {
  version: string
  code: number
  track: string
  /** Play takes only drafts until the app's first release is on sale. */
  status: 'draft' | 'completed'
  /** Sends a version Google already has: one it refused, or stopped, is still listed there. */
  again?: boolean
  bundle: Blob
  mapping: Blob
  notes: { language: string; text: string }[]
}

/** The calls of the Play Developer API a release needs. Any refusal stops it. */
const playClient = (token: string, send: Send) => {
  const ask = async (method: string, path: string, body?: object, upload?: Upload) => {
    const url = `${API}${upload ? '/upload' : ''}/androidpublisher/v3/applications/${PACKAGE}/edits${path}`
    return send(upload ? `${url}?uploadType=media` : url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...((upload || body) && { 'Content-Type': upload?.type ?? 'application/json' }),
      },
      ...((upload || body) && { body: upload?.content ?? JSON.stringify(body) }),
    })
  }
  const answerOf = async <T>(response: Response, what: string): Promise<T> => {
    const text = await response.text()
    if (!response.ok) throw new Error(`Play refused ${what}: ${response.status} ${text}`)
    return (text ? JSON.parse(text) : {}) as T
  }
  const call = async <T>(method: string, path: string, body?: object, upload?: Upload) =>
    answerOf<T>(await ask(method, path, body, upload), `${method} ${path}`)
  /** Sends a file large enough for a connection to be cut on the way, which must not cost the
   *  whole build again. */
  const sendLarge = async <T>(path: string, content: Blob, attempt = 1): Promise<T> => {
    const upload = { type: 'application/octet-stream', content }
    const response = await ask('POST', path, undefined, upload).catch((error: unknown) => {
      if (attempt === ATTEMPTS) throw error
    })
    if ((!response || response.status >= 500) && attempt < ATTEMPTS)
      return sendLarge<T>(path, content, attempt + 1)
    return answerOf<T>(response as Response, `POST ${path}`)
  }
  /** What Play holds there, nothing when it holds none yet. */
  const held = async <T>(path: string): Promise<Partial<T>> => {
    const response = await ask('GET', path)
    if (response.status === 404) return {}
    return answerOf<T>(response, `GET ${path}`)
  }
  return {
    open: async () => (await call<{ id: string }>('POST', '', {})).id,
    validate: (edit: string) => call('POST', `/${edit}:validate`),
    // By default a commit cancels the review under way and starts another one.
    commit: (edit: string) =>
      call('POST', `/${edit}:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW`),
    discard: (edit: string) => call('DELETE', `/${edit}`),
    releasesOn: async (edit: string, track: string) =>
      (await held<{ releases: TrackRelease[] }>(`/${edit}/tracks/${track}`)).releases ?? [],
    writeTrack: (edit: string, track: string, release: object) =>
      call('PUT', `/${edit}/tracks/${track}`, { track, releases: [release] }),
    sendBundle: (edit: string, content: Blob) =>
      sendLarge<{ versionCode: number }>(`/${edit}/bundles`, content),
    sendMapping: (edit: string, code: number, content: Blob) =>
      sendLarge(`/${edit}/apks/${code}/deobfuscationFiles/proguard`, content),
    // A PUT replaces the listing whole: what the repository does not hold (a video) is sent back.
    writeTexts: async (edit: string, locale: string, texts: Texts) => {
      const path = `/${edit}/listings/${locale}`
      await call('PUT', path, { ...(await held<object>(path)), language: locale, ...texts })
    },
    hashesOf: async (edit: string, locale: string, type: ImageType) =>
      (
        await held<{ images: { sha256?: string }[] }>(`/${edit}/listings/${locale}/${type}`)
      ).images?.map(({ sha256 }) => sha256?.toLowerCase()) ?? [],
    clearImages: (edit: string, locale: string, type: ImageType) =>
      call('DELETE', `/${edit}/listings/${locale}/${type}`),
    sendImage: (edit: string, locale: string, type: ImageType, file: Buffer) =>
      call('POST', `/${edit}/listings/${locale}/${type}`, undefined, {
        type: 'image/png',
        content: new Blob([new Uint8Array(file)]),
      }),
  }
}
type Play = ReturnType<typeof playClient>

const sha256 = (file: Buffer) => createHash('sha256').update(file).digest('hex')

const writeListing = async (play: Play, edit: string, { locale, texts, images }: Listing) => {
  await play.writeTexts(edit, locale, texts)
  for (const { type, files } of images) {
    const held = await play.hashesOf(edit, locale, type)
    if (held.join() === files.map(sha256).join()) continue
    // Play keeps the order of arrival: a set that differs is sent again whole, one by one.
    await play.clearImages(edit, locale, type)
    for (const file of files) await play.sendImage(edit, locale, type, file)
  }
}

/** Opens an edit for the time of the work. One left uncommitted is thrown away: Play applies
 *  nothing of it, and it expires by itself when it cannot be. */
const inEdit = async <T>(play: Play, work: (edit: string) => Promise<T>) => {
  const edit = await play.open()
  try {
    return await work(edit)
  } finally {
    await play.discard(edit).catch(() => undefined)
  }
}

export type Outcome = 'released' | 'drafted' | 'already-released'

export const releaseOnPlay = async (
  release: Release,
  listings: Listing[],
  { token, send = fetch }: { token: string; send?: Send },
): Promise<Outcome> => {
  const play = playClient(token, send)
  const { version, code, track, status, again, bundle, mapping, notes } = release
  const production = track === 'production'
  // A listing has no draft state: it would reach readers without its version.
  if (production && status === 'draft')
    throw new Error('Production takes no draft: is the first release of the app on sale?')

  // A testing track leaves the store page alone, and only has Play check the listing.
  if (!production)
    await inEdit(play, async (edit) => {
      for (const listing of listings) await writeListing(play, edit, listing)
      await play.validate(edit)
    })

  return inEdit(play, async (edit) => {
    // A tag posted again, for the other store or after an answer lost on the way, must not send
    // the same version twice. A release made in the Console is named « 1000 (1.6) ».
    const sent = production && !again ? await play.releasesOn(edit, track) : []
    const names = ({ name = '' }: TrackRelease) => name.split(/[\s()]+/)
    if (sent.some((one) => one.status !== 'draft' && names(one).includes(version)))
      return 'already-released'

    if (production) for (const listing of listings) await writeListing(play, edit, listing)
    const { versionCode } = await play.sendBundle(edit, bundle)
    if (versionCode !== code) throw new Error(`The bundle is build ${versionCode}, not ${code}`)
    await play.sendMapping(edit, code, mapping)
    await play.writeTrack(edit, track, {
      name: `${version} (${code})`,
      versionCodes: [String(code)],
      status,
      releaseNotes: notes,
    })
    await play.commit(edit)
    return status === 'completed' ? 'released' : 'drafted'
  })
}

const NOTES = 'whatsnew-'
const MAX_NOTES = 500

/** The notes Play takes: whole lines, as many as fit. */
export const notesThatFit = (text: string) => {
  const lines = text.trim().split('\n')
  while (lines.length > 1 && lines.join('\n').length > MAX_NOTES) lines.pop()
  return Array.from(lines.join('\n')).slice(0, MAX_NOTES).join('')
}

if (import.meta.main) {
  const option = { type: 'string' } as const
  const { values } = parseArgs({
    options: {
      version: option,
      code: option,
      track: option,
      status: option,
      bundle: option,
      mapping: option,
      notes: option,
      again: { type: 'boolean' },
    },
  })
  const given = (name: Exclude<keyof typeof values, 'again'>) => {
    const value = values[name]
    if (!value) throw new Error(`--${name} is missing`)
    return value
  }
  const status = given('status')
  if (status !== 'draft' && status !== 'completed') throw new Error(`Unknown status ${status}`)
  const notes = given('notes')
  const store = join(import.meta.dir, '../infra/play')
  const release: Release = {
    version: given('version'),
    code: Number(given('code')),
    track: given('track'),
    status,
    again: values.again,
    bundle: Bun.file(given('bundle')),
    mapping: Bun.file(given('mapping')),
    notes: (
      await Promise.all(
        (await readdir(notes))
          .filter((name) => name.startsWith(NOTES))
          .map(async (name) => ({
            language: name.slice(NOTES.length),
            text: notesThatFit(await readFile(join(notes, name), 'utf8')),
          })),
      )
    ).filter(({ text }) => text),
  }
  const listings = await Promise.all(
    (await localesIn(store)).map((locale) => listingOf(locale, store)),
  )

  const { GoogleAuth } = await import('google-auth-library')
  const token = await new GoogleAuth({
    scopes: 'https://www.googleapis.com/auth/androidpublisher',
  }).getAccessToken()
  if (!token) throw new Error('Google gave no access token')
  const outcome = await releaseOnPlay(release, listings, { token })
  const said = {
    released: `sent to ${release.track}`,
    drafted: `left as a draft on ${release.track}, to finish in Play Console`,
    'already-released': 'already with Google, nothing sent',
  }[outcome]
  process.stdout.write(`::notice::Android ${release.version} (${release.code}): ${said}\n`)
}
