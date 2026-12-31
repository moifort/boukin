import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { NarratorUseCase } = await import('~/domain/narrator/use-case')
const { NarratorCommand } = await import('~/domain/narrator/command')
const { narratorKeyOf } = await import('~/domain/narrator/primitives')
const { BookCommand } = await import('~/domain/book/command')
const { NarratorName } = await import('~/domain/book/primitives')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

/** One recording per narrator, read. */
const writeRecordings = async (narrators: string[]) => {
  for (const narrator of narrators)
    await BookCommand.add(reader, {
      title: BookTitle(`Heard by ${narrator}`),
      authors: [AuthorName('Somebody')],
      format: 'audiobook',
      narrators: [NarratorName(narrator)],
      status: 'read',
    })
}

describe('a page of the narrators list', () => {
  test('lists only the narrators the reader hearted under Préférés', async () => {
    await writeRecordings(['Ray Porter', 'Kate Reading', 'Michael Kramer'])
    await NarratorCommand.setFavorite(reader, narratorKeyOf('Kate Reading'), true)

    const { items, hasMore } = await NarratorUseCase.followedPage(reader, { limit: 10 }, 'loved')

    expect(items.map((narrator) => String(narrator.name))).toEqual(['Kate Reading'])
    expect(items[0]?.favorite).toBe(true)
    expect(hasMore).toBe(false)
  })

  test('lists nobody under Préférés before the reader hearts a narrator', async () => {
    await writeRecordings(['Ray Porter'])

    const { items } = await NarratorUseCase.followedPage(reader, { limit: 10 }, 'loved')

    expect(items).toEqual([])
  })

  test('lists every narrator by name', async () => {
    await writeRecordings(['Ray Porter', 'Kate Reading'])
    await NarratorCommand.setFavorite(reader, narratorKeyOf('Kate Reading'), true)

    const { items } = await NarratorUseCase.followedPage(reader, { limit: 10 }, 'name')

    expect(items.map((narrator) => String(narrator.name))).toEqual(['Ray Porter', 'Kate Reading'])
  })
})

describe('a narrator’s page', () => {
  test('draws a face set by hand at once, while the narrator is still to be described', async () => {
    await writeRecordings(['Ray Porter'])
    const name = NarratorName('Ray Porter')
    const key = narratorKeyOf(name)
    const face = 'https://example.com/porter.jpg'
    await NarratorCommand.correct(undefined, key, name, { portraitUrl: face as never })

    const drawn = await NarratorUseCase.page(reader, key, 'fr', undefined, {
      waitForCatalogue: false,
    })

    expect(drawn?.awaitingCatalogue).toBe(true)
    expect(drawn?.catalogue).toBeUndefined()
    expect(String(drawn?.narrator.portraitUrl)).toBe(face)
  })
})

describe('compact narrator portraits index', () => {
  test('serves 25 narrator portraits in 1 docRead once backfilled and updates on correction', async () => {
    const { NarratorQuery } = await import('~/domain/narrator/query')
    const { withRequestCacheScope } = await import('~/system/request-cache')
    const keys = Array.from({ length: 25 }, (_, index) => {
      const name = `Narrator ${index}`
      const key = narratorKeyOf(name)
      fake.seed('narrators', key, {
        key,
        name,
        portraitUrl: `https://faces.example/${index}.jpg`,
        catalogedAt: new Date('2026-12-01T00:00:00Z'),
      })
      return key
    })

    // First multi-key lookup backfills narrator-portraits/current.
    const initial = await NarratorQuery.portraitsOf(keys)
    expect(initial.size).toBe(25)

    // Subsequent requests pay 1 docRead instead of 25.
    await withRequestCacheScope(async () => {
      const beforeDocs = fake.docReads
      const beforeQueries = fake.queryReads
      const portraits = await NarratorQuery.portraitsOf(keys)
      expect(portraits.size).toBe(25)
      expect(fake.docReads - beforeDocs).toBe(1)
      expect(fake.queryReads - beforeQueries).toBe(0)
    })

    // A portrait correction propagates into narrator-portraits/current.
    const updatedFace = 'https://faces.example/updated.jpg'
    await NarratorCommand.correct(undefined, keys[0]!, NarratorName('Narrator 0'), {
      portraitUrl: updatedFace as never,
    })
    await withRequestCacheScope(async () => {
      const portraits = await NarratorQuery.portraitsOf(keys)
      expect(String(portraits.get(keys[0]!))).toBe(updatedFace)
    })
  })
})
