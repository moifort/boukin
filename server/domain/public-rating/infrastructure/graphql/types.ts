import type { PublicRating, RatingSource } from '~/domain/public-rating/types'
import { builder } from '~/domain/shared/graphql/builder'

export const RatingSourceEnum = builder.enumType('RatingSource', {
  description: 'Whose readers rated a book.',
  values: {
    GOODREADS: { value: 'goodreads' as const, description: 'Goodreads’ readers.' },
    AMAZON: { value: 'amazon' as const, description: 'Amazon’s customers.' },
    AUDIBLE: { value: 'audible' as const, description: 'Audible’s listeners.' },
  } satisfies Record<Uppercase<RatingSource>, { value: RatingSource; description: string }>,
})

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
    source: t.field({
      type: RatingSourceEnum,
      nullable: true,
      description: 'Whose readers rated it. Null when the rating did not record it.',
      resolve: (rating) => rating.source ?? null,
    }),
  }),
})
