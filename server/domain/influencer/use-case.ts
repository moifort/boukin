import { match } from 'ts-pattern'
import { AdminCommand } from '~/domain/admin/command'
import { accountBehind as accountBehindEdition } from '~/domain/awaited-edition/business-rules'
import { AwaitedEditionUseCase } from '~/domain/awaited-edition/use-case'
import { recommenderKeyOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type { Book, RecommenderKey } from '~/domain/book/types'
import { CatalogueCorrectionCommand } from '~/domain/catalogue-correction/command'
import {
  accountsShown,
  isWorthCataloguing,
  linksOfAccounts,
  networkPhotosOf,
  recommendationsRead,
} from '~/domain/influencer/business-rules'
import { InfluencerCommand } from '~/domain/influencer/command'
import { InfluencerQuery } from '~/domain/influencer/query'
import type {
  InfluencerAccount,
  InfluencerCatalogue,
  InfluencerCorrection,
  InfluencerPage,
  InfluencerPortraitChoice,
  InfluencerProfile,
  InfluencerWishlist,
  SocialPlatform,
} from '~/domain/influencer/types'
import type { Language } from '~/domain/shared/language'
import type { PersonName, UserId } from '~/domain/shared/types'
import { accountBehind as accountBehindWish } from '~/domain/wish/business-rules'
import { WishUseCase } from '~/domain/wish/use-case'
import { createLogger } from '~/system/logger'
import type { ObjectPath } from '~/system/object-store/types'
import { USER_AGENT } from '~/utils/fetch'
import { fetchPublic } from '~/utils/public-url'
import { foldedText } from '~/utils/slug'

const logger = createLogger('influencer')

/** A corrected value as the correction log keeps it: a text, or null. */
const textOf = (value: unknown): string | null =>
  value === undefined ? null : typeof value === 'string' ? value : JSON.stringify(value)

/** Whether an address answers with an image, within a few seconds. Every hop is
 *  public: unavatar.io redirects to the network's own picture. */
const servesImage = async (url: string): Promise<boolean> => {
  try {
    const response = await fetchPublic(url, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(6_000),
    })
    if (!response) return false
    await response.body?.cancel()
    return response.ok && (response.headers.get('content-type') ?? '').startsWith('image/')
  } catch (error) {
    logger.info('influencer photo not answered', { error, host: URL.parse(url)?.host })
    return false
  }
}

/** An account in the Library's list: its picture and the reader's books it
 *  recommended, the latest added first, those of the wishlist apart. */
export type FollowedInfluencer = {
  key: RecommenderKey
  handle: PersonName
  platforms: SocialPlatform[]
  avatarPath?: ObjectPath
  /** The reader hearted the account. */
  favorite: boolean
  lastSeenAt: Date
  books: Book[]
  wishlist: InfluencerWishlist
}

export type InfluencerOrder = 'recent' | 'name'

/** The accounts the screenshots showed: the handle on each network it was
 *  met on. */
const seenAccountsOf = ({ platforms, handle }: InfluencerProfile): InfluencerAccount[] =>
  platforms.filter((platform) => platform !== 'other').map((platform) => ({ platform, handle }))

/** The wishlist's books a screenshot's account recommended, one account's
 *  alone when `recommender` names it. */
const wishlistOf = async (
  userId: UserId,
  language: Language,
  recommender?: RecommenderKey,
): Promise<InfluencerWishlist> => {
  const [wishes, awaited] = await Promise.all([
    WishUseCase.recommendedByAccounts(userId, language, recommender),
    AwaitedEditionUseCase.recommendedByAccounts(userId, recommender),
  ])
  return { wishes, awaited }
}

const sizeOf = ({ wishes, awaited }: InfluencerWishlist) => wishes.length + awaited.length

/** The profile with what the web found: each network's address from the
 *  account's own handle there. */
const withCatalogue = (
  profile: InfluencerProfile & { wishlist: InfluencerWishlist },
  seen: readonly InfluencerAccount[],
  catalogue: InfluencerCatalogue | undefined,
  awaitingCatalogue: boolean,
): InfluencerPage => {
  if (!catalogue?.cataloguedAt) return { ...profile, accounts: [...seen], awaitingCatalogue }
  const accounts = accountsShown(seen, catalogue)
  const corrected = catalogue.corrected?.includes('accounts') === true
  const fromAccounts = accounts.map((account) => account.platform)
  const platforms = corrected
    ? fromAccounts
    : [...profile.platforms, ...fromAccounts.filter((p) => !profile.platforms.includes(p))]
  return {
    ...profile,
    platforms,
    links: linksOfAccounts(accounts),
    biography: catalogue.biography,
    avatarPath: catalogue.avatarPath,
    accounts,
    awaitingCatalogue,
  }
}

export namespace InfluencerUseCase {
  /** The page of the account a recommendation names. An account the reader
   *  scanned a post of is looked up on the web on its first opening, once for
   *  every reader in this language; a name typed by hand never is.
   *
   *  `waitForCatalogue: false` answers at once with what is stored, and says
   *  `awaitingCatalogue` when the lookup is what would come next: the app
   *  draws the page and asks again, waiting. */
  export const page = async (
    userId: UserId,
    name: PersonName,
    language: Language,
    { waitForCatalogue = true }: { waitForCatalogue?: boolean } = {},
  ): Promise<InfluencerPage | undefined> => {
    const wishlist = await wishlistOf(userId, language, recommenderKeyOf(name))
    const held = await InfluencerQuery.profile(userId, name, sizeOf(wishlist))
    if (!held) return undefined
    const profile = { ...held, wishlist }
    if (!profile.sighted) return { ...profile, accounts: [], awaitingCatalogue: false }
    const { key } = profile
    const seen = seenAccountsOf(profile)
    const known = await InfluencerQuery.catalogue(key, language)
    if (!isWorthCataloguing(known, new Date())) return withCatalogue(profile, seen, known, false)
    if (!waitForCatalogue) return withCatalogue(profile, seen, known, true)
    const { catalogue, usage } = await InfluencerCommand.catalogueFromWeb(
      key,
      profile.handle,
      seen,
      language,
    )
    // Telemetry: the catalogue is stored, a failed counter write is only logged.
    if (usage)
      await AdminCommand.recordCatalogueUsage(usage).catch((error) =>
        logger.warn('AI usage not recorded', { error }),
      )
    return withCatalogue(profile, seen, catalogue ?? known, false)
  }

  /** A reader's correction of an account they scanned a post of, for every
   *  reader in this language: its biography, its handle on each network, its
   *  picture, chosen among `portraitChoices` or pasted, copied into the app's
   *  storage. Free: no AI call. Answers the page as it now reads; undefined
   *  for an account the reader never scanned a post of (a name typed by hand
   *  is somebody the app cannot tell apart), `not-an-image` for a picture
   *  address that serves none. */
  export const correct = async (
    userId: UserId,
    name: PersonName,
    language: Language,
    { avatarUrl, ...fields }: Omit<InfluencerCorrection, 'avatarPath'> & { avatarUrl?: string },
  ): Promise<InfluencerPage | undefined | 'not-an-image'> => {
    const profile = await InfluencerQuery.profile(userId, name)
    if (!profile?.sighted) return undefined
    const correction: InfluencerCorrection = { ...fields }
    if (avatarUrl !== undefined) {
      const avatarPath = await InfluencerCommand.copyPortrait(profile.key, avatarUrl)
      if (!avatarPath) return 'not-an-image'
      correction.avatarPath = avatarPath
    }
    const known = await InfluencerQuery.catalogue(profile.key, language)
    await InfluencerCommand.correct(profile.key, language, seenAccountsOf(profile), correction)
    await CatalogueCorrectionCommand.record(
      userId,
      'influencer',
      profile.key,
      (Object.keys(correction) as (keyof InfluencerCorrection)[]).map((field) => ({
        field,
        before: textOf(known?.[field]),
        after: textOf(correction[field]),
      })),
    )
    return page(userId, name, language, { waitForCatalogue: false })
  }

  /** The pictures the reader may give an account: the one drawn now, apart,
   *  and its photo on each of its networks unavatar.io answers for. Free.
   *  Undefined for
   *  an account the reader never scanned a post of. */
  export const portraitChoices = async (
    userId: UserId,
    name: PersonName,
    language: Language,
  ): Promise<{ current?: ObjectPath; choices: InfluencerPortraitChoice[] } | undefined> => {
    const shown = await page(userId, name, language, { waitForCatalogue: false })
    if (!shown?.sighted) return undefined
    const photos = networkPhotosOf(shown.accounts)
    const answered = await Promise.all(photos.map((photo) => servesImage(photo.url)))
    return { current: shown.avatarPath, choices: photos.filter((_, index) => answered[index]) }
  }

  /** The accounts the reader scanned a post of and that still recommend one
   *  of their books, on the shelf or in the wishlist, with their pictures:
   *  the Library's « Influenceurs » list. The library, the wishlist, the hearts
   *  and the sightings once, their catalogues in one getAll; nothing is asked of the web. */
  export const followed = async (
    userId: UserId,
    language: Language,
    order: InfluencerOrder,
  ): Promise<FollowedInfluencer[]> => {
    const [sightings, books, wished, hearted] = await Promise.all([
      InfluencerQuery.sightings(userId),
      BookQuery.shelf(userId),
      wishlistOf(userId, language),
      InfluencerQuery.favoriteKeys(userId),
    ])
    const byKey = new Map<string, Book[]>()
    for (const book of books) {
      const recommender = book.recommendation?.recommenderName
      if (!recommender) continue
      const key = recommenderKeyOf(recommender)
      byKey.set(key, [...(byKey.get(key) ?? []), book])
    }
    const wishlistBy = (key: RecommenderKey): InfluencerWishlist => {
      const isTheirs = (name: string | undefined) => !!name && recommenderKeyOf(name) === key
      return {
        wishes: wished.wishes.filter((wish) => isTheirs(accountBehindWish(wish))),
        awaited: wished.awaited.filter((view) => isTheirs(accountBehindEdition(view, userId))),
      }
    }
    const kept = sightings
      .map((sighting) => ({ ...sighting, wishlist: wishlistBy(sighting.key) }))
      .filter(({ key, wishlist }) => byKey.has(key) || sizeOf(wishlist) > 0)
    const catalogues = await InfluencerQuery.catalogues(
      kept.map((sighting) => sighting.key),
      language,
    )
    const pictureOf = (key: RecommenderKey) =>
      catalogues.find((catalogue) => catalogue.key === key)?.avatarPath
    const influencers = kept.map((sighting) => {
      const { toRead, read, dropped } = recommendationsRead(byKey.get(sighting.key) ?? [])
      return {
        key: sighting.key,
        handle: sighting.handle,
        platforms: sighting.platforms,
        avatarPath: pictureOf(sighting.key),
        favorite: hearted.has(sighting.key),
        lastSeenAt: sighting.lastSeenAt,
        books: [...toRead, ...read, ...dropped],
        wishlist: sighting.wishlist,
      }
    })
    return match(order)
      .with('recent', () =>
        influencers.sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime()),
      )
      .with('name', () =>
        influencers.sort((a, b) =>
          foldedText(a.handle.replace(/^@/u, '')).localeCompare(
            foldedText(b.handle.replace(/^@/u, '')),
          ),
        ),
      )
      .exhaustive()
  }
}
