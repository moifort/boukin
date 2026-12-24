import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'
import { offlineCatalogues } from '~/test/offline-catalogues'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
offlineCatalogues()

let answers: unknown[] = []
let calls: string[] = []
mock.module('~/system/gemini', () => ({
  generate: async ({ step }: { step: string }) => {
    calls.push(step)
    const value = answers.shift()
    if (value === undefined) throw new Error(`no queued answer for step "${step}"`)
    if (value instanceof Error) throw value
    return { value, usage: { promptTokens: 10, outputTokens: 5, thinkingTokens: 20, searches: 1 } }
  },
}))
let avatarSources: string[] = []
mock.module('~/domain/influencer/infrastructure/avatar', () => ({
  copiedAvatar: async (_key: string, sources: string[]) => {
    avatarSources = sources
    return sources.length > 0 ? 'influencers/lea' : undefined
  },
}))

const { InfluencerUseCase } = await import('~/domain/influencer/use-case')
const { InfluencerCommand, INFLUENCER_DAILY_CAP } = await import('~/domain/influencer/command')
const { BookCommand } = await import('~/domain/book/command')
const { AuthorName, BookTitle, PersonName } = await import('~/domain/shared/primitives')
const { todayOf } = await import('~/domain/shared/release-date')

const reader = 'reader-1' as UserId
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  answers = []
  calls = []
  avatarSources = []
})

const recommended = (title: string, by: string, status: 'to-read' | 'read' = 'to-read') =>
  BookCommand.add(reader, {
    title: BookTitle(title),
    authors: [AuthorName('Somebody')],
    status,
    recommendation: { recommenderName: PersonName(by) },
  })

const LEA = {
  accounts: [
    { platform: 'instagram', handle: '@lea.lit' },
    { platform: 'other', handle: '@lea' },
  ],
  biography: 'Fantasy et SF. Une critique chaque dimanche.',
  avatarUrl: 'https://cdn.example/lea.jpg',
}

describe('the page of an account met on a screenshot', () => {
  test('is looked up once: its handle on each network, two sentences, its picture', async () => {
    await InfluencerCommand.sighted(reader, PersonName('@lecturesdelea'), 'tiktok')
    await recommended('Dune', '@lecturesdelea')
    answers = [LEA]

    const page = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr')

    expect(calls).toEqual(['influencer'])
    expect(page?.links).toEqual([
      { platform: 'tiktok', url: 'https://www.tiktok.com/@lecturesdelea' },
      { platform: 'instagram', url: 'https://www.instagram.com/lea.lit/' },
    ])
    expect(page?.platforms).toEqual(['tiktok', 'instagram'])
    expect(String(page?.biography)).toBe(LEA.biography)
    expect(String(page?.avatarPath)).toBe('influencers/lea')
    expect(avatarSources.at(-1)).toBe('https://cdn.example/lea.jpg')
    expect(page?.awaitingCatalogue).toBe(false)
  })

  test('finds the networks of an account scanned before they were read', async () => {
    fake.seed('influencer-sightings', `${reader}~@lecturesdelea`, {
      userId: reader,
      key: '@lecturesdelea',
      handle: '@lecturesdelea',
      platforms: [],
      lastSeenAt: new Date('2026-11-01'),
    })
    answers = [
      { ...LEA, accounts: [{ platform: 'tiktok', handle: '@lecturesdelea' }, ...LEA.accounts] },
    ]

    const page = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr')

    expect(calls).toEqual(['influencer'])
    expect(page?.platforms).toEqual(['tiktok', 'instagram'])
    expect(page?.links.map((link) => link.url)).toEqual([
      'https://www.tiktok.com/@lecturesdelea',
      'https://www.instagram.com/lea.lit/',
    ])
  })

  test('is shared: another reader who scanned it pays no second call', async () => {
    await InfluencerCommand.sighted(reader, PersonName('@lecturesdelea'), 'tiktok')
    await recommended('Dune', '@lecturesdelea')
    fake.seed('influencers', '@lecturesdelea~fr', {
      key: '@lecturesdelea',
      language: 'fr',
      accounts: [{ platform: 'instagram', handle: '@lea.lit' }],
      biography: 'Déjà décrite.',
      cataloguedAt: new Date('2026-12-01'),
    })

    const page = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr')

    expect(calls).toEqual([])
    expect(String(page?.biography)).toBe('Déjà décrite.')
  })

  test('answers at once without waiting, saying a lookup comes next', async () => {
    await InfluencerCommand.sighted(reader, PersonName('@lecturesdelea'), 'tiktok')

    const page = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr', {
      waitForCatalogue: false,
    })

    expect(calls).toEqual([])
    expect(page?.awaitingCatalogue).toBe(true)
  })

  test('remembers a failed lookup, and asks no more for a month', async () => {
    await InfluencerCommand.sighted(reader, PersonName('@lecturesdelea'), 'tiktok')
    answers = [new Error('model down')]

    const page = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr')
    const again = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr', {
      waitForCatalogue: false,
    })

    expect(calls).toEqual(['influencer'])
    expect(page?.biography).toBeUndefined()
    expect(again?.awaitingCatalogue).toBe(false)
  })

  test('stops at the day’s cap, storing nothing', async () => {
    await InfluencerCommand.sighted(reader, PersonName('@lecturesdelea'), 'tiktok')
    fake.seed('ai-daily-calls', `influencer~${todayOf(new Date())}`, {
      step: 'influencer',
      day: todayOf(new Date()),
      calls: INFLUENCER_DAILY_CAP,
    })

    const page = await InfluencerUseCase.page(reader, PersonName('@lecturesdelea'), 'fr')

    expect(calls).toEqual([])
    expect(page?.awaitingCatalogue).toBe(false)
    expect(fake.snapshot('influencers').size).toBe(0)
  })

  test('never asks the web about a name typed by hand', async () => {
    await recommended('Dune', 'Marie')

    const page = await InfluencerUseCase.page(reader, PersonName('Marie'), 'fr')

    expect(calls).toEqual([])
    expect(page?.awaitingCatalogue).toBe(false)
  })
})

describe('the Library’s list of influencers', () => {
  test('lists the accounts met that recommend a book, by handle', async () => {
    await InfluencerCommand.sighted(reader, PersonName('@zoe.lit'), 'instagram')
    await InfluencerCommand.sighted(reader, PersonName('@ana'), 'tiktok')
    await InfluencerCommand.sighted(reader, PersonName('@nobook'), 'tiktok')
    await recommended('Dune', '@zoe.lit')
    await recommended('Fondation', '@ANA', 'read')
    await recommended('Hypérion', '@ana')

    const list = await InfluencerUseCase.followed(reader, 'fr', 'name')

    expect(list.map((row) => String(row.handle))).toEqual(['@ana', '@zoe.lit'])
    expect(list[0]?.books.map((book) => String(book.title))).toEqual(['Hypérion', 'Fondation'])
  })
})
