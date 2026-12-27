import { bookTitleOf } from '~/domain/acclaimed/business-rules'
import type { ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import type { BookLanguage, Genre } from '~/domain/book/types'
import { isNotTheBook } from '~/domain/public-rating/business-rules'
import { authorsAmongCredits } from '~/domain/shared/author-credit'
import { createLogger } from '~/system/logger'
import { fetchJson } from '~/utils/fetch'
import { slugify } from '~/utils/slug'

const logger = createLogger('store-chart')

const REQUEST_TIMEOUT_MS = 8_000
const APPLE_LIMIT = 100
const AUDIBLE_LIMIT = 50

type AppleRssFeed = {
  feed?: {
    entry?: Array<{
      id?: { attributes?: { 'im:id'?: string } }
    }>
  }
}

type AppleLookupItem = {
  trackName?: string
  artistName?: string
  averageUserRating?: number
  userRatingCount?: number
  artworkUrl100?: string
  description?: string
  genreIds?: string[]
  kind?: string
}

type AudibleCategoryLadder = {
  ladder?: Array<{ id?: string; name?: string }>
}

type AudibleProduct = {
  title?: string
  authors?: Array<{ name?: string }>
  language?: string
  format_type?: string
  content_delivery_type?: string
  product_images?: Record<string, string>
  series?: Array<{ sequence?: string }>
  category_ladders?: AudibleCategoryLadder[]
  rating?: {
    overall_distribution?: {
      display_average_rating?: number
      num_ratings?: number
    }
  }
}

const AUDIBLE_LANGUAGES: Record<string, BookLanguage> = {
  french: 'fr',
  english: 'en',
}

/** Audible's genres, on audible.fr then audible.com: the first step of a
 *  category ladder, except for the genres it files under another. */
const AUDIBLE = {
  fantasy: ['21229021031', '18580607011'],
  horror: ['21229011031', '18574490011'],
  speculative: ['21228885031', '18580606011'],
  crime: ['21228876031', '18574597011'],
  romance: ['21228893031', '18580518011'],
  literature: ['21228884031', '18574426011'],
  erotica: ['21228894031', '18573351011'],
  youngAdult: ['21228895031', '18580715011'],
  children: ['21228877031', '18572091011'],
  lgbt: ['21228883031', '18573743011'],
  biography: ['21228881031', '18571951011'],
  society: ['21228878031', '18574641011'],
  business: ['21228882031', '18572029011'],
  money: ['21228888031', '18574547011'],
  selfHelp: ['21228892031', '18574784011'],
  health: ['21228889031', '18573370011'],
} as const
type AudibleGenre = keyof typeof AUDIBLE

/** How a chart tells its own books from those Audible lists there too: a
 *  category cross-files the neighbouring genres' best-sellers, so the crime
 *  chart carried romances and the history one novels and career advice.
 *  `claimedBy`: the book must be filed there; `refuses`: it must not be. */
const AUDIBLE_CHART_RULES: Partial<
  Record<Genre, { claimedBy?: AudibleGenre; refuses?: readonly AudibleGenre[] }>
> = {
  'science-fiction': { refuses: ['fantasy'] },
  horror: { claimedBy: 'horror', refuses: ['romance', 'erotica'] },
  crime: {
    claimedBy: 'crime',
    refuses: ['speculative', 'romance', 'erotica', 'society', 'biography'],
  },
  romance: { claimedBy: 'romance' },
  'literary-fiction': { refuses: ['speculative', 'crime', 'romance'] },
  'historical-fiction': { refuses: ['speculative', 'erotica'] },
  history: {
    refuses: [
      'speculative',
      'crime',
      'romance',
      'literature',
      'erotica',
      'youngAdult',
      'children',
      'business',
      'money',
      'selfHelp',
      'health',
    ],
  },
  // Audible files a novel with a light touch — a romantic comedy, a cosy
  // thriller, a comic fantasy — under humour as well as its own genre.
  humor: {
    refuses: ['speculative', 'crime', 'romance', 'literature', 'erotica', 'youngAdult', 'lgbt'],
  },
}

const APPLE_ROMANCE = '9003'

/** Detects sequels whose title omits the volume number ("Words of Radiance",
 *  "A Court of Mist and Fury") from the blurb Apple Books already returns. */
export const isSequelInDescription = (description: string | undefined): boolean => {
  if (!description) return false
  const plain = description.replace(/<[^>]+>/g, ' ').slice(0, 800)
  return (
    /\b(?:book|tome|vol(?:ume)?|installment|part(?:ie)?)\s*(?:0*(?:[2-9]|[1-9]\d)|two|three|four|five|six|seven|eight|nine|ten|deux|trois|quatre|cinq)\b/i.test(
      plain,
    ) ||
    /#\s*(?:[2-9]|[1-9]\d)\b/.test(plain) ||
    /\b(?:second|third|fourth|fifth|sixth|seventh|eighth|final)\s+(?:book|novel|volume|installment|entry)\s+(?:in|of)\b/i.test(
      plain,
    ) ||
    /\b(?:deuxi[èe]me|troisi[èe]me|quatri[èe]me|cinqui[èe]me|dernier)\s+(?:tome|volet|volume|roman)\b/i.test(
      plain,
    ) ||
    /\b(?:sequel\s+to|the\s+sequel\b|suite\s+(?:de|du|des|directe))\b/i.test(plain)
  )
}

/** Whether Audible files a product in the chart's own genre rather than only
 *  cross-listing it there — see `AUDIBLE_CHART_RULES`. */
export const matchesAudibleChartGenre = (
  chart: Pick<StoreChart, 'genres'>,
  ladders: readonly AudibleCategoryLadder[] | undefined,
): boolean => {
  const rule = chart.genres[0] && AUDIBLE_CHART_RULES[chart.genres[0]]
  if (!rule || !ladders || ladders.length === 0) return true
  const ids = new Set(ladders.flatMap(({ ladder }) => (ladder ?? []).map(({ id }) => id)))
  const isFiledUnder = (genre: AudibleGenre) => AUDIBLE[genre].some((id) => ids.has(id))
  if (rule.claimedBy && !isFiledUnder(rule.claimedBy)) return false
  return !rule.refuses?.some(isFiledUnder)
}

/** Whether Apple Books files a book in the chart's own genre: its horror chart
 *  lists paranormal romances, filed first under another genre. */
export const matchesAppleChartGenre = (
  chart: Pick<StoreChart, 'genres' | 'appleGenre'>,
  genreIds: readonly string[] | undefined,
): boolean =>
  chart.genres[0] !== 'horror' ||
  !genreIds?.includes(APPLE_ROMANCE) ||
  genreIds[0] === chart.appleGenre

/** The volume a recording is, the lowest its series number it: an omnibus or a
 *  shared universe numbers a first volume again, "Dune" being the twelfth of
 *  "The Dune Sequence". Undefined for a book of no numbered series. */
export const volumeOf = (series: AudibleProduct['series']): number | undefined => {
  const numbers = (series ?? [])
    .map(({ sequence }) => Number.parseFloat(sequence ?? ''))
    .filter((number) => number > 0)
  return numbers.length > 0 ? Math.min(...numbers) : undefined
}

/** Whether a recording gathers several volumes, which its series numbers as a
 *  range: "1-3", "1 - 4", "2-3, 6-8". "1, Part One" is one half of a first. */
export const gathersVolumes = (series: AudibleProduct['series']): boolean =>
  (series ?? []).some(({ sequence }) => /\d\s*[-–,&]\s*\d/.test(sequence ?? ''))

/** Extracts an ISBN-13 embedded in an Apple Books cover path, if present. */
export const isbn13FromArtwork = (artworkUrl: string | undefined): string | undefined => {
  if (!artworkUrl) return undefined
  return /\/(97[89]\d{10})\b/.exec(artworkUrl)?.[1]
}

/** Upgrades an Apple Books 100px thumbnail URL to a crisp 600px cover. */
export const highResAppleCover = (artworkUrl: string | undefined): string | undefined => {
  if (!artworkUrl || !artworkUrl.startsWith('https://')) return undefined
  return artworkUrl.replace(/\/\d+x\d+bb\.(jpg|png)$/i, '/600x600bb.$1')
}

/** Parses Apple Books Lookup items into structured chart entries. */
export const appleBooksOf = (
  items: readonly AppleLookupItem[],
  chart?: Pick<StoreChart, 'genres' | 'appleGenre'>,
): ChartedBook[] =>
  items.flatMap((item): ChartedBook[] => {
    if (chart && !matchesAppleChartGenre(chart, item.genreIds)) return []
    const title = item.trackName?.trim()
    const author = item.artistName?.trim()
    const stars = Number(item.averageUserRating ?? 0)
    const count = Number(item.userRatingCount ?? 0)
    if (!title || !author || stars <= 0 || count <= 0) return []
    if (isSequelInDescription(item.description)) return []
    const isbn13 = isbn13FromArtwork(item.artworkUrl100)
    const imageUrl = highResAppleCover(item.artworkUrl100)
    return [
      {
        source: 'apple',
        title,
        author,
        stars,
        count,
        ...(isbn13 ? { isbn13 } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      },
    ]
  })

/** Parses Audible public catalogue best-sellers into structured chart entries,
 *  filtering out podcasts, abridged recordings, boxed sets and genre-bleed
 *  titles, and capturing series order. */
export const audibleBooksOf = (
  products: readonly AudibleProduct[],
  chart?: Pick<StoreChart, 'genres'>,
): ChartedBook[] =>
  products.flatMap((product): ChartedBook[] => {
    if (product.content_delivery_type === 'PodcastParent') return []
    if (product.format_type && product.format_type !== 'unabridged') return []
    if (gathersVolumes(product.series)) return []
    if (chart && !matchesAudibleChartGenre(chart, product.category_ladders)) return []
    const title = product.title?.trim()
    const author = authorsAmongCredits(
      (product.authors ?? []).flatMap((credit) => (credit.name ? [credit.name] : [])),
    )[0]
    const overall = product.rating?.overall_distribution
    const stars = Number(overall?.display_average_rating ?? 0)
    const count = Number(overall?.num_ratings ?? 0)
    if (!title || !author || stars <= 0 || count <= 0) return []
    const language = product.language
      ? AUDIBLE_LANGUAGES[product.language.toLowerCase()]
      : undefined
    const seriesSequence = volumeOf(product.series)
    const imageUrl = product.product_images?.['1024'] ?? product.product_images?.['500']
    return [
      {
        source: 'audible',
        title,
        author,
        stars,
        count,
        ...(language ? { language } : {}),
        ...(imageUrl?.startsWith('https://') ? { imageUrl } : {}),
        ...(seriesSequence !== undefined ? { seriesSequence } : {}),
      },
    ]
  })

const ask = <T>(url: string) =>
  fetchJson<T>(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })

const readAppleChart = async (chart: StoreChart): Promise<ChartedBook[] | 'unreachable'> => {
  try {
    const rss = await ask<AppleRssFeed>(
      `https://itunes.apple.com/${chart.appleCountry}/rss/toppaidebooks/limit=${APPLE_LIMIT}/genre=${chart.appleGenre}/json`,
    )
    const ids = (rss.feed?.entry ?? [])
      .map((entry) => entry.id?.attributes?.['im:id'])
      .filter((id): id is string => Boolean(id))
    if (ids.length === 0) return []
    const { results = [] } = await ask<{ results?: AppleLookupItem[] }>(
      `https://itunes.apple.com/lookup?country=${chart.appleCountry}&id=${ids.join(',')}`,
    )
    return appleBooksOf(results, chart)
  } catch (error) {
    logger.info('Apple Books chart did not answer', { chart: chart.id, error })
    return 'unreachable'
  }
}

const askAudible = async (chart: StoreChart, query: Record<string, string>) => {
  const { products = [] } = await ask<{ products?: AudibleProduct[] }>(
    `https://${chart.audibleDomain}/1.0/catalog/products?${new URLSearchParams(query)}`,
  )
  return products
}

/** One page of an Audible category's best-sellers, the first being 0. Podcasts
 *  hold places in it: half of the French history chart's first page. */
export const readAudiblePage = async (
  chart: StoreChart,
  page: number,
): Promise<ChartedBook[] | 'unreachable'> => {
  try {
    const products = await askAudible(chart, {
      category_id: chart.audibleCategory,
      num_results: String(AUDIBLE_LIMIT),
      page: String(page),
      sort_by: 'BestSellers',
      response_groups: 'rating,media,contributors,product_attrs,series,category_ladders',
    })
    return audibleBooksOf(products, chart)
  } catch (error) {
    logger.info('Audible chart did not answer', { chart: chart.id, error })
    return 'unreachable'
  }
}

/** Reads one genre chart from Apple Books and Audible in parallel: what they
 *  list, and whether both answered. Never throws. */
export const readChart = async (
  chart: StoreChart,
): Promise<{ books: ChartedBook[]; isWhole: boolean }> => {
  const answers = await Promise.all([readAppleChart(chart), readAudiblePage(chart, 0)])
  return {
    books: answers.flatMap((books) => (books === 'unreachable' ? [] : books)),
    isWhole: !answers.includes('unreachable'),
  }
}

/** The volume of its series a book of Apple Books is, which says nothing of
 *  series itself: as Audible numbers the recordings of that title. Undefined
 *  when one of them stands alone or when Audible has none. Never throws. */
export const readVolume = async (
  chart: StoreChart,
  book: Pick<ChartedBook, 'title' | 'author'>,
): Promise<number | undefined | 'unreachable'> => {
  if (!book.author) return undefined
  const title = bookTitleOf(book.title)
  try {
    const products = await askAudible(chart, {
      title,
      // Apple credits a translator first: "Natalie Zimmermann & Stephen King".
      author: book.author.split(' & ').at(-1) ?? book.author,
      num_results: '10',
      response_groups: 'media,contributors,product_attrs,series',
    })
    return lowestVolumeOf(title, products)
  } catch (error) {
    logger.info('Audible volume lookup did not answer', { chart: chart.id, error })
    return 'unreachable'
  }
}

/** The lowest volume the recordings of this very title carry, or undefined
 *  when one carries none. A podcast, a summary or a boxed set is no recording
 *  of it. */
export const lowestVolumeOf = (
  title: string,
  products: readonly AudibleProduct[],
): number | undefined => {
  const volumes = products
    .filter(
      (product) =>
        product.title &&
        product.content_delivery_type !== 'PodcastParent' &&
        !isNotTheBook(product.title) &&
        !gathersVolumes(product.series) &&
        isSameTitle(product.title, title),
    )
    .map((product) => volumeOf(product.series))
  const numbered = volumes.filter((volume) => volume !== undefined)
  return numbered.length > 0 && numbered.length === volumes.length
    ? Math.min(...numbered)
    : undefined
}

const isSameTitle = (left: string, right: string) => slugify(bookTitleOf(left)) === slugify(right)
