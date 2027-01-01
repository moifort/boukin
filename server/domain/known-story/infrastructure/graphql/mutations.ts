import { SeriesPlacementInput } from '~/domain/book/infrastructure/graphql/inputs'
import { KnownStoryCommand } from '~/domain/known-story/command'
import { KnownStoryKey } from '~/domain/known-story/primitives'
import { builder } from '~/domain/shared/graphql/builder'
import { badUserInput } from '~/domain/shared/graphql/errors'

const WayKnownEnum = builder.enumType('WayKnown', {
  description: 'How the reader knows a story they keep no book of.',
  values: {
    READ: { value: 'read' },
    LISTENED: { value: 'listened' },
    WATCHED: { value: 'watched', description: 'As a film or a series.' },
  } as const,
})

const KnownStoryInput = builder.inputType('KnownStoryInput', {
  description: 'A story the reader knows, as the page that offers its book names it.',
  fields: (t) => ({
    title: t.field({ type: 'BookTitle', required: true }),
    originalTitle: t.field({
      type: 'BookTitle',
      required: false,
      description: 'The title it was first published under, when it is offered in translation.',
    }),
    authors: t.field({ type: ['AuthorName'], required: true }),
    series: t.field({ type: SeriesPlacementInput, required: false }),
  }),
})

const parseKnownStoryKey = (key: string) => {
  try {
    return KnownStoryKey(key)
  } catch {
    return badUserInput('Invalid known story key')
  }
}

builder.mutationFields((t) => ({
  tellStoryKnown: t.string({
    description:
      'The reader read, heard or saw this story already and keeps no book of it: nothing enters ' +
      'the library, no list offers it any more, and the month’s discoveries are told. Told ' +
      'again, the last word stands. Answers its key, for `forgetKnownStory`.',
    args: {
      story: t.arg({ type: KnownStoryInput, required: true }),
      how: t.arg({ type: WayKnownEnum, required: true }),
      liked: t.arg.boolean({
        required: false,
        description: 'Whether they liked the story, when they were asked.',
      }),
    },
    resolve: async (_root, { story, how, liked }, { userId }) => {
      const { title, originalTitle, authors, series } = story
      const { key } = await KnownStoryCommand.tell(
        userId,
        {
          title,
          authors,
          ...(originalTitle ? { originalTitle } : {}),
          ...(series
            ? {
                series: {
                  name: series.name,
                  ...(series.volume == null ? {} : { volume: series.volume }),
                },
              }
            : {}),
        },
        how,
        liked ?? undefined,
      )
      return key
    },
  }),
  forgetKnownStory: t.boolean({
    description: 'Taken back: the story may be offered again.',
    args: {
      key: t.arg.string({ required: true, description: 'What `tellStoryKnown` answered.' }),
    },
    resolve: async (_root, { key }, { userId }) => {
      await KnownStoryCommand.forget(userId, parseKnownStoryKey(key))
      return true
    },
  }),
}))
