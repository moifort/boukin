import type { Firestore } from 'firebase-admin/firestore'
import {
  goodreadsWordsOf,
  isLookupFresh,
  isRatedByEnough,
  mostRatedOf,
  namedInFull,
  namesVolume,
  ofItsVolume,
  opensOnSaga,
  ratingKeyOf,
  recognisedBy,
  searchWordsOf,
  writtenBy,
} from '~/domain/public-rating/business-rules'
import {
  FALLBACK_STORE,
  searchAmazon,
  storeOf,
} from '~/domain/public-rating/infrastructure/amazon-search'
import {
  audibleOf,
  FALLBACK_AUDIBLE,
  searchAudible,
} from '~/domain/public-rating/infrastructure/audible-search'
import { searchGoodreads } from '~/domain/public-rating/infrastructure/goodreads-search'
import * as repository from '~/domain/public-rating/infrastructure/repository'
import type {
  PublicRating,
  RatedBook,
  RatingLookup,
  RatingSource,
  SearchedBook,
} from '~/domain/public-rating/types'
import { db } from '~/system/firebase'

const inFlightLookups = new WeakMap<Firestore, Map<string, Promise<RatingLookup>>>()

const inFlightOf = (): Map<string, Promise<RatingLookup>> => {
  const instance = db()
  let map = inFlightLookups.get(instance)
  if (!map) {
    map = new Map()
    inFlightLookups.set(instance, map)
  }
  return map
}

export namespace PublicRatingUseCase {
  /** What readers make of a book, as Goodreads' readers rate it — a recording
   *  as Audible's listeners do, the book's readers standing in when Audible
   *  sells none of that title: read off the shared lookup while it is fresh,
   *  the sources asked otherwise. Amazon stands in when Goodreads rates no such
   *  book of that author, by too few readers, or could not be asked: the store
   *  of the book's language first, amazon.com after, each searched with the
   *  whole title, then with its main title when it carries a subtitle. Free:
   *  public search pages, no model. Undefined when nobody rated it. */
  export const ratingOf = async (
    book: RatedBook,
    now = new Date(),
  ): Promise<PublicRating | undefined> => (await lookupOf(book, now)).rating

  /** The lookup `ratingOf` answers from, which also says whether the sources
   *  could be asked: what tells a book nobody rated from one nobody could
   *  look up. `retriesUnreachable` asks again at once a book the sources could
   *  not be asked about, rather than the next day: for a pass that runs once a
   *  month. */
  export const lookupOf = async (
    book: RatedBook,
    now = new Date(),
    retriesUnreachable = false,
  ): Promise<RatingLookup> => {
    const key = ratingKeyOf(book)
    const inFlight = inFlightOf()
    const existing = inFlight.get(key)
    if (existing) return existing
    const promise = (async () => {
      const kept = await repository.findBy(key)
      if (kept && isLookupFresh(kept, now) && !(retriesUnreachable && kept.unreachable)) return kept
      const lookup = await lookedUp(book, now)
      // A store that could not be asked keeps the rating known before, if any.
      const saved: RatingLookup = lookup.unreachable
        ? { ...lookup, rating: lookup.rating ?? kept?.rating }
        : lookup
      await repository.save(saved)
      return saved
    })().finally(() => {
      if (inFlight.get(key) === promise) inFlight.delete(key)
    })
    inFlight.set(key, promise)
    return promise
  }

  /** What the sources answer of a book now, nothing read nor kept: what
   *  `ratingOf` saves, and what the nightly catch-up of missing ratings
   *  (`scripts/missing-ratings.ts`) asks again. */
  export const lookedUp = async (book: RatedBook, now: Date): Promise<RatingLookup> => {
    const key = ratingKeyOf(book)
    const words = searchWordsOf(book)
    // Whether a source that might rate the book could not be asked.
    let missed = false
    // Whether the title opens on its saga's name, which Goodreads tells best:
    // asked before Audible for a title that names a volume, and taken for a saga
    // when it could not say, a rating being kept for good on the book.
    let isSaga = false
    let asked: Promise<SearchedBook[] | 'unreachable'> | undefined
    const askGoodreads = () => {
      asked ??= onGoodreads(book)
      return asked
    }
    const learnSaga = (results: SearchedBook[] | 'unreachable') => {
      isSaga ||=
        results === 'unreachable' ? namesVolume(book.title) : opensOnSaga(results, book.title)
    }
    if (book.audio && namesVolume(book.title)) learnSaga(await askGoodreads())
    // The first source to rate the book, asked one after the other.
    const firstRating = async (
      source: RatingSource,
      searches: (() => Promise<SearchedBook[] | 'unreachable'>)[],
    ): Promise<PublicRating | undefined> => {
      for (const search of searches) {
        const results = await search()
        if (results !== 'unreachable' || source === 'goodreads') learnSaga(results)
        if (results === 'unreachable') {
          missed = true
          continue
        }
        const rating = mostRatedOf(
          ofItsVolume(results, book.title, isSaga),
          book.title,
          book.author,
        )
        if (rating) return { ...rating, source }
      }
      return undefined
    }

    const listeners = book.audio
      ? await firstRating(
          'audible',
          [...new Set([audibleOf(book.language), FALLBACK_AUDIBLE])].flatMap((domain) =>
            words.map((each) => () => searchAudible(domain, each, book.language)),
          ),
        )
      : undefined
    if (listeners) return { key, lookedUpAt: now, rating: listeners }

    const goodreads = await firstRating('goodreads', [askGoodreads])
    if (goodreads && isRatedByEnough(goodreads)) return { key, lookedUpAt: now, rating: goodreads }

    // Amazon's few votes stand in for a day, not for good, when Goodreads was
    // the one that could not be asked.
    const isStandIn = missed
    const amazon = await firstRating(
      'amazon',
      [...new Set([storeOf(book.language), FALLBACK_STORE])].flatMap((store) =>
        words.map((each) => () => searchAmazon(store, each)),
      ),
    )
    const rating = amazon ?? goodreads
    if (rating)
      return { key, lookedUpAt: now, rating, ...(isStandIn ? { unreachable: true as const } : {}) }
    return { key, lookedUpAt: now, ...(missed ? { unreachable: true } : {}) }
  }

  /** The books of that author Goodreads finds, its searches asked at once and
   *  put together. None without an author to recognise: a study guide could not
   *  be told from the book. Unreachable as soon as one search is: the others
   *  may have met another volume, or the study guides alone. */
  const onGoodreads = async (book: RatedBook): Promise<SearchedBook[] | 'unreachable'> => {
    if (!recognisedBy(book.author)) return []
    const answers = await Promise.all(goodreadsWordsOf(book).map(searchGoodreads))
    const found = answers.flatMap((answer) => (answer === 'unreachable' ? [] : answer))
    if (answers.includes('unreachable')) return 'unreachable'
    return namedInFull(writtenBy(found, book.author), book.title)
  }
}
