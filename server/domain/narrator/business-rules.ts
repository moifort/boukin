import { PORTRAIT_RETRY_DAYS, shelvedPeopleOf, titleKeyOf } from '~/domain/author/business-rules'
import { type InSeries, titlesKeptOf } from '~/domain/book/copies'
import type { BookFormat, Isbn13, NarratorName } from '~/domain/book/types'
import { narratorKeyOf } from '~/domain/narrator/primitives'
import type {
  Narrator,
  NarratorKey,
  NarratorRecording,
  RecordingNotHeld,
  ShelvedNarrator,
} from '~/domain/narrator/types'
import { seriesIdOf, seriesKeyOf } from '~/domain/series/primitives'
import type { SagaKey } from '~/domain/series/types'
import type { Language } from '~/domain/shared/language'
import { Count } from '~/domain/shared/primitives'

type NarratedBook = {
  title: string
  format: BookFormat
  narrators?: NarratorName[]
  series?: { saga: SagaKey }
  rating?: number
  favorite?: boolean
  addedAt: Date
  startedAt?: Date
  finishedAt?: Date
}

type SagaOpinion = { seriesId: SagaKey; rating?: number; favorite?: boolean }

/** Every narrator the library holds a recording of, with what the reader made
 *  of those recordings and of the sagas heard they belong to — counted as an
 *  author's are. Only recordings name one: a narrator left on a book that is
 *  no longer an audiobook reads nothing. */
export const shelvedNarratorsOf = <Book extends NarratedBook>(
  books: readonly Book[],
  opinions: readonly SagaOpinion[],
): ShelvedNarrator<Book>[] =>
  shelvedPeopleOf(
    books.filter((book) => book.format === 'audiobook'),
    opinions,
    (book) => book.narrators ?? [],
    narratorKeyOf,
  )

/** A narrator the reader holds nothing of, as a friend's recording names one:
 *  the name, and nothing of the reader's. Null unless the name folds into the
 *  key, so a page is never drawn for somebody else. */
export const unshelvedNarratorOf = <Book>(
  key: NarratorKey,
  name: NarratorName,
  now: Date,
): ShelvedNarrator<Book> | undefined =>
  narratorKeyOf(name) === key
    ? { key, name, books: [], seriesIds: [], shelvedAt: now, favoriteCount: Count(0) }
    : undefined

/** Whether a reader wrote by hand something of who the narrator is: a face
 *  set alone says nothing of them, and leaves the model to describe them. */
const isDescribedByHand = (known: Narrator): boolean =>
  Boolean(known.corrected?.some((field) => field !== 'portraitUrl'))

/** Whether the model is to be asked who a narrator is: never once described,
 *  nor described by a reader's hand, and not a month after it failed on them —
 *  every opening would otherwise wait on the same grounded call. A face set by
 *  hand is no description: the model is still asked, and the face is kept. */
export const isWorthDescribing = (known: Narrator | undefined, now: Date): boolean => {
  if (!known) return true
  if (known.cataloguedAt || isDescribedByHand(known)) return false
  if (!known.missedAt) return true
  return now.getTime() - known.missedAt.getTime() >= PORTRAIT_RETRY_DAYS * 86_400_000
}

/** Whether the page has anything to say of who the narrator is: described by
 *  the model, or by a reader's hand. */
export const isDescribed = (known: Narrator | undefined): known is Narrator =>
  Boolean(known && (known.cataloguedAt || isDescribedByHand(known)))

/** A narrator's recordings the reader holds in no language and no format —
 *  matched on the ISBN, the title or the original title — nor any book of
 *  the saga of. Each saga keyed on the edition heard, in the language it was
 *  read in. */
export const recordingsNotHeldOf = (
  recordings: readonly NarratorRecording[],
  held: readonly ({ title: string; isbn13?: Isbn13 } & InSeries)[],
  language: Language,
): RecordingNotHeld[] => {
  const titles = new Set(held.flatMap(titlesKeptOf).map(titleKeyOf))
  const isbns = new Set(held.flatMap((book) => (book.isbn13 ? [book.isbn13] : [])))
  const sagas = new Set(held.flatMap((book) => (book.series ? [titleKeyOf(book.series.name)] : [])))
  const isHeld = (recording: NarratorRecording) =>
    (recording.isbn13 !== undefined && isbns.has(recording.isbn13)) ||
    [recording.title, recording.originalTitle].some(
      (title) => title !== undefined && titles.has(titleKeyOf(title)),
    ) ||
    (recording.series !== undefined && sagas.has(titleKeyOf(recording.series.name)))
  const seen = new Set<string>()
  return recordings
    .filter((recording) => {
      const key = titleKeyOf(recording.title)
      if (isHeld(recording) || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map(({ series, ...recording }) =>
      series
        ? {
            ...recording,
            series: {
              ...series,
              id: seriesIdOf(
                seriesKeyOf(series.name, recording.author, 'audiobook'),
                recording.language ?? language,
              ),
            },
          }
        : recording,
    )
}
