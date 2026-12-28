import type { PublicRating } from '~/domain/public-rating/types'
import { builder } from '~/domain/shared/graphql/builder'

export const PublicRatingType = builder.objectRef<PublicRating>('PublicRating').implement({
  description:
    'What readers make of a book, as Goodreads’ readers rate it, every edition and ' +
    'translation pooled; as Amazon rates its most rated edition when Goodreads does not. ' +
    'A recording is rated by Audible’s listeners. About the book, never the reader.',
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
