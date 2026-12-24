import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { sagaKeysWithoutEditionMention } =
  await import('~/system/migration/migrations/088-saga-keys-without-edition-mention')

const LEGACY = 'solo-leveling-french-edition--chugong--audio'
const CURRENT = 'solo-leveling--chugong--audio'

let fake = resetFakeFirestore()
const migrate = () => sagaKeysWithoutEditionMention.migrate({ db: fakeDb() as never })

const seedSaga = (saga: string) => {
  fake.seed('books', 'solo', {
    id: 'solo',
    userId: 'reader',
    title: 'Solo Leveling',
    series: { id: `${saga}~fr`, saga, name: 'Solo Leveling', volume: 1 },
  })
  fake.seed('series', `${saga}~fr`, { id: `${saga}~fr`, saga, name: 'Solo Leveling', volumes: [] })
  fake.seed('saga-watches', `${saga}--fr`, { key: `${saga}--fr`, seriesId: saga, volumes: [] })
  fake.seed('series-opinions', `reader~${saga}`, { userId: 'reader', seriesId: saga, rating: 5 })
  fake.seed('discovery-readers', 'reader', {
    sagas: [{ seriesId: 'dune' }, { seriesId: saga }],
    notified: [`${saga}--fr--5`],
  })
  fake.seed('discovery-pass', 'hourly', { followed: { sagas: ['dune--fr', `${saga}--fr`] } })
}

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 88: saga keys without their edition mention', () => {
  test('moves the books, the catalogue, the watch and the opinion together', async () => {
    seedSaga(LEGACY)

    expect(await migrate()).toEqual({ ok: true, transformed: 6 })

    expect(fake.data('books', 'solo')?.series).toEqual({
      id: `${CURRENT}~fr`,
      saga: CURRENT,
      name: 'Solo Leveling',
      volume: 1,
    })
    expect(fake.data('series', `${CURRENT}~fr`)).toMatchObject({
      id: `${CURRENT}~fr`,
      saga: CURRENT,
    })
    expect(fake.data('saga-watches', `${CURRENT}--fr`)).toMatchObject({
      key: `${CURRENT}--fr`,
      seriesId: CURRENT,
    })
    expect(fake.data('series-opinions', `reader~${CURRENT}`)).toMatchObject({
      seriesId: CURRENT,
      rating: 5,
    })
    expect(fake.data('discovery-readers', 'reader')).toEqual({
      sagas: [{ seriesId: 'dune' }, { seriesId: CURRENT }],
      notified: [`${CURRENT}--fr--5`],
    })
    expect(fake.data('discovery-pass', 'hourly')?.followed).toEqual({
      sagas: ['dune--fr', `${CURRENT}--fr`],
    })
    expect(fake.data('series', `${LEGACY}~fr`)).toBeNull()
    expect(fake.data('saga-watches', `${LEGACY}--fr`)).toBeNull()
    expect(fake.data('series-opinions', `reader~${LEGACY}`)).toBeNull()
  })

  test('keeps what is already filed under the bare key', async () => {
    fake.seed('series-opinions', `reader~${LEGACY}`, { seriesId: LEGACY, rating: 2 })
    fake.seed('series-opinions', `reader~${CURRENT}`, { seriesId: CURRENT, rating: 5 })

    await migrate()

    expect(fake.data('series-opinions', `reader~${CURRENT}`)?.rating).toBe(5)
    expect(fake.data('series-opinions', `reader~${LEGACY}`)).toBeNull()
  })

  test('leaves every other saga alone, and writes nothing twice', async () => {
    seedSaga('harry-potter-full-cast-editions--j-k-rowling--audio')
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    seedSaga(LEGACY)
    await migrate()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
