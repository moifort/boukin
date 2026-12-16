import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { portraitsOfEveryLibrary } = await import(
  '~/system/migration/migrations/071-portraits-of-every-library'
)
const { AUTHOR_PORTRAITS, NARRATOR_PORTRAITS } = await import(
  '~/system/migration/migrations/071-portraits-of-every-library.data'
)

let fake = resetFakeFirestore()
const migrate = () => portraitsOfEveryLibrary.migrate({ db: fakeDb() as never })
const everyone = NARRATOR_PORTRAITS.length + AUTHOR_PORTRAITS.length

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 71: portraits of every library', () => {
  test('a narrator nobody opened holds the face alone, for good', async () => {
    expect(await migrate()).toEqual({ ok: true, transformed: everyone })

    expect(fake.data('narrators', 'tim-gerard-reynolds')).toMatchObject({
      name: 'Tim Gerard Reynolds',
      portraitUrl: expect.stringContaining('podiumentertainment'),
      corrected: ['portraitUrl'],
    })
  })

  test('a described author keeps their catalogue and takes the face', async () => {
    fake.seed('authors', 'leigh-bardugo', {
      key: 'leigh-bardugo',
      name: 'Leigh Bardugo',
      biography: 'Writer.',
      series: [],
      books: [],
    })

    await migrate()

    expect(fake.data('authors', 'leigh-bardugo')).toMatchObject({
      biography: 'Writer.',
      portraitUrl: expect.stringContaining('Leigh_Bardugo'),
      corrected: ['portraitUrl'],
    })
  })

  test('a face a reader set by hand is left alone', async () => {
    fake.seed('authors', 'leigh-bardugo', {
      key: 'leigh-bardugo',
      name: 'Leigh Bardugo',
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: everyone - 1 })
    expect(fake.data('authors', 'leigh-bardugo')).toMatchObject({
      portraitUrl: 'https://example.com/chosen.jpg',
    })
  })

  test('every name is unique within its list', () => {
    expect(new Set(NARRATOR_PORTRAITS.map(([name]) => name)).size).toBe(NARRATOR_PORTRAITS.length)
    expect(new Set(AUTHOR_PORTRAITS.map(([name]) => name)).size).toBe(AUTHOR_PORTRAITS.length)
  })
})
