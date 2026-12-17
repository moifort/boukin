/** The works of an author, as both the full catalogue and a further
 *  language's bibliography ask for them. */
const BIBLIOGRAPHY_PROPERTIES = {
  series: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        volumeCount: { type: 'integer', nullable: true },
        firstVolumeTitle: { type: 'string', nullable: true },
        firstVolumeOriginalTitle: { type: 'string', nullable: true },
        firstVolumeIsbn13: { type: 'string', nullable: true },
      },
      required: ['name'],
      propertyOrdering: [
        'name',
        'volumeCount',
        'firstVolumeTitle',
        'firstVolumeOriginalTitle',
        'firstVolumeIsbn13',
      ],
    },
  },
  books: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        originalTitle: { type: 'string', nullable: true },
        language: { type: 'string', nullable: true },
        publishedIn: { type: 'integer', nullable: true },
        isbn13: { type: 'string', nullable: true },
      },
      required: ['title'],
      propertyOrdering: ['title', 'originalTitle', 'language', 'publishedIn', 'isbn13'],
    },
  },
} as const

export const AUTHOR_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    nationality: { type: 'string', nullable: true },
    birthYear: { type: 'integer', nullable: true },
    deathYear: { type: 'integer', nullable: true },
    biography: { type: 'string', nullable: true },
    wikipediaTitle: { type: 'string', nullable: true },
    series: BIBLIOGRAPHY_PROPERTIES.series,
    books: BIBLIOGRAPHY_PROPERTIES.books,
  },
  required: ['name', 'series', 'books'],
  propertyOrdering: [
    'name',
    'nationality',
    'birthYear',
    'deathYear',
    'biography',
    'wikipediaTitle',
    'series',
    'books',
  ],
} as const

export type AuthorOutput = {
  name: string
  nationality?: string | null
  birthYear?: number | null
  deathYear?: number | null
  biography?: string | null
  wikipediaTitle?: string | null
} & BibliographyOutput

export const BIBLIOGRAPHY_SCHEMA = {
  type: 'object',
  properties: BIBLIOGRAPHY_PROPERTIES,
  required: ['series', 'books'],
  propertyOrdering: ['series', 'books'],
} as const

export type BibliographyOutput = {
  series: {
    name: string
    volumeCount?: number | null
    firstVolumeTitle?: string | null
    firstVolumeOriginalTitle?: string | null
    firstVolumeIsbn13?: string | null
  }[]
  books: {
    title: string
    originalTitle?: string | null
    language?: string | null
    publishedIn?: number | null
    isbn13?: string | null
  }[]
}
