import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { booksCarryTheirRecommenderKey } =
  await import('~/system/migration/migrations/085-books-carry-their-recommender-key')

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => booksCarryTheirRecommenderKey.migrate({ db: fakeDb() })

describe('stamping every recommended book with its recommender key', () => {
  test('folds the recommender name and leaves books nobody recommended alone', async () => {
    fake.seed('books', 'tiktok', {
      userId: 'r',
      recommendation: { recommenderName: '@LecturesDeLéa ' },
    })
    fake.seed('books', 'plain', { userId: 'r' })

    expect(await run()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('books', 'tiktok')?.recommenderKey).toBe('@lecturesdelea')
    expect(fake.data('books', 'plain')?.recommenderKey).toBeUndefined()
  })

  test('a second run changes nothing', async () => {
    fake.seed('books', 'tiktok', {
      userId: 'r',
      recommendation: { recommenderName: '@lecturesdelea' },
      recommenderKey: '@lecturesdelea',
    })

    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })
})
