import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'
import { offlineCatalogues } from '~/test/offline-catalogues'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
offlineCatalogues()
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))

const { schema } = await import('~/domain/shared/graphql/schema')

const userId = 'reader-1' as UserId
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const execute = (source: string) => graphql({ schema, source, contextValue: { event: {}, userId } })

const addRecommended = async (title: string, by: string) => {
  const added = await execute(
    `mutation { addBook(input: { title: "${title}", authors: ["A"] }) { id } }`,
  )
  const id = (added.data?.addBook as { id: string }).id
  await execute(
    `mutation { setBookRecommendation(id: "${id}", recommendation: { recommenderName: "${by}" }) { id } }`,
  )
  return id
}

const PAGE = `{ influencer(name: "@LecturesDeLéa") {
  handle platforms links { platform url } recommendedCount readCount toReadCount averageRating
  toRead { title } read { title }
} }`

describe('influencer', () => {
  test('gathers the books an account recommended and the networks it was met on', async () => {
    fake.seed('influencer-sightings', `${userId}~@lecturesdelea`, {
      userId,
      key: '@lecturesdelea',
      handle: '@lecturesdelea',
      platforms: ['tiktok', 'instagram'],
      lastSeenAt: new Date('2026-12-01'),
    })
    await addRecommended('Dune', '@lecturesdelea')
    const read = await addRecommended('Fondation', '@lecturesdelea')
    await execute(`mutation { rateBook(id: "${read}", rating: 4) { id } }`)
    await addRecommended('Hypérion', 'Marie')

    const result = await execute(PAGE)

    expect(result.errors).toBeUndefined()
    expect(result.data?.influencer).toEqual({
      handle: '@lecturesdelea',
      platforms: ['TIKTOK', 'INSTAGRAM'],
      links: [
        { platform: 'TIKTOK', url: 'https://www.tiktok.com/@lecturesdelea' },
        { platform: 'INSTAGRAM', url: 'https://www.instagram.com/lecturesdelea/' },
      ],
      recommendedCount: 2,
      readCount: 1,
      toReadCount: 1,
      averageRating: 4,
      toRead: [{ title: 'Dune' }],
      read: [{ title: 'Fondation' }],
    })
  })

  test('drops a book whose recommendation was cleared', async () => {
    const id = await addRecommended('Dune', '@lecturesdelea')
    await execute(`mutation { setBookRecommendation(id: "${id}", recommendation: null) { id } }`)

    const result = await execute(PAGE)

    expect(result.data?.influencer).toBeNull()
  })

  test('is null for an account the reader holds nothing of', async () => {
    const result = await execute(PAGE)

    expect(result.errors).toBeUndefined()
    expect(result.data?.influencer).toBeNull()
  })

  // The sighting, and the books by an equality on their recommender: never the library.
  test('reads one document and one query', async () => {
    await addRecommended('Dune', '@lecturesdelea')

    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }
    await execute('{ influencer(name: "@lecturesdelea") { handle toRead { title } } }')

    expect(fake.queryReads - before.queries).toBe(1)
    expect(fake.docReads - before.docs).toBe(1)
  })
})
