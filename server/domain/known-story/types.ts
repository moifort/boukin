import type { Brand } from 'ts-brand'
import type { SeriesName, VolumeNumber } from '~/domain/series/types'
import type { AuthorName, BookTitle, UserId } from '~/domain/shared/types'

/** The title and first author folded together: becomes part of the Firestore
 *  document id in `known-stories/{userId}~{key}`. */
export type KnownStoryKey = Brand<string, 'KnownStoryKey'>

/** How the reader knows a story they keep no book of. */
export const WAYS_KNOWN = ['read', 'listened', 'watched'] as const
export type WayKnown = (typeof WAYS_KNOWN)[number]

/** The book a reader says they know, as the page that offers it names it. */
export type Story = {
  title: BookTitle
  /** The title it was first published under, when it is offered in translation. */
  originalTitle?: BookTitle
  authors: AuthorName[]
  series?: { name: SeriesName; volume?: VolumeNumber }
}

/** A story the reader read, listened to or saw on a screen and does not want
 *  in their library: never a book, counted nowhere, only left out of what is
 *  offered and told to the model that chooses the month's discoveries. */
export type KnownStory = Story & {
  userId: UserId
  key: KnownStoryKey
  how: WayKnown
  /** What they made of it, asked of a story seen on a screen alone. */
  liked?: boolean
  knownAt: Date
}
