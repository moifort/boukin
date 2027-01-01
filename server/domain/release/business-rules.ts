import type { AuthorBibliography, AuthorWork } from '~/domain/author/types'
import type { EditionWatch } from '~/domain/awaited-edition/types'
import {
  type CoversFound,
  coverSourceOfAddress,
  isbnsInLanguage,
  languageOfIsbn,
} from '~/domain/book/business-rules'
import { shelfKeyOf } from '~/domain/book/copies'
import {
  type Book,
  type BookFormat,
  type BookLanguage,
  type CoverChoice,
  type CoverUrl,
  DEFAULT_BOOK_LANGUAGE,
  type Isbn13,
  type NarratorName,
} from '~/domain/book/types'
import { announcerOf, lastDayOf } from '~/domain/discovery/business-rules'
import type {
  AuthorWatch,
  ReleaseDescription,
  ReleaseFormat,
  ReleaseSeed,
  SellerName,
  SellerPage,
} from '~/domain/discovery/types'
import { narratorKeyOf } from '~/domain/narrator/primitives'
import type {
  KeptDescription,
  Release,
  ReleaseIdentity,
  ReleaseShown,
  ReleaseView,
  TranslatedEdition,
  TranslationLookup,
} from '~/domain/release/types'
import { seriesIdOf, seriesKeyOf } from '~/domain/series/primitives'
import type { ReleaseDate, SeriesId, SeriesName, VolumeNumber } from '~/domain/series/types'
import type { Language } from '~/domain/shared/language'
import type { AuthorName, BookTitle } from '~/domain/shared/types'
import { slugify } from '~/utils/slug'

/** How long a description with no summary, made before the book was out,
 *  serves before it is asked again: an announced book is described thinly,
 *  and grows a summary once it is out. One with a summary, or made after the
 *  book came out, is kept for good. */
export const DESCRIPTION_KEPT_DAYS = 60

/** The key a release is kept under: the book it is looked for from, by its
 *  title and first author, the format and the language of the edition. Every
 *  reader, every list and every page that shows the same edition converge on
 *  it. */
export const releaseKeyOf = (
  title: string,
  author: string | undefined,
  format: ReleaseFormat,
  language: BookLanguage,
): string => `${shelfKeyOf(title, author)}--${format}--${language}`

/** A book as a page draws it: enough to name its edition. */
export type EditionOfBook = {
  title: BookTitle
  author?: AuthorName
  format: BookFormat
  language: BookLanguage
}

/** The release of the edition a page draws — a book of the library, a
 *  friend's, a recording, a saga's annex volume — under the key every list
 *  showing that edition converges on. */
export const editionIdentityOf = (edition: EditionOfBook): ReleaseIdentity => {
  const format = edition.format === 'audiobook' ? 'audiobook' : 'book'
  return {
    key: releaseKeyOf(edition.title, edition.author, format, edition.language),
    title: edition.title,
    ...(edition.author ? { author: edition.author } : {}),
    originalLanguage: edition.language,
    format,
    language: edition.language,
  }
}

/** The key of the edition a reader's book is drawn under, as the page that
 *  picks its cover names it: a book that records no language is taken in the
 *  default one, as a new book takes its release's cover (`withReleaseCover`). */
export const editionKeyOfBook = (
  book: Pick<Book, 'title' | 'authors' | 'format' | 'language'>,
): string =>
  editionIdentityOf({
    title: book.title,
    ...(book.authors[0] ? { author: book.authors[0] } : {}),
    format: book.format,
    language: book.language ?? DEFAULT_BOOK_LANGUAGE,
  }).key

/** The release as a watch, when the web was ever searched for it. */
export const watchOf = (release: Release | undefined): EditionWatch | undefined =>
  release?.checkedAt ? (release as EditionWatch) : undefined

/** Which shown book a description describes: the original, in its language,
 *  while nobody announced the edition; the edition, by its own title, once
 *  found. A description of the other one no longer serves. */
export const describedFromOf = (seed: Pick<ReleaseSeed, 'title' | 'language'>): string =>
  `${slugify(seed.title)}~${seed.language ?? '-'}`

/** The description kept in the app's language, if it describes the book the
 *  seed shows — stale or not. */
export const keptDescriptionOf = (
  release: Pick<Release, 'descriptions'> | undefined,
  seed: Pick<ReleaseSeed, 'title' | 'language'>,
  appLanguage: Language,
): KeptDescription | undefined => {
  const kept = release?.descriptions?.[appLanguage]
  return kept && kept.describedFrom === describedFromOf(seed) ? kept : undefined
}

/** Whether a kept description still serves as it is: for good once it is
 *  complete — it has a summary — or was made after the book came out, since
 *  asking again only spends a search and may lose what the first answer
 *  found; for `DESCRIPTION_KEPT_DAYS` otherwise, so that an announced book is
 *  described again once it is out. A date known only to the month or the year
 *  counts from its last day. */
export const isDescriptionFresh = (
  kept: Pick<KeptDescription, 'describedAt' | 'description'>,
  now: Date,
  releasedOn?: ReleaseDate,
): boolean =>
  kept.description.book.synopsis !== undefined ||
  (releasedOn !== undefined &&
    kept.describedAt.toISOString().slice(0, 10) > lastDayOf(releasedOn)) ||
  now.getTime() - kept.describedAt.getTime() < DESCRIPTION_KEPT_DAYS * 86_400_000

/** The release as one reader is shown it, in a list and on its page alike: the
 *  cover a reader picked by hand first, then the edition found, then what the app knew of the book, then what its page
 *  described, then the saga the release itself was looked for in. The book stays the one shown — its title, format, edition, saga
 *  and date — whatever the description says. A recording has no pages, and
 *  the ISBN of the print is not its own. */
export const releaseViewOf = (
  shown: ReleaseShown,
  release:
    | Pick<Release, 'descriptions' | 'chosenCover' | 'translation' | 'series' | 'publicRating'>
    | undefined,
  appLanguage: Language,
  now: Date,
): ReleaseView => {
  const { seed, found } = shown
  const kept = keptDescriptionOf(release, seed, appLanguage)
  const described = kept?.description
  const book = described?.book
  const heard = shown.releaseFormat === 'audiobook'
  const translated = translatedEditionShown(shown, release)
  const coverUrl = found?.coverUrl ?? translated?.coverUrl ?? seed.coverUrl
  const date = found?.date ?? seed.releasedOn
  const isbn13 = heard
    ? undefined
    : (found?.isbn13 ?? translated?.isbn13 ?? seed.isbn13 ?? describedIsbnOf(shown, book))
  const storeIsbn13 = storeIsbnOf(shown, translated, book)
  const named =
    translated?.series ??
    shown.series ??
    (book?.series ? { name: book.series.name, volume: book.series.volume } : undefined) ??
    release?.series
  const author = seed.authors[0] ?? book?.authors[0]
  // A recording's description names its own house only where Audible described
  // it, its narrators or running time with it: the model names the printed book's.
  const onAudible = !!described?.narrators?.length || !!described?.durationMinutes
  const publisher = found?.publisher ?? (!heard || onAudible ? book?.publisher : undefined)
  const series =
    named && seriesOfEdition(named, author, heard ? 'audiobook' : seed.format, shown.language)
  return {
    key: shown.key,
    title: translated?.title ?? seed.title,
    originalTitle: shown.originalTitle,
    authors: seed.authors.length > 0 ? seed.authors : (book?.authors ?? []),
    format: seed.format,
    releaseFormat: shown.releaseFormat,
    language: translated
      ? shown.language
      : (shown.drawnLanguage ?? seed.language ?? shown.language),
    editionLanguage: shown.language,
    originalLanguage: shown.originalLanguage,
    state: shown.state,
    watched: shown.watched,
    ...(date ? { date } : {}),
    ...(isbn13 ? { isbn13 } : {}),
    ...(storeIsbn13 ? { storeIsbn13 } : {}),
    ...(found?.asin ? { asin: found.asin } : {}),
    ...(release?.chosenCover ? { chosenCoverUrl: release.chosenCover.url } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    // The reader's photo of the original gives way to the translation's cover.
    ...(shown.coverPath && !translated?.coverUrl ? { coverPath: shown.coverPath } : {}),
    ...(book?.coverUrl ? { describedCoverUrl: book.coverUrl } : {}),
    ...(shown.fallbackCoverUrl ? { fallbackCoverUrl: shown.fallbackCoverUrl } : {}),
    ...(series ? { series } : {}),
    ...(publisher ? { publisher } : {}),
    ...(book?.firstPublishedIn ? { firstPublishedIn: book.firstPublishedIn } : {}),
    ...(book?.synopsis ? { synopsis: book.synopsis } : {}),
    ...((book?.genre ?? seed.genre) ? { genre: book?.genre ?? seed.genre } : {}),
    subgenres: book?.subgenres ?? [],
    ...(!heard && book?.pageCount ? { pageCount: book.pageCount } : {}),
    ...readingOf(found?.narrators, described),
    ...(release?.publicRating ? { publicRating: release.publicRating } : {}),
    described: kept !== undefined && isDescriptionFresh(kept, now, date),
    ...(found ? { found } : {}),
  }
}

/** Who reads a recording, and how long. A title may be sold in several readings,
 *  and its description, shared by all of them, tells the first Audible sells:
 *  the narrators it was found with come first, and a running time told of
 *  another reading is left out. */
const readingOf = (
  found: readonly NarratorName[] | undefined,
  described: Pick<ReleaseDescription, 'narrators' | 'durationMinutes'> | undefined,
): Pick<ReleaseView, 'narrators' | 'durationMinutes'> => {
  const told = described?.narrators ?? []
  const known = new Set((found ?? []).map(narratorKeyOf))
  const isAnotherReading =
    told.length > 0 && known.size > 0 && !told.some((name) => known.has(narratorKeyOf(name)))
  return {
    narrators: told.length > 0 && !isAnotherReading ? [...told] : [...(found ?? [])],
    ...(described?.durationMinutes && !isAnotherReading
      ? { durationMinutes: described.durationMinutes }
      : {}),
  }
}

/** Who announced a release still to come, named on its cover: nobody once it is
 *  out, or while nothing announced it. The house a description names is the
 *  printed book's: a recording's is only the one it was found with. */
export const releaseAnnouncerOf = (
  view: Pick<ReleaseView, 'state' | 'releaseFormat' | 'found' | 'publisher'>,
): string | undefined =>
  view.state === 'announced'
    ? announcerOf(
        view.releaseFormat === 'book'
          ? { ...view.found, publisher: view.publisher }
          : { ...view.found },
        view.releaseFormat,
      )
    : undefined

/** Where a release neither Audible nor Amazon sells is ordered, for a reader of
 *  this language: a store sells by country, and another's page is closed to
 *  them. */
export const releaseSellerOf = (
  view: Pick<ReleaseView, 'found'>,
  language: Language,
): { name: SellerName; url: SellerPage } | undefined => {
  const seller = view.found?.seller
  const url = seller?.pages[language]
  return seller && url ? { name: seller.name, url } : undefined
}

/** The language of the book a description describes: its seed's, or the
 *  edition's when the seed leaves it unsaid — one found, described by its own
 *  title, or a book out in the very language it was written in. */
const describedLanguageOf = ({
  seed,
  found,
  originalLanguage,
  language,
}: ReleaseShown): BookLanguage | undefined =>
  seed.language ?? (found || originalLanguage === language ? language : undefined)

/** The ISBN a description brought, unless its registration group says it is
 *  another language's edition: the model describing a French volume may answer
 *  the original's, which the page would state, and order, as its own. 979-8
 *  says nothing: whoever publishes alone on Amazon gets one, in any language. */
const describedIsbnOf = (
  shown: ReleaseShown,
  described: Pick<ReleaseDescription['book'], 'isbn13'> | undefined,
): Isbn13 | undefined => {
  const isbn13 = described?.isbn13
  if (!isbn13 || isbn13.startsWith('9798')) return isbn13
  const language = describedLanguageOf(shown)
  const published = languageOfIsbn(isbn13)
  return language && published && published !== language ? undefined : isbn13
}

/** The ISBN a printed edition is sold under: the one it was found by, else, once
 *  it is out, its translation's or the one its page's description brought. A
 *  description of the original never sells the translation: it counts only when
 *  the book it describes is the edition itself, and its ISBN of that language's
 *  groups. Nothing for an edition announced or awaited, whose page would order a
 *  book not out yet by an ISBN nobody confirmed. */
const storeIsbnOf = (
  shown: ReleaseShown,
  translated: TranslatedEdition | undefined,
  described: Pick<ReleaseDescription['book'], 'isbn13'> | undefined,
): Isbn13 | undefined => {
  const { seed, found, state, language } = shown
  if (shown.releaseFormat === 'audiobook') return undefined
  if (found?.isbn13) return found.isbn13
  const isAwaited = state === 'unannounced' && (shown.watched || shown.drawnLanguage !== undefined)
  if (state === 'announced' || isAwaited) return undefined
  if (translated?.isbn13) return translated.isbn13
  const isbn13 = seed.isbn13 ?? described?.isbn13
  return describedLanguageOf(shown) === language && isbn13
    ? isbnsInLanguage([isbn13], language)[0]
    : undefined
}

/** The translation a release is drawn as: what a catalogue lists of its book
 *  in the edition's language, while nobody found the edition itself — whose
 *  own title and cover then come first. None when the catalogue lists no
 *  translation, and the original stands in, rightly. */
const translatedEditionShown = (
  shown: Pick<ReleaseShown, 'found'>,
  release: Pick<Release, 'translation'> | undefined,
): TranslatedEdition | undefined => (shown.found ? undefined : release?.translation?.edition)

/** Whether a release's book is looked up in its edition's language: only in
 *  French, the language a free catalogue (the BnF) answers for, and only with
 *  an author to search it by. */
export const wantsTranslation = (identity: Pick<ReleaseIdentity, 'language' | 'author'>) =>
  identity.language === 'fr' && Boolean(identity.author)

/** The language a book was written in, as its translation's catalogue
 *  corrects it: only for a book labelled in the very language its edition is
 *  awaited in — an English novel a draft sent without its language, taken to
 *  be French — and only when the catalogue names it as the original of a
 *  translation. Undefined when there is nothing to correct. */
export const correctedOriginalLanguage = (
  identity: Pick<ReleaseIdentity, 'originalLanguage' | 'language'>,
  translation: Pick<TranslationLookup, 'originalLanguage'> | undefined,
): BookLanguage | undefined => {
  const written = translation?.originalLanguage
  if (!written || identity.originalLanguage !== identity.language) return undefined
  return written !== identity.originalLanguage ? written : undefined
}

/** One book in one language, whatever the format: the releases of its print
 *  and its recording share one lookup of its translation. */
export const translationWorkOf = (
  identity: Pick<ReleaseIdentity, 'title' | 'author' | 'language'>,
): string => `${shelfKeyOf(identity.title, identity.author)}~${identity.language}`

/** The saga a release is a volume of, in the edition shown: its id built from
 *  the name and first author as a scanned volume's would be, in the edition's
 *  format and language, so its page opens that saga's row and page — the
 *  catalogue already built, or built on first sight from that name and author.
 *  The id stays unknown without an author to key it on. */
const seriesOfEdition = (
  series: { seriesId?: SeriesId; name: SeriesName; volume?: VolumeNumber },
  author: string | undefined,
  format: BookFormat,
  language: BookLanguage,
): { seriesId?: SeriesId; name: SeriesName; volume?: VolumeNumber } => {
  if (series.seriesId || !author) return series
  return { ...series, seriesId: seriesIdOf(seriesKeyOf(series.name, author, format), language) }
}

/** The covers a release already knows: the one picked for it, its edition's,
 *  and those its descriptions found, each once. */
export const knownCoversOf = (
  release: Pick<Release, 'chosenCover' | 'found' | 'descriptions'>,
): CoverUrl[] => [
  ...new Set(
    [
      release.chosenCover?.url,
      release.found?.coverUrl,
      ...Object.values(release.descriptions ?? {}).map((kept) => kept?.description.book?.coverUrl),
    ].filter((url): url is CoverUrl => url !== undefined),
  ),
]

/** The cover a list draws for a work it found on its own (an author's watch),
 *  as the work's page draws it: the one a reader picked first, then the one the
 *  page starts from (the bibliography's when it lists the work, the watch's
 *  otherwise), then the one the page's description found, the list's language
 *  first. A watch keeps its works for months, and a cover published since is
 *  known first by the page. */
export const listedCoverOf = (
  release: Pick<Release, 'chosenCover' | 'found' | 'descriptions'> | undefined,
  own: CoverUrl | undefined,
  { listed, language }: { listed?: { coverUrl?: CoverUrl }; language?: BookLanguage } = {},
): CoverUrl | undefined => {
  const descriptions = Object.entries(release?.descriptions ?? {})
  const described = [
    ...descriptions.filter(([kept]) => kept === language),
    ...descriptions.filter(([kept]) => kept !== language),
  ]
    .map(([, kept]) => kept?.description.book?.coverUrl)
    .find((url) => url !== undefined)
  return (
    release?.chosenCover?.url ??
    (listed ? listed.coverUrl : own) ??
    described ??
    release?.found?.coverUrl ??
    own
  )
}

/** The ISBN a release's covers are sought by:its edition's once found, else
 *  the one a description found. A recording has none of its own. */
export const coverIsbnOf = (
  release: Pick<Release, 'format' | 'found' | 'descriptions'>,
): Isbn13 | undefined =>
  release.format === 'audiobook'
    ? undefined
    : (release.found?.isbn13 ??
      Object.values(release.descriptions ?? {}).find((kept) => kept?.description.book?.isbn13)
        ?.description.book?.isbn13)

/** The covers a reader may pick for a release, each image once, the one drawn
 *  now first: what the release knows, then what the sources found by its ISBN
 *  and for its other editions in its language. */
export const releaseCoverChoicesOf = (
  drawn: CoverUrl | undefined,
  known: readonly CoverUrl[],
  found: CoversFound,
): CoverChoice[] => {
  const offered: CoverChoice[] = []
  const seen = new Set<string>()
  const offer = (source: CoverChoice['source'], url: CoverUrl | undefined) => {
    if (!url || seen.has(url)) return
    seen.add(url)
    offered.push({ source, url, current: url === drawn })
  }
  if (drawn) offer(coverSourceOfAddress(drawn), drawn)
  for (const url of known) offer(coverSourceOfAddress(url), url)
  offer('amazon', found.amazon)
  offer('open-library', found.openLibrary)
  offer('web', found.epagine)
  for (const url of found.otherEditions) offer('other-edition', url)
  return offered
}

/** The work of that title among an author's watches — what Home and
 *  Actualités announce of a hearted author — with the format and language it
 *  was looked up in. Undefined when no watch lists it. */
export const watchedWorkOf = (watches: readonly AuthorWatch[], title: BookTitle) => {
  for (const watch of watches) {
    const work = watch.works.find((listed) => listed.title === title)
    if (work) return { work, author: watch.name, format: watch.format, language: watch.language }
  }
  return undefined
}

/** What an author's bibliography offers under this title: a book, or a saga by
 *  its first volume. */
export const offeredWorkOf = (
  bibliography: Pick<AuthorBibliography, 'books' | 'series'>,
  title: BookTitle,
): { coverUrl?: CoverUrl } | undefined =>
  bibliography.books.find((listed) => listed.title === title) ??
  bibliography.series.find((listed) => (listed.firstVolumeTitle ?? listed.name) === title)

/** The release of a work an author's watch found, announced or just out, as
 *  Home and Actualités show it: the edition the watch looked up, the
 *  recording when it is the recordings' watch, whose date is never the book's,
 *  announced until the last day of its date has passed. */
export const watchedWorkReleaseOf = (
  {
    work,
    author,
    authors = author ? [author] : [],
    format,
    language,
  }: Omit<NonNullable<ReturnType<typeof watchedWorkOf>>, 'author'> & {
    author?: AuthorName
    /** Everybody who wrote it, when the watch says so: a narrator's does. */
    authors?: AuthorName[]
  },
  today: string,
): { identity: ReleaseIdentity; shown: ReleaseShown } => {
  const key = releaseKeyOf(work.title, author, format, language)
  const series =
    work.seriesName && work.volume ? { name: work.seriesName, volume: work.volume } : undefined
  return {
    identity: {
      key,
      title: work.title,
      ...(author ? { author } : {}),
      originalLanguage: language,
      ...(series ? { series } : {}),
      format,
      language,
    },
    shown: {
      key,
      seed: {
        title: work.title,
        authors,
        format,
        language,
        ...(work.isbn13 ? { isbn13: work.isbn13 } : {}),
        ...(work.date ? { releasedOn: work.date } : {}),
        ...(work.coverUrl ? { coverUrl: work.coverUrl } : {}),
      },
      originalTitle: work.title,
      originalLanguage: language,
      language,
      releaseFormat: format,
      state: work.date && lastDayOf(work.date) < today ? 'available' : 'announced',
      watched: false,
      found: {
        title: work.title,
        ...(work.date ? { date: work.date } : {}),
        ...(work.isbn13 ? { isbn13: work.isbn13 } : {}),
        ...(work.asin ? { asin: work.asin } : {}),
        ...(work.coverUrl ? { coverUrl: work.coverUrl } : {}),
        ...(work.publisher ? { publisher: work.publisher } : {}),
        ...(work.narrators ? { narrators: work.narrators } : {}),
        ...(work.seller ? { seller: work.seller } : {}),
      },
      ...(work.coverUrl ? { fallbackCoverUrl: work.coverUrl } : {}),
      ...(series ? { series } : {}),
    },
  }
}

/** The release of a book an author's page offers to discover — a book
 *  outside any saga, or the first volume of a saga — as its rail shows it: the edition of the reader's language, or the original for a book
 *  never translated, so its page converges on the same shared description as
 *  any list showing that edition. Out, being in the author's bibliography, and
 *  found as listed — its store page reached by the ISBN listed, else by the one
 *  its page's description brings. */
export const authorWorkReleaseOf = (
  author: AuthorName,
  work: AuthorWork,
  appLanguage: Language,
  saga?: { seriesId: SeriesId; name: SeriesName; volume: VolumeNumber },
  format: 'book' | 'audiobook' = 'book',
): { identity: ReleaseIdentity; shown: ReleaseShown } => {
  const language = work.language ?? appLanguage
  const key = releaseKeyOf(work.title, author, format, language)
  return {
    identity: {
      key,
      title: work.title,
      author,
      originalLanguage: language,
      ...(saga ? { series: { name: saga.name, volume: saga.volume } } : {}),
      format,
      language,
    },
    shown: {
      key,
      seed: {
        title: work.title,
        authors: [author],
        format,
        language,
        ...(work.isbn13 ? { isbn13: work.isbn13 } : {}),
        ...(work.coverUrl ? { coverUrl: work.coverUrl } : {}),
      },
      originalTitle: work.title,
      originalLanguage: language,
      language,
      releaseFormat: format,
      state: 'available',
      watched: false,
      found: { title: work.title, ...(work.isbn13 ? { isbn13: work.isbn13 } : {}) },
      ...(work.coverUrl ? { fallbackCoverUrl: work.coverUrl } : {}),
      ...(saga ? { series: saga } : {}),
    },
  }
}
