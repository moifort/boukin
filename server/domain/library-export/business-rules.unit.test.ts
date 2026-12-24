import { describe, expect, test } from 'bun:test'
import { TimeZone } from '~/domain/analytics/primitives'
import {
  BookId,
  Isbn13,
  ListeningMinutes,
  NarratorName,
  PageCount,
  Publisher,
  ReadingNote,
  StarRating,
  Year,
} from '~/domain/book/primitives'
import type { Book } from '~/domain/book/types'
import { KindleAsin } from '~/domain/kindle/primitives'
import { libraryCsvOf } from '~/domain/library-export/business-rules'
import { SagaKey, seriesIdOf, SeriesName, VolumeNumber } from '~/domain/series/primitives'
import { AudibleAsin, AuthorName, BookTitle, PersonName, UserId } from '~/domain/shared/primitives'
import type { Wish, WishId } from '~/domain/wish/types'
import { csvRowsOf } from '~/utils/csv'

const paris = TimeZone('Europe/Paris')
const reader = UserId('reader-1')

const bare: Book = {
  id: BookId('6a3f2f0e-0f0b-4c1e-9a53-0d3c7f6f1a01'),
  userId: reader,
  title: BookTitle('Dune'),
  authors: [],
  format: 'book',
  media: ['print'],
  subgenres: [],
  narrators: [],
  status: 'to-read',
  hidden: false,
  addedAt: new Date('2026-09-14T10:00:00.000Z'),
}

/** The rows as another app would read them: by column name. */
const readBack = (csv: string) => {
  const [headings = [], ...rows] = csvRowsOf(csv, ',')
  return rows.map((row) => Object.fromEntries(headings.map((name, index) => [name, row[index]])))
}

describe('the exported file', () => {
  test('opens on its headings, in their order', () => {
    expect(libraryCsvOf([], [], paris)).toBe(
      'title,authors,series,volume,format,genre,language,status,rating,isbn13,kindle_asin,' +
        'audible_asin,media,favorite,note,publisher,first_published_year,pages,' +
        'duration_minutes,narrators,recommended_by,gifted_by,added_at,started_at,finished_at\r\n',
    )
  })

  test('writes everything a book holds, a hidden one included', () => {
    const saga = SagaKey('saga--x')
    const book: Book = {
      ...bare,
      title: BookTitle('Le Combat ordinaire, tome 1'),
      authors: [AuthorName('Manu Larcenet'), AuthorName('Patrice Larcenet')],
      format: 'bande-dessinee',
      media: ['print', 'digital'],
      series: {
        id: seriesIdOf(saga, 'fr'),
        saga,
        name: SeriesName('Le Combat ordinaire'),
        volume: VolumeNumber(1),
        kind: 'main',
      },
      genre: 'science-fiction',
      language: 'fr',
      status: 'read',
      rating: StarRating(5),
      isbn13: Isbn13('9782205054255'),
      kindleAsin: KindleAsin('B00ABCDEFG'),
      favorite: true,
      note: ReadingNote('Relu "deux" fois,\nencore mieux'),
      publisher: Publisher('Dargaud'),
      firstPublishedIn: Year(2003),
      pageCount: PageCount(56),
      recommendation: { recommenderName: PersonName('Marie') },
      gift: { giverName: PersonName('Camille') },
      hidden: true,
      startedAt: new Date('2026-10-01T10:00:00.000Z'),
      finishedAt: new Date('2026-10-02T10:00:00.000Z'),
    }

    expect(readBack(libraryCsvOf([book], [], paris))).toEqual([
      {
        title: 'Le Combat ordinaire, tome 1',
        authors: 'Manu Larcenet;Patrice Larcenet',
        series: 'Le Combat ordinaire',
        volume: '1',
        format: 'graphic-novel',
        genre: 'science-fiction',
        language: 'fr',
        status: 'read',
        rating: '5',
        isbn13: '9782205054255',
        kindle_asin: 'B00ABCDEFG',
        audible_asin: '',
        media: 'print;digital',
        favorite: 'true',
        note: 'Relu "deux" fois,\nencore mieux',
        publisher: 'Dargaud',
        first_published_year: '2003',
        pages: '56',
        duration_minutes: '',
        narrators: '',
        recommended_by: 'Marie',
        gifted_by: 'Camille',
        added_at: '2026-09-14',
        started_at: '2026-10-01',
        finished_at: '2026-10-02',
      },
    ])
  })

  test('writes a recording with who reads it, how long and its Audible number', () => {
    const recording: Book = {
      ...bare,
      format: 'audiobook',
      media: [],
      audibleAsin: AudibleAsin('B07KX4QZ5R'),
      durationMinutes: ListeningMinutes(1260),
      narrators: [NarratorName('Scott Brick'), NarratorName('Simon Vance')],
    }

    expect(readBack(libraryCsvOf([recording], [], paris))[0]).toMatchObject({
      format: 'audiobook',
      media: '',
      audible_asin: 'B07KX4QZ5R',
      duration_minutes: '1260',
      narrators: 'Scott Brick;Simon Vance',
      favorite: 'false',
      rating: '',
    })
  })

  test('writes a wish under its own status, dated from the day it was wished for', () => {
    const wish: Wish = {
      id: 'wish-1' as WishId,
      userId: reader,
      title: BookTitle('Piranesi'),
      authors: [AuthorName('Susanna Clarke')],
      format: 'book',
      origin: { kind: 'discovery' },
      wishedAt: new Date('2026-11-01T10:00:00.000Z'),
    }

    expect(readBack(libraryCsvOf([bare], [wish], paris))[1]).toMatchObject({
      title: 'Piranesi',
      status: 'wishlist',
      language: '',
      media: '',
      kindle_asin: '',
      added_at: '2026-11-01',
    })
  })

  test('dates a book by the reader’s own day, not by UTC', () => {
    // Midnight in Paris: still the day before in UTC.
    const book: Book = { ...bare, status: 'read', finishedAt: new Date('2026-10-01T22:00:00.000Z') }

    expect(readBack(libraryCsvOf([book], [], paris))[0].finished_at).toBe('2026-10-02')
  })
})
