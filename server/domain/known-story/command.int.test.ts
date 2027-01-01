import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import {
  fakeDb,
  type FakeFirestore,
  resetFakeFirestore,
  startFakeRequest,
} from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { KnownStoryCommand } = await import('~/domain/known-story/command')
const { KnownStoryQuery } = await import('~/domain/known-story/query')
const { WishUseCase } = await import('~/domain/wish/use-case')
const { AcclaimedUseCase } = await import('~/domain/acclaimed/use-case')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')

const reader = 'reader' as UserId
const now = new Date('2027-01-01T10:00:00Z')
const silo = { title: BookTitle('Silo'), authors: [AuthorName('Hugh Howey')] }
let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const wishSilo = () => WishUseCase.wish(reader, { ...silo, format: 'book' }, { kind: 'discovery' })

describe('a story told known', () => {
  test('is kept once per reader, as last told, and never as a book', async () => {
    await KnownStoryCommand.tell(reader, silo, 'watched', true, now)
    const { key } = await KnownStoryCommand.tell(reader, silo, 'watched', false, now)
    startFakeRequest()

    const [story, ...others] = await KnownStoryQuery.byUser(reader)

    expect(others).toEqual([])
    expect(story).toMatchObject({ key, how: 'watched', liked: false })
    expect(story?.knownAt).toEqual(now)
    expect(fake.snapshot('books').size).toBe(0)
    expect(await KnownStoryQuery.byUser('other' as UserId)).toEqual([])
  })

  test('keeps an opinion only of what was seen on a screen', async () => {
    const story = await KnownStoryCommand.tell(reader, silo, 'read', true, now)

    expect(story).not.toHaveProperty('liked')
  })

  test('hides its wish, back once it is forgotten', async () => {
    await wishSilo()
    const { key } = await KnownStoryCommand.tell(reader, silo, 'read', undefined, now)
    expect(await WishUseCase.wishes(reader, 'fr')).toEqual([])

    await KnownStoryCommand.forget(reader, key)

    expect(await WishUseCase.wishes(reader, 'fr')).toHaveLength(1)
  })

  test('is forgotten once wished for, under either of its titles', async () => {
    const story = { ...silo, title: BookTitle('Wool'), originalTitle: BookTitle('Silo') }
    await KnownStoryCommand.tell(reader, story, 'read', undefined, now)

    await wishSilo()

    expect(await KnownStoryQuery.byUser(reader)).toEqual([])
    expect(await WishUseCase.wishes(reader, 'fr')).toHaveLength(1)
  })

  test('leaves the genre’s acclaimed books, and is back once forgotten', async () => {
    fake.seed('acclaimed-charts', 'fr~science-fiction', {
      id: 'fr~science-fiction',
      language: 'fr',
      genres: ['science-fiction'],
      books: [
        {
          ...silo,
          key: 'silo--hugh-howey',
          language: 'fr',
          format: 'book',
          coverUrl: 'https://example.com/silo.jpg',
          stars: 4.6,
          count: 2362,
        },
      ],
      readAt: now,
    })
    const titles = async () => {
      startFakeRequest()
      const offered = await AcclaimedUseCase.ofGenre(reader, 'science-fiction', 'fr')
      return offered.map(({ book }) => String(book.title))
    }
    expect(await titles()).toEqual(['Silo'])

    const { key } = await KnownStoryCommand.tell(reader, silo, 'watched', true, now)
    expect(await titles()).toEqual([])

    await KnownStoryCommand.forget(reader, key)
    expect(await titles()).toEqual(['Silo'])
  })
})
