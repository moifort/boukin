import { DRAWN_FORMATS } from '~/domain/book/types'

/** Who brings an edition out and where it is ordered, asked in every look at
 *  what is announced: see `announcerLines`. */
export const ANNOUNCER_PROPERTIES = {
  publisher: { type: 'string', nullable: true },
  seller: { type: 'string', nullable: true },
  page: { type: 'string', nullable: true },
} as const

export type AnnouncerOutput = {
  publisher?: string | null
  seller?: string | null
  page?: string | null
}

export const RELEASES_SCHEMA = {
  type: 'object',
  properties: {
    volumes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer' },
          title: { type: 'string' },
          date: { type: 'string', nullable: true },
          isbn13: { type: 'string', nullable: true },
          asin: { type: 'string', nullable: true },
          ...ANNOUNCER_PROPERTIES,
        },
        required: ['number', 'title'],
      },
    },
  },
  required: ['volumes'],
} as const

export type VolumeOutput = {
  number?: number | null
  title?: string
  date?: string | null
  isbn13?: string | null
  asin?: string | null
} & AnnouncerOutput

export type ReleasesOutput = { volumes?: VolumeOutput[] }

export const AUTHOR_RELEASES_SCHEMA = {
  type: 'object',
  properties: {
    works: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          date: { type: 'string', nullable: true },
          isbn13: { type: 'string', nullable: true },
          asin: { type: 'string', nullable: true },
          ...ANNOUNCER_PROPERTIES,
          series: { type: 'string', nullable: true },
          volume: { type: 'integer', nullable: true },
          format: { type: 'string', enum: ['book', ...DRAWN_FORMATS], nullable: true },
        },
        required: ['title'],
      },
    },
  },
  required: ['works'],
} as const

export type WorkOutput = {
  title?: string
  date?: string | null
  isbn13?: string | null
  asin?: string | null
  series?: string | null
  volume?: number | null
  format?: string | null
} & AnnouncerOutput

export type AuthorReleasesOutput = { works?: WorkOutput[] }
