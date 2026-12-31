import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { booksCaughtUpOnDecember30 } =
  await import('~/system/migration/migrations/107-books-caught-up-2026-12-30')
const { AUTHOR_PORTRAITS, RATINGS, REPORT_ANSWERS } =
  await import('~/system/migration/migrations/107-books-caught-up-2026-12-30.data')

const SAGA = 'caleb-traskman--franck-thilliez~fr'
/** The faces and shared ratings, written whatever the books. */
const SHARED = AUTHOR_PORTRAITS.length + Object.keys(RATINGS).length

let fake = resetFakeFirestore()
const migrate = () => booksCaughtUpOnDecember30.migrate({ db: fakeDb() as never })
/** What a run changes beside the shared entries. */
const changes = async () => {
  const result = await migrate()
  return result.ok ? result.transformed - SHARED : result
}

const book = (id: string, fields: Record<string, unknown>) =>
  fake.seed('books', id, { id, userId: 'reader', subgenres: [], format: 'book', ...fields })

const trilogy = (series: Record<string, unknown> = {}, fields: Record<string, unknown> = {}) =>
  book('trilogy', {
    title: 'La Trilogie Caleb Traskman',
    authors: ['Franck Thilliez'],
    language: 'fr',
    isbn13: '9782265157248',
    series: { id: SAGA, name: 'Caleb Traskman', kind: 'main', ...series },
    ...fields,
  })

const report = (id: string, fields: Record<string, unknown> = {}) =>
  fake.seed('data-reports', id, {
    problem: 'other',
    status: 'open',
    reportedAt: new Date('2026-12-29T08:46:00Z'),
    book: { title: 'La Trilogie Caleb Traskman', authors: ['Franck Thilliez'] },
    ...fields,
  })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'en' })
})

describe('migration 107: books caught up on 2026-12-30', () => {
  test('fills what a book lacks, the synopsis in its reader’s language, and nothing it holds', async () => {
    book('a', { title: "He's Not My Type", authors: ['Meghan Quinn'], language: 'en' })
    book('b', {
      title: 'Une étude en rouge',
      authors: ['Arthur Conan Doyle'],
      language: 'fr',
      genre: 'thriller',
      synopsis: 'Kept.',
    })

    expect(await changes()).toBe(2)

    expect(fake.data('books', 'a')).toMatchObject({ genre: 'romance', firstPublishedIn: 2023 })
    expect(String(fake.data('books', 'a')?.synopsis)).toStartWith('Halsey Holmes plays hockey')
    expect(fake.data('books', 'b')).toMatchObject({
      genre: 'thriller',
      synopsis: 'Kept.',
      firstPublishedIn: 1887,
    })
  })

  test('moves the collected edition beside the spine, keeping the rest of its place', async () => {
    trilogy()

    expect(await changes()).toBe(1)

    expect(fake.data('books', 'trilogy')?.series).toEqual({
      id: SAGA,
      name: 'Caleb Traskman',
      kind: 'companion',
    })
  })

  test('leaves the place of a book filed otherwise since, or of another edition', async () => {
    trilogy({ volume: 5 })
    expect(await changes()).toBe(0)
    fake = resetFakeFirestore()
    trilogy({ kind: 'spin-off' })
    expect(await changes()).toBe(0)
    fake = resetFakeFirestore()
    trilogy({}, { isbn13: '9782265117808' })
    expect(await changes()).toBe(0)
  })

  test('lists the collected edition in its catalogue once, the others untouched', async () => {
    const first = { kind: 'main', number: 1, title: 'Le Manuscrit inachevé', publishedIn: 2018 }
    fake.seed('series', SAGA, { volumes: [first] })

    expect(await changes()).toBe(1)
    await migrate()

    expect(fake.data('series', SAGA)?.volumes).toEqual([
      first,
      {
        kind: 'companion',
        title: 'La Trilogie Caleb Traskman',
        publishedIn: 2023,
        covers: { fr: expect.stringContaining('2265157244') },
      },
    ])
  })

  test('closes the reports it answers', async () => {
    report('trilogy')
    report('kings', { book: REPORT_ANSWERS[1] })

    expect(await changes()).toBe(2)

    for (const id of ['trilogy', 'kings']) {
      const closed = fake.data('data-reports', id)
      expect(closed?.status).toBe('fixed')
      expect(closed?.verdict).toBeString()
      expect(closed?.handledAt).toBeInstanceOf(Date)
    }
  })

  test('leaves a later, unknown, other or already closed report alone', async () => {
    report('later', { reportedAt: new Date('2026-12-30T12:00:00Z') })
    report('undated', { reportedAt: undefined })
    report('unknown', { book: { title: 'Unknown', authors: ['Nobody'] } })
    report('other-problem', { problem: 'cover' })
    report('dismissed', { status: 'dismissed', verdict: 'Kept.' })

    expect(await changes()).toBe(0)

    expect(fake.data('data-reports', 'later')?.status).toBe('open')
    expect(fake.data('data-reports', 'dismissed')?.verdict).toBe('Kept.')
  })

  test('gives an author a face, never over one a reader chose', async () => {
    const [name] = AUTHOR_PORTRAITS[0] as readonly [string, string]
    fake.seed('authors', 'philippe-besson', {
      key: 'philippe-besson',
      name,
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: SHARED - 1 })
    expect(fake.data('authors', 'philippe-besson')?.portraitUrl).toBe(
      'https://example.com/chosen.jpg',
    )
  })

  test('gives the rating found to a book without one', async () => {
    book('jean', {
      title: 'Jean ou le jour du corbeau',
      authors: ['Alex Alice'],
      language: 'fr',
    })

    await migrate()

    expect(fake.data('books', 'jean')?.publicRating).toEqual({
      stars: 4.4,
      count: 29,
      source: 'amazon',
    })
  })

  test('a second run writes nothing', async () => {
    book('a', { title: "He's Not My Type", authors: ['Meghan Quinn'], language: 'en' })
    trilogy()
    fake.seed('series', SAGA, { volumes: [] })
    report('trilogy')
    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
