import type { AudibleAsin as AudibleAsinType } from '~/domain/audible/types'
import {
  CoverUrl,
  ListeningMinutes,
  MAX_NARRATORS,
  NarratorName,
  Publisher,
  Synopsis,
} from '~/domain/book/primitives'
import type {
  BookLanguage,
  CoverUrl as CoverUrlType,
  NarratorName as NarratorNameType,
  Publisher as PublisherType,
} from '~/domain/book/types'
import type { AudibleRecording, FoundVolume, NarratedWork } from '~/domain/discovery/types'
import { ReleaseDate, SeriesName, VolumeNumber } from '~/domain/series/primitives'
import type { ReleaseDate as ReleaseDateType } from '~/domain/series/types'
import { authorsAmongCredits } from '~/domain/shared/author-credit'
import { plainTextOf } from '~/domain/shared/plain-text'
import { AudibleAsin, AuthorName, BookTitle } from '~/domain/shared/primitives'
import { daysFromRelease, isUpcoming, SAME_RELEASE_DAYS } from '~/domain/shared/release-date'
import { withoutEditionMention } from '~/domain/shared/saga-title'
import type { BookTitle as BookTitleType } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import { isPresent, optionally } from '~/utils/input'
import { slugify } from '~/utils/slug'

const logger = createLogger('audible-catalogue')

/** Audible's public catalogue API for each language a recording is sold in —
 *  the one its own apps read, which needs no account to look a product up. */
const API_DOMAINS: Partial<Record<BookLanguage, string>> = {
  fr: 'api.audible.fr',
  de: 'api.audible.de',
  es: 'api.audible.es',
  it: 'api.audible.it',
  pt: 'api.audible.com.br',
  ja: 'api.audible.co.jp',
}

/** How Audible names each language on a product. */
const AUDIBLE_LANGUAGES: Partial<Record<BookLanguage, string>> = {
  fr: 'french',
  en: 'english',
  de: 'german',
  es: 'spanish',
  it: 'italian',
  pt: 'portuguese',
  ja: 'japanese',
}

const LOOKUP_TIMEOUT_MS = 5000

type Relationship = {
  title?: string
  relationship_type?: string
  relationship_to_product?: string
  asin?: string
  sequence?: string
  sku?: string
}

type Contributor = { name?: string }

type Product = {
  asin?: string
  sku?: string
  title?: string
  release_date?: string
  language?: string
  product_images?: Record<string, string>
  relationships?: Relationship[]
  authors?: Contributor[]
  narrators?: Contributor[]
  publisher_name?: string
  publisher_summary?: string
  merchandising_summary?: string
  runtime_length_min?: number
}

type ProductAnswer = { product?: Product }

type AudibleProduct = {
  /** The ASIN the reader's store sells it under, which may not be the one named. */
  asin: AudibleAsinType
  releaseDate?: ReleaseDateType
  coverUrl?: CoverUrlType
  publisher?: PublisherType
  narrators?: NarratorNameType[]
}

/** The recording Audible sells of a book in its language, found by its title
 *  and first author: whether a reader may take as an audiobook a story a
 *  friend holds on paper. Kept only on the same title and an author of the
 *  same name, folded as the shelf keys fold them, so a study of the book or a
 *  namesake is never taken for it. `unknown` when Audible sells none in that
 *  language, `unreachable` when it could not be asked. */
export const audibleEditionOf = async (
  title: string,
  author: string | undefined,
  language: BookLanguage,
): Promise<AudibleRecording | 'unknown' | 'unreachable'> => {
  const keywords = encodeURIComponent([title, author].filter(Boolean).join(' '))
  const answer = await askAudible<{ products?: Product[] }>(
    language,
    `products?keywords=${keywords}&num_results=20&${PRODUCT_GROUPS}`,
  )
  if (answer === 'unreachable') return answer
  const wanted = {
    title: slugify(withoutEditionMention(title)),
    author: author ? slugify(author) : undefined,
  }
  const found = (answer.products ?? [])
    .map((product) => recordingOf(product, language))
    .find(
      (recording) =>
        recording &&
        slugify(recording.title) === wanted.title &&
        (!wanted.author || recording.authors.some((name) => slugify(name) === wanted.author)),
    )
  return found ?? 'unknown'
}

/** The recording Audible sells of a book in that language, found by its title
 *  and an author, with the ASIN, release day and cover a release keeps: what
 *  confirms a recording the web search missed, or named without its ASIN.
 *  Kept only on the same title and an author of the same name, folded as the
 *  shelf keys fold them; of several readings, the first out, unless `reading`
 *  says which is meant. A placeholder is no recording. `unknown` when Audible
 *  sells none, `unreachable` when it could not be asked. */
export const audibleProductTitled = async (
  title: string,
  author: string,
  language: BookLanguage,
  reading: WantedReading = {},
): Promise<(AudibleProduct & { title: BookTitleType }) | 'unknown' | 'unreachable'> => {
  const keywords = encodeURIComponent(`${title} ${author}`)
  const answer = await askAudible<{ products?: Product[] }>(
    language,
    `products?keywords=${keywords}&num_results=20&${PRODUCT_GROUPS}`,
  )
  if (answer === 'unreachable') return answer
  const expected = AUDIBLE_LANGUAGES[language]
  const { narrator, announcedFor, orFirstPart, outOn } = reading
  const wanted = slugify(withoutEditionMention(title))
  const isFirstPart = (named: string) =>
    orFirstPart === true &&
    named.startsWith(`${wanted}-`) &&
    FIRST_PART.test(named.slice(wanted.length + 1))
  const [first] = (answer.products ?? [])
    .filter(
      (product) =>
        !isPlaceholder(product) &&
        !(outOn && isUpcoming(product.release_date, outOn)) &&
        (!expected || product.language === expected) &&
        [slugify(withoutEditionMention(product.title ?? ''))].some(
          (named) => named === wanted || isFirstPart(named),
        ) &&
        authorsAmongCredits(creditedNames(product.authors)).some(
          (name) => slugify(name) === slugify(author),
        ) &&
        (!narrator ||
          (product.narrators ?? []).some(
            (contributor) => slugify(contributor.name ?? '') === slugify(narrator),
          )),
    )
    .flatMap((product) => {
      const asin = optionally(product.asin, AudibleAsin)
      const named = optionally(withoutEditionMention(product.title ?? ''), BookTitle)
      if (!asin || !named) return []
      const releaseDate = optionally(product.release_date, ReleaseDate)
      const coverUrl = optionally(product.product_images?.['500'], CoverUrl)
      const publisher = publisherOf(product)
      const narrators = narratorsOf(product)
      return [
        {
          asin,
          title: named,
          ...(releaseDate ? { releaseDate } : {}),
          ...(coverUrl ? { coverUrl } : {}),
          ...(publisher ? { publisher } : {}),
          ...(narrators ? { narrators } : {}),
        },
      ]
    })
    .filter(
      ({ releaseDate }) =>
        !announcedFor || distanceTo(announcedFor, releaseDate) <= SAME_RELEASE_DAYS,
    )
    .sort(
      (left, right) =>
        // The book read whole, before its first part.
        Number(slugify(left.title) !== wanted) - Number(slugify(right.title) !== wanted) ||
        (announcedFor
          ? distanceTo(announcedFor, left.releaseDate) - distanceTo(announcedFor, right.releaseDate)
          : 0) ||
        (left.releaseDate ?? '9999').localeCompare(right.releaseDate ?? '9999'),
    )
  return first ?? 'unknown'
}

/** Which reading of a book is meant, when Audible sells several: a classic is
 *  recorded again every few years, under the same title and author. */
type WantedReading = {
  /** Who reads it. */
  narrator?: string
  /** The day, month or year it was announced for: the reading out nearest to
   *  it, and never one out long before or after. */
  announcedFor?: string
  /** Whether the first part will do for a book recorded in several: "Le Nom du
   *  Vent 1", "La Peur du Sage - Première partie". Never for a title its saga
   *  shares, whose "1" is another volume. */
  orFirstPart?: boolean
  /** A day: what is only announced by then is left out, so a new reading to
   *  come never hides the one on sale. */
  outOn?: string
}

/** What follows a title on the first part of its recording, as a slug:
 *  "1", "premiere-partie", "livre-premier-et-livre-second". */
const FIRST_PART = /^(1|(1re|premiere)-partie|partie-1|livre-premier(-.+)?|part-(1|one))$/

const distanceTo = (announcedFor: string, releaseDate: string | undefined) =>
  releaseDate ? daysFromRelease(releaseDate, announcedFor) : Number.POSITIVE_INFINITY

/** Who brings a recording out. Audible files what it holds a place for under a
 *  house of its own, « ZZZ - Series Advisor Placeholder », which is nobody. */
const publisherOf = (product: Product): PublisherType | undefined =>
  /placeholder/i.test(product.publisher_name ?? '')
    ? undefined
    : optionally(product.publisher_name, Publisher)

/** The names Audible lists that make one here, the odd credit dropped. */
const namesOf = <Name>(contributors: Contributor[] | undefined, make: (value: unknown) => Name) =>
  (contributors ?? []).map((contributor) => optionally(contributor.name, make)).filter(isPresent)

/** Who reads it, nothing when Audible does not say. */
const narratorsOf = (product: Product): NarratorNameType[] | undefined => {
  const narrators = namesOf(product.narrators, NarratorName).slice(0, MAX_NARRATORS)
  return narrators.length > 0 ? narrators : undefined
}

/** A product described as a recording, when it has a title and is recorded in
 *  that language. */
const recordingOf = (product: Product, language: BookLanguage): AudibleRecording | undefined => {
  const title = optionally(withoutEditionMention(product.title ?? ''), BookTitle)
  if (!title) return undefined
  const expected = AUDIBLE_LANGUAGES[language]
  if (expected && product.language && product.language !== expected) return undefined
  return {
    title,
    authors: authorsAmongCredits(creditedNames(product.authors))
      .map((author) => optionally(author, AuthorName))
      .filter(isPresent),
    narrators: narratorsOf(product) ?? [],
    publisher: publisherOf(product),
    synopsis: optionally(
      plainTextOf(product.publisher_summary ?? product.merchandising_summary),
      Synopsis,
    ),
    durationMinutes: optionally(product.runtime_length_min, ListeningMinutes),
    coverUrl: optionally(product.product_images?.['500'], CoverUrl),
  }
}

/** What Audible's own catalogue says of a recording a model named: the ASIN
 *  the reader's store sells it under, its release day and cover, or `unknown`
 *  when no such recording exists in that language — an ASIN Audible does not
 *  know answers an empty product, never a 404 — or `unreachable` when Audible
 *  could not be asked. The product pages themselves answer robots with a 503,
 *  which is why the API is asked instead.
 *
 *  A model searching the web often names an ASIN from another store: the
 *  audible.com one of a French or German recording (Neuromancien: B09VY3W1FF on
 *  audible.com, B09VY5GXM7 on audible.fr), or the audible.co.uk one of an
 *  English recording (We Are Legion: B01L0831K6 there, B01L082HJ2 on
 *  audible.com). So an ASIN the reader's store does not know is looked up on
 *  audible.com and audible.co.uk, and the same recording — same title, language
 *  and release day — sought in the reader's store.
 *
 *  It names a Kindle ASIN just as often, which no store knows. The recording is
 *  then sought by its title, and kept only when exactly one in that language
 *  carries it. */
export const audibleProductOf = async (
  asin: AudibleAsinType,
  language: BookLanguage,
  title?: string,
): Promise<AudibleProduct | 'unknown' | 'unreachable'> => {
  const domain = API_DOMAINS[language] ?? US_API_DOMAIN
  const product = await productOf(domain, asin, language)
  if (product !== 'unknown') return product
  for (const other of ENGLISH_API_DOMAINS.filter((store) => store !== domain)) {
    const elsewhere = await productOf(other, asin, language)
    if (elsewhere === 'unreachable') return elsewhere
    if (elsewhere !== 'unknown') return sameRecordingIn(domain, elsewhere, language)
  }
  return title ? onlyRecordingTitled(domain, title, language) : 'unknown'
}

const US_API_DOMAIN = 'api.audible.com'

/** The stores a model most often takes an ASIN from. */
const ENGLISH_API_DOMAINS = [US_API_DOMAIN, 'api.audible.co.uk']

const PRODUCT_GROUPS =
  'response_groups=product_desc,product_attrs,contributors,media&image_sizes=500'

type Described = AudibleProduct & { title: string; author?: string }

/** One product as one store describes it, `unknown` when that store does not
 *  sell it in that language. */
const productOf = async (
  domain: string,
  asin: AudibleAsinType,
  language: BookLanguage,
): Promise<Described | 'unknown' | 'unreachable'> => {
  const url = `https://${domain}/1.0/catalog/products/${asin}?${PRODUCT_GROUPS}`
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) })
    if (response.status === 404) return 'unknown'
    if (!response.ok) {
      logger.warn('Audible product lookup failed', { asin, domain, status: response.status })
      return 'unreachable'
    }
    const { product } = (await response.json()) as ProductAnswer
    return (product && describedOf(product, language)) ?? 'unknown'
  } catch (error) {
    logger.warn('Audible product lookup failed', { error, asin, domain })
    return 'unreachable'
  }
}

/** The recording a store sells as the one described elsewhere: found by its
 *  title and author, and kept only on the same title, language and release
 *  day, so a different edition or reading is never taken for it. */
const sameRecordingIn = async (
  domain: string,
  recording: Described,
  language: BookLanguage,
): Promise<AudibleProduct | 'unknown' | 'unreachable'> => {
  if (!recording.releaseDate) return 'unknown'
  const found = await searchedIn(domain, [recording.title, recording.author], language)
  if (found === 'unreachable') return found
  const same = found.find(
    (candidate) =>
      candidate.releaseDate === recording.releaseDate &&
      comparable(candidate.title) === comparable(recording.title),
  )
  return same ? productFrom(same) : 'unknown'
}

/** The one recording a store sells under exactly that title, `unknown` when
 *  none or several do — two readings of one book are never told apart by a
 *  guess. */
const onlyRecordingTitled = async (
  domain: string,
  title: string,
  language: BookLanguage,
): Promise<AudibleProduct | 'unknown' | 'unreachable'> => {
  const found = await searchedIn(domain, [title], language)
  if (found === 'unreachable') return found
  const titled = found.filter((candidate) => comparable(candidate.title) === comparable(title))
  return titled.length === 1 && titled[0] ? productFrom(titled[0]) : 'unknown'
}

/** What a store's search answers for those words, in that language. */
const searchedIn = async (
  domain: string,
  words: (string | undefined)[],
  language: BookLanguage,
): Promise<Described[] | 'unreachable'> => {
  const keywords = encodeURIComponent(words.filter(Boolean).join(' '))
  const url = `https://${domain}/1.0/catalog/products?keywords=${keywords}&num_results=20&${PRODUCT_GROUPS}`
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) })
    if (!response.ok) {
      logger.warn('Audible product search failed', { domain, status: response.status })
      return 'unreachable'
    }
    const { products } = (await response.json()) as { products?: Product[] }
    return (products ?? []).map((product) => describedOf(product, language)).filter(isPresent)
  } catch (error) {
    logger.warn('Audible product search failed', { error, domain })
    return 'unreachable'
  }
}

const productFrom = ({ title: _title, author: _author, ...product }: Described): AudibleProduct =>
  product

/** A product in that language, with the ASIN, title and first author it
 *  carries; nothing when it has no title or is recorded in another language. */
const describedOf = (product: Product, language: BookLanguage): Described | undefined => {
  const asin = optionally(product.asin, AudibleAsin)
  if (!asin || !product.title) return undefined
  const expected = AUDIBLE_LANGUAGES[language]
  if (expected && product.language && product.language !== expected) return undefined
  const releaseDate = optionally(product.release_date, ReleaseDate)
  const coverUrl = optionally(product.product_images?.['500'], CoverUrl)
  const publisher = publisherOf(product)
  const narrators = narratorsOf(product)
  return {
    asin,
    title: product.title,
    author: authorsAmongCredits(creditedNames(product.authors))[0],
    ...(releaseDate ? { releaseDate } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    ...(publisher ? { publisher } : {}),
    ...(narrators ? { narrators } : {}),
  }
}

const comparable = (title: string) =>
  withoutEditionMention(title).normalize('NFC').trim().toLowerCase()

/** Audible's answer to one catalogue request, or `unreachable`. */
const askAudible = async <Answer>(
  language: BookLanguage,
  path: string,
  domain = API_DOMAINS[language] ?? US_API_DOMAIN,
): Promise<Answer | 'unreachable'> => {
  try {
    const response = await fetch(`https://${domain}/1.0/catalog/${path}`, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    })
    if (!response.ok) {
      logger.warn('Audible catalogue request failed', { path, status: response.status })
      return 'unreachable'
    }
    return (await response.json()) as Answer
  } catch (error) {
    logger.warn('Audible catalogue request failed', { error, path })
    return 'unreachable'
  }
}

/** A product Audible lists, in a series and in a search, before any recording
 *  of that volume exists: dated 2200-01-01, without a cover, and listed beside
 *  the real recording once there is one — sometimes ahead of it, under the same
 *  number. Its SKU says so. */
const isPlaceholder = (entry: { sku?: string }) => entry.sku?.startsWith('PL_HLDR_') ?? false

/** Every numbered recording of the series one recording belongs to, as
 *  Audible's own catalogue in that language lists it: its number in the series,
 *  title, release day and cover — out or on preorder. What a saga heard is
 *  judged by, since a recording is out when Audible sells it, whatever the web
 *  says of the printed book or of another language. A placeholder is not a
 *  recording, so a volume Audible holds nothing but a placeholder for is left
 *  out. `unknown` when the recording belongs to no series Audible knows in
 *  that language.
 *
 *  An English recording is asked of the US store, then of the UK one: an
 *  ASIN is a store's own, and a library bought on audible.co.uk holds ASINs
 *  the US store knows nothing of. */
export const audibleSeriesOf = async (
  asin: AudibleAsinType,
  language: BookLanguage,
): Promise<FoundVolume[] | 'unknown' | 'unreachable'> => {
  const stores = language === 'en' ? ENGLISH_API_DOMAINS : [API_DOMAINS[language] ?? US_API_DOMAIN]
  for (const domain of stores) {
    const volumes = await seriesIn(domain, asin, language)
    if (volumes !== 'unknown') return volumes
  }
  return 'unknown'
}

/** The series of that recording as one store lists it. */
const seriesIn = async (
  domain: string,
  asin: AudibleAsinType,
  language: BookLanguage,
): Promise<FoundVolume[] | 'unknown' | 'unreachable'> => {
  const withRelationships = 'response_groups=relationships'
  const recording = await askAudible<ProductAnswer>(
    language,
    `products/${asin}?${withRelationships}`,
    domain,
  )
  if (recording === 'unreachable') return recording
  const seriesAsin = recording.product?.relationships?.find(
    (entry) => entry.relationship_type === 'series' && entry.relationship_to_product === 'parent',
  )?.asin
  if (!seriesAsin) return 'unknown'
  const series = await askAudible<ProductAnswer>(
    language,
    `products/${seriesAsin}?${withRelationships}`,
    domain,
  )
  if (series === 'unreachable') return series
  const numbers = new Map<string, number>()
  for (const entry of series.product?.relationships ?? []) {
    const number = Number(entry.sequence)
    const numbered =
      entry.relationship_type === 'series' &&
      entry.relationship_to_product === 'child' &&
      entry.asin &&
      !isPlaceholder(entry) &&
      Number.isInteger(number) &&
      number > 0
    if (numbered && entry.asin && ![...numbers.values()].includes(number))
      numbers.set(entry.asin, number)
  }
  if (numbers.size === 0) return 'unknown'
  const listed = await askAudible<{ products?: Product[] }>(
    language,
    `products?asins=${[...numbers.keys()].join(',')}&response_groups=product_attrs,contributors,media&image_sizes=500`,
    domain,
  )
  if (listed === 'unreachable') return listed
  const expected = AUDIBLE_LANGUAGES[language]
  const volumes = (listed.products ?? []).flatMap((product): FoundVolume[] => {
    const number = product.asin ? numbers.get(product.asin) : undefined
    const title = optionally(withoutEditionMention(product.title ?? ''), BookTitle)
    const recorded = optionally(product.asin, AudibleAsin)
    if (number === undefined || !title || !recorded) return []
    if (expected && product.language && product.language !== expected) return []
    const date = optionally(product.release_date, ReleaseDate)
    const coverUrl = optionally(product.product_images?.['500'], CoverUrl)
    const publisher = publisherOf(product)
    const narrators = narratorsOf(product)
    return [
      {
        number: VolumeNumber(number),
        title,
        asin: recorded,
        ...(date ? { date } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        ...(publisher ? { publisher } : {}),
        ...(narrators ? { narrators } : {}),
      },
    ]
  })
  return volumes.length > 0 ? volumes.sort((left, right) => left.number - right.number) : 'unknown'
}

/** How many recordings a narrator's search reads, the latest first: far more
 *  than a year of anyone's work. */
const NARRATED_READ = 50

/** At least this many of a narrator's latest recordings are kept, however old:
 *  a narrator who recorded nothing this year still shows what they read last. */
export const NARRATED_KEPT_AT_LEAST = 5

/** The names Audible credits, as it wrote them. */
const creditedNames = (contributors: Contributor[] | undefined): string[] =>
  (contributors ?? []).flatMap((contributor) => (contributor.name ? [contributor.name] : []))

/** A series name without the store's "[French Edition]" or "(French Edition)". */
const seriesNameOf = (title: string | undefined) =>
  optionally(title?.replace(/\s*[[(][^\])]*edition[\])]\s*$/i, '').trim(), SeriesName)

/** The recordings a narrator lent their voice to in one language, as Audible's
 *  own catalogue lists them by narrator, the latest first: every one out since
 *  `since`, and at least the `NARRATED_KEPT_AT_LEAST` latest. Kept only when
 *  the narrator's name, folded, is among the product's narrators — the search
 *  also answers namesakes and near names. Free and exact, where a web search
 *  missed most of a narrator's work. `unreachable` when Audible could not be
 *  asked. */
export const audibleNarratedBy = async (
  name: string,
  language: BookLanguage,
  since: string,
): Promise<NarratedWork[] | 'unreachable'> => {
  const answer = await askAudible<{ products?: Product[] }>(
    language,
    `products?narrator=${encodeURIComponent(name)}&num_results=${NARRATED_READ}&products_sort_by=-ReleaseDate&${PRODUCT_GROUPS.replace('media', 'media,relationships')}`,
  )
  if (answer === 'unreachable') return answer
  const wanted = slugify(name)
  const expected = AUDIBLE_LANGUAGES[language]
  const seen = new Set<string>()
  const works = (answer.products ?? []).flatMap((product): NarratedWork[] => {
    const title = optionally(withoutEditionMention(product.title ?? ''), BookTitle)
    const asin = optionally(product.asin, AudibleAsin)
    const date = optionally(product.release_date, ReleaseDate)
    if (!title || !asin || !date) return []
    if (expected && product.language && product.language !== expected) return []
    if (!(product.narrators ?? []).some((narrator) => slugify(narrator.name ?? '') === wanted))
      return []
    // One reading of a story: the abridged or the re-release is the same work.
    if (seen.has(slugify(title))) return []
    seen.add(slugify(title))
    const series = product.relationships?.find(
      (entry) => entry.relationship_type === 'series' && entry.relationship_to_product === 'parent',
    )
    const seriesName = seriesNameOf(series?.title)
    const number = Number(series?.sequence)
    const coverUrl = optionally(product.product_images?.['500'], CoverUrl)
    const publisher = publisherOf(product)
    const narrators = narratorsOf(product)
    return [
      {
        title,
        date,
        asin,
        authors: authorsAmongCredits(creditedNames(product.authors))
          .map((author) => optionally(author, AuthorName))
          .filter(isPresent),
        ...(coverUrl ? { coverUrl } : {}),
        ...(publisher ? { publisher } : {}),
        ...(narrators ? { narrators } : {}),
        ...(seriesName ? { seriesName } : {}),
        ...(seriesName && Number.isInteger(number) && number > 0
          ? { volume: VolumeNumber(number) }
          : {}),
      },
    ]
  })
  return works.filter((work, index) => index < NARRATED_KEPT_AT_LEAST || (work.date ?? '') >= since)
}
