import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { StarRating, Synopsis } from '~/domain/book/primitives'
import type { ReadingStatus } from '~/domain/book/types'
import { SagaKey, SeriesName, VolumeNumber } from '~/domain/series/primitives'
import { BookTitle } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore, startFakeRequest } from '~/test/fake-firestore'
import { holdsWholeLibrary } from '~/test/library-reads'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { BookCommand } = await import('~/domain/book/command')
const { SeriesOpinionCommand } = await import('~/domain/series-opinion/command')
const { SeriesOpinionUseCase } = await import('~/domain/series-opinion/use-case')

const reader = 'reader-1' as UserId
const dune = SagaKey('dune--frank-herbert')

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const volume = (number: number, status: ReadingStatus, saga = dune) =>
  BookCommand.add(reader, {
    title: BookTitle(`Dune ${number}`),
    status,
    series: {
      saga,
      name: SeriesName('Dune'),
      volume: VolumeNumber(number),
      kind: 'main',
    },
  })

const ratingOf = (bookId: string) => fake.data('books', bookId)?.rating

// Hearting a saga records the opinion on the saga alone: unrated read volumes
// inherit it dynamically rather than having stars stamped onto their records.
describe('hearting a saga', () => {
  test('leaves unrated read volumes unrated so they inherit the saga heart', async () => {
    const first = await volume(1, 'read')
    const second = await volume(2, 'read')

    const opinion = await SeriesOpinionUseCase.setFavorite(reader, dune, true)

    expect(opinion.favorite).toBe(true)
    expect(opinion.rating).toBe(StarRating(5))
    expect(ratingOf(first.id)).toBeUndefined()
    expect(ratingOf(second.id)).toBeUndefined()
  })

  test('keeps the saga rating under its heart without touching volumes', async () => {
    const first = await volume(1, 'read')
    await SeriesOpinionCommand.rate(reader, dune, StarRating(4))

    const opinion = await SeriesOpinionUseCase.setFavorite(reader, dune, true)

    expect(opinion.favorite).toBe(true)
    expect(opinion.rating).toBe(StarRating(4))
    expect(ratingOf(first.id)).toBeUndefined()
  })

  test('leaves a volume the reader rated on its own', async () => {
    const first = await volume(1, 'read')
    await BookCommand.rate(reader, first.id, StarRating(3))

    await SeriesOpinionUseCase.setFavorite(reader, dune, true)

    expect(ratingOf(first.id)).toBe(StarRating(3))
  })

  test('lands the heart and the analytics flags in one batch', async () => {
    await volume(1, 'read')

    await SeriesOpinionUseCase.setFavorite(reader, dune, true)

    expect(fake.batches.at(-1)?.ops.map((op) => op.ref.collectionPath)).toEqual([
      'series-opinions',
      'users',
      'analytics',
      'shared-hearts',
    ])
  })
})

// Following one edition keeps the others aside: which languages the reader
// holds is all it reads of the library, without the synopses, and no book is
// written back.
describe('following one edition of a saga', () => {
  test('keeps the other held editions aside, from the library read without its synopses', async () => {
    const held = await BookCommand.add(reader, {
      title: BookTitle('Dune'),
      language: 'en',
      synopsis: Synopsis('Arrakis.'),
      series: { saga: dune, name: SeriesName('Dune'), volume: VolumeNumber(1), kind: 'main' },
    })
    await BookCommand.add(reader, {
      title: BookTitle('Dune'),
      language: 'fr',
      series: { saga: dune, name: SeriesName('Dune'), volume: VolumeNumber(1), kind: 'main' },
    })
    await SeriesOpinionUseCase.setFollowed(reader, dune, false)
    startFakeRequest()

    const opinion = await SeriesOpinionUseCase.setFollowed(reader, dune, true, 'fr')

    expect(opinion.unfollowed).toBeUndefined()
    expect(opinion.unfollowedLanguages).toEqual(['en'])
    expect(await holdsWholeLibrary(fake, reader)).toBe(false)
    expect(fake.data('books', held.id)?.synopsis).toBe('Arrakis.')
  })
})
