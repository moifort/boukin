import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { awaitedEditionsTakeTheirGenre } =
  await import('~/system/migration/migrations/097-awaited-editions-take-their-genre')

const SNOW_CRASH = 'snow-crash--neal-stephenson--audiobook--fr'

let fake = resetFakeFirestore()
const migrate = () => awaitedEditionsTakeTheirGenre.migrate({ db: fakeDb() as never })

const awaited = (id: string, watchKey: string, source: Record<string, unknown> = {}) =>
  fake.seed('awaited-editions', id, {
    id,
    userId: 'reader',
    format: 'audiobook',
    language: 'fr',
    watchKey,
    awaitedAt: new Date('2026-11-01'),
    source: {
      ownerId: 'reader',
      title: 'A book',
      authors: ['Somebody'],
      language: 'en',
      ...source,
    },
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 97: awaited editions take their genre', () => {
  test('gives every reader awaiting one of the books its genre, the rest kept', async () => {
    awaited('a', SNOW_CRASH)
    awaited('b', SNOW_CRASH, { recommenderName: '@somebody' })
    awaited('c', 'lies-of-locke-lamora--scott-lynch--audiobook--fr')

    expect(await migrate()).toEqual({ ok: true, transformed: 3 })

    const source = { ownerId: 'reader', title: 'A book', authors: ['Somebody'], language: 'en' }
    expect(fake.data('awaited-editions', 'a')).toEqual({
      id: 'a',
      userId: 'reader',
      format: 'audiobook',
      language: 'fr',
      watchKey: SNOW_CRASH,
      awaitedAt: expect.anything(),
      source: { ...source, genre: 'science-fiction' },
    })
    expect(fake.data('awaited-editions', 'b')?.source).toEqual({
      ...source,
      recommenderName: '@somebody',
      genre: 'science-fiction',
    })
    expect(fake.data('awaited-editions', 'c')?.source).toEqual({ ...source, genre: 'fantasy' })
  })

  test('leaves a genre already kept and a book it does not know, and runs twice', async () => {
    awaited('kept', SNOW_CRASH, { genre: 'thriller' })
    awaited('unknown', 'dune--frank-herbert--audiobook--fr')
    awaited('given', SNOW_CRASH)

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    expect(fake.data('awaited-editions', 'kept')?.source).toMatchObject({ genre: 'thriller' })
    expect(fake.data('awaited-editions', 'unknown')?.source).not.toHaveProperty('genre')
  })
})
