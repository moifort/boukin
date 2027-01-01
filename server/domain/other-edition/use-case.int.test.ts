import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { BookFormat } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/utils/dns-over-https', () => ({
  addressFromCloudflare: async () => undefined,
  fetchFromAddress: async () => new Response('', { status: 503 }),
}))

const { BookCommand } = await import('~/domain/book/command')
const { OtherEditionUseCase } = await import('~/domain/other-edition/use-case')
const { AudibleAsin, AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader-1' as UserId
const now = new Date('2027-01-01T10:00:00Z')
const later = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000)

const restoreFetch = () =>
  (globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()

type Answer = string | object | 'down'

const recording = (title: string, asin: string, release_date = '2020-01-01') => ({
  asin,
  title,
  language: 'french',
  release_date,
  authors: [{ name: 'Patrick Rothfuss' }],
})

/** Answers each catalogue's search from the map; one not in it is down. */
const catalogues = (answers: { audible?: object[]; bnf?: string; openLibrary?: object[] }) => {
  restoreFetch()
  return spyOn(globalThis, 'fetch').mockImplementation((async (input: string | URL | Request) => {
    const host = new URL(String(input)).hostname
    const answer: Answer = host.includes('audible')
      ? (answers.audible && { products: answers.audible }) || 'down'
      : host.includes('bnf')
        ? (answers.bnf ?? 'down')
        : (answers.openLibrary && { docs: answers.openLibrary }) || 'down'
    if (answer === 'down') return new Response('', { status: 503 })
    return typeof answer === 'string' ? new Response(answer) : Response.json(answer)
  }) as typeof fetch)
}

const bnfRecord = (title: string) =>
  '<mxc:record><mxc:datafield tag="010"><mxc:subfield code="a">978-2-35294-283-2</mxc:subfield>' +
  `</mxc:datafield><mxc:datafield tag="200"><mxc:subfield code="a">${title}</mxc:subfield>` +
  '</mxc:datafield></mxc:record>'

const named = (title: string, author = 'Patrick Rothfuss') => ({
  title: BookTitle(title),
  authors: [AuthorName(author)],
  language: 'fr' as const,
})

const keep = (format: BookFormat, title = 'Le nom du vent', author = 'Patrick Rothfuss') =>
  BookCommand.add(reader, { ...named(title, author), format }, now)

let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

afterEach(restoreFetch)

describe('the other edition of a book', () => {
  test('is its recording on Audible, the catalogue asked once for every reader', async () => {
    const fetched = catalogues({ audible: [recording('Le Nom du vent', 'B000000001')] })
    const book = await keep('book')

    const edition = await OtherEditionUseCase.of(reader, book.id, now)

    expect(edition).toEqual({
      store: 'audible',
      url: 'https://www.audible.fr/pd/B000000001?tag=polyforms09-21',
      takesFormat: false,
    })
    await OtherEditionUseCase.of(reader, book.id, later(400))
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  test('is the first part of a recording sold in two, the whole one before it', async () => {
    const parts = [
      recording('Le Nom du Vent - Seconde partie', 'B000000002'),
      recording('Le Nom du Vent 1', 'B000000001'),
    ]
    catalogues({ audible: parts })
    const book = await keep('book')
    expect((await OtherEditionUseCase.of(reader, book.id, now))?.url).toContain('B000000001')

    fake = resetFakeFirestore()
    catalogues({ audible: [...parts, recording('Le Nom du Vent', 'B000000003', '2026-01-01')] })
    const again = await keep('book')
    expect((await OtherEditionUseCase.of(reader, again.id, now))?.url).toContain('B000000003')
  })

  test('is the recording on sale, not the new reading announced', async () => {
    catalogues({
      audible: [
        recording('Le Nom du Vent', 'B000000003', '2027-06-01'),
        recording('Le Nom du Vent 1', 'B000000001'),
      ],
    })
    const book = await keep('book')
    expect((await OtherEditionUseCase.of(reader, book.id, now))?.url).toContain('B000000001')
  })

  test('is none while the recording is only announced', async () => {
    catalogues({ audible: [recording('Le Nom du vent', 'B000000001', '2027-03-01')] })
    const book = await keep('book')
    expect(await OtherEditionUseCase.of(reader, book.id, now)).toBeUndefined()
  })

  test('is the printed book on Amazon for a recording the BnF lists in print', async () => {
    const fetched = catalogues({ bnf: bnfRecord('Le nom du vent') })
    const book = await keep('audiobook')

    const edition = await OtherEditionUseCase.of(reader, book.id, now)

    expect(edition?.store).toBe('amazon')
    expect(edition?.url).toStartWith('https://www.amazon.fr/s?')
    expect(edition?.url).toContain('tag=polyforms09-21')
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  test('is found in Open Library when the BnF does not answer', async () => {
    catalogues({
      openLibrary: [
        {
          title: 'Le nom du vent',
          author_name: ['Patrick Rothfuss'],
          isbn: ['9782352942832'],
          number_of_pages_median: 660,
        },
      ],
    })
    const book = await keep('audiobook')
    expect((await OtherEditionUseCase.of(reader, book.id, now))?.store).toBe('amazon')
  })

  test('is asked again the day after a catalogue did not answer, never kept as absent', async () => {
    catalogues({ openLibrary: [] })
    const book = await keep('audiobook')
    expect(await OtherEditionUseCase.of(reader, book.id, now)).toBeUndefined()

    const fetched = catalogues({ bnf: bnfRecord('Le nom du vent') })
    expect(await OtherEditionUseCase.of(reader, book.id, later(0.5))).toBeUndefined()
    expect(fetched).not.toHaveBeenCalled()
    expect((await OtherEditionUseCase.of(reader, book.id, later(2)))?.store).toBe('amazon')
  })

  test('is not offered to a reader who holds it already', async () => {
    catalogues({ audible: [recording('Le Nom du vent', 'B000000001')] })
    const book = await keep('book')
    await keep('audiobook')
    expect(await OtherEditionUseCase.of(reader, book.id, now)).toBeUndefined()
  })

  test('is not offered when they hold that very recording under its own title', async () => {
    catalogues({ audible: [recording('Le Nom du Vent 1', 'B000000001')] })
    const book = await keep('book')
    const held = { ...named('Le Nom du Vent 1'), format: 'audiobook' as const }
    await BookCommand.add(reader, { ...held, audibleAsin: AudibleAsin('B000000001') }, now)
    expect(await OtherEditionUseCase.of(reader, book.id, now)).toBeUndefined()
  })

  test('says whether the reader already takes that format', async () => {
    catalogues({ audible: [recording('Le Nom du vent', 'B000000001')] })
    const book = await keep('book')
    expect((await OtherEditionUseCase.of(reader, book.id, now))?.takesFormat).toBe(false)
    await keep('audiobook', 'Dune', 'Frank Herbert')
    expect((await OtherEditionUseCase.of(reader, book.id, now))?.takesFormat).toBe(true)
  })

  test('is not lost to a slower lookup that failed', async () => {
    catalogues({})
    const book = await keep('book')
    const key = 'nom-du-vent~patrick-rothfuss~fr~audiobook'
    spyOn(globalThis, 'fetch').mockImplementation((async () => {
      const found = { key, lookedUpAt: now, isSold: true, asin: 'B000000001' }
      await fakeDb().collection('other-editions').doc(key).set(found)
      return new Response('', { status: 503 })
    }) as unknown as typeof fetch)
    expect((await OtherEditionUseCase.of(reader, book.id, now))?.url).toContain('B000000001')
  })

  test('reads the shelf once, and asks no catalogue for a copy already held', async () => {
    const fetched = catalogues({ audible: [recording('Le Nom du vent', 'B000000001')] })
    const book = await keep('book')
    await keep('audiobook')
    const before = fake.queryReads

    await OtherEditionUseCase.of(reader, book.id, now)

    expect(fake.queryReads - before).toBeLessThanOrEqual(1)
    expect(fetched).not.toHaveBeenCalled()
  })

  test('is none for a book of someone else', async () => {
    const fetched = catalogues({ audible: [recording('Le Nom du vent', 'B000000001')] })
    const book = await keep('book')
    expect(await OtherEditionUseCase.of('other' as UserId, book.id, now)).toBeUndefined()
    expect(fetched).not.toHaveBeenCalled()
  })
})
