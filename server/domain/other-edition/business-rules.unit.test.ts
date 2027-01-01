import { describe, expect, test } from 'bun:test'
import type { Book, Isbn13 } from '~/domain/book/types'
import {
  buyingUrlOf,
  isAmongEditions,
  isAmongWorks,
  isHeldAs,
  isLookupFresh,
  lookupKeyOf,
  lookupToKeep,
  soughtEditionOf,
} from '~/domain/other-edition/business-rules'
import type { EditionLookup, SoughtEdition } from '~/domain/other-edition/types'
import type { AudibleAsin } from '~/domain/shared/types'

const bookOf = (fields: Record<string, unknown>) =>
  ({
    title: 'Endymion',
    authors: ['Dan Simmons'],
    language: 'fr',
    format: 'book',
    ...fields,
  }) as unknown as Book

const sought: SoughtEdition = {
  title: 'Endymion',
  author: 'Dan Simmons',
  language: 'fr',
  format: 'audiobook',
  isWholeTitle: true,
}

const now = new Date('2027-01-01T10:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
const lookup = (fields: Partial<EditionLookup>): EditionLookup => ({
  key: 'key',
  lookedUpAt: now,
  isSold: false,
  ...fields,
})

describe('the other edition to seek', () => {
  test('is the recording of a book, the printed book of a recording', () => {
    expect(soughtEditionOf(bookOf({}))).toEqual(sought)
    expect(soughtEditionOf(bookOf({ format: 'audiobook' }))?.format).toBe('book')
  })

  test.each([
    ['a manga', { format: 'manga' }],
    ['a comic', { format: 'comic' }],
    ['a book without an author', { authors: [] }],
    ['a language without an Audible store', { language: 'sv' }],
    ['a recording in a language of unknown ISBNs', { format: 'audiobook', language: 'sv' }],
    ['a title the fold does not read', { title: '銀河英雄伝説' }],
  ])('is none for %s', (_what, fields) => {
    expect(soughtEditionOf(bookOf(fields))).toBeUndefined()
  })

  test('names the volume of a title its saga shares', () => {
    const volume = (number: number) =>
      soughtEditionOf(
        bookOf({ title: 'Primal Hunter', series: { name: 'Primal Hunter', volume: number } }),
      )
    expect(volume(4)).toMatchObject({ title: 'Primal Hunter 4', isWholeTitle: false })
    expect(volume(1)).toMatchObject({ title: 'Primal Hunter', isWholeTitle: false })
  })

  test('has one key a format and a language', () => {
    expect(
      new Set([
        lookupKeyOf(sought),
        lookupKeyOf({ ...sought, format: 'book' }),
        lookupKeyOf({ ...sought, language: 'en' }),
      ]).size,
    ).toBe(3)
  })
})

describe('a lookup kept', () => {
  test.each([
    ['found, for good', { isSold: true, lookedUpAt: daysAgo(900) }, true],
    ['absent for 6 days', { lookedUpAt: daysAgo(6) }, true],
    ['absent for 8 days', { lookedUpAt: daysAgo(8) }, false],
    ['unreachable this morning', { unreachable: true, lookedUpAt: daysAgo(0.5) }, true],
    ['unreachable the day before', { unreachable: true, lookedUpAt: daysAgo(1.1) }, false],
  ] as const)('%s', (_what, fields, fresh) => {
    expect(isLookupFresh(lookup(fields), now)).toBe(fresh)
  })
})

describe('a printed book', () => {
  const isbn13 = '9782352942832' as Isbn13

  test('is among the editions of the BnF under its title or beside its saga', () => {
    const wanted = { title: 'Le nom du vent', isWholeTitle: true }
    const printed = (title?: string) => isAmongEditions([{ title, isbn13 }], wanted)
    expect(printed('Le Nom du vent')).toBe(true)
    expect(printed('Chronique du tueur de roi — Le nom du vent')).toBe(true)
    expect(printed('Le nom du vent et moi')).toBe(false)
    expect(printed(undefined)).toBe(false)
    const english = '9780756404741' as Isbn13
    expect(isAmongEditions([{ title: 'Le nom du vent', isbn13: english }], wanted)).toBe(false)
  })

  test('is its own volume alone under a title its saga shares', () => {
    const volume = (title: string) =>
      isAmongEditions([{ title: 'Primal Hunter — 4', isbn13 }], { title, isWholeTitle: false })
    expect(volume('Primal Hunter 4')).toBe(true)
    expect(volume('Primal Hunter')).toBe(false)
  })

  test('is among the works of Open Library with an ISBN of its language alone', () => {
    const wanted = { title: 'Dune', author: 'Frank Herbert', language: 'en' as const }
    const work = {
      title: 'Dune',
      authors: ['Frank Herbert'],
      isbns: ['9780441013593'],
      pageCount: 612,
    }
    expect(isAmongWorks([work], wanted)).toBe(true)
    expect(isAmongWorks([{ ...work, title: 'Dune: Deluxe Edition' }], wanted)).toBe(true)
    expect(isAmongWorks([{ ...work, isbns: ['9782266320481'] }], wanted)).toBe(false)
    expect(isAmongWorks([{ ...work, authors: ['Brian Herbert'] }], wanted)).toBe(false)
    expect(isAmongWorks([{ ...work, pageCount: undefined }], wanted)).toBe(false)
    expect(isAmongWorks([{ ...work, title: 'Dune Messiah' }], wanted)).toBe(false)
  })
})

describe('where it is sold', () => {
  const asin = 'B07Q44JYLF' as AudibleAsin

  test('is Audible’s page, tagged on audible.fr alone', () => {
    const sold = lookup({ isSold: true, asin })
    expect(buyingUrlOf(sought, sold)).toBe(
      'https://www.audible.fr/pd/B07Q44JYLF?tag=polyforms09-21',
    )
    expect(buyingUrlOf({ ...sought, language: 'en' }, sold)).toBe(
      'https://www.audible.com/pd/B07Q44JYLF',
    )
    expect(buyingUrlOf({ ...sought, language: 'sv' }, sold)).toBeUndefined()
  })

  test('is amazon.fr, tagged, whatever the language of the book', () => {
    const url = new URL(
      buyingUrlOf({ ...sought, format: 'book', language: 'en' }, lookup({ isSold: true })) ?? '',
    )
    expect(url.hostname).toBe('www.amazon.fr')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      k: 'Endymion Dan Simmons',
      i: 'stripbooks',
      tag: 'polyforms09-21',
    })
  })

  test('is nowhere for an edition nobody sells', () => {
    expect(buyingUrlOf(sought, lookup({}))).toBeUndefined()
  })
})

describe('a copy held', () => {
  const book = bookOf({ title: 'Le nom du vent' })
  test.each([
    ['titled in another case', { title: 'Le Nom du Vent' }, true],
    ['of no known language', { title: 'Le nom du vent', language: undefined }, true],
    ['in another language', { title: 'Le nom du vent', language: 'en' }, false],
    ['by another author', { title: 'Le nom du vent', authors: ['Brian Simmons'] }, false],
    ['of another book', { title: 'La Peur du sage' }, false],
  ])('%s', (_what, fields, held) => {
    expect(isHeldAs('audiobook', book, [bookOf({ format: 'audiobook', ...fields })])).toBe(held)
  })

  test('of another volume under one title is not one', () => {
    const volume = (number: number, format: string) =>
      bookOf({ title: 'Primal Hunter', format, series: { name: 'Primal Hunter', volume: number } })
    expect(isHeldAs('audiobook', volume(1, 'book'), [volume(4, 'audiobook')])).toBe(false)
    expect(isHeldAs('audiobook', volume(4, 'book'), [volume(4, 'audiobook')])).toBe(true)
  })

  test('drawn is no printed copy of the novel', () => {
    const recording = bookOf({ format: 'audiobook' })
    expect(isHeldAs('book', recording, [bookOf({ format: 'bande-dessinee' })])).toBe(false)
    expect(isHeldAs('book', recording, [bookOf({ format: 'book' })])).toBe(true)
  })
})

test('an edition found is not lost to a slower lookup that failed', () => {
  const sold = lookup({ isSold: true })
  const failed = lookup({ unreachable: true })
  expect(lookupToKeep(sold, failed)).toBe(sold)
  expect(lookupToKeep(failed, sold)).toBe(sold)
  expect(lookupToKeep(undefined, failed)).toBe(failed)
})
