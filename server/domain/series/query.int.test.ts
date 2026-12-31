import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { SeriesQuery } = await import('~/domain/series/query')
const { SagaKey } = await import('~/domain/series/primitives')

const dune = { saga: SagaKey('dune--frank-herbert'), language: 'fr' as const }
const earthsea = { saga: SagaKey('earthsea--ursula-k-le-guin'), language: 'en' as const }
const missing = { saga: SagaKey('nobody--nobody'), language: 'fr' as const }

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('series', `${dune.saga}~fr`, {
    ...dune,
    id: `${dune.saga}~fr`,
    name: 'Dune',
    volumes: [],
  })
  fake.seed('series', `${earthsea.saga}~en`, {
    ...earthsea,
    id: `${earthsea.saga}~en`,
    name: 'Earthsea',
    volumes: [],
  })
})

describe('reading catalogues in one request', () => {
  test('answers a saga the tab already fetched without reading it again', async () => {
    await SeriesQuery.byIds([dune, earthsea, missing])
    const before = fake.docReads

    expect(await SeriesQuery.byId(dune)).toMatchObject({ name: 'Dune' })
    expect(await SeriesQuery.byId(missing)).toBeUndefined()
    expect(fake.docReads).toBe(before)
  })

  test('fetches only the sagas not yet read', async () => {
    await SeriesQuery.byId(dune)
    const before = fake.docReads

    const found = await SeriesQuery.byIds([dune, earthsea, dune])

    expect(found.map((entry) => String(entry.id))).toEqual([
      `${dune.saga}~fr`,
      `${earthsea.saga}~en`,
    ])
    expect(fake.docReads - before).toBe(1)
  })
})

describe('one catalogue per edition', () => {
  test('the same saga in another language is another catalogue', async () => {
    expect(await SeriesQuery.byId({ ...dune, language: 'en' })).toBeUndefined()
    expect(await SeriesQuery.byId(dune)).toMatchObject({ name: 'Dune', language: 'fr' })
  })
})

describe('compact series index', () => {
  test('serves 30 series lookups and coversKept from 1 docRead once backfilled', async () => {
    const editions = Array.from({ length: 30 }, (_, index) => {
      const saga = SagaKey(`saga-${index}--author`)
      const id = `${saga}~fr`
      fake.seed('series', id, {
        id,
        saga,
        language: 'fr',
        name: `Saga ${index}`,
        author: 'Author',
        catalogedAt: new Date('2026-12-01T00:00:00Z'),
        volumes: [
          {
            number: 1,
            title: `Tome 1`,
            kind: 'main',
            covers: { fr: `https://covers.example/${index}.jpg` },
          },
        ],
      })
      return { saga, language: 'fr' as const }
    })

    // First multi-series lookup lazily backfills series-index/current.
    const initial = await SeriesQuery.byIds(editions)
    expect(initial).toHaveLength(30)
    expect(initial[0]?.catalogedAt).toBeInstanceOf(Date)

    // Subsequent requests pay 1 docRead total instead of 30, and 0 queryReads.
    const { withRequestCacheScope } = await import('~/system/request-cache')
    await withRequestCacheScope(async () => {
      const beforeDocs = fake.docReads
      const beforeQueries = fake.queryReads
      const found = await SeriesQuery.byIds(editions)
      expect(found).toHaveLength(30)
      expect(found[0]?.catalogedAt).toBeInstanceOf(Date)
      expect(fake.docReads - beforeDocs).toBe(1)
      expect(fake.queryReads - beforeQueries).toBe(0)
    })

    // coversKept reads the same 1-doc index instead of scanning every series document.
    await withRequestCacheScope(async () => {
      const beforeDocs = fake.docReads
      const beforeQueries = fake.queryReads
      const covers = await SeriesQuery.coversKept()
      expect(covers).toHaveLength(30)
      expect(fake.docReads - beforeDocs).toBe(1)
      expect(fake.queryReads - beforeQueries).toBe(0)
    })
  })

  test('revise updates series-index/current so later reads see the new entry', async () => {
    const { revise } = await import('~/domain/series/infrastructure/repository')
    const { withRequestCacheScope } = await import('~/system/request-cache')
    // Backfill index first.
    await SeriesQuery.byIds([dune, earthsea])

    await revise(dune, (current) =>
      current ? { ...current, name: 'Dune (revise)' as never } : current,
    )

    await withRequestCacheScope(async () => {
      const found = await SeriesQuery.byIds([dune, earthsea])
      expect(String(found.find((entry) => entry.saga === dune.saga)?.name)).toBe('Dune (revise)')
    })
  })
})
