import { match, P } from 'ts-pattern'
import {
  BookFormatEnum,
  BookLanguageEnum,
  BookMediumEnum,
  heldAs,
} from '~/domain/book/infrastructure/graphql/enums'
import { BookType } from '~/domain/book/infrastructure/graphql/types'
import { BookQuery } from '~/domain/book/query'
import { BookUseCase } from '~/domain/book/use-case'
import { MAX_DETECTED_BOOKS, MAX_SHELF_TILES } from '~/domain/scan/business-rules'
import {
  DetectedBookType,
  ScanResultType,
  TitleCandidateType,
} from '~/domain/scan/infrastructure/graphql/types'
import { imageWithinSizeLimit } from '~/domain/scan/limits'
import type { DetectedBox } from '~/domain/scan/types'
import type { ScanOutcome, ShelfOutcome } from '~/domain/scan/use-case'
import { ScanUseCase } from '~/domain/scan/use-case'
import { VolumeKindEnum } from '~/domain/series/infrastructure/graphql/enums'
import { seriesReferenceOf } from '~/domain/series/primitives'
import { builder } from '~/domain/shared/graphql/builder'
import {
  aiUnavailable,
  badUserInput,
  domainError,
  notFound,
  premiumRequired,
} from '~/domain/shared/graphql/errors'
import { languageOfReader } from '~/domain/shared/graphql/reader-language'

const answered = (outcome: ScanOutcome) =>
  match(outcome)
    .with('quota-exhausted', () => domainError('QUOTA_EXHAUSTED', 'Scan allowance is used up'))
    .with('ai-unavailable', aiUnavailable)
    .with('premium-required', premiumRequired)
    .with({ failed: P.string }, ({ failed }) => domainError('SCAN_FAILED', failed))
    .with({ recognized: P.boolean }, (result) => result)
    .exhaustive()

builder.mutationField('scanLink', (t) =>
  t.field({
    type: ScanResultType,
    description:
      'Look a book up from a page the reader shared — a bookshop, a review, a ' +
      'library catalogue — and return a record to review.\n\n' +
      "The page is fetched for its title, the shop's own name and the format " +
      'stripped off it, and the rest goes through the same lookup a typed title ' +
      'does. A page that does not answer, is not a page, or has no title falls ' +
      'back to `recognized: false` rather than failing: a shared link is a ' +
      'convenience, not a contract. So does a post on a social network, whose page ' +
      'never names the book it shows.\n\n' +
      'Spends one scan of the allowance, and only when the title was found — a ' +
      'link that led nowhere costs the reader nothing.',
    args: {
      url: t.arg.string({ required: true, description: 'The page that was shared' }),
    },
    resolve: async (_root, { url }, { userId, event }) =>
      answered(
        await ScanUseCase.lookUpLink(userId, url, await languageOfReader({ event, userId })),
      ),
  }),
)

builder.mutationField('scanTitle', (t) =>
  t.field({
    type: ScanResultType,
    description:
      'Look a book up from a title the reader typed and return a record to review, ' +
      'as `scanBook` does from a cover.\n\n' +
      'The title can be approximate: the model looks for the most likely book and ' +
      'answers with its exact title. Nothing is saved; the reader corrects the ' +
      'proposal and `addBook` persists it.\n\n' +
      'One model call, the web-grounded enrichment: the saga and the author are ' +
      'catalogued when their pages are first opened. Never cached, and always ' +
      'spends one scan of the allowance. Fails with `QUOTA_EXHAUSTED` once nothing ' +
      'is left, or `SCAN_FAILED` ' +
      '(`AI_UNAVAILABLE` while the AI is out of credit) when the model call errors.',
    args: {
      title: t.arg({ type: 'BookTitle', required: true, description: 'The title as remembered' }),
    },
    resolve: async (_root, { title }, { userId, event }) =>
      answered(
        await ScanUseCase.lookUpTitle(userId, title, await languageOfReader({ event, userId })),
      ),
  }),
)

builder.mutationField('searchTitle', (t) =>
  t.field({
    type: [TitleCandidateType],
    description:
      'List the books a typed title may mean, most likely first and five at most, ' +
      'so the reader picks one before `scanTitle` builds its record.\n\n' +
      'One model call without web search, so it answers in seconds. An empty list ' +
      'means nothing matched; a single entry means the title was unambiguous.\n\n' +
      'Spends nothing — the scan is the `scanTitle` that follows — but is refused ' +
      'with `QUOTA_EXHAUSTED` once the allowance is used up, since that lookup ' +
      'would be. Fails with `SCAN_FAILED` ' +
      '(`AI_UNAVAILABLE` while the AI is out of credit) when the model call errors.',
    args: {
      title: t.arg({ type: 'BookTitle', required: true, description: 'The title as remembered' }),
    },
    resolve: async (_root, { title }, { userId, event }) =>
      match(await ScanUseCase.searchTitle(userId, title, await languageOfReader({ event, userId })))
        .with('quota-exhausted', () => domainError('QUOTA_EXHAUSTED', 'Scan allowance is used up'))
        .with('ai-unavailable', aiUnavailable)
        .with('premium-required', premiumRequired)
        .with({ failed: P.string }, ({ failed }) => domainError('SCAN_FAILED', failed))
        .with(P.array(), (candidates) => candidates)
        .exhaustive(),
  }),
)

builder.mutationField('scanBook', (t) =>
  t.field({
    type: ScanResultType,
    description:
      'Read a book cover with AI and return a record for the reader to review.\n\n' +
      'Nothing is saved: the answer is a proposal. The app shows it, the reader ' +
      'corrects what the model got wrong, and `addBook` persists the result. That ' +
      'review step is the safety net against a misread cover.\n\n' +
      'Two model calls — the cover and a web-grounded enrichment. The saga and the ' +
      'author are catalogued when their pages are first opened, as after an import ' +
      'or a shelf photo. Results are ' +
      'cached by SHA-256 and language, so scanning the same cover twice calls ' +
      'nothing.\n\n' +
      'Spends nothing while the month keeps free web searches; once they are paid, one ' +
      'scan of the allowance (see the `quota` query), and with nothing left the cover is ' +
      'described from the free catalogues alone rather than refused. Only a real model ' +
      'call is charged — a cached cover is free, and so is a failure. Fails with ' +
      '`QUOTA_EXHAUSTED` without Premium, `IMAGE_TOO_LARGE` above the 10 MB limit, or ' +
      '`SCAN_FAILED` ' +
      '(`AI_UNAVAILABLE` while the AI is out of credit) when the model call errors.',
    args: {
      imageBase64: t.arg.string({
        required: true,
        description: 'Cover photo as a base64-encoded JPEG (no data URL prefix), up to 10 MB',
      }),
    },
    resolve: async (_root, { imageBase64 }, { userId, event }) => {
      if (!imageWithinSizeLimit(imageBase64.length))
        return domainError('IMAGE_TOO_LARGE', 'Image exceeds the 10 MB size limit')
      // The model writes its free text in the caller's language, and the header
      // also partitions the cache so two languages never cross-contaminate.
      return answered(
        await ScanUseCase.scanCover(
          userId,
          Buffer.from(imageBase64, 'base64'),
          await languageOfReader({ event, userId }),
        ),
      )
    },
  }),
)

const DetectedBookInput = builder.inputType('DetectedBookInput', {
  description:
    'A book ticked on the shelf checklist, as the reader left it: what shelf detection ' +
    'read, with any title or author they corrected.',
  fields: (t) => ({
    title: t.field({ type: 'BookTitle', required: true }),
    authors: t.field({ type: ['AuthorName'], required: true }),
    publisher: t.field({ type: 'Publisher' }),
    language: t.field({ type: BookLanguageEnum }),
    format: t.field({ type: BookFormatEnum }),
    media: t.field({ type: [BookMediumEnum] }),
    seriesName: t.field({
      type: 'SeriesName',
      description: 'The saga printed on the spine, which shelf import files the book in.',
    }),
    volume: t.field({ type: 'VolumeNumber', description: 'Its number, when printed.' }),
    coverUrl: t.field({
      type: 'CoverUrl',
      description:
        'A published cover already resolved by `shelfCovers` on the checklist. Accepted only ' +
        'for our own published-cover hosts so the import never repeats the lookup.',
    }),
    hidden: t.boolean({
      description:
        'Whether the reader keeps this book from their friends, from the moment it is ' +
        'catalogued. Absent, it is shared.',
    }),
  }),
})

const ShelfTileRegionInput = builder.inputType('ShelfTileRegionInput', {
  description:
    'The fraction of the full shelf photo a tile was cropped from (`0..1` along each axis).',
  fields: (t) => ({
    x: t.float({ required: true }),
    y: t.float({ required: true }),
    width: t.float({ required: true }),
    height: t.float({ required: true }),
  }),
})

const ShelfTileInput = builder.inputType('ShelfTileInput', {
  description:
    'One overlapping tile of a shelf photo sent to `detectShelf` for parallel high-res OCR.',
  fields: (t) => ({
    imageBase64: t.string({
      required: true,
      description: 'The tile as a base64-encoded JPEG (no data URL prefix), up to 10 MB',
    }),
    region: t.field({ type: ShelfTileRegionInput, required: true }),
  }),
})

const validTileRegion = (region: DetectedBox): boolean =>
  Number.isFinite(region.x) &&
  Number.isFinite(region.y) &&
  Number.isFinite(region.width) &&
  Number.isFinite(region.height) &&
  region.x >= 0 &&
  region.y >= 0 &&
  region.width > 0 &&
  region.height > 0 &&
  region.x + region.width <= 1.001 &&
  region.y + region.height <= 1.001

const shelfAnswered = (outcome: ShelfOutcome) =>
  match(outcome)
    .with('premium-required', () =>
      domainError('PREMIUM_REQUIRED', 'Importing a shelf is a Premium feature'),
    )
    .with('quota-exhausted', () => domainError('QUOTA_EXHAUSTED', 'Scan allowance is used up'))
    .with('ai-unavailable', aiUnavailable)
    .with({ failed: P.string }, ({ failed }) => domainError('SCAN_FAILED', failed))
    .with(P.array(), (books) => books)
    .exhaustive()

builder.mutationField('detectShelf', (t) =>
  t.field({
    type: [DetectedBookType],
    description:
      'Find every book in a shelf photo split into one to four overlapping tiles, read in ' +
      'parallel with high-resolution vision and low thinking latency. Returns immediately once ' +
      'the model answers — covers are loaded progressively via `shelfCovers` while the reader ' +
      'reviews the checklist.\n\n' +
      'Premium only: fails with `PREMIUM_REQUIRED` for a free account. Spends nothing.',
    args: {
      tiles: t.arg({
        type: [ShelfTileInput],
        required: true,
        description: 'One to four overlapping JPEG tiles of the shelf photo',
      }),
    },
    resolve: async (_root, { tiles }, { userId, event }) => {
      if (tiles.length === 0 || tiles.length > MAX_SHELF_TILES)
        return badUserInput(`Expected between 1 and ${MAX_SHELF_TILES} tiles`)
      for (const tile of tiles) {
        if (!imageWithinSizeLimit(tile.imageBase64.length))
          return domainError('IMAGE_TOO_LARGE', 'Image exceeds the 10 MB size limit')
        if (!validTileRegion(tile.region))
          return badUserInput('Tile region must lie within [0, 1] with positive width and height')
      }
      return shelfAnswered(
        await ScanUseCase.detectShelf(
          userId,
          tiles.map((tile) => ({
            image: Buffer.from(tile.imageBase64, 'base64'),
            region: {
              x: tile.region.x,
              y: tile.region.y,
              width: Math.min(tile.region.width, 1 - tile.region.x),
              height: Math.min(tile.region.height, 1 - tile.region.y),
            },
          })),
          await languageOfReader({ event, userId }),
        ),
      )
    },
  }),
)

builder.mutationField('detectBooks', (t) =>
  t.field({
    type: [DetectedBookType],
    deprecationReason:
      'Use `detectShelf`, which reads overlapping tiles in parallel without waiting on covers.',
    description:
      'Find every book in one photo — spines on a shelf, or covers laid out flat — ' +
      'and where each sits, for the reader to tick the ones to add.\n\n' +
      'One model call without web search: only what is printed is read, and a spine ' +
      'that cannot be read comes back with no title rather than a guess. Each book once ' +
      '(a spine read twice is collapsed), the books read first, then the unreadable ' +
      'spines, each group left to right and top to bottom; at most 150. Books the reader ' +
      'already owns are flagged `owned`.\n\n' +
      'Premium only: fails with `PREMIUM_REQUIRED` for a free account. Spends nothing, ' +
      'and neither does `addDetectedBook`: a shelf comes in whole. Fails with ' +
      '`IMAGE_TOO_LARGE` above the ' +
      '10 MB limit, or `SCAN_FAILED` ' +
      '(`AI_UNAVAILABLE` while the AI is out of credit) when the model call errors.',
    args: {
      imageBase64: t.arg.string({
        required: true,
        description: 'The photo as a base64-encoded JPEG (no data URL prefix), up to 10 MB',
      }),
    },
    resolve: async (_root, { imageBase64 }, { userId, event }) => {
      if (!imageWithinSizeLimit(imageBase64.length))
        return domainError('IMAGE_TOO_LARGE', 'Image exceeds the 10 MB size limit')
      return shelfAnswered(
        await ScanUseCase.detectBooks(
          userId,
          Buffer.from(imageBase64, 'base64'),
          await languageOfReader({ event, userId }),
        ),
      )
    },
  }),
)

builder.mutationField('addDetectedBooks', (t) =>
  t.field({
    type: [BookType],
    description:
      'Catalogue every book ticked on the shelf checklist in one batch, with no model call: ' +
      'one library read, one saga-catalogue lookup, one analytics invalidation, reusing any ' +
      'cover `shelfCovers` already found. Each book is flagged `awaitingDescription` until ' +
      '`describeBook` fills its page.\n\n' +
      'Spends nothing. Fails with `QUOTA_EXHAUSTED` without Premium.',
    args: {
      books: t.arg({
        type: [DetectedBookInput],
        required: true,
        description: 'The ticked books from the shelf checklist (at most 150)',
      }),
    },
    resolve: async (_root, { books }, { userId, event }) => {
      if (books.length > MAX_DETECTED_BOOKS)
        return badUserInput(`At most ${MAX_DETECTED_BOOKS} books can be added at once`)
      const fallbackLanguage = await languageOfReader({ event, userId })
      const added = await BookUseCase.addBatchFromShelf(
        userId,
        books.map((book) => ({
          title: book.title,
          authors: book.authors,
          publisher: book.publisher ?? undefined,
          language: book.language ?? fallbackLanguage,
          ...heldAs(book.format, book.media),
          seriesName: book.seriesName ?? undefined,
          volume: book.volume ?? undefined,
          coverUrl: book.coverUrl ?? undefined,
          hidden: book.hidden ?? undefined,
        })),
      )
      if (added === 'quota-exhausted')
        return domainError('QUOTA_EXHAUSTED', 'Scan allowance is used up')
      return added
    },
  }),
)

builder.mutationField('addDetectedBook', (t) =>
  t.field({
    type: BookType,
    deprecationReason:
      'Use `addDetectedBooks`, which catalogues the whole shelf selection in one batch.',
    description:
      'Catalogue a book ticked on the shelf checklist from what its spine printed, ' +
      'with no model call: a cover found by title and volume through free catalogues, ' +
      'the saga keyed from its printed name, and `awaitingDescription` set until ' +
      '`describeBook` describes it on its first opening. A book the reader keeps on ' +
      'another medium joins that record, as with `addBook`.\n\n' +
      'Spends nothing. Fails with `QUOTA_EXHAUSTED` without Premium.',
    args: { book: t.arg({ type: DetectedBookInput, required: true }) },
    resolve: async (_root, { book }, { userId, event }) => {
      const added = await BookUseCase.addFromShelf(userId, {
        title: book.title,
        authors: book.authors,
        publisher: book.publisher ?? undefined,
        // An edition the spine does not name is in the language the reader's app speaks.
        language: book.language ?? (await languageOfReader({ event, userId })),
        ...heldAs(book.format, book.media),
        seriesName: book.seriesName ?? undefined,
        volume: book.volume ?? undefined,
        coverUrl: book.coverUrl ?? undefined,
        hidden: book.hidden ?? undefined,
      })
      if (added === 'quota-exhausted')
        return domainError('QUOTA_EXHAUSTED', 'Scan allowance is used up')
      return (await BookQuery.byId(userId, added.id)) ?? notFound('Book not found')
    },
  }),
)

builder.mutationField('describeDetectedBook', (t) =>
  t.field({
    type: ScanResultType,
    deprecationReason:
      'Use `addDetectedBook`, which saves the book at once and leaves its description ' +
      'to its first opening.',
    description:
      'Build the record of a book ticked on the shelf checklist, as `scanBook` does ' +
      'once a cover is read: web-grounded enrichment and published cover. The saga ' +
      'and author catalogues are left to their first opening. Nothing is saved; ' +
      '`addBook` persists it.\n\n' +
      'Never cached, and spends one scan of the allowance once the model answered. ' +
      'Fails with `QUOTA_EXHAUSTED` once nothing is left, or `SCAN_FAILED` ' +
      '(`AI_UNAVAILABLE` while the AI is out of credit) when the ' +
      'model call errors.',
    args: { book: t.arg({ type: DetectedBookInput, required: true }) },
    resolve: async (_root, { book }, { userId, event }) =>
      answered(
        await ScanUseCase.describeDetected(
          userId,
          {
            recognized: true,
            title: book.title,
            authors: book.authors,
            publisher: book.publisher ?? undefined,
            language: book.language ?? undefined,
            ...heldAs(book.format, book.media),
            subgenres: [],
          },
          await languageOfReader({ event, userId }),
        ),
      ),
  }),
)

const SeriesVolumeInput = builder.inputType('SeriesVolumeInput', {
  description:
    'A volume of a saga the reader is adding from its page: the catalogue already ' +
    'names its saga, its place and its edition.',
  fields: (t) => ({
    title: t.field({ type: 'BookTitle', required: true }),
    authors: t.field({ type: ['AuthorName'], required: true }),
    seriesId: t.field({ type: 'SeriesId', required: true }),
    seriesName: t.field({ type: 'SeriesName', required: true }),
    volume: t.field({ type: 'VolumeNumber', description: 'Null for an unnumbered work' }),
    kind: t.field({ type: VolumeKindEnum, required: true }),
    language: t.field({ type: BookLanguageEnum }),
    format: t.field({ type: BookFormatEnum }),
    media: t.field({ type: [BookMediumEnum] }),
  }),
})

builder.mutationField('scanSeriesVolume', (t) =>
  t.field({
    type: ScanResultType,
    description:
      'Build the record of a volume the reader adds from its saga page, as ' +
      '`scanTitle` does from a typed title, but told which saga, which volume and ' +
      'which format it is: the volumes of a comic are often all titled after the ' +
      'saga, and the title alone found volume 1 for every one of them, with its ' +
      'ISBN and its cover. The answer stays filed at the volume asked for. Nothing ' +
      'is saved; `addBook` persists it.\n\n' +
      'One web-grounded model call, never cached, spending one scan of the ' +
      'allowance once the model answered. Fails with `QUOTA_EXHAUSTED` once nothing ' +
      'is left, or `SCAN_FAILED` ' +
      '(`AI_UNAVAILABLE` while the AI is out of credit) when the model call errors.',
    args: { volume: t.arg({ type: SeriesVolumeInput, required: true }) },
    resolve: async (_root, { volume }, { userId, event }) => {
      const reference = seriesReferenceOf(volume.seriesId, volume.language ?? undefined)
      const series = {
        saga: reference.saga,
        name: volume.seriesName,
        volume: volume.volume ?? undefined,
        kind: volume.kind,
      }
      const outcome = await ScanUseCase.lookUpVolume(
        userId,
        {
          recognized: true,
          title: volume.title,
          authors: volume.authors,
          language: reference.language,
          ...heldAs(volume.format, volume.media),
          series,
          subgenres: [],
        },
        await languageOfReader({ event, userId }),
      )
      return answered(
        typeof outcome === 'object' && 'recognized' in outcome ? { ...outcome, series } : outcome,
      )
    },
  }),
)
