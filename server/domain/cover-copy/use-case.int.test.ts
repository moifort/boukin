import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import { ApolloServer, type ApolloServerPlugin } from '@apollo/server'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

const server = 'https://server.example'
const objects = new Map<string, { bytes: number; type: string }>()
mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/config/index', () => ({
  config: () => ({ selfUrl: server, publicBaseUrl: 'http://127.0.0.1:3000' }),
}))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({
    write: async (path: string, body: Buffer, type: string) => {
      objects.set(path, { bytes: body.length, type })
    },
    remove: async (path: string) => {
      objects.delete(path)
    },
    downloadUrl: async (path: string) => `https://signed.example/${path}`,
  }),
}))
const pauses: number[] = []
mock.module('node:timers/promises', () => ({
  setTimeout: async (ms: number) => {
    pauses.push(ms)
  },
}))

const { CoverCopyUseCase } = await import('~/domain/cover-copy/use-case')
const { CoverCopyQuery } = await import('~/domain/cover-copy/query')
const { copyAddressOf, copyIdOf, copyPathOf } = await import('~/domain/cover-copy/business-rules')
const { lostCoversDrawnFromCopies } =
  await import('~/domain/cover-copy/infrastructure/graphql/lost-covers')

const amazon = 'https://m.media-amazon.com/images/P/2070368229.jpg'
const picked = 'https://cdn.example/picked.jpg'
const night = (day: number) => new Date(Date.UTC(2026, 11, day, 4))

const jpeg = (bytes = 5000) => {
  const body = Buffer.alloc(bytes)
  body.set([0xff, 0xd8, 0xff, 0xe0])
  return new Response(body, {
    headers: { 'content-type': 'image/jpeg', 'content-length': String(bytes) },
  })
}
const refused = (status: number) => () => new Response('no', { status })
const blank = () => jpeg(43)

const realFetch = globalThis.fetch
let sources: Record<string, () => Response>
let asked: string[] = []
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  objects.clear()
  asked = []
  pauses.length = 0
  sources = { [amazon]: jpeg, [picked]: jpeg }
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    asked.push(`${init?.method} ${String(input)}`)
    const answer = sources[String(input)]
    if (!answer) throw new TypeError('unreachable')
    return answer()
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
})

const aBook = (id: string, covers: Record<string, unknown>) =>
  fakeDb()
    .collection('books')
    .doc(id)
    .set({ id, userId: 'lea', title: id, ...covers })

const storedCopy = async (url: string) =>
  (await fakeDb().collection('cover-copies').doc(copyIdOf(url)).get()).data()

describe('the nightly pass over the covers', () => {
  test('copies each image once, whoever draws it, and nothing the next night', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await aBook('two', {
      publishedCoverUrl: amazon,
      chosenCover: { source: 'url', url: picked },
    })

    expect(await CoverCopyUseCase.keepCopies(night(1))).toMatchObject({ copied: 2, copies: 2 })
    expect(objects.get(copyPathOf(copyIdOf(amazon)))).toEqual({ bytes: 5000, type: 'image/jpeg' })
    expect(asked.toSorted()).toEqual([`GET ${picked}`, `GET ${amazon}`])

    asked = []
    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ copied: 0, checked: 2 })
    expect(asked.toSorted()).toEqual([`HEAD ${picked}`, `HEAD ${amazon}`])
  })

  test('copies the images of every catalogue and wishlist', async () => {
    const image = (name: string) => `https://images.example/${name}.jpg`
    const names = ['wish', 'source', 'catalogue', 'fr', 'en', 'chosen', 'found', 'translated']
    names.push('described', 'author', 'saga', 'work', 'narrator', 'recording')
    for (const name of names) sources[image(name)] = jpeg
    const put = (collection: string, data: Record<string, unknown>) =>
      fakeDb().collection(collection).doc('one').set(data)
    await put('wishes', { coverUrl: image('wish') })
    await put('awaited-editions', {
      source: { coverUrl: image('source'), catalogueCoverUrl: image('catalogue') },
    })
    await put('series', { volumes: [{ covers: { fr: image('fr'), en: image('en') } }, {}] })
    await put('releases', {
      chosenCover: { url: image('chosen') },
      found: { coverUrl: image('found') },
      translation: { edition: { coverUrl: image('translated') } },
      descriptions: { fr: { description: { book: { coverUrl: image('described') } } } },
    })
    await put('authors', {
      portraitUrl: image('author'),
      bibliographies: {
        fr: { series: [{ coverUrl: image('saga') }], books: [{ coverUrl: image('work') }] },
      },
    })
    await put('narrators', {
      portraitUrl: image('narrator'),
      recordings: [{ coverUrl: image('recording') }, {}],
    })

    await CoverCopyUseCase.keepCopies(night(1))

    expect(objects.size).toBe(names.length)
    for (const name of names) expect(objects.has(copyPathOf(copyIdOf(image(name))))).toBe(true)
  })

  test('copies neither a blank stand-in, a page, nor a private address', async () => {
    sources = {
      [amazon]: blank,
      [picked]: () =>
        new Response('<html>'.padEnd(5000), { headers: { 'content-type': 'image/jpeg' } }),
    }
    await aBook('one', { publishedCoverUrl: amazon })
    await aBook('two', { publishedCoverUrl: picked })
    await aBook('three', { publishedCoverUrl: 'https://169.254.169.254/latest' })

    expect(await CoverCopyUseCase.keepCopies(night(1))).toMatchObject({ copied: 0, notServed: 3 })
    expect(objects.size).toBe(0)
  })

  test.each([
    ['removed', refused(404)],
    ['refused', refused(403)],
    ['replaced by a blank', blank],
    ['unreachable', undefined],
  ])('draws an image %s for three nights from its copy, until it answers', async (_, gone) => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))

    if (gone) sources[amazon] = gone
    else delete sources[amazon]
    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ failing: 1, lost: 0 })
    // The scheduler's retry the same night counts as the same night.
    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ failing: 1, lost: 0 })
    expect(await CoverCopyUseCase.keepCopies(night(3))).toMatchObject({ failing: 1, lost: 0 })
    expect(await CoverCopyUseCase.keepCopies(night(4))).toMatchObject({ failing: 1, lost: 1 })
    expect(await CoverCopyQuery.lostAtLastPass()).toEqual(new Set([copyIdOf(amazon)]))

    sources[amazon] = jpeg
    expect(await CoverCopyUseCase.keepCopies(night(5))).toMatchObject({ failing: 0, lost: 0 })
    expect(await CoverCopyQuery.lostAtLastPass()).toEqual(new Set())
  })

  test('takes a night that answers as the end of the failure', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))
    sources[amazon] = refused(503)
    await CoverCopyUseCase.keepCopies(night(2))
    sources[amazon] = jpeg
    await CoverCopyUseCase.keepCopies(night(3))
    sources[amazon] = refused(503)

    expect(await CoverCopyUseCase.keepCopies(night(4))).toMatchObject({ failing: 1, lost: 0 })
    expect((await storedCopy(amazon))?.failingSince).toEqual(night(4))
  })

  test('learns nothing from a source asked too fast', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))
    sources[amazon] = refused(429)
    asked = []

    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ failing: 0 })
    expect(asked).toEqual([`HEAD ${amazon}`])
  })

  test('asks with GET a source that refuses HEAD', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))
    let answers = 0
    sources[amazon] = () => (++answers === 1 ? refused(405)() : jpeg())

    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ failing: 0 })
  })

  test('drops a copy a month after the last book that drew it', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))
    await fakeDb().collection('books').doc('one').delete()

    await CoverCopyUseCase.keepCopies(night(2))
    expect(objects.size).toBe(1)
    expect(await CoverCopyUseCase.keepCopies(night(32))).toMatchObject({ discarded: 1, copies: 0 })
    expect(objects.size).toBe(0)
    expect(await storedCopy(amazon)).toBeUndefined()
  })

  test('keeps the copy of a book saved under the server own address', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))
    await aBook('one', { publishedCoverUrl: copyAddressOf(server, copyIdOf(amazon)) })

    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ copied: 0, copies: 1 })
    expect((await storedCopy(amazon))?.unusedSince).toBeUndefined()
  })

  test('asks Wikimedia for one image at a time, and the others side by side meanwhile', async () => {
    const inFlight: Record<string, number> = {}
    const most: Record<string, number> = {}
    const finished: string[] = []
    globalThis.fetch = (async (input: string | URL | Request) => {
      const { hostname } = new URL(String(input))
      const source = hostname.split('.').slice(-2).join('.')
      inFlight[source] = (inFlight[source] ?? 0) + 1
      most[source] = Math.max(most[source] ?? 0, inFlight[source])
      await Bun.sleep(20)
      inFlight[source] -= 1
      finished.push(source)
      return jpeg()
    }) as typeof fetch
    // Two hosts of the same source, which counts them together.
    const portraits = ['upload', 'commons'].map((host) => `https://${host}.wikimedia.org/a.jpg`)
    for (const url of portraits) await aBook(url.slice(8, 14), { publishedCoverUrl: url })
    for (const name of ['a', 'b', 'c', 'd'])
      await aBook(name, { publishedCoverUrl: `https://m.media-amazon.com/${name}.jpg` })

    expect(await CoverCopyUseCase.keepCopies(night(1))).toMatchObject({ copied: 6, notServed: 0 })
    expect(most).toEqual({ 'wikimedia.org': 1, 'media-amazon.com': 4 })
    expect(finished.at(-1)).toBe('wikimedia.org')
    expect(pauses).toEqual([1000, 1000])

    // The nightly check follows the same rule.
    for (const source of Object.keys(most)) most[source] = 0
    expect(await CoverCopyUseCase.keepCopies(night(2))).toMatchObject({ checked: 6, failing: 0 })
    expect(most).toEqual({ 'wikimedia.org': 1, 'media-amazon.com': 4 })
  })

  test('leaves for the next night what its budget does not reach', async () => {
    await aBook('one', { publishedCoverUrl: amazon })

    const run = await CoverCopyUseCase.keepCopies(night(1), Date.now() - 170_000)

    expect(run).toMatchObject({ copied: 0, deferred: 1, notServed: 0 })
  })

  test('reads cover-copy-index and release-summaries in 1 docRead each instead of scanning every document', async () => {
    const urls = Array.from({ length: 30 }, (_, index) => `https://cdn.example/cover-${index}.jpg`)
    for (const [index, url] of urls.entries()) {
      sources[url] = jpeg
      fake.seed('releases', `book-${index}--author--book--fr`, {
        key: `book-${index}--author--book--fr`,
        title: `Book ${index}`,
        author: 'Author',
        originalLanguage: 'fr',
        format: 'book',
        language: 'fr',
        checkedAt: night(1),
        found: { title: `Book ${index}`, date: '2026-12-01', coverUrl: url },
      })
    }

    // First night lazily backfills `cover-copy-index/current` and `release-summaries/current`.
    expect(await CoverCopyUseCase.keepCopies(night(1))).toMatchObject({ copied: 30, copies: 30 })

    // Second night reads 1 doc from `cover-copy-index/current` (not 30 cover-copies),
    // 1 doc from `release-summaries/current` (not 30 releases), 1 doc from `series-index/current`,
    // and 1 doc from `lost-covers/current`: 0 queriedDocs across cover-copies, releases and series.
    const { withRequestCacheScope } = await import('~/system/request-cache')
    await withRequestCacheScope(async () => {
      const beforeDocs = fake.docReads
      const beforeQueried = fake.queriedDocs
      const run = await CoverCopyUseCase.keepCopies(night(2))
      expect(run).toMatchObject({ copied: 0, checked: 30, copies: 30, failing: 0 })
      expect(fake.queriedDocs - beforeQueried).toBe(0)
      expect(fake.docReads - beforeDocs).toBe(4)
    })
  })
})

describe('an answer leaving the server', () => {
  // Apollo itself, so the answer rewritten is the one a client receives.
  const apollo = new ApolloServer({
    typeDefs: 'type Query { cover(of: String!): String }',
    resolvers: { Query: { cover: (_: unknown, { of }: { of: string }) => of } },
    plugins: [lostCoversDrawnFromCopies as ApolloServerPlugin],
  })
  const drawn = async (of: string) => {
    const query = 'query ($of: String!) { cover(of: $of) }'
    const { body } = await apollo.executeOperation({ query, variables: { of } })
    return body.kind === 'single' ? body.singleResult.data?.cover : undefined
  }

  test('draws a lost cover from its copy, read once for ten minutes', async () => {
    await aBook('one', { publishedCoverUrl: amazon })
    await CoverCopyUseCase.keepCopies(night(1))
    sources = {}
    for (const day of [2, 3, 4]) await CoverCopyUseCase.keepCopies(night(day))

    const own = copyAddressOf(server, copyIdOf(amazon))
    const before = fake.docReads
    expect(await drawn(amazon)).toBe(own)
    expect(await drawn(picked)).toBe(picked)
    expect(fake.docReads - before).toBe(1)

    // That address leads to the copy, signed; one never copied leads nowhere.
    expect(await CoverCopyQuery.imageBehind(copyIdOf(amazon))).toBe(
      `https://signed.example/${copyPathOf(copyIdOf(amazon))}`,
    )
    expect(await CoverCopyQuery.imageBehind(copyIdOf(picked))).toBe('not-found')
  })
})
