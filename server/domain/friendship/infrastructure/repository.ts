import type {
  Friendship,
  Invitation,
  InvitationCode,
  ReaderBlock,
  SentInvitation,
} from '~/domain/friendship/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import { evictFromRequestCache, memoizedPerRequest } from '~/system/request-cache'
import {
  compositeId,
  deleteInBatches,
  genericDataConverter,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// Flat, like every other collection. The code IS the document id: an invitation
// is looked up by the only thing the person holding it knows.
const invitations = () =>
  db().collection('friend-invitations').withConverter(genericDataConverter<Invitation>())

// One document per sender and recipient, keyed by the two in that order: asking
// twice at once meets on one document.
const sentInvitations = () =>
  db().collection('sent-invitations').withConverter(genericDataConverter<SentInvitation>())

const sentInvitationOf = (senderId: UserId, to: UserId) =>
  sentInvitations().doc(compositeId(senderId, to))

// One document per reader and person they blocked.
const blocks = () =>
  db().collection('reader-blocks').withConverter(genericDataConverter<ReaderBlock>())

const blockOf = (userId: UserId, blockedId: UserId) => blocks().doc(compositeId(userId, blockedId))

// One document per pair, keyed by the two ids sorted, so the friendship is the
// same row whichever of the two reads it.
const friendships = () =>
  db().collection('friendships').withConverter(genericDataConverter<Friendship>())

export const findInvitationsBy = async (userId: UserId): Promise<Invitation[]> =>
  (await invitations().where('userId', '==', userId).get()).docs.map((doc) => doc.data())

export const saveInvitation = async (invitation: Invitation): Promise<Invitation> => {
  await invitations().doc(invitation.code).set(withoutAbsentFields(invitation))
  return invitation
}

export const findSentBy = async (userId: UserId): Promise<SentInvitation[]> =>
  (await sentInvitations().where('userId', '==', userId).get()).docs.map((doc) => doc.data())

export const findReceivedBy = async (userId: UserId): Promise<SentInvitation[]> =>
  (await sentInvitations().where('to', '==', userId).get()).docs.map((doc) => doc.data())

export const findBlocksBy = async (userId: UserId): Promise<ReaderBlock[]> =>
  (await blocks().where('userId', '==', userId).get()).docs.map((doc) => doc.data())

/** Store what `sendingOf` makes of the invitation as it stands right now, in
 *  one transaction: one person asked twice at once is pushed once, and a
 *  refusal, a block or a friendship landing meanwhile is seen. A block the
 *  sender had on the recipient is lifted, with what they sent meanwhile. */
export const sendInvitation = <Sending extends { invitation: SentInvitation }>(
  { userId, to }: SentInvitation,
  friendshipId: string,
  sendingOf: (standing: SentInvitation | undefined, isBlocked: boolean) => Sending,
): Promise<Sending | 'already-friends'> =>
  transactionally(async (transaction) => {
    const ref = sentInvitationOf(userId, to)
    const [friendship, standing, blocked, lifted] = await Promise.all([
      transaction.get(friendships().doc(friendshipId)),
      transaction.get(ref),
      transaction.get(blockOf(to, userId)),
      transaction.get(blockOf(userId, to)),
    ])
    if (friendship.exists) return 'already-friends' as const
    const sending = sendingOf(standing.data(), blocked.exists)
    transaction.set(ref, withoutAbsentFields(sending.invitation))
    if (lifted.exists) {
      transaction.delete(blockOf(userId, to))
      transaction.delete(sentInvitationOf(to, userId))
    }
    return sending
  })

export const refuseInvitation = (
  userId: UserId,
  senderId: UserId,
  now: Date,
): Promise<'refused' | 'not-found'> =>
  transactionally(async (transaction) => {
    const ref = sentInvitationOf(senderId, userId)
    const invitation = (await transaction.get(ref)).data()
    if (!invitation) return 'not-found' as const
    transaction.set(ref, withoutAbsentFields({ ...invitation, refusedAt: now }))
    return 'refused' as const
  })

/** Block the sender and refuse what they sent, together: one without the other
 *  would leave a blocked sender's invitation waiting. What the reader sent them
 *  is taken back: no code opens anything between the two any more, and a card
 *  that cannot be accepted would tell them why. One they refused stays, to
 *  remember it. */
export const blockSender = (
  userId: UserId,
  senderId: UserId,
  now: Date,
): Promise<'blocked' | 'not-found'> =>
  transactionally(async (transaction) => {
    const ref = sentInvitationOf(senderId, userId)
    const ownRef = sentInvitationOf(userId, senderId)
    const [invitation, own] = await Promise.all([
      transaction.get(ref).then((snapshot) => snapshot.data()),
      transaction.get(ownRef).then((snapshot) => snapshot.data()),
    ])
    if (!invitation) return 'not-found' as const
    transaction.set(ref, withoutAbsentFields({ ...invitation, refusedAt: now }))
    if (own && !own.refusedAt) transaction.delete(ownRef)
    transaction.set(blockOf(userId, senderId), { userId, blockedId: senderId, since: now })
    return 'blocked' as const
  })

export const unblock = (userId: UserId, blockedId: UserId): Promise<void> =>
  deleteInBatches([blockOf(userId, blockedId), sentInvitationOf(blockedId, userId)])

export const removeInvitations = async (codes: readonly InvitationCode[]): Promise<void> =>
  deleteInBatches(codes.map((code) => invitations().doc(code)))

const friendsCacheKey = (userId: UserId) => `friendships:all:${userId}`

// The friends list, the profile screen's permission check and the account
// deletion all want the same rows in one request. Memoizing the scan means they
// cost one query between them rather than one each. Shared in flight too:
// Découvrir and the dashboard ask for the friends' hearts together.
export const findAllByUser = (userId: UserId): Promise<Friendship[]> =>
  memoizedPerRequest(
    friendsCacheKey(userId),
    async () => {
      const snapshot = await friendships().where('userIds', 'array-contains', userId).get()
      return snapshot.docs.map((doc) => doc.data())
    },
    { shareInFlight: true },
  )

/** Spend an invitation on the reader holding it, in one transaction: the
 *  invitation is read, checked, turned into a friendship and deleted together,
 *  so two readers tapping the same forwarded link at once cannot both get in.
 *  The loser of the race finds the code gone. The friendship is read by its id
 *  rather than scanned for, so a reader accepting twice is answered the one
 *  that already exists. */
export const takeUpInvitation = async (
  code: InvitationCode,
  userId: UserId,
  friendshipWith: (senderId: UserId) => Friendship,
  now: Date,
): Promise<Friendship | 'not-found' | 'expired' | 'own-invitation'> => {
  // Sent to one person, it is filed under the two readers: found by its code
  // here, then read again in the transaction.
  const filed = (await sentInvitations().where('code', '==', code).get()).docs.at(0)?.data()
  const outcome = await transactionally(async (transaction) => {
    const linkRef = invitations().doc(code)
    const link = filed ? undefined : (await transaction.get(linkRef)).data()
    const current = filed
      ? (await transaction.get(sentInvitationOf(filed.userId, filed.to))).data()
      : undefined
    const sent = current?.code === code ? current : undefined
    const invitation = link ?? sent
    if (!invitation) return 'not-found' as const
    if (invitation.userId === userId) return 'own-invitation' as const
    if (sent && sent.to !== userId) return 'not-found' as const
    const senderId = invitation.userId
    const friendship = friendshipWith(senderId)
    const friendshipRef = friendships().doc(friendship.id)
    const [existing, mine, theirs] = await Promise.all([
      transaction.get(friendshipRef).then((snapshot) => snapshot.data()),
      transaction.get(blockOf(userId, senderId)),
      transaction.get(blockOf(senderId, userId)),
    ])
    // Before the expiry, which would say that the code named something.
    if (mine.exists || theirs.exists) return 'not-found' as const
    if (invitation.expiresAt <= now) {
      // One sent to a person stays: it may remember a refusal.
      if (link) transaction.delete(linkRef)
      return 'expired' as const
    }
    if (!existing) transaction.set(friendshipRef, withoutAbsentFields(friendship))
    if (link) transaction.delete(linkRef)
    // Friends now, by whichever invitation: what either sent the other no
    // longer waits for anything.
    transaction.delete(sentInvitationOf(senderId, userId))
    transaction.delete(sentInvitationOf(userId, senderId))
    return existing ?? friendship
  })
  if (typeof outcome !== 'string') {
    for (const member of outcome.userIds) evictFromRequestCache(friendsCacheKey(member))
  }
  return outcome
}

export const removeFriendship = async (friendship: Friendship): Promise<void> => {
  await friendships().doc(friendship.id).delete()
  for (const userId of friendship.userIds) evictFromRequestCache(friendsCacheKey(userId))
}

/** Everything an account deletion has to take with it: the friendships it was
 *  half of, the invitations it sent or received, and the blocks on either side.
 *  A friendship is deleted outright rather than left dangling — the other
 *  reader loses a friend, which is what deleting an account means. */
export const removeAllByUser = async (userId: UserId): Promise<void> => {
  const [mine, ...owned] = await Promise.all([
    findAllByUser(userId),
    invitations().where('userId', '==', userId).get(),
    sentInvitations().where('userId', '==', userId).get(),
    sentInvitations().where('to', '==', userId).get(),
    blocks().where('userId', '==', userId).get(),
    blocks().where('blockedId', '==', userId).get(),
  ])
  await deleteInBatches([
    ...mine.map((friendship) => friendships().doc(friendship.id)),
    ...owned.flatMap((snapshot) => snapshot.docs.map((doc) => doc.ref)),
  ])
  for (const friendship of mine) {
    for (const member of friendship.userIds) evictFromRequestCache(friendsCacheKey(member))
  }
}
