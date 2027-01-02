import { SellerName, SellerPage } from '~/domain/discovery/primitives'
import type {
  EditionSought,
  FoundVolume,
  ReleaseFormat,
  Seller,
  SellerPage as SellerPageType,
} from '~/domain/discovery/types'
import { type Language, SUPPORTED_LANGUAGES } from '~/domain/shared/language'
import { daysFromRelease, isUpcoming, SAME_RELEASE_DAYS } from '~/domain/shared/release-date'
import { withoutEditionMention } from '~/domain/shared/saga-title'
import { createLogger } from '~/system/logger'
import { fetchJson } from '~/utils/fetch'
import { optionally } from '~/utils/input'
import { slugify } from '~/utils/slug'

const logger = createLogger('discovery')

const APPLE_BOOKS = SellerName('Apple Books')

/** The store a reader of each language buys in. */
const STORES: Record<Language, string> = {
  fr: 'fr',
  en: 'us',
  de: 'de',
  es: 'es',
  it: 'it',
  pt: 'br',
}

/** The languages whose store is asked for an edition of another one. Apple
 *  answers some twenty searches a minute: asking all six would spend them on
 *  a handful of editions. */
const ASKED_ABROAD: readonly Language[] = ['fr', 'en']

const LOOKUP_TIMEOUT_MS = 5000

/** What Apple's search says of a book, on `track…` for one read and on
 *  `collection…` for a recording. */
type Product = {
  artistName?: string
  trackName?: string
  trackViewUrl?: string
  collectionName?: string
  collectionViewUrl?: string
  releaseDate?: string
}

type SoughtEdition = Pick<FoundVolume, 'title' | 'date'>

/** Where Apple Books sells an edition, on preorder or out, in the store of its
 *  own language and in those of `ASKED_ABROAD`: read off Apple's own search, free and without a
 *  key. Its own language's store is asked first, and the others
 *  only once it sells it: Apple answers some twenty searches a minute, and
 *  most editions sought are sold nowhere yet. A store that could not be asked
 *  keeps the page known of it. Undefined when no store sells it. */
export const soldOnAppleBooks = async (
  edition: SoughtEdition,
  { author, format, language, today }: EditionSought,
  known?: Seller,
): Promise<Seller | undefined> => {
  if (!author) return undefined
  const kept = known?.name === APPLE_BOOKS ? known.pages : {}
  const pageFor = async (reader: Language) => {
    const page = await pageIn(STORES[reader], edition, author, format, today)
    return page === 'unreachable' ? kept[reader] : page
  }
  const home = SUPPORTED_LANGUAGES.find((spoken) => spoken === language) ?? 'en'
  const atHome = await pageFor(home)
  if (!atHome) return undefined
  const abroad = await Promise.all(
    ASKED_ABROAD.filter((spoken) => spoken !== home).map(
      async (spoken) => [spoken, await pageFor(spoken)] as const,
    ),
  )
  const pages = [[home, atHome] as const, ...abroad].filter(([, page]) => page !== undefined)
  return { name: APPLE_BOOKS, pages: Object.fromEntries(pages) }
}

const pageIn = async (
  store: string,
  edition: SoughtEdition,
  author: string,
  format: ReleaseFormat,
  today: string,
): Promise<SellerPageType | 'unreachable' | undefined> => {
  const query = new URLSearchParams({
    term: `${edition.title} ${author}`,
    media: format === 'audiobook' ? 'audiobook' : 'ebook',
    country: store,
    limit: '10',
  })
  try {
    const { results } = await fetchJson<{ results?: Product[] }>(
      `https://itunes.apple.com/search?${query}`,
      { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) },
    )
    return pageOfEdition(results ?? [], edition, author, today)
  } catch (error) {
    logger.info('Apple Books not asked', { store, error })
    return 'unreachable'
  }
}

/** The product that is the edition: the same title, before the subtitle Apple
 *  writes after it, by the same author, out around the day announced. Another
 *  language's edition carries the same title often enough, on another day. An
 *  edition announced without a day is only one still to come. */
const pageOfEdition = (
  products: readonly Product[],
  { title, date }: SoughtEdition,
  author: string,
  today: string,
): SellerPageType | undefined => {
  const wanted = slugify(title)
  const [first] = products
    .flatMap((product) => {
      const name = withoutEditionMention(product.trackName ?? product.collectionName ?? '')
      const day = product.releaseDate?.slice(0, 10)
      const page = optionally(
        (product.trackViewUrl ?? product.collectionViewUrl)?.split('?')[0],
        SellerPage,
      )
      const isIt =
        [name, name.split(/\s*[:(]/)[0] ?? ''].some((shown) => slugify(shown) === wanted) &&
        `-${slugify(product.artistName ?? '')}-`.includes(`-${slugify(author)}-`)
      if (!wanted || !isIt || !day || !page) return []
      const distance = date ? daysFromRelease(day, date) : isUpcoming(day, today) ? 0 : Infinity
      return distance <= SAME_RELEASE_DAYS ? [{ page, distance }] : []
    })
    .sort((left, right) => left.distance - right.distance)
  return first?.page
}
