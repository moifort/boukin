import { AudibleQuery } from '~/domain/audible/query'
import { storeUrlOf } from '~/domain/awaited-edition/business-rules'
import {
  AwaitedStateEnum,
  READ_RELEASE,
} from '~/domain/awaited-edition/infrastructure/graphql/types'
import { categoryOf, releaseShownOf } from '~/domain/award/business-rules'
import type { AwardedWorkView, AwardMention, AwardSection } from '~/domain/award/types'
import { BookLanguageEnum, GenreEnum } from '~/domain/book/infrastructure/graphql/enums'
import { ReleaseFormatEnum } from '~/domain/discovery/infrastructure/graphql/types'
import { ReleaseType, releaseViewFor } from '~/domain/release/infrastructure/graphql/types'
import { builder } from '~/domain/shared/graphql/builder'

export const AwardEnum = builder.enumType('Award', {
  description: 'A literary award whose novel winners Découvrir lists.',
  values: {
    HUGO: { value: 'hugo', description: 'The Hugo Award for Best Novel.' },
    NEBULA: { value: 'nebula', description: 'The Nebula Award for Best Novel.' },
    LOCUS_SF: { value: 'locus-sf', description: 'The Locus Award for Best Science Fiction Novel.' },
    LOCUS_FANTASY: {
      value: 'locus-fantasy',
      description: 'The Locus Award for Best Fantasy Novel.',
    },
    CLARKE: { value: 'clarke', description: 'The Arthur C. Clarke Award.' },
    WORLD_FANTASY: {
      value: 'world-fantasy',
      description: 'The World Fantasy Award for Best Novel.',
    },
    GONCOURT: { value: 'goncourt', description: 'The Prix Goncourt, crowning a French novel.' },
    GOODREADS: {
      value: 'goodreads',
      description:
        'The Goodreads Choice Awards, voted by the site’s readers: given by `readersChoice` alone.',
    },
  } as const,
})

export const AwardCategoryEnum = builder.enumType('AwardCategory', {
  description: 'What an award crowns.',
  values: {
    NOVEL: { value: 'novel', description: 'Best novel.' },
    SCIENCE_FICTION_NOVEL: {
      value: 'science-fiction-novel',
      description: 'Best science fiction novel.',
    },
    FANTASY_NOVEL: { value: 'fantasy-novel', description: 'Best fantasy novel.' },
    FICTION: {
      value: 'fiction',
      description: 'Fiction, voted by Goodreads’ readers.',
    },
    HISTORICAL_FICTION: {
      value: 'historical-fiction',
      description: 'Historical fiction, voted by Goodreads’ readers.',
    },
    MYSTERY_THRILLER: {
      value: 'mystery-thriller',
      description: 'Mystery and thriller, voted by Goodreads’ readers.',
    },
    ROMANCE: {
      value: 'romance',
      description: 'Romance, voted by Goodreads’ readers.',
    },
    ROMANTASY: {
      value: 'romantasy',
      description: 'Romantasy, voted by Goodreads’ readers.',
    },
    FANTASY: {
      value: 'fantasy',
      description: 'Fantasy, voted by Goodreads’ readers.',
    },
    SCIENCE_FICTION: {
      value: 'science-fiction',
      description: 'Science fiction, voted by Goodreads’ readers.',
    },
    HORROR: {
      value: 'horror',
      description: 'Horror, voted by Goodreads’ readers.',
    },
    DEBUT_NOVEL: {
      value: 'debut-novel',
      description: 'Debut novel, voted by Goodreads’ readers.',
    },
    AUDIOBOOK: {
      value: 'audiobook',
      description: 'Audiobook, voted by Goodreads’ readers.',
    },
    YOUNG_ADULT_FANTASY: {
      value: 'young-adult-fantasy',
      description: 'Young adult fantasy and science fiction, voted by Goodreads’ readers.',
    },
    YOUNG_ADULT_FICTION: {
      value: 'young-adult-fiction',
      description: 'Young adult fiction, voted by Goodreads’ readers.',
    },
    NONFICTION: {
      value: 'nonfiction',
      description: 'Nonfiction, voted by Goodreads’ readers.',
    },
    MEMOIR: {
      value: 'memoir',
      description: 'Memoir, voted by Goodreads’ readers.',
    },
    HISTORY_BIOGRAPHY: {
      value: 'history-biography',
      description: 'History and biography, voted by Goodreads’ readers.',
    },
  } as const,
})

export const AwardMentionType = builder.objectRef<AwardMention>('AwardMention').implement({
  description: 'One prize a novel won.',
  fields: (t) => ({
    award: t.field({ type: AwardEnum, resolve: (mention) => mention.award }),
    category: t.field({
      type: AwardCategoryEnum,
      description: 'What the prize crowns.',
      resolve: (mention) => categoryOf(mention),
    }),
    year: t.int({
      description: 'The year it was presented, not the year the novel came out.',
      resolve: (mention) => mention.year,
    }),
  }),
})

export const AwardWinnerType = builder.objectRef<AwardedWorkView>('AwardWinner').implement({
  description:
    'A novel crowned at the latest ceremony of one of the awards, as its edition stands ' +
    'in one format and the app’s language. Looked up on the web only once a reader ' +
    'awaits it, shared by every reader.',
  fields: (t) => ({
    id: t.string({
      description: 'The edition’s shared watch: stable for a novel, format and language.',
      resolve: (view) => view.watchKey,
    }),
    key: t.string({
      description: 'The novel, whatever its format: what `dismissAwardWinner` turns down.',
      resolve: (view) => view.work.key,
    }),
    format: t.field({ type: ReleaseFormatEnum, resolve: (view) => view.format }),
    title: t.field({
      type: 'BookTitle',
      description: 'Its title in the app’s language once found, else the one it won under.',
      deprecationReason: READ_RELEASE,
      resolve: (view) => view.watch?.found?.title ?? view.work.title,
    }),
    originalTitle: t.field({
      type: 'BookTitle',
      description: 'The title it won under, in the language the award crowns.',
      deprecationReason: READ_RELEASE,
      resolve: (view) => view.work.title,
    }),
    originalLanguage: t.field({
      type: BookLanguageEnum,
      deprecationReason: READ_RELEASE,
      resolve: (view) => view.work.language,
    }),
    authors: t.field({
      type: ['AuthorName'],
      deprecationReason: READ_RELEASE,
      resolve: (view) => view.work.authors,
    }),
    release: t.field({
      type: ReleaseType,
      description:
        'Its edition as every list and its page show it, described or not: what to draw.',
      resolve: (view, _args, context) => releaseViewFor(releaseShownOf(view), context),
    }),
    awards: t.field({
      type: [AwardMentionType],
      description: 'Every prize it won among the genre’s awards, the newest first.',
      resolve: (view) => view.work.mentions,
    }),
    state: t.field({
      type: AwaitedStateEnum,
      description:
        'Where its edition stands: out, announced, or not found. Not found also for a ' +
        'novel nobody awaited, never looked up: `watched` tells them apart.',
      resolve: (view) => view.state,
    }),
    inLibrary: t.boolean({
      description:
        'Whether the reader holds the novel in any format, in any status: a winner shown ' +
        'in print they keep as a recording. False where the library was not read.',
      resolve: (view) => view.inLibrary ?? false,
    }),
    watched: t.boolean({
      description: 'Whether the web was ever searched for its edition.',
      resolve: (view) => view.watch !== undefined,
    }),
    date: t.string({
      nullable: true,
      deprecationReason: READ_RELEASE,
      description:
        'When the edition came out or comes out: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Null ' +
        'until found, and for an edition found with no date.',
      resolve: (view) => view.watch?.found?.date ?? null,
    }),
    coverUrl: t.string({
      nullable: true,
      description: 'The edition’s cover once found.',
      deprecationReason: READ_RELEASE,
      resolve: (view) => view.watch?.found?.coverUrl ?? null,
    }),
    storeUrl: t.string({
      nullable: true,
      deprecationReason: READ_RELEASE,
      description:
        'Where to get it: the recording’s page on the reader’s Audible store once ' +
        'Audible confirmed it, nothing before; the printed edition’s ' +
        'page on Amazon once its ISBN is known. Null until the edition is found.',
      resolve: async (view, _args, { userId }) => {
        const found = view.watch?.found
        if (!found) return null
        const asin = view.format === 'audiobook' ? found.asin : undefined
        const own = asin ? await AudibleQuery.recordingUrlOf(userId, asin) : undefined
        return own ?? storeUrlOf(view.format, view.language, found) ?? null
      },
    }),
    awaitableFormats: t.field({
      type: [ReleaseFormatEnum],
      description:
        'The formats its edition may be awaited in from its page, with ' +
        '`awaitScannedEdition`, whatever the format listed: a novel in another language ' +
        'translated and recorded, one in the app’s language recorded only — each left out ' +
        'once it may be wished for out, or awaited already, in that format.',
      resolve: (view) => view.awaitableFormats,
    }),
    wishableFormats: t.field({
      type: [ReleaseFormatEnum],
      description:
        'The formats it may be wished for in from its "+ Ajouter", each in its own section: ' +
        'the book always, its recording once found in the app’s language, out or to come. A ' +
        'book in another language is awaited in the app’s instead, in every format: see ' +
        '`awaitableFormats`.',
      resolve: (view) => view.wishableFormats,
    }),
    awaitedEditionId: t.field({
      type: 'AwaitedEditionId',
      nullable: true,
      description: 'The edition the reader awaits already, when they do.',
      resolve: (view) => view.awaitedId ?? null,
    }),
  }),
})

export const AwardSectionType = builder.objectRef<AwardSection>('AwardSection').implement({
  description:
    'One genre’s section of Découvrir’s award winners: the latest novels its awards ' +
    'crowned that the reader does not hold, none of them drawn in another section.',
  fields: (t) => ({
    genre: t.field({ type: GenreEnum, resolve: (section) => section.genre }),
    winners: t.field({
      type: [AwardWinnerType],
      description:
        'Its latest winners the reader does not hold in that format, twelve at most, the ' +
        'newest first.',
      resolve: (section) => section.winners,
    }),
  }),
})
