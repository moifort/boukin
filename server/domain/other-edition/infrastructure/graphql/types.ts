import type { EditionStore, OtherEdition } from '~/domain/other-edition/types'
import { builder } from '~/domain/shared/graphql/builder'

export const EditionStoreEnum = builder.enumType('EditionStore', {
  description: 'Who sells the other edition of a book.',
  values: {
    AUDIBLE: { value: 'audible' as const, description: 'Audible, for a recording.' },
    AMAZON: { value: 'amazon' as const, description: 'Amazon, for a printed book.' },
  } satisfies Record<Uppercase<EditionStore>, { value: EditionStore; description: string }>,
})

export const OtherEditionType = builder.objectRef<OtherEdition>('OtherEdition').implement({
  description: 'The other format a book of the library is sold in, and where.',
  fields: (t) => ({
    store: t.field({
      type: EditionStoreEnum,
      description: 'Who sells it.',
      resolve: (edition) => edition.store,
    }),
    url: t.string({
      description:
        "The recording's page on the Audible store of its language, or the book among " +
        'amazon.fr’s, carrying the Associates tag on amazon.fr and audible.fr.',
      resolve: (edition) => edition.url,
    }),
    takesFormat: t.boolean({
      description:
        'Whether the reader already holds a book in that format: the page then points the ' +
        'line out on a book they liked.',
      resolve: (edition) => edition.takesFormat,
    }),
  }),
})
