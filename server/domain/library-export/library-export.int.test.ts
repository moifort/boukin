import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { TimeZone } = await import('~/domain/analytics/primitives')
const { BookCommand } = await import('~/domain/book/command')
const { LibraryExportUseCase } = await import('~/domain/library-export/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { WishUseCase } = await import('~/domain/wish/use-case')

const reader = 'reader-1' as UserId
const paris = TimeZone('Europe/Paris')

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  startFakeRequest()
})

const shelve = (title: string, on: string) =>
  BookCommand.add(
    reader,
    { title: BookTitle(title), authors: [AuthorName('Susanna Clarke')] },
    new Date(on),
  )

const wish = (title: string) =>
  WishUseCase.wish(
    reader,
    { title: BookTitle(title), authors: [AuthorName('Susanna Clarke')], format: 'book' },
    { kind: 'discovery' },
    new Date('2026-11-03'),
  )

const titlesIn = (csv: string) =>
  csv
    .trimEnd()
    .split('\r\n')
    .slice(1)
    .map((line) => line.split(',')[0])

describe('exporting the library', () => {
  test('writes the last added book first, then the wishes, and nobody else’s', async () => {
    await shelve('Piranesi', '2026-11-01')
    await shelve('Jonathan Strange', '2026-11-02')
    await wish('The Wood at Midwinter')
    await BookCommand.add('someone-else' as UserId, { title: BookTitle('Dune') }, new Date())

    const csv = await LibraryExportUseCase.csv(reader, paris, 'fr')

    expect(titlesIn(csv)).toEqual(['Jonathan Strange', 'Piranesi', 'The Wood at Midwinter'])
  })

  test('reads the library once, the wish list once and a release per wish', async () => {
    await shelve('Piranesi', '2026-11-01')
    await wish('The Wood at Midwinter')
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }

    await LibraryExportUseCase.csv(reader, paris, 'fr')

    // The books, the wishes and the stories known, whose wish is left out.
    expect(fake.queryReads - before.queries).toBe(3)
    // The library's version, and the wish's release.
    expect(fake.docReads - before.docs).toBe(2)
  })
})

describe('knowing there is nothing to export', () => {
  test('is true with neither book nor wish', async () => {
    expect(await LibraryExportUseCase.isEmpty(reader)).toBe(true)
  })

  test('is false with a wish alone', async () => {
    await wish('Piranesi')

    expect(await LibraryExportUseCase.isEmpty(reader)).toBe(false)
  })

  test('reads one document for a reader who holds books', async () => {
    await shelve('Piranesi', '2026-11-01')
    await shelve('Jonathan Strange', '2026-11-02')
    startFakeRequest()
    const before = { docs: fake.docReads, queries: fake.queryReads }

    expect(await LibraryExportUseCase.isEmpty(reader)).toBe(false)
    expect(fake.docReads - before.docs).toBe(0)
    expect(fake.queryReads - before.queries).toBe(1)
  })
})
