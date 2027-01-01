import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
// The reader subscribes: the scheduled passes serve subscribers only.
mock.module('~/system/config', () => ({ config: () => ({ premiumUserIds: ['reader', 'late'] }) }))

/** Stands in for Claude: what it answers, and every prompt it was sent. */
let configured = true
let answer: string | Error = '[]'
const prompts: string[] = []
let onAsk = () => {}
mock.module('~/domain/suggestion/infrastructure/claude', () => ({
  isConfigured: () => configured,
  ask: async (prompt: string) => {
    prompts.push(prompt)
    onAsk()
    if (answer instanceof Error) throw answer
    return answer
  },
}))

/** Stands in for APNs: every notification pushed. */
const pushed: { token: string; title: string; body: string }[] = []
// The catalogues an added book is completed from stay off the web: BnF and the
// publishers' covers would make these cases wait on them.
mock.module('~/domain/scan/infrastructure/bnf', () => ({
  bnfEditionsOf: async () => [],
  bnfTranslationsOf: async () => [],
}))
mock.module('~/domain/book/infrastructure/amazon-cover', () => ({
  amazonCoverOf: async () => undefined,
  kindleCoverOf: async () => undefined,
}))
mock.module('~/domain/book/infrastructure/epagine-cover', () => ({
  epagineCoverOf: async () => undefined,
}))
mock.module('~/system/apns', () => ({
  Apns: {
    send: async (device: { token: string }, message: { title: string; body: string }) => {
      pushed.push({ token: device.token, title: message.title, body: message.body })
      return 'sent'
    },
  },
}))

/** Stands in for Open Library: a cover for every book but the ones it misses. */
let uncovered = new Set<string>()
mock.module('~/domain/suggestion/infrastructure/catalogue', () => ({
  coverOf: async (title: string) =>
    uncovered.has(title) ? undefined : `https://covers.example/${encodeURIComponent(title)}.jpg`,
}))

const { BookCommand } = await import('~/domain/book/command')
const { AuthorName, BookTitle, StarRating } = await import('~/domain/shared/primitives')
const { BookId } = await import('~/domain/book/primitives')
const { releaseKeyOf } = await import('~/domain/release/business-rules')
const { SuggestionUseCase } = await import('~/domain/suggestion/use-case')

const reader = 'reader' as UserId
const october = new Date('2026-10-15T09:00:00Z')
let fake: FakeFirestore

const shelve = (id: string, title: string, author: string, extra: Record<string, unknown> = {}) =>
  fake.seed('books', id, {
    id,
    userId: reader,
    title,
    authors: [author],
    format: 'audiobook',
    media: [],
    genre: 'science-fiction',
    subgenres: [],
    narrators: [],
    language: 'fr',
    status: 'read',
    hidden: false,
    addedAt: new Date('2026-01-01'),
    ...extra,
  })

/** Books to read, which say nothing of a taste, up to a shelf of `count`. */
const pileOf = (count: number) => {
  for (let index = 1; index <= count; index += 1)
    shelve(`pile-${index}`, `Pile ${index}`, 'Auteur Divers', { status: 'to-read' })
}

const suggested = (title: string, author: string, references: string[] = []) => ({
  title,
  originalTitle: title,
  author,
  language: 'en',
  kind: 'novel',
  reason: `Pour ${title}.`,
  short: `comme ${references[0] ?? 'rien'}`,
  references,
})

const answering = (...items: ReturnType<typeof suggested>[]) => {
  answer = JSON.stringify(items)
}

beforeEach(() => {
  fake = resetFakeFirestore()
  configured = true
  prompts.length = 0
  onAsk = () => {}
  pushed.length = 0
  uncovered = new Set()
  shelve('shibumi', 'Shibumi', 'Trevanian', {
    rating: 5,
    favorite: true,
    publishedCoverUrl: 'https://covers.example/shibumi.jpg',
  })
  shelve('dune', 'Dune', 'Frank Herbert', { rating: 4 })
  pileOf(8)
  answering(
    suggested('Dune', 'Frank Herbert'),
    suggested('La Sanction', 'Trevanian', ['Shibumi']),
    suggested('Silo', 'Hugh Howey', ['Dune']),
    suggested('Hypérion', 'Dan Simmons'),
    suggested('Ilium', 'Dan Simmons'),
    suggested('Seveneves', 'Neal Stephenson'),
    suggested('Expiration', 'Ted Chiang'),
  )
})

const look = (at: Date | string = october, language: 'fr' | 'en' = 'fr') =>
  SuggestionUseCase.monthly(reader, 'audiobook', language, true, new Date(at))
const read = (at: Date | string = october) =>
  SuggestionUseCase.monthly(reader, 'audiobook', 'fr', false, new Date(at))
const titles = (discoveries: { suggestions: { suggestion: { title: string } }[] }) =>
  discoveries.suggestions.map((view) => view.suggestion.title)

describe('the month’s discoveries', () => {
  test('the first look at Découvrir asks the model and shows its whole selection, held books left out', async () => {
    const discoveries = await look()

    expect(prompts).toHaveLength(1)
    expect(prompts[0]).toContain('« Shibumi » — Trevanian')
    expect(discoveries.month).toBe('2026-10')
    expect(titles(discoveries)).toEqual([
      'La Sanction',
      'Silo',
      'Hypérion',
      'Ilium',
      'Seveneves',
      'Expiration',
    ])
    const [sanction] = discoveries.suggestions
    expect(sanction?.references).toEqual([
      {
        bookId: 'shibumi',
        title: 'Shibumi',
        citesSaga: false,
        genre: 'science-fiction',
        rank: { favorite: true, rating: 5, viaSeries: false },
        coverUrl: 'https://covers.example/shibumi.jpg',
      },
    ] as never)
    expect(sanction?.suggestion.coverUrl).toBe('https://covers.example/La%20Sanction.jpg' as never)
    expect(sanction?.awaitableFormats).toEqual(['book', 'audiobook'])
    expect(
      (fake.data('suggestion-queues', reader)?.suggestions as unknown[] | undefined)?.length,
    ).toBe(6)
  })

  test('a recording out in French is awaited for an English book, wished for a French one', async () => {
    const english = { ...suggested('Silo', 'Hugh Howey'), language: 'en' }
    const french = { ...suggested('Le Cercle', 'Bernard Minier'), language: 'fr' }
    answering(english, french)
    for (const { title, author } of [english, french]) {
      const key = releaseKeyOf(title, author, 'audiobook', 'fr')
      fake.seed('releases', key, {
        key,
        title,
        author,
        format: 'audiobook',
        language: 'fr',
        checkedAt: new Date('2026-09-01'),
        found: { title, date: '2024-01-10', asin: 'B0ABCDEFGH' },
      })
    }

    const { suggestions } = await look()
    const offered = (title: string) => {
      const view = suggestions.find(({ suggestion }) => suggestion.title === title)
      return { wished: view?.wishableFormats, awaited: view?.awaitableFormats }
    }

    expect(offered('Silo')).toEqual({ wished: ['book'], awaited: ['book', 'audiobook'] })
    expect(offered('Le Cercle')).toEqual({ wished: ['book', 'audiobook'], awaited: [] })
  })

  test('a drawn story may be awaited translated, never recorded', async () => {
    answering({ ...suggested('Saga', 'Brian K. Vaughan'), kind: 'comic' })

    const [comic] = (await look()).suggestions

    expect(comic?.awaitableFormats).toEqual(['book'])
  })

  test('a book Open Library misses is kept, without a cover', async () => {
    uncovered = new Set(['Le Cercle'])
    answering(suggested('Le Cercle', 'Bernard Minier'), suggested('Silo', 'Hugh Howey'))

    const discoveries = await look()

    expect(titles(discoveries)).toEqual(['Le Cercle', 'Silo'])
    expect(discoveries.suggestions[0]?.suggestion.coverUrl).toBeUndefined()
    expect(discoveries.suggestions[1]?.suggestion.coverUrl).toBe(
      'https://covers.example/Silo.jpg' as never,
    )
  })

  // The first-of-the-month alert goes once: a selection made again in the
  // month, in another language, must not forget the reader was told.
  test('a selection made again in the month keeps the month the reader was told of', async () => {
    await look()
    fake.seed('suggestion-queues', reader, {
      ...fake.data('suggestion-queues', reader),
      toldMonth: '2026-10',
    })

    await look('2026-10-17T09:00:00Z', 'en')

    expect(prompts).toHaveLength(2)
    expect(fake.data('suggestion-queues', reader)?.language).toBe('en')
    expect(fake.data('suggestion-queues', reader)?.toldMonth).toBe('2026-10')
  })

  test('a dismissal takes the suggestion out and keeps what puts it back, in one transaction', async () => {
    await look()
    const before = fake.transactions.length

    await SuggestionUseCase.dismiss(reader, 'silo--hugh-howey', 'not-interested')

    expect(fake.transactions.slice(before)).toHaveLength(1)
    expect(
      fake.transactions
        .at(-1)
        ?.map((op) => op.ref.collectionPath)
        .sort(),
    ).toEqual(['suggestion-dismissals', 'suggestion-queues', 'users'])
  })

  test('a dismissal is seen by a request that had looked for it before', async () => {
    const repository = await import('~/domain/suggestion/infrastructure/repository')
    await look()
    startFakeRequest()
    expect(await repository.findDismissal(reader, 'silo--hugh-howey')).toBeUndefined()

    await SuggestionUseCase.dismiss(reader, 'silo--hugh-howey', 'not-interested')

    expect((await repository.findDismissal(reader, 'silo--hugh-howey'))?.key).toBe(
      'silo--hugh-howey',
    )
  })

  test('a look while another is making the selection says it is on its way', async () => {
    fake.seed('suggestion-queues', reader, {
      userId: reader,
      month: '',
      language: 'fr',
      generatedAt: new Date('2026-10-15T08:59:30Z'),
      generatingSince: new Date('2026-10-15T08:59:30Z'),
      suggestions: [],
    })
    const meanwhile = await look()

    expect(meanwhile.status).toBe('searching')
    expect(titles(meanwhile)).toEqual([])
    expect(prompts).toHaveLength(0)
  })

  test('the selection made is ready, and the mark of the search gone', async () => {
    const discoveries = await look()

    expect(discoveries.status).toBe('ready')
    expect(fake.data('suggestion-queues', reader)?.generatingSince).toBeUndefined()
  })

  test('the reader’s notes reach the model from the library already read, at no extra read', async () => {
    startFakeRequest()
    const docsBefore = fake.docReads
    const queriesBefore = fake.queryReads
    await look()
    const unnoted = { docs: fake.docReads - docsBefore, queries: fake.queryReads - queriesBefore }
    expect(prompts[0]).not.toContain('son avis : ⟦')

    fake = resetFakeFirestore()
    prompts.length = 0
    shelve('shibumi', 'Shibumi', 'Trevanian', {
      rating: 5,
      favorite: true,
      note: 'Le go comme une philosophie.',
    })
    shelve('dune', 'Dune', 'Frank Herbert', { rating: 4 })
    pileOf(8)
    startFakeRequest()
    await look()

    expect(prompts[0]).toContain(
      '« Shibumi » — Trevanian · son avis : ⟦Le go comme une philosophie.⟧',
    )
    expect(fake.docReads).toBe(unnoted.docs)
    expect(fake.queryReads).toBe(unnoted.queries)
  })

  test('a test reader’s look at Découvrir never asks the model, this month or the next', async () => {
    const testLook = (at: Date | string) =>
      SuggestionUseCase.monthly(reader, 'audiobook', 'fr', true, new Date(at), {
        testReader: true,
      })

    const first = await testLook(october)
    const next = await testLook('2026-11-02T09:00:00Z')

    expect(prompts).toHaveLength(0)
    expect(first.status).toBe('none')
    expect(next.suggestions).toEqual([])
    expect(fake.data('suggestion-queues', reader)).toBeNull()
  })

  test('the home page reads what there is and never asks', async () => {
    expect(titles(await read())).toEqual([])
    expect(prompts).toHaveLength(0)

    await look()
    startFakeRequest()
    const before = fake.queryReads
    expect(titles(await read('2026-10-20T09:00:00Z'))).toHaveLength(6)
    expect(prompts).toHaveLength(1)
    // The sagas' opinions, the dismissals, the awaited editions, the wishes and
    // what « Populaires » and the prizes turned down are six queries (the
    // library is served from the cross-request cache; Découvrir's other
    // sections share the last four); the queue one get, the watches and
    // Library, opinions, dismissals, wishes and awaited editions all hit their
    // cross-request caches once warm (validated by `users/{reader}`).
    expect(fake.queryReads - before).toBe(0)
  })

  test('leaves out a book turned down in « Populaires » or the prizes', async () => {
    fake.seed('acclaimed-dismissals', `${reader}~silo--hugh-howey`, {
      userId: reader,
      key: 'silo--hugh-howey',
      dismissedAt: october,
    })
    fake.seed('award-dismissals', `${reader}~hyperion--dan-simmons`, {
      userId: reader,
      key: 'hyperion--dan-simmons',
      dismissedAt: october,
    })
    const shown = titles(await look())
    expect(shown).not.toContain('Silo')
    expect(shown).not.toContain('Hypérion')
    expect(shown).toContain('Ilium')
  })

  test('a dismissal lets the next one in and is told to the model next month', async () => {
    await look()
    expect(
      await SuggestionUseCase.dismiss(reader, 'silo--hugh-howey', 'not-interested', october),
    ).toMatchObject({
      key: 'silo--hugh-howey',
    })
    expect(titles(await look())).toEqual([
      'La Sanction',
      'Hypérion',
      'Ilium',
      'Seveneves',
      'Expiration',
    ])
    await look('2026-11-02T09:00:00Z')
    expect(prompts[1]).toContain('## Déjà proposés, pas intéressé\n- « Silo » — Hugh Howey')
  })

  test('a dismissal taken back puts the book back where it stood and tells the model nothing', async () => {
    await look()
    await SuggestionUseCase.dismiss(reader, 'silo--hugh-howey', 'not-interested', october)

    expect(await SuggestionUseCase.reconsider(reader, 'silo--hugh-howey')).toBe('reconsidered')

    expect(titles(await look())).toEqual([
      'La Sanction',
      'Silo',
      'Hypérion',
      'Ilium',
      'Seveneves',
      'Expiration',
    ])
    expect(fake.data('suggestion-dismissals', `${reader}~silo--hugh-howey`)).toBeNull()
    await look('2026-11-02T09:00:00Z')
    expect(prompts[1]).not.toContain('« Silo »')
  })

  test('a dismissal from an older month taken back leaves the new line as it is', async () => {
    await look()
    await SuggestionUseCase.dismiss(reader, 'silo--hugh-howey', 'not-interested', october)
    answering(suggested('Neuromancien', 'William Gibson'))
    await look('2026-11-02T09:00:00Z')

    expect(await SuggestionUseCase.reconsider(reader, 'silo--hugh-howey')).toBe('reconsidered')

    expect(titles(await look('2026-11-02T10:00:00Z'))).toEqual(['Neuromancien'])
  })

  test('taking back a dismissal the reader never made is not-found', async () => {
    expect(await SuggestionUseCase.reconsider(reader, 'nothing')).toBe('not-found')
  })

  test('a book added or awaited leaves the line', async () => {
    await look()
    await BookCommand.add(reader, {
      title: BookTitle('La Sanction'),
      authors: [AuthorName('Trevanian')],
      format: 'audiobook',
      status: 'to-read',
    })
    fake.seed('awaited-editions', 'awaited-silo', {
      id: 'awaited-silo',
      userId: reader,
      watchKey: 'silo--hugh-howey--book--fr',
      format: 'book',
      language: 'fr',
      source: { title: 'Silo', authors: ['Hugh Howey'], ownerId: reader, language: 'en' },
    })
    const { clearAwaitedCache } =
      await import('~/domain/awaited-edition/infrastructure/awaited-cache')
    clearAwaitedCache()
    startFakeRequest()

    expect(titles(await look())).toEqual(['Hypérion', 'Ilium', 'Seveneves', 'Expiration'])
  })

  test('a book awaited under another title leaves the line, another volume stays', async () => {
    await look()
    const release = (title: string, extra: Record<string, unknown> = {}) => {
      const key = releaseKeyOf(title, 'Dan Simmons', 'audiobook', 'fr')
      fake.seed('releases', key, {
        key,
        title,
        author: 'Dan Simmons',
        format: 'audiobook',
        language: 'fr',
        checkedAt: october,
        found: { title: 'Un titre de magasin', asin: 'B0ABCDEFGH' },
        ...extra,
      })
      return key
    }
    release('Hypérion')
    release('Ilium', { series: { name: 'Saga', volume: 2 } })
    fake.seed('awaited-editions', 'awaited-original', {
      id: 'awaited-original',
      userId: reader,
      watchKey: release('The Original'),
      format: 'audiobook',
      language: 'fr',
      awaitedAt: october,
      source: {
        title: 'The Original',
        authors: ['Dan Simmons'],
        ownerId: reader,
        language: 'en',
        series: { name: 'Saga', volume: 1 },
      },
    })
    // The compact index the first look built knows nothing of what is seeded here.
    await fakeDb().collection('release-summaries').doc('current').delete()
    const { clearAwaitedCache } =
      await import('~/domain/awaited-edition/infrastructure/awaited-cache')
    clearAwaitedCache()
    startFakeRequest()

    expect(titles(await look())).toEqual([
      'La Sanction',
      'Silo',
      'Ilium',
      'Seveneves',
      'Expiration',
    ])
  })

  test('a book put on the wishlist leaves the line', async () => {
    const { WishCommand } = await import('~/domain/wish/command')
    await look()
    startFakeRequest()
    await WishCommand.save({
      id: 'wish-silo' as never,
      userId: reader,
      title: BookTitle('Silo'),
      authors: [AuthorName('Hugh Howey')],
      format: 'book',
      language: 'fr',
      origin: { kind: 'discovery' },
      wishedAt: october,
    })

    expect(titles(await look())).toEqual([
      'La Sanction',
      'Hypérion',
      'Ilium',
      'Seveneves',
      'Expiration',
    ])
  })

  test('a month whose selection ran out stays empty until the next', async () => {
    await look()
    for (const key of [
      'sanction--trevanian',
      'silo--hugh-howey',
      'hyperion--dan-simmons',
      'ilium--dan-simmons',
      'seveneves--neal-stephenson',
      'expiration--ted-chiang',
    ])
      await SuggestionUseCase.dismiss(reader, key, 'not-interested', october)

    const ranOut = await look('2026-10-28T09:00:00Z')
    expect(ranOut.status).toBe('ready')
    expect(titles(ranOut)).toEqual([])
    expect(prompts).toHaveLength(1)

    answering(suggested('Neuromancien', 'William Gibson'))
    expect(titles(await look('2026-11-03T09:00:00Z'))).toEqual(['Neuromancien'])
    expect(prompts).toHaveLength(2)
  })

  test('a new month is not shown before Découvrir asks for it', async () => {
    await look()
    expect(titles(await read('2026-11-01T09:00:00Z'))).toEqual([])
    expect(prompts).toHaveLength(1)
  })

  test('a reader who switched the app to English gets a selection written in English', async () => {
    await look()
    answering(suggested('Neuromancer', 'William Gibson'))
    const english = await look('2026-10-16T09:00:00Z', 'en')

    expect(prompts[1]).toContain('écrits en anglais')
    expect(titles(english)).toEqual(['Neuromancer'])
    expect(fake.data('suggestion-queues', reader)?.language).toBe('en')
  })

  test('a failed model leaves the line empty and is asked again the next day', async () => {
    await look()
    answer = new Error('Claude answered 529')
    const failed = await look('2026-11-01T09:00:00Z')
    expect(failed.status).toBe('none')
    expect(titles(failed)).toEqual([])
    expect(fake.data('suggestion-queues', reader)?.generatingSince).toBeUndefined()
    expect(titles(await look('2026-11-01T18:00:00Z'))).toEqual([])
    expect(prompts).toHaveLength(2)

    answering(suggested('Neuromancien', 'William Gibson'))
    expect(titles(await look('2026-11-02T09:00:00Z'))).toEqual(['Neuromancien'])
  })

  test('without a key, nothing is asked and the line is empty', async () => {
    configured = false
    expect(titles(await look())).toEqual([])
    expect(prompts).toHaveLength(0)
  })

  test('a library with nothing ranked, dropped or dismissed asks nothing, and its first rating is answered the same day', async () => {
    fake = resetFakeFirestore()
    pileOf(9)
    shelve('unrated', 'Dune', 'Frank Herbert')

    const discoveries = await look()

    expect(prompts).toHaveLength(0)
    expect(discoveries.status).toBe('none')
    expect(discoveries).toMatchObject({ needsRatings: true, booksNeeded: 0 })
    // The day's one try is not spent on a look the model never heard of.
    expect(fake.data('suggestion-queues', reader)).toBeNull()

    await BookCommand.add(reader, {
      title: BookTitle('Shibumi'),
      authors: [AuthorName('Trevanian')],
      format: 'audiobook',
      status: 'read',
      rating: StarRating(5),
    })
    startFakeRequest()
    const rated = await look('2026-10-15T18:00:00Z')
    expect(rated.needsRatings).toBe(false)
    expect(rated.status).toBe('ready')
    expect(prompts).toHaveLength(1)
  })

  test('a shelf under ten books asks nothing, says how many are missing, and is served the day the tenth comes', async () => {
    fake = resetFakeFirestore()
    pileOf(6)
    shelve('shibumi', 'Shibumi', 'Trevanian', { rating: 5 })

    const short = await look()
    expect(short).toMatchObject({ status: 'none', booksNeeded: 3, needsRatings: false })
    expect(prompts).toHaveLength(0)
    expect(fake.data('suggestion-queues', reader)).toBeNull()

    for (const title of ['Silo', 'Ilium', 'Seveneves'])
      await BookCommand.add(reader, {
        title: BookTitle(title),
        authors: [AuthorName('Auteur Divers')],
        format: 'audiobook',
        status: 'to-read',
      })
    startFakeRequest()
    expect(await look('2026-10-15T18:00:00Z')).toMatchObject({ status: 'ready', booksNeeded: 0 })
    expect(prompts).toHaveLength(1)
  })

  test('a selection already made stays when the shelf falls under ten books', async () => {
    const made = titles(await look())
    for (let index = 1; index <= 8; index += 1)
      await BookCommand.remove(reader, BookId(`pile-${index}`))
    startFakeRequest()
    const after = await look('2026-10-16T09:00:00Z')
    expect(titles(after)).toEqual(made)
    expect(after.status).toBe('ready')
    expect(prompts).toHaveLength(1)

    // Nor does a change of language spend the day's try on it.
    startFakeRequest()
    expect(titles(await look('2026-10-17T09:00:00Z', 'en'))).toEqual(made)
    expect(fake.data('suggestion-queues', reader)?.generatedAt).toEqual(october)
    expect(prompts).toHaveLength(1)
  })

  test('two first looks at once ask the model once, and the second is told to wait', async () => {
    const looks = await Promise.all([look(), look()])
    expect(looks.map((discoveries) => discoveries.status).sort()).toEqual(['ready', 'searching'])
    expect(prompts).toHaveLength(1)
  })

  test('an empty library is not asked for ratings: it has nothing to rate', async () => {
    fake = resetFakeFirestore()

    const discoveries = await look()

    expect(prompts).toHaveLength(0)
    expect(discoveries.needsRatings).toBe(false)
  })

  test('dismissing a suggestion the reader does not have is not-found', async () => {
    expect(await SuggestionUseCase.dismiss(reader, 'nothing', 'disliked')).toBe('not-found')
  })
})

describe('the first of the month’s pass', () => {
  const november = new Date('2026-11-01T09:00:00Z')
  const hears = (alerts: string[], devices = 1) =>
    fake.seed('notification-settings', reader, {
      userId: reader,
      devices: Array.from({ length: devices }, (_, index) => ({
        token: String(index).repeat(64),
        environment: 'production',
        registeredAt: new Date('2026-10-01'),
      })),
      alerts,
      updatedAt: new Date('2026-10-01'),
    })

  test('makes the month’s selection for a reader who had one, and tells them once', async () => {
    await look()
    hears(['translation', 'digest', 'discoveries'])
    answering(suggested('Neuromancien', 'William Gibson'))

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 1,
      made: 1,
      told: 1,
    })
    expect(pushed).toEqual([
      {
        token: '0'.repeat(64),
        title: 'Nouvelles découvertes',
        body: 'Voici les nouvelles découvertes de ce mois-ci.',
      },
    ])
    expect(fake.data('suggestion-queues', reader)?.month).toBe('2026-11')
    expect(titles(await read(november))).toEqual(['Neuromancien'])

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })
    expect(prompts).toHaveLength(2)
    expect(pushed).toHaveLength(1)
  })

  test('tells a reader whose selection Découvrir already made this month, without asking the model', async () => {
    answering(suggested('Neuromancien', 'William Gibson'))
    await look('2026-11-01T00:40:00Z')
    hears(['discoveries'])

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 1,
    })
    expect(prompts).toHaveLength(1)
    expect(pushed).toHaveLength(1)
    expect(fake.data('suggestion-queues', reader)?.toldMonth).toBe('2026-11')

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })
    expect(pushed).toHaveLength(1)
  })

  test('writes in the language of the reader’s last selection', async () => {
    await look(october, 'en')
    hears(['discoveries'])

    await SuggestionUseCase.generateForEveryReader(november)

    expect(prompts[1]).toContain('écrits en anglais')
    expect(pushed[0]?.body).toBe("Here are this month's new discoveries.")
  })

  test('makes the selection in the night and keeps the news for ten in the morning', async () => {
    await look()
    hears(['discoveries'])
    answering(suggested('Neuromancien', 'William Gibson'))

    const night = new Date('2026-11-01T01:00:00Z')
    expect(await SuggestionUseCase.generateForEveryReader(night)).toEqual({
      due: 1,
      made: 1,
      told: 0,
    })
    expect(pushed).toHaveLength(0)
    startFakeRequest()
    const opened = await look('2026-11-01T05:50:00Z')
    expect(opened.status).toBe('ready')
    expect(titles(opened)).toEqual(['Neuromancien'])
    expect(prompts).toHaveLength(2)

    const beforeTen = new Date('2026-11-01T08:50:00Z')
    expect(await SuggestionUseCase.generateForEveryReader(beforeTen)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })
    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 1,
    })
    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })
    expect(prompts).toHaveLength(2)
    expect(pushed).toHaveLength(1)
  })

  test.each([
    ['who switched the alert off', ['translation', 'digest'], 1],
    ['without a device', ['discoveries'], 0],
  ])('makes the selection of a reader %s, and tells them nothing', async (_, alerts, devices) => {
    await look()
    hears(alerts, devices)
    answering(suggested('Neuromancien', 'William Gibson'))

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 1,
      made: 1,
      told: 0,
    })
    expect(titles(await read(november))).toEqual(['Neuromancien'])
    expect(pushed).toHaveLength(0)
  })

  test('a switched-off alert is settled at ten, and its settings read no more', async () => {
    await look()
    hears(['digest'])
    await SuggestionUseCase.generateForEveryReader(new Date('2026-11-01T02:00:00Z'))
    expect(fake.data('suggestion-queues', reader)?.toldMonth).toBeUndefined()

    await SuggestionUseCase.generateForEveryReader(november)
    expect(fake.data('suggestion-queues', reader)?.toldMonth).toBe('2026-11')
    expect(pushed).toHaveLength(0)

    startFakeRequest()
    const before = fake.docReads
    await SuggestionUseCase.generateForEveryReader(new Date('2026-11-01T09:10:00Z'))
    // The account's language, and nothing else.
    expect(fake.docReads - before).toBeLessThanOrEqual(1)
  })

  test('tells the readers served in the night before asking the model for another', async () => {
    await look('2026-11-01T02:00:00Z')
    hears(['discoveries'])
    fake.seed('suggestion-queues', 'late', {
      userId: 'late',
      month: '2026-10',
      language: 'fr',
      generatedAt: october,
      suggestions: [],
    })
    for (let index = 0; index < 10; index += 1)
      shelve(`late-${index}`, `Late ${index}`, 'Auteur Divers', { userId: 'late', rating: 5 })
    let toldWhenAsked = -1
    onAsk = () => {
      toldWhenAsked = pushed.length
    }

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 1,
      made: 1,
      told: 1,
    })
    expect(toldWhenAsked).toBe(1)
  })

  test('asks nothing for a reader who no longer subscribes', async () => {
    fake.seed('suggestion-queues', 'lapsed', {
      userId: 'lapsed',
      month: '2026-10',
      language: 'fr',
      generatedAt: october,
      suggestions: [],
    })
    for (let index = 0; index < 10; index += 1)
      shelve(`lapsed-${index}`, `Lapsed ${index}`, 'Auteur Divers', { userId: 'lapsed', rating: 5 })

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })
    expect(prompts).toHaveLength(0)
  })

  test('the pass and the app asking at once pay for one selection', async () => {
    await look()
    const night = new Date('2026-11-01T02:00:00Z')
    await Promise.all([SuggestionUseCase.generateForEveryReader(night), look(night)])
    expect(prompts).toHaveLength(2)
    expect(fake.data('suggestion-queues', reader)?.month).toBe('2026-11')
  })

  test('asks nothing for a reader who never opened Découvrir', async () => {
    hears(['discoveries'])
    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })
    expect(prompts).toHaveLength(0)
  })

  test('a library not ready keeps its day’s try, and is served at the first rating', async () => {
    fake = resetFakeFirestore()
    pileOf(10)
    fake.seed('suggestion-queues', reader, {
      userId: reader,
      month: '2026-10',
      language: 'fr',
      generatedAt: october,
      suggestions: [],
    })
    hears(['discoveries'])
    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 1,
      made: 0,
      told: 0,
    })
    expect(prompts).toHaveLength(0)
    expect(fake.data('suggestion-queues', reader)?.generatedAt).toEqual(october)

    await BookCommand.add(reader, {
      title: BookTitle('Shibumi'),
      authors: [AuthorName('Trevanian')],
      format: 'audiobook',
      status: 'read',
      rating: StarRating(5),
    })
    startFakeRequest()
    expect((await look('2026-11-01T18:00:00Z')).status).toBe('ready')
    expect(prompts).toHaveLength(1)
  })

  test('tells nobody when the model failed, and tries again the next day', async () => {
    await look()
    hears(['discoveries'])
    answer = new Error('Claude answered 529')

    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 1,
      made: 0,
      told: 0,
    })
    expect(pushed).toHaveLength(0)
    expect(await SuggestionUseCase.generateForEveryReader(november)).toEqual({
      due: 0,
      made: 0,
      told: 0,
    })

    answering(suggested('Neuromancien', 'William Gibson'))
    expect(
      await SuggestionUseCase.generateForEveryReader(new Date('2026-11-02T09:00:00Z')),
    ).toEqual({ due: 1, made: 1, told: 1 })
  })

  test('skips awaited, wish, dismissal and opinion scans when no queue exists for the month', async () => {
    for (let i = 0; i < 10; i += 1) {
      fake.seed('awaited-editions', `awaited-${i}`, {
        id: `awaited-${i}`,
        userId: reader,
        watchKey: `book-${i}--author--book--fr`,
      })
      fake.seed('series-opinions', `${reader}~s-${i}`, {
        userId: reader,
        seriesId: `s-${i}`,
        rating: 5,
      })
    }
    const before = { queries: fake.queryReads, queriedDocs: fake.queriedDocs }

    const result = await SuggestionUseCase.monthly(reader, 'book', 'fr', false, october)

    expect(result).toEqual({
      month: '2026-10',
      status: 'none',
      suggestions: [],
      needsRatings: false,
      booksNeeded: 0,
    })
    // Only the shelf read (1 query) — awaited-editions, wishes, dismissals and
    // series-opinions are never scanned.
    expect(fake.queryReads - before.queries).toBeLessThanOrEqual(1)
    expect(fake.queriedDocs - before.queriedDocs).toBeLessThanOrEqual(10)
  })
})
