import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'
import { offlineCatalogues } from '~/test/offline-catalogues'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
offlineCatalogues()
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async (path: string) => `https://fake.store/${path}` }),
}))
mock.module('~/system/gemini', () => ({
  generate: async () => {
    throw new Error('the web is never asked')
  },
}))

const { schema } = await import('~/domain/shared/graphql/schema')
const { BookCommand } = await import('~/domain/book/command')
const { AuthorName, BookTitle, PersonName } = await import('~/domain/shared/primitives')

const userId = 'reader-1' as UserId
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const people = async () => {
  startFakeRequest()
  const result = await graphql({
    schema,
    source: `{ people {
      name recommendedCount gaveCount isAccount avatarHero avatarColor pictureUrl
    } }`,
    contextValue: { event: {}, userId },
  })
  expect(result.errors).toBeUndefined()
  return result.data?.people as object[]
}

const add = async (
  owner: UserId,
  title: string,
  { recommender, giver }: { recommender?: string; giver?: string },
) => {
  startFakeRequest()
  const book = await BookCommand.add(owner, {
    title: BookTitle(title),
    authors: [AuthorName('Somebody')],
    status: 'to-read',
    ...(recommender ? { recommendation: { recommenderName: PersonName(recommender) } } : {}),
  })
  if (giver) await BookCommand.recordGift(owner, book.id, { giverName: PersonName(giver) })
  return book.id
}

const profile = (id: string, firstName: string, avatar?: object) =>
  fake.seed('users', id, { userId: id, firstName, ...(avatar ? { avatar } : {}) })

const befriend = (friend: string) =>
  fake.seed('friendships', `${userId}~${friend}`, {
    id: `${userId}~${friend}`,
    userIds: [userId, friend],
    since: new Date('2026-11-01'),
  })

const NOBODY = {
  recommendedCount: 0,
  gaveCount: 0,
  isAccount: false,
  avatarHero: null,
  avatarColor: null,
  pictureUrl: null,
}

describe('people', () => {
  test('gathers who recommended, who gave, and the friends never named', async () => {
    await add(userId, 'Dune', { recommender: '@lecturesdelea', giver: 'Maman' })
    await add(userId, 'Fondation', { recommender: '@lecturesdelea' })
    await add(userId, 'Hypérion', { giver: 'Camille' })
    fake.seed('influencer-sightings', `${userId}~@lecturesdelea`, {
      userId,
      key: '@lecturesdelea',
      handle: '@lecturesdelea',
      platforms: ['tiktok'],
      lastSeenAt: new Date('2026-12-01'),
    })
    fake.seed('influencers', '@lecturesdelea~fr', {
      key: '@lecturesdelea',
      language: 'fr',
      accounts: [],
      avatarPath: 'influencers/lea',
      cataloguedAt: new Date('2026-12-01'),
    })
    fake.seed('users', userId, { userId, firstName: 'Thibaut', language: 'fr' })
    profile('camille', 'Camille', { kind: 'hero', hero: 'alice' })
    profile('hugo', 'Hugo', { kind: 'photo', path: 'avatars/hugo' })
    befriend('camille')
    befriend('hugo')

    expect(await people()).toEqual([
      {
        ...NOBODY,
        name: '@lecturesdelea',
        recommendedCount: 2,
        isAccount: true,
        pictureUrl: 'https://fake.store/influencers/lea',
      },
      { ...NOBODY, name: 'Camille', gaveCount: 1, avatarHero: 'ALICE' },
      { ...NOBODY, name: 'Maman', gaveCount: 1 },
      { ...NOBODY, name: 'Hugo' },
    ])
  })

  test('names who a scan wished for or awaited, before any book arrives', async () => {
    fake.seed('wishes', 'w1', {
      id: 'w1',
      userId,
      title: 'Dune',
      authors: ['Frank Herbert'],
      format: 'book',
      origin: { kind: 'scan', label: '@marcbouquine' },
      wishedAt: new Date('2026-12-01'),
    })
    fake.seed('wishes', 'w2', {
      id: 'w2',
      userId,
      title: 'Ubik',
      authors: ['Philip K. Dick'],
      format: 'book',
      origin: { kind: 'award', label: 'Prix Hugo' },
      wishedAt: new Date('2026-12-01'),
    })
    const awaited = (id: string, source: object) =>
      fake.seed('awaited-editions', `${userId}--${id}`, {
        id: `${userId}--${id}`,
        userId,
        format: 'audiobook',
        language: 'fr',
        source: { title: id, authors: ['A'], language: 'fr', ...source },
        watchKey: `${id}--a--audiobook--fr`,
        awaitedAt: new Date('2026-12-23'),
        origin: 'scan',
      })
    awaited('veuf', { ownerId: userId, recommenderName: '@lecturesdelea' })
    awaited('malice', { ownerId: 'reader-2', recommenderName: '@somebodyelses' })

    expect(await people()).toEqual([
      { ...NOBODY, name: '@lecturesdelea', recommendedCount: 1, isAccount: true },
      { ...NOBODY, name: '@marcbouquine', recommendedCount: 1, isAccount: true },
    ])
  })

  test('lends a name the colour of a friend, never of a reader who is none', async () => {
    await add(userId, 'Dune', { giver: 'Zoé' })
    await add(userId, 'Fondation', { giver: 'Hugo' })
    profile('zoe', 'Zoé', { kind: 'initials', color: 'pink' })
    profile('hugo', 'Hugo', { kind: 'hero', hero: 'alice' })
    befriend('zoe')

    expect(await people()).toEqual([
      { ...NOBODY, name: 'Hugo', gaveCount: 1 },
      { ...NOBODY, name: 'Zoé', gaveCount: 1, avatarColor: 'PINK' },
    ])
  })

  test('is empty for a reader who named nobody and has no friend', async () => {
    expect(await people()).toEqual([])
  })

  test('never lists a name another reader wrote', async () => {
    await add('reader-2' as UserId, 'Dune', { recommender: 'Quelqu’un', giver: 'Quelqu’un' })
    expect(await people()).toEqual([])
  })

  test('forgets a name once its last book lets go of it', async () => {
    const book = await add(userId, 'Dune', { giver: 'Maman' })
    expect(await people()).toHaveLength(1)
    startFakeRequest()
    await BookCommand.recordGift(userId, book, undefined)
    expect(await people()).toEqual([])
  })

  test('costs one query per collection, whatever the friends and the accounts', async () => {
    for (const name of ['@a', '@b', '@c', '@d'])
      await add(userId, `Livre ${name}`, { recommender: name })
    for (const id of ['f1', 'f2', 'f3']) {
      profile(id, `Ami ${id}`)
      befriend(id)
    }
    const before = { queries: fake.queryReads, docs: fake.docReads }

    expect(await people()).toHaveLength(7)

    // The wishes, the awaited editions, the sightings, the friendships, and the
    // library the first time only.
    expect(fake.queryReads - before.queries).toBeLessThanOrEqual(5)
    // The reader, the library's snapshot, three friends, four accounts.
    expect(fake.docReads - before.docs).toBeLessThanOrEqual(9)
  })
})
