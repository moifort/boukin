import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { GENRES } from '~/domain/book/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { queuedBooksCaughtUp } =
  await import('~/system/migration/migrations/110-queued-books-caught-up')
const { BOOK_FACTS } = await import('~/system/migration/migrations/110-queued-books-caught-up.data')

let fake = resetFakeFirestore()
const migrate = () => queuedBooksCaughtUp.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    subgenres: [],
    language: 'fr',
    format: 'book',
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'fr' })
})

describe('migration 110: queued books caught up', () => {
  test('writes every fact it holds through its primitive', async () => {
    const works = Object.entries(BOOK_FACTS)
    works.forEach(([key, _], index) => {
      const [title, authors, language, format] = key.split(' | ')
      book(`b${index}`, { title, authors: authors?.split(', '), language, format })
    })

    expect(await migrate()).toEqual({ ok: true, transformed: works.length })

    works.forEach(([, facts], index) => {
      const stored = fake.data('books', `b${index}`)
      if (facts.genre) expect(GENRES as readonly string[]).toContain(facts.genre)
      expect(stored?.genre).toBe(facts.genre)
      expect(stored?.firstPublishedIn).toBe(facts.year)
      expect(stored?.pageCount).toBe(facts.pageCount)
      expect(stored?.synopsis).toBe(facts.synopsis?.fr)
      expect(stored?.publishedCoverUrl).toBe(facts.coverUrl)
      expect(stored?.subgenres ?? []).toHaveLength(facts.subgenres?.length ?? 0)
    })
  })

  test('replaces nothing a book holds', async () => {
    book('a', {
      title: 'Fourth Wing',
      authors: ['Rebecca Yarros'],
      genre: 'fantasy',
      synopsis: 'Kept.',
      firstPublishedIn: 2024,
    })

    await migrate()

    expect(fake.data('books', 'a')).toMatchObject({
      genre: 'fantasy',
      synopsis: 'Kept.',
      firstPublishedIn: 2024,
      subgenres: [{ label: 'Romantasy' }, { label: 'Dragons' }, { label: 'Académie' }],
    })
  })

  test('leaves a cover a reader or a store gave', async () => {
    book('a', {
      title: 'Krane le guerrier',
      authors: ['J.P. Gourmelen', 'Lionel Bret'],
      format: 'bande-dessinee',
      coverPath: 'covers/a.jpg',
    })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('a second run writes nothing', async () => {
    book('a', { title: 'Pas pleurer', authors: ['Lydie Salvayre'] })
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
