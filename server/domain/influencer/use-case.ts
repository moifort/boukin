import { match } from 'ts-pattern'
import { AdminCommand } from '~/domain/admin/command'
import { recommenderKeyOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type { Book, RecommenderKey } from '~/domain/book/types'
import {
  accountsAfter,
  isWorthCataloguing,
  linksOfAccounts,
  recommendationsRead,
} from '~/domain/influencer/business-rules'
import { InfluencerCommand } from '~/domain/influencer/command'
import { InfluencerQuery } from '~/domain/influencer/query'
import type {
  InfluencerAccount,
  InfluencerCatalogue,
  InfluencerPage,
  InfluencerProfile,
  SocialPlatform,
} from '~/domain/influencer/types'
import type { Language } from '~/domain/shared/language'
import type { PersonName, UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import type { ObjectPath } from '~/system/object-store/types'
import { foldedText } from '~/utils/slug'

const logger = createLogger('influencer')

/** An account in the Library's list: its picture and the reader's books it
 *  recommended, the latest added first. */
export type FollowedInfluencer = {
  key: RecommenderKey
  handle: PersonName
  platforms: SocialPlatform[]
  avatarPath?: ObjectPath
  lastSeenAt: Date
  books: Book[]
}

export type InfluencerOrder = 'recent' | 'name'

/** The accounts the screenshots showed: the handle on each network it was
 *  met on. */
const seenAccountsOf = ({ platforms, handle }: InfluencerProfile): InfluencerAccount[] =>
  platforms.filter((platform) => platform !== 'other').map((platform) => ({ platform, handle }))

/** The profile with what the web found: each network's address from the
 *  account's own handle there. */
const withCatalogue = (
  profile: InfluencerProfile,
  seen: readonly InfluencerAccount[],
  catalogue: InfluencerCatalogue | undefined,
  awaitingCatalogue: boolean,
): InfluencerPage => {
  if (!catalogue?.cataloguedAt) return { ...profile, awaitingCatalogue }
  const accounts = accountsAfter(seen, catalogue.accounts)
  const platforms = [
    ...profile.platforms,
    ...accounts.map((account) => account.platform).filter((p) => !profile.platforms.includes(p)),
  ]
  return {
    ...profile,
    platforms,
    links: linksOfAccounts(accounts),
    biography: catalogue.biography,
    avatarPath: catalogue.avatarPath,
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
    const profile = await InfluencerQuery.profile(userId, name)
    if (!profile) return undefined
    if (!profile.sighted) return { ...profile, awaitingCatalogue: false }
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

  /** The accounts the reader scanned a post of and that still recommend one
   *  of their books, with their pictures: the Library's « Influenceurs »
   *  list. The library once, the sightings once, their catalogues in one
   *  getAll; nothing is asked of the web. */
  export const followed = async (
    userId: UserId,
    language: Language,
    order: InfluencerOrder,
  ): Promise<FollowedInfluencer[]> => {
    const [sightings, books] = await Promise.all([
      InfluencerQuery.sightings(userId),
      BookQuery.shelf(userId),
    ])
    const byKey = new Map<string, Book[]>()
    for (const book of books) {
      const recommender = book.recommendation?.recommenderName
      if (!recommender) continue
      const key = recommenderKeyOf(recommender)
      byKey.set(key, [...(byKey.get(key) ?? []), book])
    }
    const kept = sightings.filter((sighting) => byKey.has(sighting.key))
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
        lastSeenAt: sighting.lastSeenAt,
        books: [...toRead, ...read, ...dropped],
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
