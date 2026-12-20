import { BookLanguageEnum } from '~/domain/book/infrastructure/graphql/enums'
import { ScanUseCase } from '~/domain/scan/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { premiumRequired } from '~/domain/shared/graphql/errors'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

const ShelfCoverInput = builder.inputType('ShelfCoverInput', {
  description:
    'One book read off a shelf photo whose published cover the checklist asks for asynchronously.',
  fields: (t) => ({
    title: t.field({ type: 'BookTitle', required: true }),
    authors: t.field({ type: ['AuthorName'], required: true }),
    publisher: t.field({ type: 'Publisher' }),
    language: t.field({ type: BookLanguageEnum }),
    volume: t.field({ type: 'VolumeNumber' }),
  }),
})

builder.queryField('shelfCovers', (t) =>
  t.field({
    type: ['CoverUrl'],
    nullable: { list: false, items: true },
    description:
      'Look up published covers for a batch of books detected on a shelf photo, ' +
      'in the same order as the input list (null when no free catalogue has one). ' +
      'Free catalogues only (BnF, Open Library, Laguna, Amazon, ePagine) — nothing billed. ' +
      'Called progressively while the reader reviews the checklist so detection never waits ' +
      'on cover sources.',
    args: {
      books: t.arg({
        type: [ShelfCoverInput],
        required: true,
        description: 'Up to 30 books to resolve covers for in one batch',
      }),
    },
    resolve: async (_root, { books }, { userId, event }) => {
      const outcome = await ScanUseCase.shelfCovers(
        userId,
        books.map((book) => ({
          title: book.title,
          author: book.authors[0],
          publisher: book.publisher ?? undefined,
          volume: book.volume ?? undefined,
          language: book.language ?? undefined,
        })),
        await languageOfReader({ event, userId }),
      )
      if (outcome === 'premium-required') return premiumRequired()
      return outcome.map((cover) => cover ?? null)
    },
  }),
)
