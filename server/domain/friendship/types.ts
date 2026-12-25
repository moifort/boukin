import type { Brand } from 'ts-brand'
import type { SharedShelfToday } from '~/domain/analytics/types'
import type { BookId, ReadingNote } from '~/domain/book/types'
import type { StarRating, UserId } from '~/domain/shared/types'
import type { Avatar } from '~/domain/user/types'

/** The code that turns an invitation into a friendship. Short enough to read
 *  aloud down a phone, random enough that nobody guesses their way into
 *  somebody's library. */
export type InvitationCode = Brand<string, 'InvitationCode'>

/** An invitation one reader made, waiting for another to take it.
 *
 *  One live invitation per reader, reused until it expires: a reader who taps
 *  "invite" three times has shared one link three times, not left three keys to
 *  their library lying around. */
export type Invitation = {
  code: InvitationCode
  userId: UserId
  createdAt: Date
  expiresAt: Date
  /** The friends of friends it was sent to by a push. */
  sentTo?: UserId[]
  /** When the push last went to each of them: asking again for the same
   *  person sends it again only once a day has passed. Absent on invitations
   *  sent before resending existed, which a resend may then reach at once. */
  pushedAt?: Partial<Record<UserId, Date>>
}

/** Two readers who share their libraries.
 *
 *  One document for the pair, not one per reader: friendship here is symmetric
 *  — accepting opens both libraries at once — and storing it twice would be
 *  storing one fact in two places that can disagree. The pair is folded into
 *  the document id, sorted, so it is the same id whichever of the two asks. */
export type Friendship = {
  id: string
  userIds: UserId[]
  since: Date
}

/** A friend as the list shows them: who they are and since when. Their library
 *  is a separate read — a list of six friends must not fetch six libraries. */
export type Friend = {
  userId: UserId
  firstName?: string
  /** The hero or colour they wear. A photo is never carried: it is theirs. */
  avatar?: Avatar
  since: Date
  /** Their shelf in figures, without the books they keep to themselves. Read
   *  from their dashboard view, one document per friend, never their books. */
  shelf?: SharedShelfToday
}

/** Somebody a friend shares with, as the friend's page shows them: their
 *  first name and the hero or colour they wear. Their id opens their page when
 *  they are the reader's friend too, and names whom to invite when not; it
 *  opens nothing else, every read of a library checking the friendship. */
export type FriendOfFriend = {
  userId: UserId
  firstName?: string
  avatar?: Avatar
  /** Also the reader's friend. */
  mutual: boolean
  /** Sent the reader's standing invitation already. */
  invited: boolean
}

/** What a friend said of a story the reader also keeps: their stars, their
 *  heart, their note, as their own copy holds them — one per friend, however
 *  many copies of it they keep. */
export type FriendOpinion = {
  userId: UserId
  firstName?: string
  /** The hero or colour they wear. A photo is never carried: it is theirs. */
  avatar?: Avatar
  /** The copy it was read from, for the page that opens their book. */
  bookId: BookId
  rating?: StarRating
  favorite: boolean
  note?: ReadingNote
  /** When they said it: the note's day, else the verdict's, else the day the
   *  book was finished or shelved, for an opinion older than its dates. */
  saidAt: Date
}

/** What the friends said of a friend's book, and the reader's own note on
 *  the same story when they keep it, to set it among them. */
export type FriendBookOpinions = {
  opinions: FriendOpinion[]
  note?: ReadingNote
  notedAt?: Date
}
