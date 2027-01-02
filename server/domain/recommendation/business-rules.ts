import { coverSourcesOf, shelfKeyOf } from '~/domain/book/business-rules'
import type { Book } from '~/domain/book/types'
import { RecommendationId } from '~/domain/recommendation/primitives'
import type { ReceivedRecommendation, Recommendation } from '~/domain/recommendation/types'
import type { Language } from '~/domain/shared/language'
import type { UserId } from '~/domain/shared/types'
import { compositeId } from '~/utils/firestore'

/** How long a recommendation is put forward on the home screen and among the
 *  headlines when the reader does nothing with it. */
const PUT_FORWARD_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

/** How many friends one recommendation may go to at once: a reader's friends
 *  are a handful, and this bounds the pushes one tap sends. */
export const MAX_RECIPIENTS = 50

/** The story a recommendation is of, whatever the edition. */
export const storyOf = (book: Pick<Book, 'title' | 'authors'>): string =>
  shelfKeyOf(book.title, book.authors[0])

const recommendationIdOf = (
  userId: UserId,
  fromUserId: UserId,
  book: Pick<Book, 'title' | 'authors'>,
) => RecommendationId(compositeId(userId, fromUserId, storyOf(book)))

/** Only a book the reader finished, and kept on their shared shelf, is
 *  recommended: one marked "do not share" stays theirs alone. */
export const isRecommendable = (book: Pick<Book, 'status' | 'hidden'>): boolean =>
  book.status === 'read' && !book.hidden

/** The recommendation of `book` to `userId`, as the sender's copy stands. */
export const recommendationOf = (userId: UserId, book: Book, now: Date): Recommendation => ({
  id: recommendationIdOf(userId, book.userId, book),
  userId,
  fromUserId: book.userId,
  book: {
    id: book.id,
    title: book.title,
    authors: book.authors,
    format: book.format,
    ...(book.language ? { language: book.language } : {}),
    ...(book.series ? { series: book.series } : {}),
    ...(book.narrators.length > 0 ? { narrators: book.narrators } : {}),
    ...coverSourcesOf(book),
  },
  sentAt: now,
})

/** Whether the reader took it up, by any entry of its "+ Ajouter": the story
 *  held, known already, wished for, or an edition of it awaited. */
const isTakenUp = (
  item: Pick<ReceivedRecommendation, 'inLibrary' | 'known' | 'wished' | 'awaited'>,
): boolean => item.inLibrary || item.known || item.wished || item.awaited

/** Whether it still leads the home screen and the headlines: sent within the
 *  last `PUT_FORWARD_DAYS`, not turned down and not taken up. */
export const isPutForward = (
  recommendation: Pick<
    ReceivedRecommendation,
    'sentAt' | 'dismissedAt' | 'inLibrary' | 'known' | 'wished' | 'awaited'
  >,
  now: Date,
): boolean =>
  !isTakenUp(recommendation) &&
  recommendation.dismissedAt === undefined &&
  now.getTime() - recommendation.sentAt.getTime() <= PUT_FORWARD_DAYS * DAY_MS

/** The latest sent first. */
export const newestFirst = <T extends Pick<Recommendation, 'sentAt' | 'id'>>(
  recommendations: readonly T[],
): T[] =>
  [...recommendations].sort(
    (a, b) => b.sentAt.getTime() - a.sentAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )

/** The push a friend receives: the sender's first name over "Je te conseille
 *  <titre>, de <auteur>." in the sender's language, the one they wrote it in. */
export const recommendationAlertOf = (
  language: Language,
  senderName: string | undefined,
  book: Pick<Book, 'title' | 'authors'>,
): { title: string; body: string } => {
  const { someone, line } = ALERTS[language]
  return { title: senderName ?? someone, body: line(book.title, book.authors[0]) }
}

const ALERTS: Record<
  Language,
  { someone: string; line: (title: string, author: string | undefined) => string }
> = {
  fr: {
    someone: 'Un ami',
    line: (title, author) => `Je te conseille ${title}${author ? `, ${deOf(author)}` : ''}.`,
  },
  en: {
    someone: 'A friend',
    line: (title, author) => `I recommend ${title}${author ? `, by ${author}` : ''}.`,
  },
  de: {
    someone: 'Ein Freund',
    line: (title, author) => `Ich empfehle dir ${title}${author ? ` von ${author}` : ''}.`,
  },
  es: {
    someone: 'Un amigo',
    line: (title, author) => `Te recomiendo ${title}${author ? `, de ${author}` : ''}.`,
  },
  it: {
    someone: 'Un amico',
    line: (title, author) => `Ti consiglio ${title}${author ? `, di ${author}` : ''}.`,
  },
  pt: {
    someone: 'Um amigo',
    line: (title, author) => `Recomendo para você: ${title}${author ? `, de ${author}` : ''}.`,
  },
}

/** "de Victor Hugo", "d'Andy Weir": the French preposition elides before a
 *  vowel. */
const deOf = (name: string): string =>
  /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`
