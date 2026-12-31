import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Listing, listingOf, localesIn } from './play-listing'
import { notesThatFit, type Release, releaseOnPlay } from './play-release'

const store = join(import.meta.dir, '../infra/play')
const hash = (file: Buffer) => createHash('sha256').update(file).digest('hex')
const [icon, one, two] = ['icon', 'one', 'two'].map((name) => Buffer.from(name))

const listing = (locale: string): Listing => ({
  locale,
  texts: { title: `Title ${locale}`, shortDescription: 'Short', fullDescription: 'Long' },
  images: [
    { type: 'icon', files: [icon] },
    { type: 'phoneScreenshots', files: [one, two] },
  ],
})

const release = (changes: Partial<Release> = {}): Release => ({
  version: '1.6',
  code: 1002,
  track: 'production',
  status: 'completed',
  bundle: new Blob(['bundle']),
  mapping: new Blob(['mapping']),
  notes: [{ language: 'fr-FR', text: 'Du neuf.' }],
  ...changes,
})

const ROOT =
  'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.polyforms.shiori.app/edits'
const UPLOAD = ROOT.replace('.com/', '.com/upload/')

/** A Play that answers `held` to what it is asked to read, and records every call it gets. */
const fakePlay = (held: Record<string, object> = {}, refused?: string) => {
  const calls: { call: string; body: string; headers: Record<string, string> }[] = []
  const send = async (url: string, init: RequestInit) => {
    const call = `${init.method} ${url.replace(UPLOAD, 'UP').replace(ROOT, '')}`
    calls.push({
      call,
      body: init.body ? await new Response(init.body).text() : '',
      headers: init.headers as Record<string, string>,
    })
    if (refused && call.includes(refused)) return new Response('refused', { status: 400 })
    if (init.method === 'GET') {
      const answer = held[call.slice('GET /e1/'.length)]
      return answer ? Response.json(answer) : new Response('none', { status: 404 })
    }
    if (call === 'POST ') return Response.json({ id: 'e1' })
    if (call.includes('/bundles')) return Response.json({ versionCode: 1002 })
    return new Response(init.method === 'DELETE' ? null : '{}', {
      status: init.method === 'DELETE' ? 204 : 200,
    })
  }
  return { calls, send, asked: () => calls.map(({ call }) => call) }
}

const COMMIT = 'POST /e1:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW'

describe('releaseOnPlay', () => {
  test('commits the listing, the bundle, its mapping and its notes in one edit', async () => {
    const play = fakePlay({
      'listings/fr-FR': { title: 'Old', video: 'https://youtu.be/x' },
      'listings/fr-FR/icon': { images: [{ sha256: hash(icon).toUpperCase() }] },
    })
    const outcome = await releaseOnPlay(release(), [listing('fr-FR')], {
      token: 't',
      send: play.send,
    })
    expect(outcome).toBe('released')
    expect(play.asked()).toEqual([
      'POST ',
      'GET /e1/tracks/production',
      'GET /e1/listings/fr-FR',
      'PUT /e1/listings/fr-FR',
      'GET /e1/listings/fr-FR/icon',
      'GET /e1/listings/fr-FR/phoneScreenshots',
      'DELETE /e1/listings/fr-FR/phoneScreenshots',
      'POST UP/e1/listings/fr-FR/phoneScreenshots?uploadType=media',
      'POST UP/e1/listings/fr-FR/phoneScreenshots?uploadType=media',
      'POST UP/e1/bundles?uploadType=media',
      'POST UP/e1/apks/1002/deobfuscationFiles/proguard?uploadType=media',
      'PUT /e1/tracks/production',
      COMMIT,
      'DELETE /e1',
    ])
    const bodyOf = (call: string) => play.calls.filter((one) => one.call === call)
    expect(JSON.parse(bodyOf('PUT /e1/listings/fr-FR')[0].body)).toEqual({
      language: 'fr-FR',
      title: 'Title fr-FR',
      shortDescription: 'Short',
      fullDescription: 'Long',
      video: 'https://youtu.be/x',
    })
    const images = bodyOf('POST UP/e1/listings/fr-FR/phoneScreenshots?uploadType=media')
    expect(images.map(({ body }) => body)).toEqual(['one', 'two'])
    expect(images[0].headers).toEqual({ Authorization: 'Bearer t', 'Content-Type': 'image/png' })
    expect(JSON.parse(bodyOf('PUT /e1/tracks/production')[0].body)).toEqual({
      track: 'production',
      releases: [
        {
          name: '1.6 (1002)',
          versionCodes: ['1002'],
          status: 'completed',
          releaseNotes: [{ language: 'fr-FR', text: 'Du neuf.' }],
        },
      ],
    })
  })

  test('writes every language', async () => {
    const play = fakePlay()
    await releaseOnPlay(release(), [listing('en-US'), listing('fr-FR')], {
      token: 't',
      send: play.send,
    })
    expect(play.asked()).toContain('PUT /e1/listings/en-US')
    expect(play.asked()).toContain('PUT /e1/listings/fr-FR')
  })

  test('sends the screenshots again when only their order changed', async () => {
    const play = fakePlay({
      'listings/fr-FR/phoneScreenshots': { images: [{ sha256: hash(two) }, { sha256: hash(one) }] },
    })
    await releaseOnPlay(release(), [listing('fr-FR')], { token: 't', send: play.send })
    expect(play.asked()).toContain('DELETE /e1/listings/fr-FR/phoneScreenshots')
  })

  for (const name of ['1.6 (1001)', '1001 (1.6)'])
    test(`sends nothing when Google already has the version, named ${name}`, async () => {
      const play = fakePlay({ 'tracks/production': { releases: [{ name, status: 'completed' }] } })
      const outcome = await releaseOnPlay(release(), [listing('fr-FR')], {
        token: 't',
        send: play.send,
      })
      expect(outcome).toBe('already-released')
      expect(play.asked()).toEqual(['POST ', 'GET /e1/tracks/production', 'DELETE /e1'])
    })

  test('sends again a version Google refused, when asked to', async () => {
    const play = fakePlay({
      'tracks/production': { releases: [{ name: '1.6 (1001)', status: 'completed' }] },
    })
    const outcome = await releaseOnPlay(release({ again: true }), [], {
      token: 't',
      send: play.send,
    })
    expect(outcome).toBe('released')
  })

  test('an earlier version or a draft of this one does not stop it', async () => {
    const play = fakePlay({
      'tracks/production': {
        releases: [
          { name: '1.5 (1001)', status: 'completed' },
          { name: '1.6 (1001)', status: 'draft' },
        ],
      },
    })
    expect(await releaseOnPlay(release(), [], { token: 't', send: play.send })).toBe('released')
  })

  test('production takes no draft', async () => {
    const play = fakePlay()
    const attempt = releaseOnPlay(release({ status: 'draft' }), [], { token: 't', send: play.send })
    await expect(attempt).rejects.toThrow('takes no draft')
    expect(play.asked()).toEqual([])
  })

  for (const status of ['draft', 'completed'] as const)
    test(`a testing track (${status}) has the listing checked in an edit it throws away`, async () => {
      const play = fakePlay()
      const outcome = await releaseOnPlay(
        release({ track: 'internal', status }),
        [listing('fr-FR')],
        { token: 't', send: play.send },
      )
      expect(outcome).toBe(status === 'draft' ? 'drafted' : 'released')
      const asked = play.asked()
      const discarded = asked.indexOf('DELETE /e1')
      expect(asked[discarded - 1]).toBe('POST /e1:validate')
      expect(asked.slice(discarded).filter((call) => call.includes('listings'))).toEqual([])
      expect(asked).toContain('PUT /e1/tracks/internal')
    })

  /** Plays the bundle's first `failures` uploads as `failure` would. */
  const flaky = (failures: number, failure: () => Response) => {
    const play = fakePlay()
    let bundles = 0
    const send = async (url: string, init: RequestInit) =>
      url.includes('/bundles') && ++bundles <= failures ? failure() : play.send(url, init)
    return { send, bundles: () => bundles }
  }
  const cut = () => {
    throw new Error('connection reset')
  }

  for (const [what, failure] of [
    ['a connection cut', cut],
    ['an error of Google', () => new Response('later', { status: 503 })],
  ] as const) {
    test(`${what} on the way does not lose the build`, async () => {
      const play = flaky(2, failure)
      expect(await releaseOnPlay(release(), [], { token: 't', send: play.send })).toBe('released')
    })

    test(`${what} each time fails the release`, async () => {
      const play = flaky(9, failure)
      await expect(releaseOnPlay(release(), [], { token: 't', send: play.send })).rejects.toThrow()
      expect(play.bundles()).toBe(3)
    })
  }

  for (const step of ['phoneScreenshots?', '/bundles', 'PUT /e1/tracks', ':commit'])
    test(`a refusal at ${step} fails the release and leaves no edit`, async () => {
      const play = fakePlay({}, step)
      const attempt = releaseOnPlay(release(), [listing('fr-FR')], { token: 't', send: play.send })
      await expect(attempt).rejects.toThrow('400 refused')
      expect(play.asked().at(-1)).toBe('DELETE /e1')
      if (step !== ':commit') expect(play.asked()).not.toContain(COMMIT)
    })

  test('a bundle that is not the build announced is refused', async () => {
    const play = fakePlay()
    const attempt = releaseOnPlay(release({ code: 7 }), [], { token: 't', send: play.send })
    await expect(attempt).rejects.toThrow('build 1002, not 7')
  })
})

describe('notesThatFit', () => {
  test('keeps whole lines, within 500 characters', () => {
    expect(notesThatFit(`• Un\n• ${'é'.repeat(495)}\n`)).toBe('• Un')
    expect(notesThatFit('é'.repeat(600))).toBe('é'.repeat(500))
    expect(notesThatFit('\n')).toBe('')
  })
})

describe('the listing in the repository', () => {
  test('fits what Google Play takes, in both languages', async () => {
    const locales = await localesIn(store)
    expect(locales).toEqual(['en-US', 'fr-FR'])
    for (const locale of locales) expect((await listingOf(locale, store)).images).toHaveLength(3)
  })

  /** The listing of the repository with one thing changed, as `listingOf` reads it. */
  const changed = async (change: (folder: string) => Promise<unknown>) => {
    const folder = await mkdtemp(join(tmpdir(), 'play-'))
    try {
      await cp(store, folder, { recursive: true })
      await change(folder)
      return await listingOf('fr-FR', folder)
    } finally {
      await rm(folder, { recursive: true })
    }
  }

  test('refuses a title over 30 characters', () =>
    expect(
      changed((folder) => writeFile(join(folder, 'listings/fr-FR/title.txt'), 'a'.repeat(31))),
    ).rejects.toThrow('fr-FR title: 31 characters'))

  test('refuses more than 8 screenshots', () =>
    expect(
      changed((folder) =>
        cp(
          join(folder, 'graphics/fr-FR/phone/01-serie.png'),
          join(folder, 'graphics/fr-FR/phone/09.png'),
        ),
      ),
    ).rejects.toThrow('9 phone screenshots'))

  test('refuses a feature graphic with an alpha channel', () =>
    expect(
      changed((folder) =>
        cp(
          join(folder, 'graphics/icon-512.png'),
          join(folder, 'graphics/feature-graphic-fr-FR.png'),
        ),
      ),
    ).rejects.toThrow('alpha channel'))
})
