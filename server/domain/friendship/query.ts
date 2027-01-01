import { awaitsAnswer } from '~/domain/friendship/business-rules'
import * as repository from '~/domain/friendship/infrastructure/repository'
import type { Friendship, ReaderBlock, SentInvitation } from '~/domain/friendship/types'
import type { UserId } from '~/domain/shared/types'

export namespace FriendshipQuery {
  export const all = (userId: UserId): Promise<Friendship[]> => repository.findAllByUser(userId)

  /** The other half of every friendship the reader is in. */
  export const friendsOf = async (userId: UserId): Promise<UserId[]> =>
    (await all(userId)).flatMap((friendship) =>
      friendship.userIds.filter((member) => member !== userId),
    )

  /** Whether one reader may read another's library at all. Every read of
   *  somebody else's books goes through this. */
  export const areFriends = async (userId: UserId, otherId: UserId): Promise<boolean> =>
    (await friendsOf(userId)).includes(otherId)

  /** The people the reader invited whose invitation still stands, one they
   *  refused included: the reader is never told. */
  export const invitedBy = async (userId: UserId, now = new Date()): Promise<UserId[]> =>
    (await repository.findSentBy(userId)).flatMap((invitation) =>
      invitation.expiresAt > now ? [invitation.to] : [],
    )

  /** The invitations waiting for the reader's answer, the latest first. */
  export const awaitingAnswerOf = async (
    userId: UserId,
    now = new Date(),
  ): Promise<SentInvitation[]> =>
    (await repository.findReceivedBy(userId))
      .filter((invitation) => awaitsAnswer(invitation, now))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())

  /** Whom the reader blocked, the latest first. */
  export const blocksOf = async (userId: UserId): Promise<ReaderBlock[]> =>
    (await repository.findBlocksBy(userId)).sort(
      (left, right) => right.since.getTime() - left.since.getTime(),
    )
}
