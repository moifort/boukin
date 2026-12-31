import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/migration/migrations/103-books-caught-up-2026-12-28.data', () => ({
  AUTHOR_SPELLINGS: { 'Ito Junji': 'Junji Ito' },
  BOOK_FACTS: {
    'Twelve | H. M. Wolfe | en | book': {
      genre: 'romance',
      subgenres: ['Gothic Romance', 'Dark Romance', 'Murder Mystery'],
      year: 2026,
      synopsis: { en: 'A blizzard traps guests in Hollowmere Manor.' },
      isbn13: '9780349006574',
      pageCount: 377,
      publisher: 'Test Press',
    },
    'Le mensonge suffit | Christopher Bouix | fr | audiobook': {
      subgenres: ['Thriller technologique'],
      year: 2025,
      publisher: 'Editions Theleme',
    },
    'Old | Someone | fr | book': { year: 1314, genre: 'not-a-genre', pageCount: 0 },
  },
}))

const { booksCaughtUpOnDecember28 } =
  await import('~/system/migration/migrations/103-books-caught-up-2026-12-28')

let fake = resetFakeFirestore()
const migrate = () => booksCaughtUpOnDecember28.migrate({ db: fakeDb() as never })

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader-en', subgenres: [], ...fields })

const twelve = { title: 'Twelve', authors: ['H. M. Wolfe'], language: 'en' }

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader-en', { language: 'en' })
  fake.seed('users', 'reader-fr', { language: 'fr' })
})

describe('migration 103: books caught up on 2026-12-28', () => {
  test('fills what a book lacks, the synopsis in its reader’s language', async () => {
    book('a', { ...twelve, format: 'book' })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    expect(fake.data('books', 'a')).toMatchObject({
      genre: 'romance',
      subgenres: [
        { label: 'Gothic Romance', language: 'en' },
        { label: 'Dark Romance', language: 'en' },
        { label: 'Murder Mystery', language: 'en' },
      ],
      firstPublishedIn: 2026,
      synopsis: 'A blizzard traps guests in Hollowmere Manor.',
      isbn13: '9780349006574',
      pageCount: 377,
      publisher: 'Test Press',
    })
  })

  test('replaces nothing a record holds', async () => {
    book('a', {
      ...twelve,
      format: 'book',
      userId: 'reader-fr',
      genre: 'thriller',
      pageCount: 400,
      publisher: 'Existing Press',
    })

    await migrate()

    const stored = fake.data('books', 'a')
    expect(stored).toMatchObject({
      genre: 'thriller',
      pageCount: 400,
      publisher: 'Existing Press',
    })
    expect(stored?.synopsis).toBeUndefined()
    expect(stored?.firstPublishedIn).toBe(2026)
  })

  test('gives a recording no publisher, and drops what its primitive refuses', async () => {
    book('r', {
      title: 'Le mensonge suffit',
      authors: ['Christopher Bouix'],
      language: 'fr',
      format: 'audiobook',
    })
    book('o', { title: 'Old', authors: ['Someone'], language: 'fr', format: 'book' })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })

    const recording = fake.data('books', 'r')
    expect(recording).toMatchObject({
      firstPublishedIn: 2025,
      subgenres: [{ label: 'Thriller Technologique', language: 'fr' }],
    })
    expect(recording?.publisher).toBeUndefined()
    expect(fake.data('books', 'o')).not.toHaveProperty('genre')
    expect(fake.data('books', 'o')).not.toHaveProperty('firstPublishedIn')
  })

  test('leaves a work it has no facts for untouched', async () => {
    book('k', { title: 'Unknown', authors: ['Nobody'], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('a second run writes nothing', async () => {
    book('a', { ...twelve, format: 'book' })
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('gives an author the spelling the libraries use most, once', async () => {
    book('m', { title: 'Uzumaki', authors: ['Ito Junji', 'Someone'], language: 'fr' })
    book('d', { title: 'Gyo', authors: ['Junji Ito', 'Ito Junji'], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'm')?.authors).toEqual(['Junji Ito', 'Someone'])
    expect(fake.data('books', 'd')?.authors).toEqual(['Junji Ito'])
    expect(fake.data('users', 'reader-en')?.libraryVersion).toBeString()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('leaves a spelling nobody proved alone', async () => {
    book('n', { title: 'Tomie', authors: ['Ito J.'], language: 'fr' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    expect(fake.data('books', 'n')?.authors).toEqual(['Ito J.'])
  })

  test('leaves a book whose authors changed since the read as the reader made it', async () => {
    book('m', { title: 'Uzumaki', authors: ['Ito Junji'], language: 'fr' })
    const racing = new Proxy(fakeDb(), {
      get: (target, key) =>
        key === 'runTransaction'
          ? (work: never) => {
              book('m', { title: 'Uzumaki', authors: ['Ito Junji', 'Someone'] })
              return target.runTransaction(work)
            }
          : Reflect.get(target, key),
    })

    expect(await booksCaughtUpOnDecember28.migrate({ db: racing as never })).toEqual({
      ok: true,
      transformed: 0,
    })

    expect(fake.data('books', 'm')?.authors).toEqual(['Ito Junji', 'Someone'])
  })
})
