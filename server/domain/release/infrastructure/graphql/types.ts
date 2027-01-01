import { AudibleQuery } from '~/domain/audible/query'
import { authorKeyOf } from '~/domain/author/primitives'
import { releaseOnAudible, storeUrlOf } from '~/domain/awaited-edition/business-rules'
import { AwaitedStateEnum } from '~/domain/awaited-edition/infrastructure/graphql/types'
import {
  BookFormatEnum,
  BookLanguageEnum,
  GenreEnum,
} from '~/domain/book/infrastructure/graphql/enums'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import { narratorKeyOf } from '~/domain/narrator/primitives'
import { PublicRatingType } from '~/domain/public-rating/infrastructure/graphql/types'
import { releaseAnnouncerOf, releaseSellerOf, releaseViewOf } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import type { ReleaseShown, ReleaseView } from '~/domain/release/types'
import { builder, type GraphQLContext } from '~/domain/shared/graphql/builder'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'
import { todayOf } from '~/domain/shared/release-date'
import { UserQuery } from '~/domain/user/query'

const ReleaseSeriesType = builder
  .objectRef<NonNullable<ReleaseView['series']>>('ReleaseSeries')
  .implement({
    description: 'The saga a release is a volume of.',
    fields: (t) => ({
      seriesId: t.field({
        type: 'SeriesId',
        nullable: true,
        description: 'Its saga, in the edition shown. Null when only its name is known.',
        resolve: (series) => series.seriesId ?? null,
      }),
      name: t.field({ type: 'SeriesName', resolve: (series) => series.name }),
      volume: t.field({
        type: 'VolumeNumber',
        nullable: true,
        resolve: (series) => series.volume ?? null,
      }),
    }),
  })

const ReleaseSellerType = builder
  .objectRef<NonNullable<ReturnType<typeof releaseSellerOf>>>('ReleaseSeller')
  .implement({
    description: 'A platform or a publishing house a release is ordered from.',
    fields: (t) => ({
      name: t.string({
        description: 'Its name, as the button that opens it says it: « Kobo », « Lizzie ».',
        resolve: (seller) => seller.name,
      }),
      url: t.string({
        description: 'The book’s own page there, read before it was kept.',
        resolve: (seller) => seller.url,
      }),
    }),
  })

/** Its page on Amazon, or on Audible in the store of its language. A view kept
 *  in a read model may predate `storeIsbn13`. */
const ownStoreUrlOf = (view: ReleaseView): string | undefined =>
  storeUrlOf(view.releaseFormat, view.editionLanguage, {
    asin: view.asin,
    isbn13: view.found?.isbn13 ?? view.storeIsbn13,
  })

export const ReleaseType = builder.objectRef<ReleaseView>('Release').implement({
  description:
    'A book the reader does not hold — an edition awaited, an award winner, a discovery, a ' +
    'saga’s volume — as every list and its page show it: one record, shared by every ' +
    'reader, made of what the web found of the edition and what its page described. ' +
    'Nothing is to be merged on the device: a tile and the page it opens draw this.',
  fields: (t) => ({
    key: t.string({
      description: 'The release, whoever shows it: the same book, format and edition.',
      resolve: (view) => view.key,
    }),
    title: t.field({
      type: 'BookTitle',
      description:
        'Its title as shown: the edition’s once found, else its translation’s in the ' +
        'edition’s language when a catalogue lists one, else the original’s.',
      resolve: (view) => view.title,
    }),
    originalTitle: t.field({ type: 'BookTitle', resolve: (view) => view.originalTitle }),
    authors: t.field({ type: ['AuthorName'], resolve: (view) => view.authors }),
    authorKeys: t.field({
      type: ['AuthorKey'],
      description:
        'The key of each author, in the order of `authors`: what opens their page, folded ' +
        'as the author pages are keyed.',
      resolve: (view) => view.authors.map(authorKeyOf),
    }),
    format: t.field({
      type: BookFormatEnum,
      description: 'What the book is: a novel, a manga, a recording.',
      resolve: (view) => view.format,
    }),
    releaseFormat: t.field({ type: ReleaseFormatEnum, resolve: (view) => view.releaseFormat }),
    language: t.field({
      type: BookLanguageEnum,
      description:
        'The language of the book shown: the original’s while nobody announced the edition, ' +
        'the edition’s once found. An awaited edition is always drawn in the language awaited.',
      resolve: (view) => view.language,
    }),
    originalLanguage: t.field({ type: BookLanguageEnum, resolve: (view) => view.originalLanguage }),
    state: t.field({ type: AwaitedStateEnum, resolve: (view) => view.state }),
    watched: t.boolean({
      description: 'Whether the web was ever searched for it.',
      resolve: (view) => view.watched,
    }),
    date: t.string({
      nullable: true,
      description:
        'When it comes out or came out, as precisely as announced: `YYYY`, `YYYY-MM` or ' +
        '`YYYY-MM-DD`. Null until found, and for an edition announced with no date.',
      resolve: (view) => view.date ?? null,
    }),
    isbn13: t.field({ type: 'Isbn13', nullable: true, resolve: (view) => view.isbn13 ?? null }),
    coverUrl: t.string({
      nullable: true,
      description:
        'The edition’s own cover once found, else its translation’s, else the cover of the ' +
        'book shown, else the one its page’s description found.',
      resolve: async (view) => (await ReleaseQuery.coverUrlOf(view)) ?? null,
    }),
    storeUrl: t.string({
      nullable: true,
      description:
        'Where to get it: the recording’s page on the reader’s Audible store, which the ' +
        'Audible app opens on the title, once the store of its language confirmed it, ' +
        'nothing before; the printed edition’s page on Amazon once its ' +
        'ISBN is known, from its watch or, once it is out, from its page’s description.',
      resolve: async (view, _args, { userId }) => {
        const asin = view.releaseFormat === 'audiobook' ? view.asin : undefined
        const own = asin ? await AudibleQuery.recordingUrlOf(userId, asin) : undefined
        return own ?? ownStoreUrlOf(view) ?? null
      },
    }),
    seller: t.field({
      type: ReleaseSellerType,
      nullable: true,
      description:
        'Where to order it when `storeUrl` has nothing: another platform, or the house that ' +
        'publishes it. Null as soon as Audible or Amazon sells it, and while no page of it ' +
        'was found.',
      resolve: async (view, _args, context) =>
        view.asin || ownStoreUrlOf(view)
          ? null
          : (releaseSellerOf(view, await languageOfReader(context)) ?? null),
    }),
    announcer: t.string({
      nullable: true,
      description:
        'Who announced it, as its cover names them while it is still to come: « Audible », ' +
        'another platform, or its publishing house. Null once out, and when nobody is known.',
      resolve: (view) => releaseAnnouncerOf(view) ?? null,
    }),
    series: t.field({
      type: ReleaseSeriesType,
      nullable: true,
      resolve: (view) => view.series ?? null,
    }),
    publisher: t.field({
      type: 'Publisher',
      nullable: true,
      resolve: (view) => view.publisher ?? null,
    }),
    firstPublishedIn: t.field({
      type: 'Year',
      nullable: true,
      resolve: (view) => view.firstPublishedIn ?? null,
    }),
    synopsis: t.field({
      type: 'Synopsis',
      nullable: true,
      resolve: (view) => view.synopsis ?? null,
    }),
    genre: t.field({ type: GenreEnum, nullable: true, resolve: (view) => view.genre ?? null }),
    subgenres: t.field({ type: ['Subgenre'], resolve: (view) => view.subgenres }),
    pageCount: t.field({
      type: 'PageCount',
      nullable: true,
      description: 'Null for a recording.',
      resolve: (view) => view.pageCount ?? null,
    }),
    narrators: t.field({
      type: ['NarratorName'],
      description: 'Who reads the recording, as Audible lists them. Empty for a printed book.',
      resolve: (view) => view.narrators,
    }),
    narratorKeys: t.field({
      type: ['NarratorKey'],
      description:
        'The key of each narrator, in the order of `narrators`: what opens their page, folded ' +
        'as the narrator pages are keyed.',
      resolve: (view) => view.narrators.map(narratorKeyOf),
    }),
    durationMinutes: t.int({
      nullable: true,
      description: 'The recording’s running time, as Audible gives it.',
      resolve: (view) => view.durationMinutes ?? null,
    }),
    publicRating: t.field({
      type: PublicRatingType,
      nullable: true,
      description:
        'What readers make of the book, once looked up and kept on the release: Goodreads’ ' +
        'or Amazon’s rating for a book, Audible’s for a recording. Null until looked up ' +
        '(ask `publicRating` with `releaseKey` once drawn) or when no store rates it.',
      resolve: (view) => view.publicRating ?? null,
    }),
    described: t.boolean({
      description:
        'Whether its page’s description is kept and fresh. False, opening its page asks ' +
        '`describeRelease` for it, which answers this release completed.',
      resolve: (view) => view.described,
    }),
  }),
})

/** A release as the reader is shown it, its document read for the request —
 *  once, whoever asks it — so a list cached for the reader draws the
 *  description its page kept since. */
export const releaseViewFor = async (
  shown: ReleaseShown,
  context: Pick<GraphQLContext, 'event' | 'userId'>,
): Promise<ReleaseView> => {
  const [releases, language, audibleOnly] = await Promise.all([
    ReleaseQuery.viewOverlays([shown.key]),
    languageOfReader(context),
    UserQuery.isAudibleOnly(context.userId),
  ])
  const now = new Date()
  const view = releaseViewOf(shown, releases.get(shown.key), language, now)
  return audibleOnly ? releaseOnAudible(view, todayOf(now)) : view
}
