import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { horusHeresyOneSaga } =
  await import('~/system/migration/migrations/089-horus-heresy-one-saga')

const KEPT = 'horus-heresy--dan-abnett--audio'
const DUPLICATE = 'horus-heresy--graham-mcneill--audio'

let fake = resetFakeFirestore()
const migrate = () => horusHeresyOneSaga.migrate({ db: fakeDb() as never })

const volume = (id: string, userId: string, saga: string, number: number) =>
  fake.seed('books', id, {
    id,
    userId,
    series: { id: `${saga}~fr`, saga, name: 'The Horus Heresy', volume: number, kind: 'main' },
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 89: The Horus Heresy in one saga', () => {
  test('files the second volume with the first, whose opinion stands', async () => {
    volume('one', 'reader', KEPT, 1)
    volume('two', 'reader', DUPLICATE, 2)
    fake.seed('series-opinions', `reader~${KEPT}`, { seriesId: KEPT })
    fake.seed('series-opinions', `reader~${DUPLICATE}`, { seriesId: DUPLICATE })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('books', 'two')?.series).toEqual({
      id: `${KEPT}~fr`,
      saga: KEPT,
      name: 'The Horus Heresy',
      volume: 2,
      kind: 'main',
    })
    expect(fake.data('series-opinions', `reader~${KEPT}`)).toEqual({ seriesId: KEPT })
    expect(fake.data('series-opinions', `reader~${DUPLICATE}`)).toBeNull()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('leaves a reader who holds only one of the two', async () => {
    volume('two', 'other', DUPLICATE, 2)
    volume('one', 'reader', KEPT, 1)

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
    expect(fake.data('books', 'two')?.series).toMatchObject({ saga: DUPLICATE })
  })
})
