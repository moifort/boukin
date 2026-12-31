import { AuthorUseCase, type FollowedAuthor } from '~/domain/author/use-case'
import { releaseShownOf } from '~/domain/awaited-edition/business-rules'
import type { AwaitedEditionView } from '~/domain/awaited-edition/types'
import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { winnersOf, worksOf } from '~/domain/award/business-rules'
import { AwardQuery } from '~/domain/award/query'
import { AWARDS } from '~/domain/award/types'
import {
  heartedSagasOf,
  inLibraryView,
  isLovedBook,
  outsideHeartedSagas,
  sagaJudgementsOf,
  subgenresOf,
} from '~/domain/book/business-rules'
import { BookQuery } from '~/domain/book/query'
import type { Book, BookFormat, BookLanguage, BookView, Genre, Subgenre } from '~/domain/book/types'
import {
  drawnInShareOf,
  formatsOf,
  genreShelvesOf,
  hasCover,
  PILE_SECTION_LIMIT,
  pileFormatsOf,
  pileGenresOf,
  pileSectionsOf,
  RAIL_LIMIT,
  railsOf,
  readLastYearOf,
  SHARED_BOOKS,
  shelvedInView,
} from '~/domain/library/business-rules'
import type {
  GenreShelf,
  PileSection,
  SharedBook,
  ShareList,
  ShelvesView,
} from '~/domain/library/types'
import { NarratorQuery } from '~/domain/narrator/query'
import { type FollowedNarrator, NarratorUseCase } from '~/domain/narrator/use-case'
import { releaseViewOf } from '~/domain/release/business-rules'
import { ReleaseQuery } from '~/domain/release/query'
import { SeriesOpinionQuery } from '~/domain/series-opinion/query'
import { type FollowedSeries, SeriesUseCase } from '~/domain/series/use-case'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { WishUseCase } from '~/domain/wish/use-case'

/** The most series cards and author or narrator portraits the entry screen's
 *  rails draw. */
const PEOPLE_LIMIT = 12

/** The most subgenre pills a genre page offers: the most used ones. */
const SUBGENRE_LIMIT = 12

type ShelfRail = 'recent' | 'toRead' | 'readRecently' | 'favorites'

/** The Library tab's entry screen, one rail at a time: each reads the library
 *  scan the request shares, so asking for every rail costs one scan, and the
 *  covers signed are those of the rail alone. */
export namespace LibraryUseCase {
  /** The formats the reader holds, under a genre page those of its books:
   *  the pills offered. Never narrowed by the format pill itself, which would
   *  leave only the one chosen. */
  export const formats = async (userId: UserId, view: ShelvesView): Promise<BookFormat[]> =>
    formatsOf(
      (await BookQuery.shelf(userId)).filter((book) =>
        inLibraryView(book, { genre: view.genre, subgenre: view.subgenre }),
      ),
    )

  export const rail = async (
    userId: UserId,
    view: ShelvesView,
    rail: ShelfRail,
  ): Promise<BookView[]> => {
    if (rail === 'favorites') return favorites(userId, view)
    return BookQuery.withSignedCovers(
      railsOf(shelvedInView(await BookQuery.shelf(userId), view))[rail],
    )
  }

  /** "Coups de cœur": what the reader loved, a volume left unrated judged by
   *  its saga — read beside the saga opinions. */
  const favorites = async (
    userId: UserId,
    view: ShelvesView,
    besideSeries = false,
  ): Promise<BookView[]> => {
    const [books, opinions] = await Promise.all([
      BookQuery.shelf(userId),
      SeriesOpinionQuery.all(userId),
    ])
    const sagas = sagaJudgementsOf(opinions)
    const hearted = besideSeries ? heartedSagasOf(opinions) : undefined
    return BookQuery.withSignedCovers(
      shelvedInView(books, view)
        .filter(
          (book) => isLovedBook(book, sagas) && (!hearted || outsideHeartedSagas(book, hearted)),
        )
        .slice(0, RAIL_LIMIT),
    )
  }

  /** "Coups de cœur" beside the hearted sagas: the hearted books, less the
   *  volumes of a saga the reader hearted, which `lovedSeries` draws whole. */
  export const favoritesBesideSeries = (userId: UserId, view: ShelvesView): Promise<BookView[]> =>
    favorites(userId, view, true)

  /** The sagas of "Coups de cœur": those the reader hearted holding a book of
   *  the view, the one shelved last first. */
  export const lovedSeries = (
    userId: UserId,
    view: ShelvesView,
    shareable = false,
  ): Promise<FollowedSeries[]> =>
    SeriesUseCase.loved(userId, (book) => inLibraryView(book, view) && !(shareable && book.hidden))

  /** The lists the reader may send a friend, the empty ones left out: how many
   *  books each holds and the few its thumbnail draws. The library is the scan the
   *  request shares, less what is marked "do not share"; the gifts read the
   *  wishes, the releases of the latest nine, and every edition awaited with
   *  its release, which says whether it is out. */
  export const shareLists = async (
    userId: UserId,
    language: Language,
    now = new Date(),
  ): Promise<ShareList[]> => {
    const [books, opinions, gifts] = await Promise.all([
      BookQuery.shared(userId),
      SeriesOpinionQuery.all(userId),
      giftIdeas(userId, language, now),
    ])
    const sagas = sagaJudgementsOf(opinions)
    const [loved, read] = await Promise.all([
      sharedBooksOf(shelvedInView(books, {}).filter((book) => isLovedBook(book, sagas))),
      sharedBooksOf(readLastYearOf(books, now)),
    ])
    const lists: ShareList[] = [
      { kind: 'gift-ideas', ...gifts },
      { kind: 'loved', ...loved },
      { kind: 'read-last-year', ...read },
    ]
    return lists.filter((list) => list.count > 0)
  }

  /** What a friend can buy the reader now: their wishes and the editions out,
   *  the latest first, each with the cover the wish list draws. */
  const giftIdeas = async (
    userId: UserId,
    language: Language,
    now: Date,
  ): Promise<Omit<ShareList, 'kind'>> => {
    const [latest, awaited] = await Promise.all([
      WishUseCase.latestWishes(userId, language, SHARED_BOOKS),
      AwaitedEditionUseCase.everyAwaited(userId, now),
    ])
    const out = awaited.filter((edition) => edition.state === 'available')
    const shown = [...out].sort((a, b) => outSince(b) - outSince(a)).slice(0, SHARED_BOOKS)
    const releases = await ReleaseQuery.viewOverlays(shown.map((edition) => edition.watchKey))
    const editions = await Promise.all(
      shown.map(async (edition) => {
        const view = releaseViewOf(
          releaseShownOf(edition),
          releases.get(edition.watchKey),
          language,
          now,
        )
        const coverUrl = await ReleaseQuery.coverUrlOf(view)
        return { since: outSince(edition), title: view.title, coverUrl }
      }),
    )
    const wishes = latest.wishes.map((wish) => ({
      since: wish.wishedAt.getTime(),
      title: wish.title,
      coverUrl: wish.coverUrl,
    }))
    return {
      count: latest.count + out.length,
      books: drawnInShareOf(
        [...wishes, ...editions].sort((left, right) => right.since - left.since),
        (gift) => Boolean(gift.coverUrl),
      ).map(({ title, coverUrl }): SharedBook => ({ title, coverUrl })),
    }
  }

  const outSince = (edition: AwaitedEditionView) =>
    (edition.availableSince ?? edition.awaitedAt).getTime()

  /** A list of the reader's own books, the covers signed of those drawn alone. */
  const sharedBooksOf = async (books: readonly Book[]): Promise<Omit<ShareList, 'kind'>> => {
    const drawn = await BookQuery.withSignedCovers(drawnInShareOf(books, hasCover))
    return {
      count: books.length,
      books: drawn.map(({ title, coverUrl, rating }) => ({ title, coverUrl, rating })),
    }
  }

  /** Whether the view holds a book given up on: the "Abandonnés" row shows
   *  only then. */
  export const hasDropped = async (userId: UserId, view: ShelvesView): Promise<boolean> =>
    (await BookQuery.shelf(userId)).some(
      (book) => book.status === 'dropped' && inLibraryView(book, view),
    )

  /** The tiles of "Par genre", each with its cover signed. */
  export const genres = async (
    userId: UserId,
    view: ShelvesView,
  ): Promise<(GenreShelf & { cover?: BookView })[]> => {
    const shelves = genreShelvesOf(shelvedInView(await BookQuery.shelf(userId), view))
    const covers = new Map(
      (await BookQuery.withSignedCovers(shelves.flatMap((shelf) => shelf.cover ?? []))).map(
        (book) => [book.id, book],
      ),
    )
    return shelves.map((shelf) => ({
      genre: shelf.genre,
      count: shelf.count,
      cover: shelf.cover && covers.get(shelf.cover.id),
    }))
  }

  /** The subgenre pills of a genre page, the most used first, in the reader's
   *  language. None outside a genre page. */
  export const subgenres = async (
    userId: UserId,
    view: ShelvesView,
    language: BookLanguage,
  ): Promise<Subgenre[]> => {
    if (!view.genre) return []
    const books = (await BookQuery.shelf(userId)).filter((book) =>
      inLibraryView(book, { format: view.format, genre: view.genre }),
    )
    return subgenresOf(books, language).slice(0, SUBGENRE_LIMIT)
  }

  /** The series rail: the sagas holding a book of the view, the one shelved
   *  last first, those set aside left out. */
  export const series = (userId: UserId, view: ShelvesView): Promise<FollowedSeries[]> =>
    SeriesUseCase.followedRecent(userId, (book) => inLibraryView(book, view), PEOPLE_LIMIT)

  /** The authors rail: the authors of the view's books, the one shelved last
   *  first, with their portraits. A book given up on brings nobody up, as it
   *  stays out of "Récemment". */
  export const authors = (userId: UserId, view: ShelvesView): Promise<FollowedAuthor[]> =>
    AuthorUseCase.recent(userId, (book) => inActiveView(book, view), PEOPLE_LIMIT)

  /** The narrators rail, under the authors: who reads the view's recordings,
   *  the one shelved last first, with their faces, a recording given up on
   *  left out. Empty when the view holds no audiobook. */
  export const narrators = (userId: UserId, view: ShelvesView): Promise<FollowedNarrator[]> =>
    NarratorUseCase.recent(userId, (book) => inActiveView(book, view), PEOPLE_LIMIT)

  const inActiveView = (book: Book, view: ShelvesView) =>
    book.status !== 'dropped' && inLibraryView(book, view)

  /** The pile's sections in a view: one scan of the library and the award
   *  winners Découvrir keeps, the covers of the books offered signed once
   *  however many sections hold them. A rail's worth each, or every book when
   *  `complete`, for the pile's "Livres" page. */
  export const pileSections = async (
    userId: UserId,
    view: ShelvesView,
    complete = false,
  ): Promise<PileSection<BookView>[]> => {
    const [books, found, hearted] = await Promise.all([
      BookQuery.shelf(userId),
      AwardQuery.foundWinners(),
      NarratorQuery.favoriteKeys(userId),
    ])
    const sections = pileSectionsOf(
      books,
      worksOf(AWARDS, (award) => winnersOf(award, found)),
      view,
      hearted,
      complete ? Number.POSITIVE_INFINITY : PILE_SECTION_LIMIT,
    )
    const offered = [
      ...new Map(sections.flatMap((s) => s.picks.map((p) => [p.book.id, p.book]))).values(),
    ]
    const signed = new Map(
      (await BookQuery.withSignedCovers(offered)).map((book) => [book.id, book]),
    )
    return sections.map((section) => ({
      kind: section.kind,
      picks: section.picks.flatMap((pick) => {
        const book = signed.get(pick.book.id)
        return book ? [{ ...pick, book }] : []
      }),
    }))
  }

  /** The format pills over the pile: the formats of its books and of those in
   *  progress, under a genre page those of the genre. */
  export const pileFormats = async (userId: UserId, view: ShelvesView): Promise<BookFormat[]> =>
    pileFormatsOf(await BookQuery.shelf(userId), view)

  /** The genre pills over the pile: the genres of its books and of those in
   *  progress, in the format pill. */
  export const pileGenres = async (userId: UserId, view: ShelvesView): Promise<Genre[]> =>
    pileGenresOf(await BookQuery.shelf(userId), view)
}
