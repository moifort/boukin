import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { scannedRecommendersBecomeSightings } =
  await import('~/system/migration/migrations/086-scanned-recommenders-become-sightings')

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => scannedRecommendersBecomeSightings.migrate({ db: fakeDb() })

describe('sighting the accounts scanned before sightings existed', () => {
  test('from scanned books and wishes, once per reader and account, the latest date kept', async () => {
    fake.seed('books', 'a', {
      userId: 'r',
      origin: { kind: 'scan' },
      recommendation: { recommenderName: '@LecturesDeLéa' },
      addedAt: new Date('2026-11-01'),
    })
    fake.seed('wishes', 'w', {
      userId: 'r',
      origin: { kind: 'scan', label: '@lecturesdelea' },
      wishedAt: new Date('2026-12-01'),
    })
    fake.seed('books', 'typed', {
      userId: 'r',
      origin: { kind: 'manual' },
      recommendation: { recommenderName: 'Marie' },
    })

    expect(await run()).toEqual({ ok: true, transformed: 1 })
    const sighting = fake.data('influencer-sightings', 'r~@lecturesdelea')
    expect(sighting?.handle).toBe('@lecturesdelea')
    expect(sighting?.platforms).toEqual([])
    expect(sighting?.lastSeenAt).toEqual(new Date('2026-12-01'))
    expect(fake.data('influencer-sightings', 'r~marie')).toBeNull()
  })

  test('leaves an account already sighted as it is', async () => {
    fake.seed('influencer-sightings', 'r~@lea', { userId: 'r', key: '@lea', platforms: ['tiktok'] })
    fake.seed('books', 'a', {
      userId: 'r',
      origin: { kind: 'scan' },
      recommendation: { recommenderName: '@lea' },
    })

    expect(await run()).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('influencer-sightings', 'r~@lea')?.platforms).toEqual(['tiktok'])
  })
})
