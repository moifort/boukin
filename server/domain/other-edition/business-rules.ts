import { AUDIBLE_DOMAINS, storeUrlOf } from '~/domain/awaited-edition/business-rules'
import { amazonUrlOf, ISBN_GROUPS, isbnsInLanguage } from '~/domain/book/business-rules'
import { sameAuthor } from '~/domain/book/copies'
import type { OpenLibraryWork } from '~/domain/book/infrastructure/open-library'
import type { Book } from '~/domain/book/types'
import { DEFAULT_BOOK_LANGUAGE } from '~/domain/book/types'
import type { EditionLookup, OtherFormat, SoughtEdition } from '~/domain/other-edition/types'
import type { LibraryEdition } from '~/domain/scan/types'
import { AMAZON_FR_ASSOCIATE_TAG } from '~/domain/shared/amazon-stores'
import { compositeId } from '~/utils/firestore'
import { slugify } from '~/utils/slug'

const DAY_MS = 24 * 60 * 60 * 1000

/** How long a catalogue that could not be asked waits before the next try. */
const UNREACHABLE_KEPT_DAYS = 1

/** How long an edition nobody sells stays so: a recording announced comes
 *  out on its day, and the catalogues are free. */
const ABSENCE_KEPT_DAYS = 7

/** The edition to seek for a reader's book: the recording of a novel, the
 *  printed book of a recording. Nothing for a drawn story, which is not read
 *  aloud, nor for a book without an author, which a title alone would mistake
 *  for its namesakes, nor for a title in an alphabet the fold does not read, nor in a language whose store or ISBNs are
 *  unknown here. */
export const soughtEditionOf = (
  book: Pick<Book, 'title' | 'authors' | 'language' | 'format' | 'series'>,
): SoughtEdition | undefined => {
  const author = book.authors[0]
  if (!author || (book.format !== 'book' && book.format !== 'audiobook')) return undefined
  if (!slugify(book.title) || !slugify(author)) return undefined
  const language = book.language ?? DEFAULT_BOOK_LANGUAGE
  const isCatalogued =
    book.format === 'audiobook' ? ISBN_GROUPS[language] : AUDIBLE_DOMAINS[language]
  if (!isCatalogued) return undefined
  const volume = book.series?.volume
  const isSagaTitle =
    volume !== undefined && slugify(book.series?.name ?? '') === slugify(book.title)
  return {
    title: isSagaTitle && volume !== 1 ? `${book.title} ${volume}` : book.title,
    author,
    language,
    format: book.format === 'audiobook' ? 'book' : 'audiobook',
    isWholeTitle: !isSagaTitle,
  }
}

/** The edition's own key, whoever asks. */
export const lookupKeyOf = (sought: SoughtEdition): string =>
  compositeId(slugify(sought.title), slugify(sought.author), sought.language, sought.format)

/** Whether a lookup still answers: an edition found is found for good. */
export const isLookupFresh = (lookup: EditionLookup, now: Date): boolean => {
  if (lookup.isSold) return true
  const days = lookup.unreachable ? UNREACHABLE_KEPT_DAYS : ABSENCE_KEPT_DAYS
  return now.getTime() - lookup.lookedUpAt.getTime() < days * DAY_MS
}

/** Whether the BnF lists the book printed in French: under its title, its
 *  number included for a volume titled after its saga ("Primal Hunter — 4"),
 *  or as a volume named after its saga ("Chronique du tueur de roi — Le nom du
 *  vent"). */
export const isAmongEditions = (
  editions: readonly Pick<LibraryEdition, 'title' | 'isbn13'>[],
  { title, isWholeTitle }: Pick<SoughtEdition, 'title' | 'isWholeTitle'>,
): boolean => {
  const wanted = slugify(title)
  return editions.some((edition) => {
    if (isbnsInLanguage([edition.isbn13], 'fr').length === 0) return false
    const whole = slugify(edition.title ?? '')
    if (whole === wanted) return true
    return isWholeTitle
      ? (edition.title ?? '').split(' — ').some((part) => slugify(part) === wanted)
      : whole === `${wanted}-1`
  })
}

/** Whether Open Library lists the book printed in its language: a work of that
 *  title and author, with an ISBN of that language and pages to count — a
 *  recording on discs has an ISBN too, and no page. */
export const isAmongWorks = (
  works: readonly OpenLibraryWork[],
  { title, author, language }: Pick<SoughtEdition, 'title' | 'author' | 'language'>,
): boolean => {
  const wanted = slugify(title)
  return works.some(
    (work) =>
      [work.title, work.title.split(':')[0] ?? ''].some((named) => slugify(named) === wanted) &&
      work.authors.some((name) => sameAuthor(name, author)) &&
      work.pageCount !== undefined &&
      isbnsInLanguage(work.isbns, language).length > 0,
  )
}

/** Where the edition found is sold, carrying our Associates tag wherever it
 *  may pay: the recording's page on Audible, tagged on audible.fr; on
 *  amazon.fr, a search on the title and author among the books, which shows
 *  the printings on sale today where the ISBN of a catalogue often names one
 *  long out of print. */
export const buyingUrlOf = (sought: SoughtEdition, lookup: EditionLookup): string | undefined => {
  if (!lookup.isSold) return undefined
  if (sought.format === 'book')
    return amazonUrlOf({
      title: sought.title as Book['title'],
      authors: [sought.author as Book['authors'][number]],
      format: 'book',
    })
  const page = storeUrlOf('audiobook', sought.language, { asin: lookup.asin })
  if (!page) return undefined
  const url = new URL(page)
  if (url.hostname === 'www.audible.fr') url.searchParams.set('tag', AMAZON_FR_ASSOCIATE_TAG)
  return url.href
}

/** Whether the reader already keeps the story in that format: the same title,
 *  however written, by the same author, neither another volume nor another
 *  language. A drawn adaptation is no printed copy of the novel. */
export const isHeldAs = (
  format: OtherFormat,
  book: HeldBook,
  shelf: readonly HeldBook[],
): boolean =>
  shelf.some(
    (copy) =>
      copy.format === format &&
      slugify(copy.title) === slugify(book.title) &&
      sameAuthor(copy.authors[0], book.authors[0]) &&
      agree(copy.language, book.language) &&
      agree(copy.series?.volume, book.series?.volume),
  )

type HeldBook = Pick<Book, 'title' | 'authors' | 'format' | 'language' | 'series'>

/** Two facts that do not contradict each other: one unknown says nothing. */
const agree = <Fact>(left: Fact | undefined, right: Fact | undefined) =>
  left === undefined || right === undefined || left === right

/** What to keep of a new lookup beside the one another request wrote
 *  meanwhile: an edition found is never lost to a catalogue that failed. */
export const lookupToKeep = (
  current: EditionLookup | undefined,
  found: EditionLookup,
): EditionLookup => (current?.isSold && !found.isSold ? current : found)
