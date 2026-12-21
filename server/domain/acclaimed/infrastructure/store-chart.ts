import type { ChartedBook, StoreChart } from '~/domain/acclaimed/types'
import type { BookLanguage } from '~/domain/book/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('store-chart')

const REQUEST_TIMEOUT_MS = 8_000
const APPLE_LIMIT = 100
const AUDIBLE_LIMIT = 50

const USER_AGENT = 'Shiori/1.0 (+https://boukin.app)'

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

/** Audible category ids used to prevent genre bleed: e.g. Epic Fantasy landing
 *  in the Science Fiction or broad Literature & Fiction charts. */
const AUDIBLE_SF_IDS = new Set(['21229020031', '18580628011'])
const AUDIBLE_FANTASY_IDS = new Set(['21229021031', '18580607011'])
const AUDIBLE_SFF_ROOT_IDS = new Set(['21228885031', '18580606011'])
const AUDIBLE_CRIME_IDS = new Set(['21228876031', '18574597011'])
const AUDIBLE_ROMANCE_IDS = new Set(['21228893031', '18580518011'])
/** The other genres' roots on audible.fr and audible.com. Audible files a novel
 *  with a light touch — a romantic comedy, a cosy thriller, a comic fantasy —
 *  under « Comedy & Humor > Literature & Fiction » as well as its own genre, so
 *  the humour chart keeps only what no other genre claims. */
const AUDIBLE_OTHER_GENRE_ROOT_IDS = new Set([
  ...AUDIBLE_SFF_ROOT_IDS,
  ...AUDIBLE_CRIME_IDS,
  ...AUDIBLE_ROMANCE_IDS,
  '21228884031', // Littérature, romans et fiction
  '18574426011', // Literature & Fiction
  '21228894031', // Érotisme
  '18573351011', // Erotica
  '21228895031', // Adolescents et jeunes adultes
  '18580715011', // Teen & Young Adult
  '21228883031', // LGBT
])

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

/** Whether an Audible product's category ladders contradict the chart's genre
 *  (e.g. a LitRPG/Fantasy novel spilling into Literature & Fiction, or pure
 *  Fantasy spilling into Science Fiction). */
export const matchesAudibleChartGenre = (
  chart: Pick<StoreChart, 'genres'>,
  ladders: readonly AudibleCategoryLadder[] | undefined,
): boolean => {
  if (!ladders || ladders.length === 0) return true
  const ids = new Set(
    ladders.flatMap((entry) => (entry.ladder ?? []).map((step) => step.id).filter(Boolean)),
  )
  const primary = chart.genres[0]
  if (primary === 'science-fiction') {
    const hasFantasy = [...AUDIBLE_FANTASY_IDS].some((id) => ids.has(id))
    if (hasFantasy) return false
  }
  if (primary === 'humor') {
    const roots = ladders.map((entry) => entry.ladder?.[0]?.id)
    if (roots.some((id) => id !== undefined && AUDIBLE_OTHER_GENRE_ROOT_IDS.has(id))) return false
  }
  if (primary === 'literary-fiction') {
    const spillsFromOtherGenre = [
      ...AUDIBLE_SFF_ROOT_IDS,
      ...AUDIBLE_SF_IDS,
      ...AUDIBLE_FANTASY_IDS,
      ...AUDIBLE_CRIME_IDS,
      ...AUDIBLE_ROMANCE_IDS,
    ].some((id) => ids.has(id))
    if (spillsFromOtherGenre) return false
  }
  return true
}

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
export const appleBooksOf = (items: readonly AppleLookupItem[]): ChartedBook[] =>
  items.flatMap((item): ChartedBook[] => {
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
 *  filtering out podcasts, abridged recordings and genre-bleed titles, and
 *  capturing series order. */
export const audibleBooksOf = (
  products: readonly AudibleProduct[],
  chart?: Pick<StoreChart, 'genres'>,
): ChartedBook[] =>
  products.flatMap((product): ChartedBook[] => {
    if (product.content_delivery_type === 'PodcastParent') return []
    if (product.format_type && product.format_type !== 'unabridged') return []
    if (chart && !matchesAudibleChartGenre(chart, product.category_ladders)) return []
    const title = product.title?.trim()
    const rawAuthor = product.authors?.[0]?.name?.trim()
    const author = rawAuthor?.replace(/\s*[-–—]\s*(?:traducteur|translator)$/i, '').trim()
    const overall = product.rating?.overall_distribution
    const stars = Number(overall?.display_average_rating ?? 0)
    const count = Number(overall?.num_ratings ?? 0)
    if (!title || !author || stars <= 0 || count <= 0) return []
    const language = product.language
      ? AUDIBLE_LANGUAGES[product.language.toLowerCase()]
      : undefined
    const rawSeq = product.series?.[0]?.sequence?.trim()
    const parsedSeq = rawSeq ? Number(rawSeq) : Number.NaN
    const seriesSequence = Number.isFinite(parsedSeq) && parsedSeq > 0 ? parsedSeq : undefined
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

const readAppleChart = async (chart: StoreChart): Promise<ChartedBook[] | 'unreachable'> => {
  const rssUrl = `https://itunes.apple.com/${chart.appleCountry}/rss/toppaidebooks/limit=${APPLE_LIMIT}/genre=${chart.appleGenre}/json`
  try {
    const rssResponse = await fetch(rssUrl, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT },
    })
    if (!rssResponse.ok) {
      logger.info('Apple Books RSS turned chart away', {
        chart: chart.id,
        status: rssResponse.status,
      })
      return 'unreachable'
    }
    const rss = (await rssResponse.json()) as AppleRssFeed
    const ids = (rss.feed?.entry ?? [])
      .map((entry) => entry.id?.attributes?.['im:id'])
      .filter((id): id is string => Boolean(id))
    if (ids.length === 0) return []
    const lookupUrl = `https://itunes.apple.com/lookup?country=${chart.appleCountry}&id=${ids.join(',')}`
    const lookupResponse = await fetch(lookupUrl, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT },
    })
    if (!lookupResponse.ok) {
      logger.info('Apple Books lookup turned chart away', {
        chart: chart.id,
        status: lookupResponse.status,
      })
      return 'unreachable'
    }
    const lookup = (await lookupResponse.json()) as { results?: AppleLookupItem[] }
    return appleBooksOf(lookup.results ?? [])
  } catch (error) {
    logger.info('Apple Books chart did not answer', { chart: chart.id, error })
    return 'unreachable'
  }
}

const readAudibleChart = async (chart: StoreChart): Promise<ChartedBook[] | 'unreachable'> => {
  const url =
    `https://${chart.audibleDomain}/1.0/catalog/products?` +
    new URLSearchParams({
      category_id: chart.audibleCategory,
      num_results: String(AUDIBLE_LIMIT),
      sort_by: 'BestSellers',
      response_groups: 'rating,media,contributors,product_attrs,series,category_ladders',
    })
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT },
    })
    if (!response.ok) {
      logger.info('Audible catalogue turned chart away', {
        chart: chart.id,
        status: response.status,
      })
      return 'unreachable'
    }
    const answer = (await response.json()) as { products?: AudibleProduct[] }
    return audibleBooksOf(answer.products ?? [], chart)
  } catch (error) {
    logger.info('Audible chart did not answer', { chart: chart.id, error })
    return 'unreachable'
  }
}

/** Reads one genre chart from Apple Books and Audible in parallel. Returns
 *  `unreachable` only if both sources failed, so one transient blip never drops
 *  a genre. Never throws. */
export const readChart = async (chart: StoreChart): Promise<ChartedBook[] | 'unreachable'> => {
  const [apple, audible] = await Promise.all([readAppleChart(chart), readAudibleChart(chart)])
  if (apple === 'unreachable' && audible === 'unreachable') return 'unreachable'
  return [...(apple === 'unreachable' ? [] : apple), ...(audible === 'unreachable' ? [] : audible)]
}
