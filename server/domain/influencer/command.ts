import { recommenderKeyOf } from '~/domain/book/primitives'
import type { RecommenderKey } from '~/domain/book/types'
import {
  accountsAfter,
  avatarSourcesOf,
  lookedUpOver,
  platformsAfter,
  withCorrection,
} from '~/domain/influencer/business-rules'
import { copiedAvatar } from '~/domain/influencer/infrastructure/avatar'
import * as repository from '~/domain/influencer/infrastructure/repository'
import { InfluencerBiography } from '~/domain/influencer/primitives'
import { influencerPrompt } from '~/domain/influencer/prompts'
import { INFLUENCER_SCHEMA, type InfluencerOutput } from '~/domain/influencer/schemas'
import {
  type InfluencerAccount,
  type InfluencerCatalogue,
  type InfluencerCorrection,
  SOCIAL_PLATFORMS,
  type SocialPlatform,
} from '~/domain/influencer/types'
import type { Language } from '~/domain/shared/language'
import { PersonName as PersonNameOf } from '~/domain/shared/primitives'
import type { PersonName, UserId } from '~/domain/shared/types'
import { generate } from '~/system/gemini'
import { withinDailyCap } from '~/system/gemini/daily-cap'
import type { AiStepUsage } from '~/system/gemini/usage'
import { createLogger } from '~/system/logger'
import { isSubscriptionRequired, requireSubscriber } from '~/system/subscriber-gate'
import { isPresent, optionally } from '~/utils/input'

const logger = createLogger('influencer')

/** Accounts looked up a day, for every reader together: about €0.05 each. */
export const INFLUENCER_DAILY_CAP = 30

const accountOf = ({ platform, handle }: InfluencerOutput['accounts'][number]) => {
  const known = SOCIAL_PLATFORMS.find((value) => value === platform && value !== 'other')
  const name = optionally(handle, PersonNameOf)
  return known && name ? { platform: known, handle: name } : undefined
}

export namespace InfluencerCommand {
  /** The reader scanned a screenshot this account posted, on this network when
   *  the scan could tell: what its page links to. Seen again, it keeps the
   *  networks already known and the handle as last shown. */
  export const sighted = async (
    userId: UserId,
    handle: PersonName,
    platform: SocialPlatform | undefined,
  ): Promise<void> => {
    const key = recommenderKeyOf(handle)
    const known = await repository.findBy(userId, key)
    await repository.save({
      userId,
      key,
      handle,
      platforms: platformsAfter(known?.platforms ?? [], platform),
      lastSeenAt: new Date(),
    })
  }

  /** Ask the web who an account is, once for every reader in this language:
   *  its handle on the other networks (kept only when a source links them),
   *  two sentences on it, and its picture, copied into the app's storage.
   *  One grounded call, within the day's cap for the whole app.
   *
   *  Never throws: the page draws the reader's books. An answer with nothing
   *  in it, or a failed call, is remembered as a miss and no opening asks
   *  again for a month. Refused for a caller without Premium, or past the
   *  day's cap, nothing is stored and a later opening asks again. */
  export const catalogueFromWeb = async (
    key: RecommenderKey,
    handle: PersonName,
    seen: readonly InfluencerAccount[],
    language: Language,
    at: Date = new Date(),
  ): Promise<{ catalogue?: InfluencerCatalogue; usage?: AiStepUsage }> => {
    try {
      await requireSubscriber()
    } catch (error) {
      if (isSubscriptionRequired(error)) return {}
      throw error
    }
    if (!(await withinDailyCap('influencer', INFLUENCER_DAILY_CAP, at))) return {}
    const missed: InfluencerCatalogue = {
      key,
      language,
      accounts: [...seen],
      missedAt: at,
    }
    try {
      const { value, usage } = await generate<InfluencerOutput>({
        step: 'influencer',
        parts: [{ text: influencerPrompt(handle, [...seen], language) }],
        responseSchema: INFLUENCER_SCHEMA,
        grounded: true,
      })
      const accounts = accountsAfter(seen, value.accounts.map(accountOf).filter(isPresent))
      const biography = optionally(value.biography ?? undefined, InfluencerBiography)
      const avatarPath = await copiedAvatar(
        key,
        avatarSourcesOf(value.avatarUrl ?? undefined, accounts),
      )
      const found =
        biography !== undefined || avatarPath !== undefined || accounts.length > seen.length
      const catalogue: InfluencerCatalogue = found
        ? { key, language, accounts, biography, avatarPath, cataloguedAt: at }
        : missed
      return { catalogue: await saved(catalogue), usage }
    } catch (error) {
      if (isSubscriptionRequired(error)) return {}
      logger.error('influencer catalogue generation failed', { error, key })
      return { catalogue: await saved(missed) }
    }
  }

  /** Stores what a lookup found over the catalogue as it stands, and answers
   *  what is then stored, logging a failed write rather than failing the page:
   *  the reader still sees what was found. */
  const saved = async (found: InfluencerCatalogue): Promise<InfluencerCatalogue> => {
    try {
      const stored = await repository.reviseCatalogue(found.key, found.language, (current) =>
        lookedUpOver(current, found),
      )
      return stored ?? found
    } catch (error) {
      logger.warn('influencer catalogue not recorded', { error, key: found.key })
      return found
    }
  }

  /** Hearts the account, or takes the heart back. Answers what is now true. */
  export const setFavorite = async (
    userId: UserId,
    key: RecommenderKey,
    favorite: boolean,
    at: Date = new Date(),
  ): Promise<boolean> => {
    if (favorite) await repository.saveFavorite({ userId, key, favoritedAt: at })
    else await repository.removeFavorite(userId, key)
    return favorite
  }

  /** Writes a reader's correction into the account's catalogue in this
   *  language, for every reader, on the catalogue as it stands. One nobody
   *  looked up starts from the accounts the screenshots showed. */
  export const correct = (
    key: RecommenderKey,
    language: Language,
    seen: readonly InfluencerAccount[],
    correction: InfluencerCorrection,
    at: Date = new Date(),
  ): Promise<InfluencerCatalogue | undefined> =>
    repository.reviseCatalogue(key, language, (stored) =>
      withCorrection(stored ?? { key, language, accounts: [...seen] }, correction, at),
    )

  /** Copies a picture the reader chose into the app's storage, under a path
   *  of its own. Undefined when the address serves no image. */
  export const copyPortrait = (key: RecommenderKey, source: string) =>
    copiedAvatar(key, [source], source)

  export const deleteAllForUser = async (userId: UserId): Promise<void> => {
    await Promise.all([repository.removeAllByUser(userId), repository.removeFavoritesOf(userId)])
  }
}
