import { shelfKeyOf } from '~/domain/book/copies'
import { knownStoryKeyOf, standInsOf } from '~/domain/known-story/business-rules'
import * as repository from '~/domain/known-story/infrastructure/repository'
import type { KnownStory, KnownStoryKey, Story, WayKnown } from '~/domain/known-story/types'
import type { UserId } from '~/domain/shared/types'

export namespace KnownStoryCommand {
  /** The reader knows this story: said again, the last word stands. */
  export const tell = (
    userId: UserId,
    story: Story,
    how: WayKnown,
    liked: boolean | undefined,
    now = new Date(),
  ): Promise<KnownStory> =>
    repository.save({
      ...story,
      userId,
      key: knownStoryKeyOf(story),
      how,
      // Asked of a story seen on a screen alone.
      ...(liked === undefined || how !== 'watched' ? {} : { liked }),
      knownAt: now,
    })

  /** Taken back: the story may be offered again. */
  export const forget = (userId: UserId, key: KnownStoryKey): Promise<void> =>
    repository.remove(userId, key)

  /** The reader wants a story after all: whatever they said they knew of it,
   *  under either of its titles, is taken back. */
  export const forgetStory = async (
    userId: UserId,
    { title, authors }: Pick<Story, 'title' | 'authors'>,
  ): Promise<void> => {
    const wanted = shelfKeyOf(title, authors[0])
    const told = (await repository.findAllByUser(userId)).filter((story) =>
      standInsOf([story]).some((one) => shelfKeyOf(one.title, one.authors[0]) === wanted),
    )
    await Promise.all(told.map(({ key }) => repository.remove(userId, key)))
  }

  /** Every story the reader knows (account deletion). */
  export const deleteAllForUser = (userId: UserId): Promise<void> =>
    repository.removeAllByUser(userId)
}
