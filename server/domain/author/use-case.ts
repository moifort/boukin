import { match } from 'ts-pattern'
import { AdminCommand } from '~/domain/admin/command'
import {
  bibliographyIn,
  heartedOnly,
  holdsOnlyAFace,
  inActivityOrder,
  inAuthorOrder,
  inNameOrder,
  inPageOrder,
  isPortraitWorthSeeking,
  matchingAuthorFilter,
  mayRecatalogue,
  shelvedAuthorsOf,
  standaloneBooksOf,
  unshelvedAuthorOf,
  worksNotHeldOf,
} from '~/domain/author/business-rules'
import { AuthorCommand } from '~/domain/author/command'
import { AuthorQuery } from '~/domain/author/query'
import type {
  Author,
  AuthorBibliography,
  AuthorCorrection,
  AuthorKey,
  AuthorWork,
  PortraitChoice,
  PortraitUrl,
  ShelvedAuthor,
} from '~/domain/author/types'
import { CoverUrl } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type { Book } from '~/domain/book/types'
import { CatalogueCorrectionCommand } from '~/domain/catalogue-correction/command'
import { SeriesOpinionQuery } from '~/domain/series-opinion/query'
import { type FollowedSeries, SeriesUseCase } from '~/domain/series/use-case'
import type { Language } from '~/domain/shared/language'
import { pageAfter } from '~/domain/shared/page'
import type { AuthorName, UserId } from '~/domain/shared/types'
import type { AiStepUsage } from '~/system/gemini/usage'
import { createLogger } from '~/system/logger'

const logger = createLogger('author')

/** How the Authors tab lists its rows: the hearted ones alone, by name, or
 *  the ones read most recently first. */
export type AuthorOrder = 'loved' | 'name' | 'recent'

/** An author of the Authors tab: what the library says, and the portrait once
 *  somebody has opened their page. `favorite` is the reader's own heart on the
 *  author, apart from the hearts their books and sagas carry. */
export type FollowedAuthor = ShelvedAuthor<Book> & { portraitUrl?: PortraitUrl; favorite?: boolean }

/** Everything an author's page draws, in one answer: what the world knows of
 *  them, and what the reader holds and thinks of their work. */
export type AuthorPage = {
  author: FollowedAuthor
  /** Null when the model could not describe the author: the page still shows
   *  the reader's own books, and only a refresh asks again. */
  catalogue: Author | undefined
  /** Nobody has described the author yet, and the page would not wait for the
   *  model: it draws the reader's books, and asks again for the catalogue. */
  awaitingCatalogue: boolean
  /** The reader's sagas of this author, read into first. */
  sagas: FollowedSeries[]
  /** The reader's books of this author outside any saga, read first. */
  books: Book[]
  /** The author's works as readers of the reader's language find them.
   *  Absent while it awaits the model, as `awaitingCatalogue` says. */
  bibliography: AuthorBibliography | undefined
  /** The bibliography's books outside any saga the reader does not hold,
   *  published in the reader's language: an untranslated one is left out. */
  booksNotHeld: AuthorWork[]
}

/** What is stored of an author, and what the model would be asked next. */
type StoredCatalogue = { known?: Author; next?: 'catalogue' | 'bibliography' }

export namespace AuthorUseCase {
  /** One page of the Authors tab, the authors the reader hearted alone — or in
   *  alphabetical order, as a contact list, when `order` is `name`, or the most
   *  recently shelved first when it is `recent` — narrowed
   *  to those with a heart when `favorite` is set.
   *
   *  Which authors a page holds depends on the books and the opinions alone —
   *  one scan each, shared with the rest of the request. Only the page's own
   *  author catalogues are read, in one getAll, for their portraits. */
  export const followedPage = async (
    userId: UserId,
    page: { limit: number; after?: string; offset?: number },
    filter: { favorite?: boolean },
    order: AuthorOrder = 'loved',
  ): Promise<{ items: FollowedAuthor[]; hasMore: boolean; endCursor: string | null }> => {
    const [shelved, hearted] = await Promise.all([
      shelvedAuthors(userId),
      AuthorQuery.favoriteKeys(userId),
    ])
    const matching = matchingAuthorFilter(shelved, filter, hearted)
    const ranked = match(order)
      .with('name', () => inNameOrder(matching))
      .with('recent', () => inActivityOrder(matching))
      .with('loved', () => heartedOnly(inAuthorOrder(matching), hearted))
      .exhaustive()
    const { items, ...rest } = pageAfter(ranked, page, (author) => author.key)
    return { items: await withPortraits(items, userId), ...rest }
  }

  /** The authors of the books `keep` keeps, the one shelved last first, as
   *  many as `limit`, with their portraits: the Library tab's rail of authors,
   *  narrowed to its format or genre. The catalogues of those alone are read. */
  export const recent = async (
    userId: UserId,
    keep: (book: Book) => boolean,
    limit: number,
  ): Promise<FollowedAuthor[]> => {
    const [books, opinions] = await Promise.all([
      BookQuery.shelf(userId),
      SeriesOpinionQuery.all(userId),
    ])
    const authors = inActivityOrder(shelvedAuthorsOf(books.filter(keep), opinions))
    return withPortraits(authors.slice(0, limit), userId)
  }

  /** An author's page, their catalogue built the first time anybody opens it:
   *  one grounded call and a Wikipedia lookup, paid once for everyone, from the
   *  name the reader's books give. Its works are those of the reader's
   *  language: the first reader of another language to open it pays one more
   *  grounded call, for that language's bibliography alone.
   *
   *  An author the reader holds no book of is built from the name `offered`,
   *  as Découvrir offers one a friend loves: everything of theirs is then
   *  something to add. Null without it, or when it names somebody else. */
  export const page = async (
    userId: UserId,
    key: AuthorKey,
    language: Language,
    offered?: AuthorName,
    { waitForCatalogue = true }: { waitForCatalogue?: boolean } = {},
  ): Promise<AuthorPage | undefined> => {
    const shelved =
      (await shelvedAuthors(userId)).find((author) => author.key === key) ??
      (offered ? unshelvedAuthorOf<Book>(key, offered, new Date()) : undefined)
    if (!shelved) return undefined
    const [stored, sagas] = await Promise.all([
      storedCatalogueOf(shelved, language),
      SeriesUseCase.followedAmong(userId, new Set(shelved.seriesIds)),
    ])
    const catalogue =
      waitForCatalogue && stored.next ? await askedCatalogueOf(shelved, language, stored) : stored
    const author = catalogue.next === 'catalogue' ? undefined : catalogue.known
    const bibliography = author ? bibliographyIn(author, language) : undefined
    const hearted = await AuthorQuery.favoriteKeys(userId)
    return {
      // A face set by hand is drawn before the catalogue is built.
      author: {
        ...shelved,
        portraitUrl: catalogue.known?.portraitUrl,
        favorite: hearted.has(key),
      },
      catalogue: author,
      awaitingCatalogue: catalogue.next !== undefined,
      sagas: inPageOrder(sagas),
      books: standaloneBooksOf(shelved.books),
      bibliography,
      booksNotHeld: bibliography
        ? worksNotHeldOf(bibliography, shelved.books).filter(
            (work) => (work.language ?? language) === language,
          )
        : [],
    }
  }

  /** Every author the reader holds a book of, with what they made of them:
   *  what Découvrir watches. The books and the opinions, one scan each. */
  export const shelvedAuthors = async (userId: UserId): Promise<ShelvedAuthor<Book>[]> => {
    const [books, opinions] = await Promise.all([
      BookQuery.shelf(userId),
      SeriesOpinionQuery.all(userId),
    ])
    return shelvedAuthorsOf(books, opinions)
  }

  /** These authors with their portraits, the catalogues read in one getAll:
   *  only the rows about to be drawn should be passed. */
  export const withPortraits = async (
    authors: readonly ShelvedAuthor<Book>[],
    userId?: UserId,
  ): Promise<FollowedAuthor[]> => {
    const [catalogues, hearted] = await Promise.all([
      AuthorQuery.byKeys(authors.map((author) => author.key)),
      userId ? AuthorQuery.favoriteKeys(userId) : new Set<AuthorKey>(),
    ])
    const portraits = new Map(catalogues.map((catalogue) => [catalogue.key, catalogue.portraitUrl]))
    return authors.map((author) => ({
      ...author,
      portraitUrl: portraits.get(author.key),
      favorite: hearted.has(author.key),
    }))
  }

  /** Correct what the world knows of an author, where the model or the
   *  portrait lookups were wrong or found nothing: in the shared catalogue, for
   *  every reader, kept from every later call. Every change is logged under the
   *  reader's name, apart from the catalogue. Free: nothing is asked of the
   *  model.
   *
   *  A portrait's address must serve an image: a pasted link to a page would
   *  leave every reader with the initials.
   *
   *  Answers the author's page as it now reads, without building a missing
   *  catalogue; null when the reader holds no book of the author,
   *  `not-an-image` for a portrait that is none. */
  export const correct = async (
    userId: UserId,
    key: AuthorKey,
    language: Language,
    correction: AuthorCorrection,
  ): Promise<AuthorPage | undefined | 'not-an-image'> => {
    const shelved = (await shelvedAuthors(userId)).find((author) => author.key === key)
    if (!shelved) return undefined
    if (correction.portraitUrl && !(await BookQuery.isImageAt(CoverUrl(correction.portraitUrl))))
      return 'not-an-image'
    const known = await AuthorQuery.byKey(key)
    await AuthorCommand.correct(known, key, shelved.name, correction)
    await CatalogueCorrectionCommand.record(
      userId,
      'author',
      key,
      (Object.keys(correction) as (keyof AuthorCorrection)[]).map((field) => ({
        field,
        before: known?.[field] ?? null,
        after: correction[field] ?? null,
      })),
    )
    return page(userId, key, language, undefined, { waitForCatalogue: false })
  }

  /** The faces the reader may give an author: the one drawn now first, then
   *  what Wikipedia, Wikidata and Open Library find for their name. Free, as a
   *  book's covers are. Null when the reader holds no book of the author. */
  export const portraitChoices = async (
    userId: UserId,
    key: AuthorKey,
  ): Promise<PortraitChoice[] | undefined> => {
    const shelved = (await shelvedAuthors(userId)).find((author) => author.key === key)
    if (!shelved) return undefined
    const known = await AuthorQuery.byKey(key)
    const found = await AuthorQuery.portraitsFor(known?.name ?? shelved.name)
    const current = known?.portraitUrl
    const choices = found.map((choice) => ({ ...choice, isCurrent: choice.url === current }))
    return current && !choices.some((choice) => choice.isCurrent)
      ? [{ source: 'web', url: current, isCurrent: true }, ...choices]
      : [...choices.filter((choice) => choice.isCurrent), ...choices.filter((c) => !c.isCurrent)]
  }

  /** The author's catalogue asked of the world again, at the reader's request:
   *  a catalogue the model could not build on the first opening is never asked
   *  for again otherwise, and one built thin can be rebuilt. Once a day per
   *  author at most: within a day of the last call, built or missed, the stored
   *  catalogue answers and nothing is billed.
   *
   *  Null when the reader holds no book of the author, and when the model
   *  failed or found nothing — the stored catalogue, if any, is then kept. */
  export const recatalogue = async (
    userId: UserId,
    key: AuthorKey,
    language: Language,
    now = new Date(),
  ): Promise<Author | undefined> => {
    const shelved = (await shelvedAuthors(userId)).find((author) => author.key === key)
    if (!shelved) return undefined
    const [known, miss] = await Promise.all([AuthorQuery.byKey(key), AuthorQuery.lastMiss(key)])
    if (!mayRecatalogue([known?.cataloguedAt, miss?.missedAt], now)) return known
    return askTheWeb(shelved, language)
  }

  /** What is stored of an author, and what the model would be asked next:
   *  the whole `catalogue` when nothing is known of them — an entry holding
   *  only a face set by hand included — unless the model already failed on
   *  the author; the `bibliography` of the reader's language when the author
   *  is known but was never asked about in it. A stored catalogue with no
   *  portrait asks Wikipedia again, now and then, by the author's name. */
  const storedCatalogueOf = async (
    shelved: ShelvedAuthor<Book>,
    language: Language,
  ): Promise<StoredCatalogue> => {
    const known = await AuthorQuery.byKey(shelved.key)
    if (known && !holdsOnlyAFace(known)) {
      const seen = isPortraitWorthSeeking(known, new Date())
        ? await AuthorCommand.seekPortrait(known)
        : known
      return { known: seen, next: bibliographyIn(seen, language) ? undefined : 'bibliography' }
    }
    if (await AuthorQuery.lastMiss(shelved.key)) return { known }
    return { known, next: 'catalogue' }
  }

  /** The catalogue once the model has been asked what `stored` lacks. */
  const askedCatalogueOf = async (
    shelved: ShelvedAuthor<Book>,
    language: Language,
    stored: StoredCatalogue,
  ): Promise<StoredCatalogue> => {
    if (stored.next === 'bibliography' && stored.known)
      return { known: await askForBibliography(stored.known, language) }
    return { known: await askTheWeb(shelved, language) }
  }

  const askTheWeb = async (
    shelved: ShelvedAuthor<Book>,
    language: Language,
  ): Promise<Author | undefined> => {
    const { author, usage } = await AuthorCommand.catalogueFromWeb(
      shelved.key,
      shelved.name,
      language,
    )
    await recorded(usage)
    return author
  }

  const askForBibliography = async (known: Author, language: Language): Promise<Author> => {
    const { author, usage } = await AuthorCommand.bibliographyFromWeb(known, language)
    await recorded(usage)
    return author
  }

  // Telemetry: the catalogue is already built, so a failed counter write is
  // logged rather than turned into an error the reader has to read.
  const recorded = async (usage: AiStepUsage | undefined): Promise<void> => {
    if (usage)
      await AdminCommand.recordCatalogueUsage(usage).catch((error) =>
        logger.warn('AI usage not recorded', { error }),
      )
  }
}
