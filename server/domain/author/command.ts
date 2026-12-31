import { chunk } from 'lodash-es'
import { keepingCorrections, withCorrection } from '~/domain/author/business-rules'
import * as favoriteRepository from '~/domain/author/infrastructure/favorite-repository'
import { openLibraryPortraitOf } from '~/domain/author/infrastructure/open-library'
import * as repository from '~/domain/author/infrastructure/repository'
import { wikidataPortraitOf } from '~/domain/author/infrastructure/wikidata'
import { portraitOf } from '~/domain/author/infrastructure/wikipedia'
import { AuthorBiography, Nationality } from '~/domain/author/primitives'
import { authorPrompt, bibliographyPrompt } from '~/domain/author/prompts'
import {
  AUTHOR_SCHEMA,
  type AuthorOutput,
  BIBLIOGRAPHY_SCHEMA,
  type BibliographyOutput,
} from '~/domain/author/schemas'
import type {
  Author,
  AuthorBibliography,
  AuthorCorrection,
  AuthorKey,
  AuthorSeries,
  AuthorWork,
} from '~/domain/author/types'
import { isbnsInLanguage } from '~/domain/book/business-rules'
import { BookLanguageValue as BookLanguageOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type { BookLanguage, CoverUrl, Isbn13 } from '~/domain/book/types'
import { SeriesName, VolumeNumber } from '~/domain/series/primitives'
import type { Language } from '~/domain/shared/language'
import { AuthorName, BookTitle, Year } from '~/domain/shared/primitives'
import type { AuthorName as AuthorNameValue, UserId } from '~/domain/shared/types'
import { generate } from '~/system/gemini'
import type { AiStepUsage } from '~/system/gemini/usage'
import { createLogger } from '~/system/logger'
import { isSubscriptionRequired } from '~/system/subscriber-gate'
import { isTimeout } from '~/utils/fetch'
import { isPresent, optionally } from '~/utils/input'

const logger = createLogger('author')

/** An author's photograph: Wikipedia's, whose page is the one the model
 *  named, else Wikidata's, which knows which namesake is the writer and finds
 *  the portrait another language's page shows, else Open Library's, which
 *  keeps writers no Wikimedia project has a photo of. The three are asked at
 *  once, so a miss costs one timeout rather than three in a row. */
const faceOf = async (name: AuthorNameValue, pageTitle?: string) => {
  const [wikipedia, wikidata, openLibrary] = await Promise.all([
    portraitOf(name, pageTitle),
    wikidataPortraitOf(name),
    openLibraryPortraitOf(name),
  ])
  return wikipedia ?? wikidata ?? openLibrary
}

export namespace AuthorCommand {
  /** Heart an author, or take the heart back: the reader's own, whatever
   *  their books say. Answers what is now true. */
  export const setFavorite = async (
    userId: UserId,
    key: AuthorKey,
    favorite: boolean,
    at: Date = new Date(),
  ): Promise<boolean> => {
    if (favorite) await favoriteRepository.save({ userId, authorKey: key, favoritedAt: at })
    else await favoriteRepository.remove(userId, key)
    return favorite
  }

  export const deleteFavoritesOf = (userId: UserId): Promise<void> =>
    favoriteRepository.removeAllByUser(userId)

  /** Write a reader's correction into an author's catalogue, for every reader,
   *  the fields it names marked so that no later catalogue call or portrait
   *  lookup writes over them. An author nobody could describe gets a
   *  catalogue holding the correction alone: the model is never asked about a
   *  miss again, so nothing is lost. */
  export const correct = (
    current: Author | undefined,
    key: AuthorKey,
    name: AuthorNameValue,
    correction: AuthorCorrection,
    at: Date = new Date(),
  ): Promise<Author> =>
    revised(key, (stored) =>
      withCorrection(stored ?? current ?? { key, name, cataloguedAt: at }, correction),
    )

  /** Ask again for the face of an author catalogued without one, by their
   *  name, and store what it says — the portrait, or when it was sought.
   *  Never throws: the page keeps the catalogue it had. */
  export const seekPortrait = async (author: Author): Promise<Author> => {
    if (author.corrected?.includes('portraitUrl')) return author
    const portraitUrl = await faceOf(author.name)
    try {
      // On the entry as it stands: a reader may have corrected it meanwhile.
      return await revised(author.key, (stored) => {
        const current = stored ?? author
        if (current.corrected?.includes('portraitUrl')) return undefined
        return portraitUrl
          ? { ...current, portraitUrl, portraitSoughtAt: undefined }
          : { ...current, portraitSoughtAt: new Date() }
      })
    } catch (error) {
      logger.warn('author portrait not recorded', { error, key: author.key })
      return portraitUrl ? { ...author, portraitUrl } : author
    }
  }

  /** Ask the web about an author and store what it says: one grounded call for
   *  the facts and the bibliography in the reader's language, then Wikipedia for
   *  the portrait, on the page the model named, and Open Library when Wikipedia
   *  has none. The bibliographies of other languages are kept.
   *
   *  Never throws: a page that could not be built shows the reader's own books.
   *  A failure or an answer with no bibliography is remembered as a miss rather
   *  than stored as a catalogue — one would mask the author as known — and no later
   *  opening asks again; the reader's refresh does. A catalogue already stored
   *  is left as it was. `usage` says what the call cost whenever it answered,
   *  stored or not.
   *
   *  A refresh whose portrait lookup comes back empty keeps the portrait the
   *  stored catalogue had: Wikipedia missing a page today must not take the
   *  author's face off a page that showed it. */
  export const catalogueFromWeb = async (
    key: AuthorKey,
    name: AuthorNameValue,
    language: Language,
  ): Promise<{ author?: Author; usage?: AiStepUsage }> => {
    try {
      const { value, usage } = await generate<AuthorOutput>({
        step: 'author',
        parts: [{ text: authorPrompt(name, language) }],
        responseSchema: AUTHOR_SCHEMA,
        grounded: true,
      })
      const biography = optionally(value.biography, AuthorBiography)
      const signedName = optionally(value.name, AuthorName) ?? name
      // A biography alone is no page: the bibliography is what the reader came
      // for, and a catalogue stored without one would never be asked again.
      if (value.series.length === 0 && value.books.length === 0) {
        await repository.saveMiss({ key, missedAt: new Date() })
        return { usage }
      }
      const [foundPortrait, bibliography] = await Promise.all([
        faceOf(signedName, value.wikipediaTitle ?? undefined),
        bibliographyOf(value, signedName, language),
      ])
      if (bibliography.series.length === 0 && bibliography.books.length === 0) {
        await repository.saveMiss({ key, missedAt: new Date() })
        return { usage }
      }
      // Built on the entry as it stands when written, not as the page read it
      // before the call: a correction made meanwhile is kept.
      const author = await revised(key, (previous) => {
        const portraitUrl = foundPortrait ?? previous?.portraitUrl
        const built: Author = {
          key,
          name: signedName,
          nationality: optionally(value.nationality, Nationality),
          birthYear: optionally(value.birthYear, Year),
          deathYear: optionally(value.deathYear, Year),
          biography,
          portraitUrl,
          portraitSoughtAt: portraitUrl ? undefined : new Date(),
          bibliographies: { ...previous?.bibliographies, [language]: bibliography },
          cataloguedAt: new Date(),
        }
        return keepingCorrections(built, previous)
      })
      return { author, usage }
    } catch (error) {
      // A caller without Premium was refused before anything was asked: no miss is
      // remembered, since the author is shared and a subscriber's opening must still ask.
      if (isSubscriptionRequired(error)) return {}
      logger.error('author catalogue generation failed', { error, key })
      await repository
        .saveMiss({ key, missedAt: new Date() })
        .catch((missError) => logger.warn('author miss not recorded', { error: missError, key }))
      return {}
    }
  }

  /** Ask the web for an author's works as readers of another language find
   *  them, the face and the facts being already known: one grounded call, its
   *  covers looked up for that language's editions. Stored beside the
   *  bibliographies of the other languages, for every reader of this one.
   *
   *  Never throws. A failure or an empty answer is stored as an empty
   *  bibliography, so no later opening waits on the same call; the reader's
   *  refresh asks again. Answers the author as now stored — unchanged for a
   *  caller without Premium, who was refused before anything was asked. */
  export const bibliographyFromWeb = async (
    author: Author,
    language: Language,
  ): Promise<{ author: Author; usage?: AiStepUsage }> => {
    let answered: { value: BibliographyOutput; usage?: AiStepUsage } | undefined
    try {
      answered = await generate<BibliographyOutput>({
        step: 'author-bibliography',
        parts: [{ text: bibliographyPrompt(author.name, language) }],
        responseSchema: BIBLIOGRAPHY_SCHEMA,
        grounded: true,
      })
    } catch (error) {
      if (isSubscriptionRequired(error)) return { author }
      logger.error('author bibliography generation failed', { error, key: author.key })
    }
    const bibliography = answered
      ? await bibliographyOf(answered.value, author.name, language)
      : { series: [], books: [], cataloguedAt: new Date() }
    try {
      const stored = await revised(author.key, (current) => {
        const base = current ?? author
        return {
          ...base,
          bibliographies: { ...base.bibliographies, [language]: bibliography },
        }
      })
      return { author: stored, usage: answered?.usage }
    } catch (error) {
      logger.warn('author bibliography not recorded', { error, key: author.key })
      return {
        author: {
          ...author,
          bibliographies: { ...author.bibliographies, [language]: bibliography },
        },
        usage: answered?.usage,
      }
    }
  }

  /** One language's bibliography as the model listed it, each entry with its
   *  cover. */
  const bibliographyOf = async (
    value: BibliographyOutput,
    author: AuthorNameValue,
    language: Language,
  ): Promise<AuthorBibliography> => {
    const lookup: CoverLookup = { author, language, unreachable: false }
    const [series, books] = await Promise.all([
      withCovers(value.series.map((raw) => parsedSeries(raw, language)).filter(isPresent), lookup),
      withCovers(value.books.map((raw) => parsedWork(raw, language)).filter(isPresent), lookup),
    ])
    return { series, books, cataloguedAt: new Date() }
  }

  /** A saga or a book as the model listed it, with what its cover is looked up
   *  by: the edition's ISBN, its title and language, and the original title for
   *  a book never translated. */
  type Listed<T> = {
    entry: T
    title: string
    originalTitle: string
    language?: BookLanguage
    isbn13?: Isbn13
    /** Who wrote it, when the list is not one author's: a narrator's recordings. */
    author?: AuthorNameValue
  }

  /** An ISBN the model gave, kept only when it belongs to the language's ISBN
   *  groups: a model asked for the French edition's often gives the original's. */
  const isbnIn = (raw: string | null | undefined, language: BookLanguage): Isbn13 | undefined =>
    raw ? isbnsInLanguage([raw.replaceAll(/[^0-9X]/gi, '')], language)[0] : undefined

  const parsedSeries = (
    raw: BibliographyOutput['series'][number],
    language: Language,
  ): Listed<AuthorSeries> | undefined => {
    const name = optionally(raw.name, SeriesName)
    if (!name) return undefined
    const firstVolumeTitle = optionally(raw.firstVolumeTitle, BookTitle)
    const firstVolumeOriginalTitle = optionally(raw.firstVolumeOriginalTitle, BookTitle)
    return {
      entry: {
        name,
        volumeCount: optionally(raw.volumeCount, VolumeNumber),
        firstVolumeTitle,
        firstVolumeOriginalTitle,
      },
      title: firstVolumeTitle ?? name,
      originalTitle: firstVolumeOriginalTitle ?? firstVolumeTitle ?? name,
      // A saga lists no language: its first volume is taken to be in the
      // bibliography's, unless the model gave its original title alone.
      language,
      isbn13: isbnIn(raw.firstVolumeIsbn13, language),
    }
  }

  const parsedWork = (
    raw: BibliographyOutput['books'][number],
    language: Language,
  ): Listed<AuthorWork> | undefined => {
    const title = optionally(raw.title, BookTitle)
    if (!title) return undefined
    const originalTitle = optionally(raw.originalTitle, BookTitle)
    const editionLanguage = optionally(raw.language?.trim().toLowerCase(), BookLanguageOf)
    const isbn13 = isbnIn(raw.isbn13, editionLanguage ?? language)
    return {
      entry: {
        title,
        originalTitle: originalTitle && originalTitle !== title ? originalTitle : undefined,
        publishedIn: optionally(raw.publishedIn, Year),
        language: editionLanguage,
        isbn13,
      },
      title,
      originalTitle: originalTitle ?? title,
      language: editionLanguage,
      isbn13,
    }
  }

  /** Each work with the cover of the edition it names, looked up as an
   *  author's bibliography's are, by its own author: a narrator's recordings,
   *  read for `language`'s readers. */
  export const withEditionCovers = <T extends AuthorWork & { author: AuthorNameValue }>(
    works: readonly T[],
    language: Language,
  ): Promise<T[]> => {
    const [first] = works
    if (!first) return Promise.resolve([])
    return withCovers(
      works.map((work) => ({
        entry: work,
        title: work.title,
        originalTitle: work.originalTitle ?? work.title,
        language: work.language,
        isbn13: work.isbn13,
        author: work.author,
      })),
      { author: first.author, language, unreachable: false },
    )
  }

  /** Open Library throttles a burst: a prolific author's forty books are asked
   *  for a few at a time rather than all at once. */
  const COVER_LOOKUPS_AT_ONCE = 5

  /** One bibliography's cover lookups, shared by its sagas and its books. */
  type CoverLookup = { author: AuthorNameValue; language: Language; unreachable: boolean }

  /** The cover of the edition an entry names, looked up once, when the
   *  bibliography is built, so no opening waits on it. By the edition's ISBN
   *  first; else, for an edition in the reader's language, through the ISBNs
   *  Open Library files in that language; else, for a book never translated,
   *  by its original title. A translated book whose edition shows no cover
   *  keeps the placeholder rather than the original's. */
  const coverOf = async (
    listed: Listed<unknown>,
    lookup: CoverLookup,
  ): Promise<CoverUrl | undefined> => {
    const language = listed.language ?? lookup.language
    const author = listed.author ?? lookup.author
    const cover = await BookQuery.coverOfBook({
      isbn13: listed.isbn13,
      title: listed.title,
      author,
      language,
    })
    if (cover || language === lookup.language || lookup.unreachable) return cover
    return BookQuery.coverByTitle(listed.originalTitle, author)
  }

  /** Each entry with its cover. The first failed title search ends them all.
   *  Open Library fails in bursts — ten searches timing out in the same
   *  second — and the page waits on this: every further slice would cost the
   *  reader three more seconds for covers that will not come. The entries
   *  left keep the placeholder, and the burst is one warning rather than one
   *  per book. */
  const withCovers = async <T extends { coverUrl?: CoverUrl }>(
    listed: readonly Listed<T>[],
    lookup: CoverLookup,
  ): Promise<T[]> => {
    const covered: T[] = []
    for (const slice of chunk(listed, COVER_LOOKUPS_AT_ONCE)) {
      const found = await Promise.allSettled(slice.map((entry) => coverOf(entry, lookup)))
      const failure = found.find((result) => result.status === 'rejected')
      if (failure && !lookup.unreachable) {
        lookup.unreachable = true
        // Running out of time is the cutoff doing its job, not a failure to look into.
        if (isTimeout(failure.reason))
          logger.info('Open Library title search timed out', { typed: { author: lookup.author } })
        else
          logger.warn('Open Library title search failed', {
            error: failure.reason,
            typed: { author: lookup.author },
          })
      }
      covered.push(
        ...slice.map(({ entry }, index) => {
          const result = found[index]
          const coverUrl = result?.status === 'fulfilled' ? result.value : undefined
          return coverUrl ? { ...entry, coverUrl } : entry
        }),
      )
    }
    return covered
  }
}

/** The entry as `revise` left it, written on the one stored. */
const revised = async (
  key: AuthorKey,
  revise: (current: Author | undefined) => Author | undefined,
): Promise<Author> => {
  const author = await repository.revise(key, revise)
  if (!author) throw new Error('an author just written is missing')
  return author
}
