import { beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { CoverUrl } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { BookUseCase } = await import('~/domain/book/use-case')
const { BookCommand } = await import('~/domain/book/command')
const { BookQuery } = await import('~/domain/book/query')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { KindleAsin } = await import('~/domain/kindle/primitives')

const reader = 'reader-1' as UserId
const now = new Date('2026-12-09T10:00:00Z')
const cover = 'https://covers.example/kings.jpg' as CoverUrl
let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const coverless = () =>
  BookCommand.add(
    reader,
    { title: BookTitle('The Way of Kings'), authors: [AuthorName('Brandon Sanderson')] },
    now,
  )

describe("a book's page opening", () => {
  test('seeks the cover of a book that has none, and writes it', async () => {
    const lookup = spyOn(BookQuery, 'coverOfBook').mockImplementation(async () => cover)
    const book = await coverless()

    const opened = await BookUseCase.withCoverOnOpening(reader, book, now)

    expect(opened.publishedCoverUrl).toBe(cover)
    expect((await BookQuery.byId(reader, book.id))?.publishedCoverUrl).toBe(cover)
    lookup.mockRestore()
  })

  // An old Kindle import holds an ASIN and no ISBN: its cover is only found by the ASIN.
  test("draws a Kindle title's own cover, found by its ASIN, before any other source", async () => {
    const kindleCover = 'https://m.media-amazon.com/images/P/B01GGOEM7K.01.jpg' as CoverUrl
    const byAsin = spyOn(BookQuery, 'kindleCoverOf').mockImplementation(async () => kindleCover)
    const byBook = spyOn(BookQuery, 'coverOfBook').mockImplementation(async () => cover)
    const asin = KindleAsin('B01GGOEM7K')
    const added = await coverless()
    const book = await BookCommand.linkToKindle(reader, added.id, { asin }, now)
    if (typeof book === 'string') throw new Error(book)

    const opened = await BookUseCase.withCoverOnOpening(reader, book, now)

    expect(byAsin).toHaveBeenCalledWith(asin)
    expect(byBook).not.toHaveBeenCalled()
    expect(opened.kindleCoverUrl).toBe(kindleCover)
    expect((await BookQuery.byId(reader, book.id))?.kindleCoverUrl).toBe(kindleCover)
    byAsin.mockRestore()
    byBook.mockRestore()
  })

  test('falls back on the other sources when Amazon has no cover for the ASIN', async () => {
    const byAsin = spyOn(BookQuery, 'kindleCoverOf').mockImplementation(async () => undefined)
    const byBook = spyOn(BookQuery, 'coverOfBook').mockImplementation(async () => cover)
    const added = await coverless()
    const book = await BookCommand.linkToKindle(
      reader,
      added.id,
      { asin: KindleAsin('B01GGOEM7K') },
      now,
    )
    if (typeof book === 'string') throw new Error(book)

    const opened = await BookUseCase.withCoverOnOpening(reader, book, now)

    expect(opened.kindleCoverUrl).toBeUndefined()
    expect(opened.publishedCoverUrl).toBe(cover)
    byAsin.mockRestore()
    byBook.mockRestore()
  })

  test('remembers a search no source answered, and asks nothing for a month', async () => {
    const lookup = spyOn(BookQuery, 'coverOfBook').mockImplementation(async () => undefined)
    const book = await coverless()

    const missed = await BookUseCase.withCoverOnOpening(reader, book, now)
    expect(missed.coverSoughtAt).toEqual(now)

    const nextWeek = new Date(now.getTime() + 7 * 86_400_000)
    await BookUseCase.withCoverOnOpening(reader, missed, nextWeek)
    expect(lookup).toHaveBeenCalledTimes(1)

    const nextMonth = new Date(now.getTime() + 31 * 86_400_000)
    await BookUseCase.withCoverOnOpening(reader, missed, nextMonth)
    expect(lookup).toHaveBeenCalledTimes(2)
    lookup.mockRestore()
  })

  test('reads and writes nothing for a book that has a cover', async () => {
    const lookup = spyOn(BookQuery, 'coverOfBook').mockImplementation(async () => cover)
    const book = await BookCommand.add(
      reader,
      {
        title: BookTitle('Mistborn'),
        authors: [AuthorName('Brandon Sanderson')],
        publishedCoverUrl: cover,
      },
      now,
    )
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }

    expect(await BookUseCase.withCoverOnOpening(reader, book, now)).toBe(book)
    expect(fake.docReads - before.docs).toBe(0)
    expect(fake.queryReads - before.queries).toBe(0)
    expect(lookup).not.toHaveBeenCalled()
    lookup.mockRestore()
  })

  test('answers without the cover when the sources are slow, and writes it once found', async () => {
    let answer: (url: CoverUrl) => void = () => {}
    const lookup = spyOn(BookQuery, 'coverOfBook').mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    )
    const book = await coverless()
    const realTimeout = globalThis.setTimeout
    globalThis.setTimeout = ((fn: () => void) => realTimeout(fn, 0)) as typeof setTimeout

    const opened = await BookUseCase.withCoverOnOpening(reader, book, now)
    globalThis.setTimeout = realTimeout

    expect(opened.publishedCoverUrl).toBeUndefined()
    answer(cover)
    await new Promise((resolve) => realTimeout(resolve, 10))
    expect((await BookQuery.byId(reader, book.id))?.publishedCoverUrl).toBe(cover)
    lookup.mockRestore()
  })
})
