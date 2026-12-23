import { recommenderKeyOf } from '~/domain/book/primitives'
import { platformsAfter } from '~/domain/influencer/business-rules'
import * as repository from '~/domain/influencer/infrastructure/repository'
import type { SocialPlatform } from '~/domain/influencer/types'
import type { PersonName, UserId } from '~/domain/shared/types'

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

  export const deleteAllForUser = (userId: UserId): Promise<void> =>
    repository.removeAllByUser(userId)
}
