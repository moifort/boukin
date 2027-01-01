import { sameAuthor, shelfKeyOf } from '~/domain/book/copies'
import { KnownStoryKey } from '~/domain/known-story/primitives'
import type {
  KnownStory,
  KnownStoryKey as KnownStoryKeyType,
  Story,
} from '~/domain/known-story/types'
import type { SeriesName, VolumeNumber } from '~/domain/series/types'
import { personKeyOf } from '~/domain/shared/primitives'
import type { AuthorName, BookTitle } from '~/domain/shared/types'
import { slugify } from '~/utils/slug'

/** What a story is kept under. A title in a script the slug keeps nothing of
 *  stands as it is written, or two Japanese novels would share one document. */
export const knownStoryKeyOf = ({
  title,
  authors,
}: Pick<Story, 'title' | 'authors'>): KnownStoryKeyType =>
  KnownStoryKey(
    `${personKeyOf(title)}--${personKeyOf(authors[0] ?? '')}`.replaceAll('~', '-').slice(0, 502),
  )

/** A known story as a list leaves it out: as it would a book on the shelf. */
export type StandIn = {
  title: BookTitle
  authors: AuthorName[]
  series?: { name: SeriesName; volume?: VolumeNumber }
}

/** The known stories as books the reader would hold, one for each title they go
 *  by: what every list offering books adds to the library it checks against.
 *  A title the lists fold to nothing stands for none: it would leave out every
 *  other such title of the author. */
export const standInsOf = (stories: readonly KnownStory[]): StandIn[] =>
  stories.flatMap(({ title, originalTitle, authors, series }) =>
    [...new Map([title, originalTitle].flatMap((one) => (one ? [[slugify(one), one]] : [])))]
      .filter(([folded]) => folded !== '')
      .map(([, one]) => ({ title: one, authors, ...(series ? { series } : {}) })),
  )

/** Whether the reader told one of these titles known since they asked for it:
 *  an edition awaited afterwards is wanted after all. */
export const toldKnownSince = (
  titles: readonly (string | undefined)[],
  author: string | undefined,
  askedAt: Date,
  stories: readonly KnownStory[],
): boolean => {
  const asked = new Set(titles.flatMap((title) => (title ? [shelfKeyOf(title, author)] : [])))
  return stories.some(
    (story) =>
      story.knownAt.getTime() > askedAt.getTime() &&
      standInsOf([story]).some((one) => asked.has(shelfKeyOf(one.title, one.authors[0]))),
  )
}

/** The known stories by one author, as stand-ins: what a list of that author's
 *  works, matched on the title alone, may be checked against. */
export const standInsBy = (known: readonly StandIn[], author: string): StandIn[] =>
  known.filter(({ authors }) => authors.some((name) => sameAuthor(name, author)))

/** The numbers of a saga's volumes the reader knows: named by the saga and the
 *  number, or by the title and author of a volume listed. */
export const volumesKnownIn = (
  saga: { name: string; author?: string },
  listed: readonly { number: VolumeNumber; title: string }[],
  known: readonly StandIn[],
): VolumeNumber[] => {
  const theirs = saga.author ? standInsBy(known, saga.author) : known
  if (theirs.length === 0) return []
  const titles = new Set(theirs.map(({ title }) => slugify(title)))
  const named = theirs.flatMap(({ series }) =>
    series?.volume !== undefined && slugify(series.name) === slugify(saga.name)
      ? [series.volume]
      : [],
  )
  return [
    ...new Set([
      ...named,
      ...listed.filter(({ title }) => titles.has(slugify(title))).map(({ number }) => number),
    ]),
  ]
}
