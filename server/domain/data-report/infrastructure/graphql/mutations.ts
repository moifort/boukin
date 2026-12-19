import { match } from 'ts-pattern'
import { BookFormatEnum, BookLanguageEnum } from '~/domain/book/infrastructure/graphql/enums'
import { DataReportCommand } from '~/domain/data-report/command'
import { builder } from '~/domain/shared/graphql/builder'
import { badUserInput } from '~/domain/shared/graphql/errors'

const DataProblemEnum = builder.enumType('DataProblem', {
  description: 'What a reader says is wrong with a book page.',
  values: {
    MISSING_SERIES: {
      value: 'missing-series',
      description: 'The book belongs to a saga the page does not show.',
    },
    WRONG_SERIES: {
      value: 'wrong-series',
      description: 'The page shows the wrong saga, or the wrong volume.',
    },
    WRONG_BOOK: { value: 'wrong-book', description: 'The page describes another book.' },
    WRONG_SYNOPSIS: { value: 'wrong-synopsis', description: 'The summary is wrong.' },
    WRONG_COVER: { value: 'wrong-cover', description: 'The cover is not this book’s.' },
    WRONG_DETAILS: {
      value: 'wrong-details',
      description: 'A fact is wrong: genre, publisher, pages, date…',
    },
    OTHER: { value: 'other', description: 'Something else, said in `note`.' },
  } as const,
})

const DataReportPlaceEnum = builder.enumType('DataReportPlace', {
  description:
    "Where the page was opened: a book of the reader's library, a friend's, or one " +
    'nobody here holds (Découvrir, an author, a release, a wish).',
  values: {
    LIBRARY: { value: 'library' },
    FRIEND: { value: 'friend' },
    DISCOVERY: { value: 'discovery' },
  } as const,
})

const ReportedBookInput = builder.inputType('ReportedBookInput', {
  description:
    'The book as its page showed it when it was reported: the nightly catch-up starts ' +
    'from it, since the page may since have changed.',
  fields: (t) => ({
    bookId: t.field({
      type: 'BookId',
      required: false,
      description: "The record, for a book of a library: the reader's or a friend's.",
    }),
    releaseKey: t.string({
      required: false,
      description: 'The shared release, for a book nobody here holds.',
    }),
    title: t.field({ type: 'BookTitle', required: true }),
    authors: t.field({ type: ['AuthorName'], required: true }),
    format: t.field({ type: BookFormatEnum, required: false }),
    language: t.field({ type: BookLanguageEnum, required: false }),
    seriesName: t.field({ type: 'SeriesName', required: false }),
    volume: t.field({ type: 'VolumeNumber', required: false }),
    isbn13: t.field({ type: 'Isbn13', required: false }),
    publisher: t.field({ type: 'Publisher', required: false }),
  }),
})

/** Absent rather than null, as the records keep them. */
const present = <T extends object>(fields: T) =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null)) as {
    [K in keyof T]: NonNullable<T[K]>
  }

builder.mutationFields((t) => ({
  reportDataError: t.boolean({
    description:
      'Say a book page is wrong: what is wrong, and for `OTHER` what, in `note`. ' +
      'Kept for the nightly data catch-up, which looks the book up again, corrects ' +
      'what was wrong within the day and records what it found. Nothing on the page ' +
      'changes now.',
    args: {
      problem: t.arg({ type: DataProblemEnum, required: true }),
      note: t.arg({
        type: 'DataReportNote',
        required: false,
        description: 'Required with `OTHER`; optional otherwise.',
      }),
      place: t.arg({ type: DataReportPlaceEnum, required: true }),
      book: t.arg({ type: ReportedBookInput, required: true }),
    },
    resolve: async (_root, args, context) => {
      const outcome = await DataReportCommand.report(context.userId, {
        problem: args.problem,
        ...(args.note ? { note: args.note } : {}),
        place: args.place,
        // An older build still names a Kindle copy an `EBOOK`: it is a book.
        book: present({
          ...args.book,
          format: args.book.format === 'ebook' ? 'book' : args.book.format,
        }),
      })
      return match(outcome)
        .with('reported', () => true)
        .with('note-required', () => badUserInput('A report of another problem says what it is'))
        .exhaustive()
    },
  }),
}))
