import { sendingOf } from '~/domain/friendship/business-rules'
import * as repository from '~/domain/friendship/infrastructure/repository'
import {
  freshInvitationCode,
  friendshipIdOf,
  invitationCodeIn,
} from '~/domain/friendship/primitives'
import type { Friendship, Invitation, SentInvitation } from '~/domain/friendship/types'
import type { UserId } from '~/domain/shared/types'

/** How long an invitation stands. Long enough to be sent and picked up a few
 *  days later, short enough that a link forwarded around a group chat a month
 *  on no longer opens anybody's library. */
const INVITATION_DAYS = 7

const DAY_MS = 86_400_000

export namespace FriendshipCommand {
  /** The reader's invitation: the one still standing, or a fresh one.
   *
   *  Reused rather than piled up. A reader who taps "invite" three times has
   *  shared one link three times, and every extra code would be another key to
   *  their library outstanding.
   *
   *  The lapsed ones are swept on the way past: nothing reads them again, and
   *  left in place each would cost a read on every later invitation. */
  export const invite = async (userId: UserId, now = new Date()): Promise<Invitation> => {
    const standing = await repository.findInvitationsBy(userId)
    const live = standing.find((invitation) => invitation.expiresAt > now)
    if (live) return live
    await repository.removeInvitations(standing.map((invitation) => invitation.code))
    return repository.saveInvitation({
      code: freshInvitationCode(),
      userId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + INVITATION_DAYS * DAY_MS),
    })
  }

  /** Send one person an invitation of their own, or send it again.
   *
   *  `sent` when a push is to leave, `quiet` when none is: pushed less than a
   *  day ago, refused lately, or the sender is blocked. The sender is answered
   *  the same either way. Inviting somebody the reader had blocked lifts the
   *  block: they could not take the invitation up otherwise. */
  export const sendTo = (
    userId: UserId,
    to: UserId,
    sharedFriendId: UserId,
    now = new Date(),
  ): Promise<{ outcome: 'sent' | 'quiet'; invitation: SentInvitation } | 'already-friends'> => {
    const fresh: SentInvitation = {
      code: freshInvitationCode(),
      userId,
      to,
      sharedFriendId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + INVITATION_DAYS * DAY_MS),
    }
    return repository.sendInvitation(fresh, friendshipIdOf(userId, to), (standing, isBlocked) =>
      sendingOf(standing, isBlocked, fresh, now),
    )
  }

  /** Turn an invitation down: it stops waiting, and the same person is not
   *  heard again for a month. They are not told. */
  export const refuse = (
    userId: UserId,
    senderId: UserId,
    now = new Date(),
  ): Promise<'refused' | 'not-found'> => repository.refuseInvitation(userId, senderId, now)

  /** Never hear again from somebody who sent an invitation. They are not told,
   *  and neither can take up a link of the other's. `not-found` for somebody
   *  who never invited the reader. */
  export const block = (
    userId: UserId,
    senderId: UserId,
    now = new Date(),
  ): Promise<'blocked' | 'not-found'> => repository.blockSender(userId, senderId, now)

  /** Let somebody invite the reader again, from now on: what they sent while
   *  blocked is forgotten, so it neither appears nor holds the next one back. */
  export const unblock = (userId: UserId, blockedId: UserId): Promise<void> =>
    repository.unblock(userId, blockedId)

  /** Take an invitation up.
   *
   *  The code is spent on success: it opened the library it was meant to open,
   *  and leaving it live would let whoever else the link reached in too. An
   *  expired one is cleaned up on the way past rather than left to rot.
   *
   *  An invitation sent to one person opens for them alone, even refused
   *  before. Between two readers one of whom blocked the other, no code opens
   *  anything: it answers not-found, as if it named nothing.
   *
   *  Read, checked, written and spent in one transaction: two readers tapping
   *  the same forwarded link at once get one friendship between them, the
   *  other finds the code gone.
   *
   *  A reader taking up a fresh link from someone already their friend is not
   *  an error: it answers the friendship that already exists. A code already
   *  spent, even by the same reader a moment before, is gone and answers
   *  not-found. */
  export const accept = async (
    userId: UserId,
    code: string,
    now = new Date(),
  ): Promise<Friendship | 'not-found' | 'expired' | 'own-invitation'> => {
    // Whatever the app hands over: the code, the link that ends with it, typed
    // in lower case or pasted with a stray space around it.
    const parsed = invitationCodeIn(code)
    if (!parsed) return 'not-found'
    return repository.takeUpInvitation(
      parsed,
      userId,
      (senderId) => ({
        id: friendshipIdOf(senderId, userId),
        userIds: [senderId, userId].sort() as UserId[],
        since: now,
      }),
      now,
    )
  }

  /** Either of the two can end it, and it ends for both: one document, one
   *  fact, and a reader who no longer wants to be read must not have to ask the
   *  other to agree. */
  export const remove = async (
    userId: UserId,
    friendId: UserId,
  ): Promise<'removed' | 'not-found'> => {
    const id = friendshipIdOf(userId, friendId)
    const friendship = (await repository.findAllByUser(userId)).find((entry) => entry.id === id)
    if (!friendship) return 'not-found'
    await repository.removeFriendship(friendship)
    return 'removed'
  }

  /** An account deletion takes its friendships with it, the invitations it sent
   *  or received, and the blocks on either side. */
  export const deleteAllForUser = (userId: UserId): Promise<void> =>
    repository.removeAllByUser(userId)
}
