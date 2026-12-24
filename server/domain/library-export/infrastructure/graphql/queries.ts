import type { LibraryExportRequest } from '~/domain/library-export/types'
import { LibraryExportUseCase } from '~/domain/library-export/use-case'
import { builder } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

const LibraryExportType = builder.objectRef<LibraryExportRequest>('LibraryExport').implement({
  description: "The reader's library as a file other apps can read. Private to its owner.",
  fields: (t) => ({
    isEmpty: t.boolean({
      description:
        'Whether there is nothing to export, neither book nor wish. Cheap: it never reads ' +
        'the library.',
      resolve: ({ userId }) => LibraryExportUseCase.isEmpty(userId),
    }),
    csv: t.string({
      description:
        'Every book, whatever its status and those kept to oneself included, then every ' +
        'wish under the status `wishlist`, one row each.\n\n' +
        'Comma separated, UTF-8, a heading row. Headings and fixed values are in English ' +
        "whatever the reader's language: `status` is `to-read`, `reading`, `read`, `dropped` " +
        'or `wishlist`; `format` is `book`, `audiobook`, `graphic-novel`, `comic` or `manga`. ' +
        'Several authors, narrators or media are separated by `;`, dates are `YYYY-MM-DD`, ' +
        'what is unknown is empty.',
      args: {
        timeZone: t.arg({
          type: 'TimeZone',
          required: true,
          description: "The zone the reader lives in: the file's dates are their own days",
        }),
      },
      resolve: async ({ userId }, { timeZone }, context) =>
        LibraryExportUseCase.csv(userId, timeZone, await languageOfReader(context)),
    }),
  }),
})

builder.queryField('libraryExport', (t) =>
  t.field({
    type: LibraryExportType,
    description: "The reader's whole library and wish list, to take elsewhere as a CSV file.",
    resolve: (_root, _args, { userId }) => ({ userId }),
  }),
)
