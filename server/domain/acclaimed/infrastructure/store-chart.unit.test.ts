import { describe, expect, test } from 'bun:test'
import {
  appleBooksOf,
  audibleBooksOf,
  gathersVolumes,
  highResAppleCover,
  isbn13FromArtwork,
  isSequelInDescription,
  lowestVolumeOf,
  matchesAppleChartGenre,
  matchesAudibleChartGenre,
  volumeOf,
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

  test('keeps in the crime chart only what is filed under crime, not a romance cross-listed there', () => {
    const crime = { ladder: [{ id: '21228876031' }, { id: '21228905031', name: 'Policier' }] }
    const romance = { ladder: [{ id: '21228893031' }, { name: 'Suspense romantique' }] }
    const essay = { ladder: [{ id: '21228878031', name: 'Sciences sociales et politiques' }] }
    const novel = { ladder: [{ id: '21228884031', name: 'Littérature' }] }
    expect(matchesAudibleChartGenre({ genres: ['crime', 'thriller'] }, [crime])).toBe(true)
    expect(matchesAudibleChartGenre({ genres: ['crime', 'thriller'] }, [crime, novel])).toBe(true)
    expect(matchesAudibleChartGenre({ genres: ['crime', 'thriller'] }, [romance])).toBe(false)
    expect(matchesAudibleChartGenre({ genres: ['crime', 'thriller'] }, [crime, essay])).toBe(false)
  })

  test('keeps novels and career advice out of the history chart', () => {
    const history = { ladder: [{ id: '18573518011', name: 'History' }] }
    const memoir = { ladder: [{ id: '18571951011', name: 'Biographies & Memoirs' }] }
    const novel = { ladder: [{ id: '18574426011', name: 'Literature & Fiction' }] }
    const business = { ladder: [{ id: '18572029011', name: 'Business & Careers' }] }
    expect(matchesAudibleChartGenre({ genres: ['history'] }, [history, memoir])).toBe(true)
    expect(matchesAudibleChartGenre({ genres: ['history'] }, [history, novel])).toBe(false)
    expect(matchesAudibleChartGenre({ genres: ['history'] }, [history, business])).toBe(false)
  })
})

test('Apple’s horror chart loses the paranormal romances filed first elsewhere', () => {
  const horror = { genres: ['horror'], appleGenre: '10048' } as const
  expect(matchesAppleChartGenre(horror, ['9031', '38', '10048', '9003'])).toBe(false)
  expect(matchesAppleChartGenre(horror, ['10048', '38', '9031', '9003'])).toBe(true)
  expect(matchesAppleChartGenre(horror, ['10048', '38', '9031'])).toBe(true)
  expect(
    matchesAppleChartGenre({ genres: ['crime'], appleGenre: '9032' }, ['9031', '38', '9003']),
  ).toBe(true)
})

describe('the volume a book is', () => {
  test('is the lowest its series number it', () => {
    expect(volumeOf([{ sequence: '1' }, { sequence: '12' }])).toBe(1)
    expect(volumeOf([{ sequence: '7' }, { sequence: '4' }, { sequence: '' }])).toBe(4)
    expect(volumeOf([{ sequence: '1, Part One' }])).toBe(1)
    expect(volumeOf([{ sequence: '' }])).toBeUndefined()
    expect(volumeOf(undefined)).toBeUndefined()
  })

  test('is read off every recording of that very title', () => {
    const recording = (title: string, ...sequences: string[]) => ({
      title,
      series: sequences.map((sequence) => ({ sequence })),
    })
    expect(
      lowestVolumeOf('La forêt sombre', [
        recording('La Forêt sombre: Le Problème à trois corps 2', '2'),
        recording('La mort immortelle', '3'),
      ]),
    ).toBe(2)
    // One of them numbered in a publisher's collection, the other standing alone.
    expect(
      lowestVolumeOf('La ferme des animaux', [
        recording('La ferme des animaux', '6'),
        recording('La ferme des animaux'),
      ]),
    ).toBeUndefined()
    expect(lowestVolumeOf('Silo', [recording('Silo Générations', '3')])).toBeUndefined()
    expect(lowestVolumeOf('Silo', [])).toBeUndefined()
  })

  test('is not hidden by a podcast, a summary or a boxed set of the same title', () => {
    expect(
      lowestVolumeOf('Onyx Storm', [
        { title: 'Onyx Storm', series: [{ sequence: '3' }] },
        { title: 'Onyx Storm (Podcast)', content_delivery_type: 'PodcastParent' },
        { title: 'Summary of Onyx Storm' },
        { title: 'Onyx Storm: Summary & Study Guide' },
        { title: 'Onyx Storm', series: [{ sequence: '1-3' }] },
      ]),
    ).toBe(3)
  })

  test.each(['1-3', '1 - 4', '7–10', '2-3, 6-8'])('is none for a boxed set of “%s”', (sequence) => {
    expect(gathersVolumes([{ sequence }])).toBe(true)
    expect(
      audibleBooksOf([
        {
          title: 'The Chronicles of Narnia Complete Audio Collection',
          authors: [{ name: 'C.S. Lewis' }],
          series: [{ sequence }],
          rating: { overall_distribution: { display_average_rating: 4.8, num_ratings: 19_884 } },
        },
      ]),
    ).toEqual([])
  })

  test.each(['1', '0.5', '1, Part One', '2  Partie 1', ''])(
    'is no boxed set of “%s”',
    (sequence) => {
      expect(gathersVolumes([{ sequence }])).toBe(false)
    },
  )
})
