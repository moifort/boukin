import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { BookId } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { BookCommand } = await import('~/domain/book/command')
const { BookQuery } = await import('~/domain/book/query')
const { BookUseCase } = await import('~/domain/book/use-case')
const { clearLibraryCache } = await import('~/domain/book/infrastructure/library-cache')
const { fieldsMark, SNAPSHOT_FROM_BOOKS } =
  await import('~/domain/book/infrastructure/library-snapshot')
const { readUserDoc } = await import('~/system/library-version')
const bookRepository = await import('~/domain/book/infrastructure/repository')
const { BookTitle, AuthorName } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
const NOTED_INSTANT = '2026-01-02T03:04:05.000Z'
let fake: FakeFirestore

const seedLibrary = (count: number) => {
  for (let index = 0; index < count; index += 1)
    fake.seed('books', `b${index}`, {
      id: `b${index}`,
      userId: reader,
      title: `Book ${index}`,
      authors: ['Frank Herbert'],
      format: 'book',
      media: ['print'],
      subgenres: [],
      narrators: [],
      status: 'read',
      note: NOTED_INSTANT,
      synopsis: 'Long.',
      hidden: false,
      addedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
      shelvedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
    })
  fake.seed('users', reader, { userId: reader, libraryVersion: 'v1' })
}

/** A request served by an instance that holds nothing in memory, which read
 *  the reader's record for their language, as every one does. */
const onColdInstance = async <T>(read: () => Promise<T>) => {
  clearLibraryCache()
  startFakeRequest()
  await readUserDoc(reader)
  const before = { docs: fake.docReads, books: fake.queriedDocs }
  const answer = await read()
  await settled()
  return { answer, docs: fake.docReads - before.docs, books: fake.queriedDocs - before.books }
}

/** The snapshot is written behind the answer. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 5))

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('the library snapshot', () => {
  test('answers a cold instance in one document, the very shelf that was scanned', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    const scanned = await onColdInstance(() => BookQuery.shelf(reader))
    expect(scanned.books).toBe(SNAPSHOT_FROM_BOOKS)

    const read = await onColdInstance(() => BookQuery.shelf(reader))

    expect(read).toMatchObject({ docs: 1, books: 0 })
    expect(read.answer).toEqual(scanned.answer)
    expect(read.answer[0]?.addedAt).toEqual(new Date(Date.UTC(2026, 0, 1)))
    // A note that reads as an instant is still a note.
    expect(read.answer[0]?.note as unknown).toBe(NOTED_INSTANT)
    const names = await onColdInstance(() => BookQuery.shelfKeys(reader))
    expect(names).toMatchObject({ docs: 1, books: 0 })
  })

  test('is not read once a book changed, and follows at the next scan', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    await onColdInstance(() => BookQuery.shelf(reader))
    startFakeRequest()
    await BookCommand.remove(reader, 'b0' as BookId)

    const after = await onColdInstance(() => BookQuery.shelf(reader))
    // The record names the version the snapshot holds: no read to find out.
    expect(after).toMatchObject({ docs: 0, books: SNAPSHOT_FROM_BOOKS - 1 })
    expect(after.answer.some((book) => book.id === 'b0')).toBe(false)
  })

  test('is not read when made with other fields, nor when unreadable', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    await onColdInstance(() => BookQuery.shelf(reader))
    const kept = fake.data('library-snapshots', reader)
    if (!kept) throw new Error('no snapshot kept')
    for (const broken of [{ fields: 'older' }, { rows: 'not a gzip' }, { version: 'v0' }]) {
      fake.seed('library-snapshots', reader, { ...kept, ...broken })
      const read = await onColdInstance(() => BookQuery.shelf(reader))
      expect(read.books).toBe(SNAPSHOT_FROM_BOOKS)
    }
  })

  test('is not read when made before every book listed its narrators', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    await onColdInstance(() => BookQuery.shelf(reader))
    const kept = fake.data('library-snapshots', reader)
    if (!kept) throw new Error('no snapshot kept')
    const older: Record<string, unknown>[] = JSON.parse(
      gunzipSync(Buffer.from(kept.rows as string, 'base64')).toString('utf8'),
    )
    for (const book of older) delete book.narrators
    fake.seed('library-snapshots', reader, {
      ...kept,
      // The fields a build before that rule marked its snapshots with.
      fields: fieldsMark(bookRepository.SHELF_FIELDS),
      rows: gzipSync(JSON.stringify(older)).toString('base64'),
    })

    const { answer } = await onColdInstance(() => BookQuery.shelf(reader))

    expect(answer.every((book) => Array.isArray(book.narrators))).toBe(true)
  })

  test('keeps the synopsis out of what a save may write back', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    await onColdInstance(() => BookQuery.shelf(reader))
    clearLibraryCache()
    startFakeRequest()
    await readUserDoc(reader)
    const [book] = await BookQuery.shelf(reader)
    if (!book) throw new Error('no book')

    await expect(bookRepository.save(book)).rejects.toThrow('without its synopsis')
  })

  test('is not kept for a small library, nor for a reader gone', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS - 1)
    await onColdInstance(() => BookQuery.shelf(reader))
    expect(fake.data('library-snapshots', reader)).toBeNull()

    seedLibrary(SNAPSHOT_FROM_BOOKS)
    clearLibraryCache()
    startFakeRequest()
    await readUserDoc(reader)
    const reading = BookQuery.shelf(reader)
    await fake.db.collection('users').doc(reader).delete()
    await reading
    await settled()
    expect(fake.data('library-snapshots', reader)).toBeNull()
    expect(fake.data('users', reader)).toBeNull()
  })

  test('goes with the reader’s books', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    await onColdInstance(() => BookQuery.shelf(reader))
    expect(fake.data('library-snapshots', reader)).not.toBeNull()

    await bookRepository.removeAllByUser(reader)
    expect(fake.data('library-snapshots', reader)).toBeNull()
  })

  test('serves searchIndex, libraryPage filters and addBook without scanning the collection', async () => {
    seedLibrary(SNAPSHOT_FROM_BOOKS)
    await onColdInstance(() => BookQuery.shelf(reader))

    const index = await onColdInstance(() => BookQuery.searchIndex(reader))
    expect(index).toMatchObject({ docs: 1, books: 0 })
    expect(index.answer).toHaveLength(SNAPSHOT_FROM_BOOKS)

    const favoritePage = await onColdInstance(() =>
      BookQuery.libraryPage(reader, { limit: 10 }, { favorite: true }),
    )
    expect(favoritePage.books).toBe(0)

    const genrePage = await onColdInstance(() =>
      BookQuery.libraryPage(reader, { limit: 10 }, { genre: 'science-fiction' }),
    )
    expect(genrePage.books).toBe(0)

    const lovedPage = await onColdInstance(() =>
      BookQuery.libraryPage(reader, { limit: 10 }, { loved: true }),
    )
    expect(lovedPage.books).toBe(0)

    // Default and status/format pages also read the 1-doc snapshot on a cold
    // instance (0 book query reads) and warm the in-memory cache (0 reads on
    // the next page), instead of running a `limit + 1` Firestore query each time.
    const defaultPage = await onColdInstance(() => BookQuery.libraryPage(reader, { limit: 20 }, {}))
    expect(defaultPage.docs).toBe(1)
    expect(defaultPage.books).toBe(0)
    expect(defaultPage.answer.books).toHaveLength(20)
    expect(defaultPage.answer.hasMore).toBe(true)

    startFakeRequest()
    await readUserDoc(reader)
    const warmBefore = { docs: fake.docReads, queries: fake.queryReads, books: fake.queriedDocs }
    const nextPage = await BookQuery.libraryPage(
      reader,
      { limit: 20, after: defaultPage.answer.books.at(-1)?.id },
      { status: 'read', format: 'book' },
    )
    expect(nextPage.books).toHaveLength(20)
    expect(nextPage.hasMore).toBe(true)
    expect(fake.docReads - warmBefore.docs).toBe(0)
    expect(fake.queryReads - warmBefore.queries).toBe(0)
    expect(fake.queriedDocs - warmBefore.books).toBe(0)

    const added = await onColdInstance(() =>
      BookUseCase.add(reader, {
        title: BookTitle('Book 0'),
        authors: [AuthorName('Frank Herbert')],
        media: ['digital'],
        language: 'fr',
      }),
    )
    // Joins the existing paperback without scanning the collection, and keeps its synopsis.
    expect(added.books).toBe(0)
    expect(added.answer.id).toBe('b0' as BookId)
    expect(added.answer.media).toEqual(['print', 'digital'])
    expect(String(added.answer.synopsis)).toBe('Long.')
  })
})
