import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { moreNarratorFaces } = await import('~/system/migration/migrations/100-more-narrator-faces')
const { AUTHOR_PORTRAITS, NARRATOR_PORTRAITS } =
  await import('~/system/migration/migrations/100-more-narrator-faces.data')

let fake = resetFakeFirestore()
const migrate = () => moreNarratorFaces.migrate({ db: fakeDb() as never })
const everyone = AUTHOR_PORTRAITS.length + NARRATOR_PORTRAITS.length

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 100: more narrator faces', () => {
  test('narrators take their face, once', async () => {
    expect(await migrate()).toEqual({ ok: true, transformed: everyone })
    expect(fake.data('narrators', 'loic-houdre')).toMatchObject({
      portraitUrl: expect.stringContaining('https://'),
      corrected: ['portraitUrl'],
    })
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('a face a reader set by hand is left alone', async () => {
    fake.seed('narrators', 'loic-houdre', {
      key: 'loic-houdre',
      name: 'Loïc Houdré',
      portraitUrl: 'https://example.com/chosen.jpg',
      corrected: ['portraitUrl'],
    })
    expect(await migrate()).toEqual({ ok: true, transformed: everyone - 1 })
    expect(fake.data('narrators', 'loic-houdre')?.portraitUrl).toBe(
      'https://example.com/chosen.jpg',
    )
  })
})
