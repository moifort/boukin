import { openLibraryWorksAsked } from '~/domain/book/infrastructure/open-library'
import { BookQuery } from '~/domain/book/query'
import type { BookId } from '~/domain/book/types'
import { DiscoveryUseCase } from '~/domain/discovery/use-case'
import {
  buyingUrlOf,
  isAmongEditions,
  isAmongWorks,
  isHeldAs,
  isLookupFresh,
  lookupKeyOf,
  lookupToKeep,
  soughtEditionOf,
} from '~/domain/other-edition/business-rules'
import * as repository from '~/domain/other-edition/infrastructure/repository'
import type { EditionLookup, OtherEdition, SoughtEdition } from '~/domain/other-edition/types'
import { bnfEditionsAsked } from '~/domain/scan/infrastructure/bnf'
import type { UserId } from '~/domain/shared/types'

/** What the catalogues answer of an edition: free, no model. */
const lookedUp = async (
  sought: SoughtEdition,
  now: Date,
): Promise<Pick<EditionLookup, 'isSold' | 'asin' | 'unreachable'>> => {
  if (sought.format === 'audiobook') {
    const { title, author, language, isWholeTitle } = sought
    const recording = await DiscoveryUseCase.recordingToBuy(
      title,
      author,
      language,
      isWholeTitle,
      now.toISOString().slice(0, 10),
    )
    if (recording === 'unreachable') return { isSold: false, unreachable: true }
    if (recording === 'unknown') return { isSold: false }
    return { isSold: true, asin: recording.asin }
  }
  // The legal deposit first for a French book, which Open Library often lacks.
  const editions = sought.language === 'fr' ? await bnfEditionsAsked(sought) : []
  if (editions !== 'unreachable' && isAmongEditions(editions, sought)) return { isSold: true }
  const works = await openLibraryWorksAsked(sought)
  if (works !== 'unreachable' && isAmongWorks(works, sought)) return { isSold: true }
  return editions === 'unreachable' || works === 'unreachable'
    ? { isSold: false, unreachable: true }
    : { isSold: false }
}

/** The lookup of an edition: the one kept while it is fresh, else the
 *  catalogues asked and their answer kept for every reader. */
const lookupOf = async (sought: SoughtEdition, now: Date): Promise<EditionLookup> => {
  const key = lookupKeyOf(sought)
  const kept = await repository.findBy(key)
  if (kept && isLookupFresh(kept, now)) return kept
  const lookup = { key, lookedUpAt: now, ...(await lookedUp(sought, now)) }
  return repository.revise(key, (current) => lookupToKeep(current, lookup))
}

export namespace OtherEditionUseCase {
  /** Where the reader may buy their book in the other format: its recording on
   *  Audible, or the printed book on Amazon for a recording. Undefined when
   *  nobody sells it, when they hold it already, or when the book is not
   *  theirs. Asked by the page once open, so it never waits on a catalogue. */
  export const of = async (
    userId: UserId,
    bookId: BookId,
    now = new Date(),
  ): Promise<OtherEdition | undefined> => {
    const shelf = await BookQuery.shelf(userId)
    const book = shelf.find(({ id }) => id === bookId)
    const sought = book && soughtEditionOf(book)
    if (!sought || isHeldAs(sought.format, book, shelf)) return undefined
    const lookup = await lookupOf(sought, now)
    const url = buyingUrlOf(sought, lookup)
    // The very recording, which Audible titles otherwise: "Le Nom du Vent 1".
    if (!url || (lookup.asin && shelf.some(({ audibleAsin }) => audibleAsin === lookup.asin)))
      return undefined
    return {
      store: sought.format === 'audiobook' ? 'audible' : 'amazon',
      url,
      takesFormat: shelf.some(({ format }) => format === sought.format),
    }
  }
}
