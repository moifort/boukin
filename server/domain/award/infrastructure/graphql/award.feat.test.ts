import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))
mock.module('~/system/identity', () => ({
  deleteAuthUser: async () => undefined,
}))
const { schema } = await import('~/domain/shared/graphql/schema')

const reader = 'reader' as UserId
const french = { node: { req: { headers: { 'accept-language': 'fr-FR' } } } }
const ask = (source: string, variableValues?: Record<string, unknown>) =>
  graphql({ schema, source, contextValue: { event: french, userId: reader }, variableValues })

let fake: FakeFirestore

const shelve = (id: string, title: string, author: string, status = 'read') =>
  fake.seed('books', id, {
    id,
    userId: reader,
    title,
    authors: [author],
    format: 'book',
    media: ['print'],
    genre: 'science-fiction',
    subgenres: [],
    narrators: [],
    language: 'fr',
    status,
    hidden: false,
    addedAt: new Date(),
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  shelve('one', 'Fondation', 'Isaac Asimov')
  shelve('two', 'La Stratégie Ender', 'Orson Scott Card')
  shelve('three', 'La Mort de l’auteur', 'Nnedi Okorafor')
  // The French edition of Death of the Author, out, as the awaited editions'
  // pass kept it once a reader awaited it.
  fake.seed('releases', 'death-of-the-author--nnedi-okorafor--book--fr', {
    key: 'death-of-the-author--nnedi-okorafor--book--fr',
    title: 'Death of the Author',
    author: 'Nnedi Okorafor',
    originalLanguage: 'en',
    format: 'book',
    language: 'fr',
    checkedAt: new Date(),
    found: { title: 'La Mort de l’auteur', date: '2026-03-01', isbn13: '9782290343890' },
  })
})

const SECTIONS = `
  query ($format: ReleaseFormat!) {
    awardSections(format: $format) {
      genre
      winners { title state awaitableFormats awards { award year } }
    }
  }
`

describe('awardSections', () => {
  test('gives the reader’s genre a section of its latest winners', async () => {
    const result = await ask(SECTIONS, { format: 'BOOK' })
    expect(result.errors).toBeUndefined()
    const sections = result.data?.awardSections as {
      genre: string
      winners: { title: string; state: string; awaitableFormats: string[] }[]
    }[]

    expect(sections.map((section) => section.genre)).toEqual(['SCIENCE_FICTION'])
    expect(sections[0]?.winners[0]).toMatchObject({
      title: 'The Everlasting',
      state: 'UNANNOUNCED',
      awaitableFormats: ['BOOK', 'AUDIOBOOK'],
    })
    expect(sections[0]?.winners.map((winner) => winner.title)).not.toContain('La Mort de l’auteur')
  })

  test('is empty for a reader who reads no genre with awards enough', async () => {
    fake = resetFakeFirestore()
    shelve('one', 'Fondation', 'Isaac Asimov')
    const result = await ask(SECTIONS, { format: 'AUDIOBOOK' })
    expect(result.errors).toBeUndefined()
    expect(result.data?.awardSections).toEqual([])
  })
})

describe('awardSections of one genre', () => {
  const ofGenre = async (genre: string) => {
    const result = await ask(
      `{ awardSections(format: BOOK, genre: ${genre}) { genre winners { title } } }`,
    )
    expect(result.errors).toBeUndefined()
    return result.data?.awardSections as { genre: string; winners: { title: string }[] }[]
  }

  test('gives its latest winners to a reader who never read it', async () => {
    fake = resetFakeFirestore()
    const [section, ...others] = await ofGenre('LITERARY_FICTION')
    expect(others).toEqual([])
    expect(section?.genre).toBe('LITERARY_FICTION')
    expect(section?.winners.length).toBeGreaterThan(0)
  })

  test('is empty for a genre without awards', async () => {
    const queriesBefore = fake.queryReads
    expect(await ofGenre('ROMANCE')).toEqual([])
    expect(fake.queryReads - queriesBefore).toBe(0)
  })
})

describe('readersChoice', () => {
  const winners = async () => {
    const result = await ask(`{
      readersChoice(format: BOOK) {
        key
        awards { award category year }
        release { title coverUrl }
        awaitableFormats
        wishableFormats
      }
    }`)
    expect(result.errors).toBeUndefined()
    return result.data?.readersChoice as {
      key: string
      awards: { award: string; category: string; year: number }[]
      release: { title: string; coverUrl: string | null }
      awaitableFormats: string[]
      wishableFormats: string[]
    }[]
  }

  test('gives the readers’ vote with its covers, its French editions left to await', async () => {
    const shown = await winners()
    expect(shown.length).toBeGreaterThan(5)
    expect(shown.every((winner) => winner.release.coverUrl?.startsWith('https://'))).toBe(true)
    expect(shown.find((winner) => winner.release.title === 'Yesteryear')).toMatchObject({
      awards: [
        { award: 'GOODREADS', category: 'FICTION' },
        { award: 'GOODREADS', category: 'DEBUT_NOVEL' },
      ],
      awaitableFormats: ['BOOK', 'AUDIOBOOK'],
      // A wish would keep the English edition: the French one is awaited.
      wishableFormats: [],
    })
  })

  test('leaves out a book held and one turned down', async () => {
    shelve('four', 'Mad Mabel', 'Sally Hepworth', 'to-read')
    const [first] = await winners()
    await ask(`mutation { dismissAwardWinner(key: "${first?.key}") }`)

    const shown = await winners()
    expect(shown.map((winner) => winner.release.title)).not.toContain('Mad Mabel')
    expect(shown.map((winner) => winner.key)).not.toContain(first?.key)
  })

  test('reads the library once, whatever the number of winners', async () => {
    const before = { queries: fake.queryReads, docs: fake.docReads }
    await winners()
    // The library, the dismissals, the stories known, the editions awaited and the plan.
    expect(fake.queryReads - before.queries).toBeLessThanOrEqual(5)
    expect(fake.docReads - before.docs).toBeLessThanOrEqual(4)
  })
})

describe('dismissAwardWinner and reconsiderAwardWinner', () => {
  test('refuse an award key Firestore would read as a path', async () => {
    const dismissed = await ask('mutation { dismissAwardWinner(key: "a/sub/doc") }')
    const reconsidered = await ask('mutation { reconsiderAwardWinner(key: "a/b") }')

    expect(dismissed.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
    expect(reconsidered.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
    expect(fake.docWrites).toBe(0)
  })
})
