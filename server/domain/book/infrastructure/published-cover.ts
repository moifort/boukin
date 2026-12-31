import { isbnsInLanguage } from '~/domain/book/business-rules'
import { amazonCoverOf } from '~/domain/book/infrastructure/amazon-cover'
import { epagineCoverOf } from '~/domain/book/infrastructure/epagine-cover'
import { lagunaCoverOf } from '~/domain/book/infrastructure/laguna'
import { openLibraryCoverOf, openLibraryIsbnsOf } from '~/domain/book/infrastructure/open-library'
import type { BookLanguage, CoverUrl, Isbn13 } from '~/domain/book/types'
import { bnfEditionsOf } from '~/domain/scan/infrastructure/bnf'
import { createLogger } from '~/system/logger'
import { probeOpenLibraryImage } from '~/system/open-library'
import { isPresent } from '~/utils/input'
import { fetchPublic, isPublicUrl } from '~/utils/public-url'
import { foldedText } from '~/utils/slug'

const logger = createLogger('published-cover')

/** A refresh already waits on the model; a cover check must not add much to it. */
const PROBE_TIMEOUT_MS = 3000

/** Below this, an image answered with a 200 is a source's blank stand-in — Amazon's
 *  is a 43-byte transparent GIF — rather than a cover. */
const BLANK_IMAGE_BYTES = 1000

/** Hosts that `publishedCoverOf` and `shelfCoverOf` return: when a client hands
 *  a shelf cover back to `addDetectedBooks`, only these are accepted without
 *  re-probing. */
const PUBLISHED_COVER_HOSTS = new Set([
  'm.media-amazon.com',
  'covers.openlibrary.org',
  'images.epagine.fr',
  'laguna.rs',
  'laguna.oozmi-cdn.com',
])

/** Whether a cover URL points at one of our own published-cover sources. */
export const isPublishedCoverUrl = (url: CoverUrl): boolean => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && PUBLISHED_COVER_HOSTS.has(parsed.hostname)
  } catch {
    return false
  }
}

/** The publisher's cover for an ISBN, or undefined when no source has one.
 *
 *  Amazon first: it nearly always has the cover of the exact edition, at a size
 *  a Retina book sheet can draw, and answers fast without touching Open
 *  Library's rate limit. When Amazon has nothing — or for a 979 ISBN, which
 *  Amazon cannot be asked for — Open Library and ePagine are probed side by
 *  side, keeping Open Library ahead of ePagine. Never throws, like the lookups
 *  it chains. */
export const publishedCoverOf = async (isbn13: Isbn13): Promise<CoverUrl | undefined> => {
  const amazon = await amazonCoverOf(isbn13)
  if (amazon) return amazon
  const [openLibrary, epagine] = await Promise.all([
    openLibraryCoverOf(isbn13),
    epagineCoverOf(isbn13),
  ])
  return openLibrary ?? epagine
}

/** Every source's cover for an ISBN, asked at once, for the reader to pick
 *  between: each is undefined when its source has none. Never throws. */
export const isbnCoversOf = async (
  isbn13: Isbn13,
): Promise<{ amazon?: CoverUrl; openLibrary?: CoverUrl; epagine?: CoverUrl }> => {
  const [amazon, openLibrary, epagine] = await Promise.all([
    amazonCoverOf(isbn13),
    openLibraryCoverOf(isbn13),
    epagineCoverOf(isbn13),
  ])
  return { amazon, openLibrary, epagine }
}

/** How many of a work's ISBNs are tried for a cover. */
const ISBNS_TRIED = 3

/** The first cover found among up to `ISBNS_TRIED` candidate ISBNs, probed in
 *  parallel so missing editions never stall the lookup in sequence. */
const firstCoverOf = async (isbns: readonly Isbn13[]): Promise<CoverUrl | undefined> => {
  const candidates = [...new Set(isbns)].slice(0, ISBNS_TRIED)
  if (candidates.length === 0) return undefined
  const covers = await Promise.all(candidates.map(publishedCoverOf))
  return covers.find(isPresent)
}

/** The languages Laguna's catalogue is printed in: Serbian, and the Croatian
 *  and Bosnian shelves that hold its Latin-script editions. */
const LAGUNA_LANGUAGES: ReadonlySet<BookLanguage> = new Set<BookLanguage>(['sr', 'hr', 'bs'])

/** Rank French BnF editions so the reader's own publisher and volume are probed
 *  first, then the most recent printings. */
const bnfCoverIsbns = async (book: {
  title: string
  author: string
  volume?: number
  publisher?: string
}): Promise<Isbn13[]> => {
  const editions = await bnfEditionsOf({
    title: book.title,
    author: book.author,
    volume: book.volume,
  })
  if (editions.length === 0) return []
  const wantedHouse = book.publisher ? foldedText(book.publisher) : undefined
  const matchesHouse = (edition: (typeof editions)[number]) => {
    if (!wantedHouse) return false
    const names = [edition.publisher, edition.collection]
      .filter((name): name is string => Boolean(name))
      .map(foldedText)
    return names.some((name) => name.includes(wantedHouse) || wantedHouse.includes(name))
  }
  const matchesVolume = (edition: (typeof editions)[number]) =>
    book.volume !== undefined && Number.parseInt(edition.volume ?? '', 10) === book.volume
  const ranked = [...editions].sort(
    (a, b) =>
      Number(matchesVolume(b)) - Number(matchesVolume(a)) ||
      Number(matchesHouse(b)) - Number(matchesHouse(a)) ||
      Number(b.year ?? 0) - Number(a.year ?? 0),
  )
  return isbnsInLanguage(
    ranked.map((edition) => edition.isbn13),
    'fr',
  )
}

/** A cover for a book known only by what its spine printed — a book added from
 *  a shelf photo, before anything looked it up. A Serbian edition is asked of
 *  Laguna first, its largest publisher, since Amazon and Open Library have none
 *  (`lagunaCoverOf`). A French edition is asked of the BnF first, which knows
 *  French printings and publishers far better than Open Library. Otherwise Open
 *  Library names the work's ISBNs, the edition's language keeps its own, and
 *  the first few go through `publishedCoverOf` side by side. Possibly another
 *  printing's cover: the book's first description finds its exact ISBN and
 *  looks again. Never throws. */
export const shelfCoverOf = async (book: {
  title: string
  author: string
  volume?: number
  publisher?: string
  language: BookLanguage
}): Promise<CoverUrl | undefined> => {
  if (LAGUNA_LANGUAGES.has(book.language)) {
    const laguna = await lagunaCoverOf(book)
    if (laguna) return laguna
  }
  if (book.language === 'fr') {
    const bnfCover = await firstCoverOf(await bnfCoverIsbns(book))
    if (bnfCover) return bnfCover
  }
  const isbns = isbnsInLanguage(await openLibraryIsbnsOf(book), book.language)
  return firstCoverOf(isbns)
}

/** The covers of a book's other editions in its language, for the reader to
 *  pick from: Open Library names the work's ISBNs, the edition's own is left
 *  out, and the first few go through `publishedCoverOf` at once. Free — no
 *  model, no search billed — and never throws. */
export const otherEditionCoversOf = async (book: {
  title: string
  author: string
  volume?: number
  language: BookLanguage
  isbn13?: Isbn13
}): Promise<CoverUrl[]> => {
  const isbns = isbnsInLanguage(await openLibraryIsbnsOf(book), book.language)
    .filter((isbn) => isbn !== book.isbn13)
    .slice(0, ISBNS_TRIED)
  const covers = await Promise.all(isbns.map(publishedCoverOf))
  return covers.filter(isPresent)
}

/** Whether a published cover stored earlier no longer loads: the source dropped
 *  it, and the app draws its placeholder in its place.
 *
 *  Gone only on a clear answer — a 404 or 410, or a blank image where the cover
 *  was. A redirect is a cover found (Open Library's answer), and a source that
 *  could not be reached says nothing either way: the cover is kept, since a
 *  refresh must not drop a cover over a passing outage. Never throws. */
export const isCoverGone = async (url: CoverUrl): Promise<boolean> => {
  // A cover an `addBook` caller supplied is stored as given: a private host is
  // never probed, and says nothing either way, like an unreachable one.
  if (!isPublicUrl(url)) return false
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    })
    if (response.status === 404 || response.status === 410) return true
    if (!response.ok) return false
    const type = response.headers.get('content-type') ?? ''
    const length = Number(response.headers.get('content-length') ?? Number.NaN)
    return !type.startsWith('image/') || length < BLANK_IMAGE_BYTES
  } catch (error) {
    logger.warn('cover probe failed', { error, url })
    return false
  }
}

/** Whether Open Library has the cover at one of its own addresses, or undefined
 *  for any other address and for an answer that says neither. Its redirect is the
 *  answer: the archive.org mirror behind it takes two seconds and more to serve,
 *  so following it ran out of time and refused a cover the picker had just
 *  offered. Throws when Open Library cannot be reached. */
const openLibraryServes = async (url: CoverUrl): Promise<boolean | undefined> => {
  const address = new URL(url)
  if (address.protocol !== 'https:' || address.hostname !== 'covers.openlibrary.org')
    return undefined
  // Without it, a missing cover answers a blank image rather than a 404.
  address.searchParams.set('default', 'false')
  const probed = await probeOpenLibraryImage(
    address.toString(),
    AbortSignal.timeout(PROBE_TIMEOUT_MS),
  )
  if (probed === 'found') return true
  return probed === 'missing' ? false : undefined
}

/** Statuses of a bot wall — Cloudflare's challenge on Booknode's CDN — that turns
 *  the server away from an image the reader's phone loads and draws. */
const BOT_WALL_STATUSES = new Set([401, 403, 429])

/** Whether an address a reader pasted serves an image: the link to a shop's
 *  page about the book, copied in place of its cover's, would be drawn as the
 *  placeholder for good. Asked with HEAD first, then with GET for a server that
 *  refuses HEAD. Following redirects, as the app's image loader does, but only
 *  to public hosts (`fetchPublic`). A server
 *  that cannot be reached says no: the reader is told at once, rather than left
 *  with a cover that never draws. A server that turns this one away says yes:
 *  it shows nothing either way, and the image is drawn by the phone, which the
 *  wall lets through. Open Library's own covers are asked of Open Library alone
 *  (`openLibraryServes`). Never throws. */
export const isImageAt = async (url: CoverUrl): Promise<boolean> => {
  // Every hop is checked: a pasted address must not have the server probe a
  // private host, directly or through a redirect.
  const answer = (method: 'HEAD' | 'GET') =>
    fetchPublic(url, { method, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
  try {
    const listed = await openLibraryServes(url)
    if (listed !== undefined) return listed
    let response = await answer('HEAD')
    if (!response) return false
    if (!response.ok) {
      await response.body?.cancel()
      response = await answer('GET')
      if (!response) return false
    }
    if (BOT_WALL_STATUSES.has(response.status)) {
      await response.body?.cancel()
      logger.info('pasted cover behind a bot wall', { status: response.status, url })
      return true
    }
    const type = response.headers.get('content-type') ?? ''
    const length = Number(response.headers.get('content-length') ?? Number.NaN)
    await response.body?.cancel()
    return response.ok && type.startsWith('image/') && !(length < BLANK_IMAGE_BYTES)
  } catch (error) {
    logger.info('pasted cover unreachable', { error, url })
    return false
  }
}
