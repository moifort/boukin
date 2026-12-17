export const NARRATOR_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    nationality: { type: 'string', nullable: true },
    birthYear: { type: 'integer', nullable: true },
    deathYear: { type: 'integer', nullable: true },
    biography: { type: 'string', nullable: true },
    wikipediaTitle: { type: 'string', nullable: true },
  },
  required: ['name'],
  propertyOrdering: [
    'name',
    'nationality',
    'birthYear',
    'deathYear',
    'biography',
    'wikipediaTitle',
  ],
} as const

export type NarratorOutput = {
  name: string
  nationality?: string | null
  birthYear?: number | null
  deathYear?: number | null
  biography?: string | null
  wikipediaTitle?: string | null
}

export const RECORDINGS_SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          originalTitle: { type: 'string', nullable: true },
          author: { type: 'string' },
          language: { type: 'string', nullable: true },
          publishedIn: { type: 'integer', nullable: true },
          isbn13: { type: 'string', nullable: true },
          seriesName: { type: 'string', nullable: true },
          volume: { type: 'integer', nullable: true },
        },
        required: ['title', 'author'],
        propertyOrdering: [
          'title',
          'originalTitle',
          'author',
          'language',
          'publishedIn',
          'isbn13',
          'seriesName',
          'volume',
        ],
      },
    },
  },
  required: ['books'],
  propertyOrdering: ['books'],
} as const

export type RecordingsOutput = {
  books: {
    title: string
    originalTitle?: string | null
    author: string
    language?: string | null
    publishedIn?: number | null
    isbn13?: string | null
    seriesName?: string | null
    volume?: number | null
  }[]
}
