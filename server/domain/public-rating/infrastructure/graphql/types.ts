import type { PublicRating } from '~/domain/public-rating/types'
import { builder } from '~/domain/shared/graphql/builder'

export const PublicRatingType = builder.objectRef<PublicRating>('PublicRating').implement({
  description:
    'What readers make of a book, as Amazon rates the most rated edition a search of its ' +
    'title and author lists — every format of an edition pooled, as Amazon pools them. ' +
    'About the book, never the reader: the same on a recording and on the printed edition.',
  fields: (t) => ({
    stars: t.float({
      description: 'The average, out of five, to one decimal: 4.7.',
      resolve: (rating) => rating.stars,
    }),
    count: t.int({
      description: 'How many readers rated it: what the average stands on.',
      resolve: (rating) => rating.count,
    }),
  }),
})
