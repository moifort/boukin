import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
// The reader subscribes: the scheduled passes serve subscribers only.
mock.module('~/system/config', () => ({ config: () => ({ premiumUserIds: ['reader'] }) }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))
mock.module('~/system/apns', () => ({ Apns: { send: async () => 'sent' } }))

// The model is asked of sagas and authors only, and finds nothing here.
mock.module('~/system/gemini', () => ({
  generate: async () => ({
    usage: { promptTokens: 1, outputTokens: 1, thinkingTokens: 0, searches: 4 },
    value: { works: [], volumes: [] },
  }),
}))
// A narrator is read off Audible's catalogue, which answers what it lists in
// their voice, already narrowed to the year and their latest five.
const narratorCalls: string[] = []
const at = (title: string, date: string) => ({
  title,
  authors: ['Isaac Asimov'],
  date,
  asin: `B0${title
    .slice(0, 8)
    .toUpperCase()
    .replace(/[^A-Z]/g, 'X')
    .padEnd(8, 'X')}`,
})
mock.module('~/domain/discovery/infrastructure/audible-catalogue', () => ({
  audibleProductTitled: async () => 'unknown',
  audibleEditionOf: async () => 'unknown',
  audibleProductOf: async () => 'unknown',
  audibleSeriesOf: async () => 'unknown',
  audibleNarratedBy: async (name: string) => {
    narratorCalls.push(name)
    return [
      at('Terre et Fondation', '2026-12-02'),
      at('Déjà chez vous', '2026-10-25'),
      at('Fondation', '2026-10-20'),
      at('Trop ancien', '2025-06-01'),
    ]
  },
}))
mock.module('~/domain/scan/infrastructure/bnf', () => ({
  bnfEditionsOf: async () => [],
  bnfTranslationsOf: async () => [],
}))

const { DiscoveryUseCase } = await import('~/domain/discovery/use-case')
const { DiscoveryQuery } = await import('~/domain/discovery/query')
const { NewsUseCase } = await import('~/domain/news/use-case')

const reader = 'reader' as UserId
const now = new Date('2026-10-31T08:00:00Z')
let fake: FakeFirestore

const recording = (id: string, title: string, narrators: string[], extra = {}) =>
  fake.seed('books', id, {
    id,
    userId: reader,
    title,
    authors: ['Isaac Asimov'],
    format: 'audiobook',
    media: [],
    subgenres: [],
    narrators,
    language: 'fr',
    status: 'read',
    hidden: false,
    addedAt: new Date('2026-01-01T00:00:00Z'),
    ...extra,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  narratorCalls.length = 0
  fake.seed('users', reader, { userId: reader, firstName: 'Bob' })
  // Bernard Gabay is hearted. Kelly Marot, however many recordings, is not.
  fake.seed('narrator-favorites', `${reader}~bernard-gabay`, {
    userId: reader,
    narratorKey: 'bernard-gabay',
    favoritedAt: new Date('2026-01-02T00:00:00Z'),
  })
  recording('a', 'Les Cavernes d’acier', ['Bernard Gabay'])
  recording('b', 'Face aux feux du soleil', ['Bernard Gabay'])
  recording('c', 'Déjà chez vous', ['Bernard Gabay'])
  recording('d', 'Circé', ['Kelly Marot'])
  recording('e', 'Ariane', ['Kelly Marot'], { rating: 5 })
})

describe('the narrators’ watch', () => {
  test('looks a hearted narrator up once, never one merely heard often', async () => {
    await DiscoveryUseCase.watchDueSagas(now)

    expect(narratorCalls).toEqual(['Bernard Gabay'])
  })

  test('looks them up again only after a week', async () => {
    await DiscoveryUseCase.watchDueSagas(now)
    narratorCalls.length = 0

    await DiscoveryUseCase.watchDueSagas(new Date('2026-11-05T08:00:00Z'))
    expect(narratorCalls).toEqual([])
    await DiscoveryUseCase.watchDueSagas(new Date('2026-11-08T08:00:00Z'))
    expect(narratorCalls).toEqual(['Bernard Gabay'])
  })

  test('keeps the recordings Audible lists, with their ASIN, in a shared watch', async () => {
    await DiscoveryUseCase.watchDueSagas(now)

    const watches = await DiscoveryQuery.narratorWatches(['bernard-gabay--fr'])
    const works = [...watches.values()].flatMap((watch) => watch.works)
    expect(works.map((work) => String(work.title))).toContain('Fondation')
    expect(works.every((work) => work.asin !== undefined)).toBe(true)
  })
})

describe('the narrators’ news', () => {
  test('tells the recordings out this year the reader does not hold, newest first', async () => {
    await DiscoveryUseCase.watchDueSagas(now)

    const news = await NewsUseCase.narratorNews(reader, now)

    expect(news.map((item) => String(item.title))).toEqual(['Fondation'])
    expect(news[0]?.narrator).toBe('Bernard Gabay' as never)
    expect(news[0]?.asin).toBeDefined()
  })

  test('leaves out a recording Audible does not sell for a reader who wants Audible alone', async () => {
    await DiscoveryUseCase.watchDueSagas(now)
    const key = 'bernard-gabay--fr'
    const watch = fake.data('narrator-watches', key) as { works: { asin?: string }[] }
    fake.seed('narrator-watches', key, {
      ...watch,
      works: watch.works.map(({ asin: _asin, ...work }) => work),
    })
    startFakeRequest()
    expect(await NewsUseCase.narratorNews(reader, now)).toHaveLength(1)

    fake.seed('users', reader, { userId: reader, firstName: 'Bob', audibleOnly: true })
    startFakeRequest()
    expect(await NewsUseCase.narratorNews(reader, now)).toEqual([])
  })

  test('falls silent on a narrator whose heart was taken back', async () => {
    await DiscoveryUseCase.watchDueSagas(now)
    await fakeDb().collection('narrator-favorites').doc(`${reader}~bernard-gabay`).delete()

    expect(await NewsUseCase.narratorNews(reader, now)).toEqual([])
  })

  test('puts the ones still to come on the calendar, as recordings', async () => {
    await DiscoveryUseCase.watchDueSagas(now)

    const releases = await NewsUseCase.upcoming(reader, 'fr', undefined, now)

    const narrated = releases.filter((release) => release.source === 'narrator')
    expect(narrated.map((release) => String(release.title))).toEqual(['Terre et Fondation'])
    expect(narrated[0]).toMatchObject({ format: 'audiobook', narrator: 'Bernard Gabay' })
  })

  test('reads 15 narrator watches from the compact index in 1 docRead and reflects saves immediately', async () => {
    const keys = Array.from({ length: 15 }, (_, index) => `narrator-${index}--fr`)
    for (const [index, key] of keys.entries()) {
      fake.seed('narrator-watches', key, {
        key,
        narratorKey: `narrator-${index}`,
        name: `Narrator ${index}`,
        language: 'fr',
        checkedAt: now,
        works: [{ title: `Book ${index}`, authors: ['Author'], date: '2026-10-20' }],
      })
    }

    // First multi-key lookup backfills `narrator-watches-index/current`.
    startFakeRequest()
    const initial = await DiscoveryQuery.narratorWatches(keys)
    expect(initial.size).toBe(15)

    // Subsequent requests pay 1 docRead total instead of 15, and 0 queryReads.
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }
    const found = await DiscoveryQuery.narratorWatches(keys)
    expect(found.size).toBe(15)
    expect(found.get(keys[0]!)?.checkedAt).toBeInstanceOf(Date)
    expect(fake.docReads - before.docs).toBe(1)
    expect(fake.queryReads - before.queries).toBe(0)

    // Saving an updated watch refreshes `narrator-watches-index/current`.
    const { DiscoveryCommand } = await import('~/domain/discovery/command')
    await DiscoveryCommand.saveNarratorWatch({
      key: keys[0]!,
      narratorKey: 'narrator-0' as never,
      name: 'Narrator 0' as never,
      language: 'fr',
      checkedAt: new Date('2026-11-02T08:00:00Z'),
      works: [
        {
          title: 'Nouvelle sortie' as never,
          authors: ['Author' as never],
          date: '2026-11-01' as never,
        },
      ],
    })
    startFakeRequest()
    const updated = await DiscoveryQuery.narratorWatches(keys)
    expect(String(updated.get(keys[0]!)?.works[0]?.title)).toBe('Nouvelle sortie')
  })
})
