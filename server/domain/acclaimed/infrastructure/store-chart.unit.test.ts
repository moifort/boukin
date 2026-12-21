import { describe, expect, test } from 'bun:test'
import {
  appleBooksOf,
  audibleBooksOf,
  highResAppleCover,
  isbn13FromArtwork,
  isSequelInDescription,
  matchesAudibleChartGenre,
} from '~/domain/acclaimed/infrastructure/store-chart'

describe('Apple Books parsing', () => {
  test('extracts rated books, ISBN-13 and 600px covers and skips sequels found in the blurb', () => {
    expect(
      appleBooksOf([
        {
          trackName: 'Dune - Tome 1',
          artistName: 'Frank Herbert',
          averageUserRating: 4.5,
          userRatingCount: 224,
          description: 'The first novel in the Dune chronicles.',
          artworkUrl100:
            'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/eb/9782221127483.jpg/100x100bb.jpg',
        },
        {
          trackName: 'Words of Radiance',
          artistName: 'Brandon Sanderson',
          averageUserRating: 5,
          userRatingCount: 8536,
          description: 'Book Two of the Stormlight Archive.',
        },
        {
          trackName: 'Unrated Book',
          artistName: 'Nobody',
        },
      ]),
    ).toEqual([
      {
        source: 'apple',
        title: 'Dune - Tome 1',
        author: 'Frank Herbert',
        stars: 4.5,
        count: 224,
        isbn13: '9782221127483',
        imageUrl:
          'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/eb/9782221127483.jpg/600x600bb.jpg',
      },
    ])
  })

  test('detects hidden sequels in English and French descriptions', () => {
    expect(isSequelInDescription('The thrilling sequel to Fourth Wing.')).toBe(true)
    expect(isSequelInDescription('A Court of Thorns and Roses #2.')).toBe(true)
    expect(isSequelInDescription('Le deuxième tome de la saga.')).toBe(true)
    expect(isSequelInDescription('Book 1 of the Empyrean series.')).toBe(false)
  })

  test('ignores non-ISBN cover filenames and non-https covers', () => {
    expect(
      isbn13FromArtwork('https://is1-ssl.mzstatic.com/cover.jpg/100x100bb.jpg'),
    ).toBeUndefined()
    expect(highResAppleCover('http://insecure.example/100x100bb.jpg')).toBeUndefined()
  })
})

describe('Audible catalogue parsing', () => {
  test('keeps unabridged books with language, rating and series sequence', () => {
    expect(
      audibleBooksOf([
        {
          title: 'Dungeon Crawler Carl',
          authors: [{ name: 'Matt Dinniman' }],
          language: 'french',
          format_type: 'unabridged',
          content_delivery_type: 'SinglePartBook',
          product_images: { '500': 'https://m.media-amazon.com/images/I/dcc.jpg' },
          series: [{ sequence: '1' }],
          rating: { overall_distribution: { display_average_rating: 4.9, num_ratings: 1331 } },
        },
        {
          title: 'The Expanse, tome 6',
          authors: [{ name: 'James S.A. Corey' }],
          language: 'french',
          format_type: 'unabridged',
          series: [{ sequence: '6' }],
          rating: { overall_distribution: { display_average_rating: 4.8, num_ratings: 213 } },
        },
        {
          title: 'A Podcast',
          authors: [{ name: 'Host' }],
          content_delivery_type: 'PodcastParent',
          rating: { overall_distribution: { display_average_rating: 4.9, num_ratings: 500 } },
        },
        {
          title: 'Abridged Classic',
          authors: [{ name: 'Author' }],
          format_type: 'abridged',
          rating: { overall_distribution: { display_average_rating: 4.9, num_ratings: 500 } },
        },
      ]),
    ).toEqual([
      {
        source: 'audible',
        title: 'Dungeon Crawler Carl',
        author: 'Matt Dinniman',
        stars: 4.9,
        count: 1331,
        language: 'fr',
        imageUrl: 'https://m.media-amazon.com/images/I/dcc.jpg',
        seriesSequence: 1,
      },
      {
        source: 'audible',
        title: 'The Expanse, tome 6',
        author: 'James S.A. Corey',
        stars: 4.8,
        count: 213,
        language: 'fr',
        seriesSequence: 6,
      },
    ])
  })

  test('rejects fantasy bleeding into science-fiction and SF/fantasy bleeding into literary-fiction', () => {
    const fantasyLadder = [
      { ladder: [{ id: '18580606011' }, { id: '18580607011', name: 'Fantasy' }] },
    ]
    const sfLadder = [
      { ladder: [{ id: '18580606011' }, { id: '18580628011', name: 'Science Fiction' }] },
    ]
    expect(matchesAudibleChartGenre({ genres: ['science-fiction'] }, fantasyLadder)).toBe(false)
    expect(matchesAudibleChartGenre({ genres: ['science-fiction'] }, sfLadder)).toBe(true)
    expect(matchesAudibleChartGenre({ genres: ['literary-fiction'] }, fantasyLadder)).toBe(false)
    expect(
      matchesAudibleChartGenre({ genres: ['literary-fiction'] }, [
        { ladder: [{ id: '21228884031', name: 'Littérature' }] },
      ]),
    ).toBe(true)
  })

  test('keeps in the humour chart only what no other genre claims', () => {
    const humor = { ladder: [{ id: '24427740011', name: 'Comedy & Humor' }] }
    const romance = { ladder: [{ id: '18580518011', name: 'Romance' }] }
    const thriller = { ladder: [{ id: '21228876031', name: 'Policier' }] }
    const memoir = { ladder: [{ id: '21228881031', name: 'Biographies et mémoires' }] }
    expect(matchesAudibleChartGenre({ genres: ['humor'] }, [humor])).toBe(true)
    expect(matchesAudibleChartGenre({ genres: ['humor'] }, [memoir, humor])).toBe(true)
    expect(matchesAudibleChartGenre({ genres: ['humor'] }, [romance, humor])).toBe(false)
    expect(matchesAudibleChartGenre({ genres: ['humor'] }, [thriller, humor])).toBe(false)
    expect(matchesAudibleChartGenre({ genres: ['romance'] }, [romance, humor])).toBe(true)
  })
})
