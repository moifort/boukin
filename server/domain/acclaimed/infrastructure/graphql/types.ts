import { releaseShownOf } from '~/domain/acclaimed/business-rules'
import type { AcclaimedView } from '~/domain/acclaimed/types'
import { wishableFormatsOfBook } from '~/domain/awaited-edition/business-rules'
import { GenreEnum } from '~/domain/book/infrastructure/graphql/enums'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import { RatingSourceEnum } from '~/domain/public-rating/infrastructure/graphql/types'
import { ReleaseType, releaseViewFor } from '~/domain/release/infrastructure/graphql/types'
import { builder } from '~/domain/shared/graphql/builder'

export const AcclaimedBookType = builder.objectRef<AcclaimedView>('AcclaimedBook').implement({
  description:
    'A book a store’s best-seller chart of one of the reader’s genres acclaims — rated highly ' +
    'by many of its readers — in the app’s language, that the reader does not keep. Read ' +
    'monthly off Apple Books’ and Audible’s charts, shared by every reader.',
  fields: (t) => ({
    id: t.string({
      description: 'The edition’s shared watch: stable for a book, format and language.',
      resolve: (view) => view.watchKey,
    }),
    key: t.string({
      description: 'The book, whatever its format: what `dismissAcclaimedBook` turns down.',
      resolve: (view) => view.book.key,
    }),
    format: t.field({ type: ReleaseFormatEnum, resolve: (view) => view.book.format }),
    genre: t.field({
      type: GenreEnum,
      description: 'The reader’s genre whose chart lists it: what its cover’s foot names.',
      resolve: (view) => view.genre,
    }),
    stars: t.float({
      description: 'The average of the readers of `ratingSource`, out of five.',
      resolve: (view) => view.book.stars,
    }),
    ratingsCount: t.int({
      description:
        'How many of them rated it: more than 500, from 100 on when they are Audible’s listeners.',
      resolve: (view) => view.book.count,
    }),
    ratingSource: t.field({
      type: RatingSourceEnum,
      nullable: true,
      description:
        'Whose readers rated it. Null on a chart kept before it was recorded, until the next ' +
        'monthly reading.',
      resolve: (view) => view.book.source ?? null,
    }),
    release: t.field({
      type: ReleaseType,
      description:
        'Its edition as every list and its page show it, described or not: what to draw.',
      resolve: (view, _args, context) => releaseViewFor(releaseShownOf(view), context),
    }),
    wishableFormats: t.field({
      type: [ReleaseFormatEnum],
      description:
        'The formats it may be wished for in from its "+ Ajouter": the book always, its ' +
        'recording too when the chart lists a recording.',
      resolve: (view) =>
        wishableFormatsOfBook(
          {
            language: view.book.language,
            format: view.book.format === 'audiobook' ? 'audiobook' : 'book',
          },
          view.language,
          undefined,
        ),
    }),
  }),
})
