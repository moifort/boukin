import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { narratorsReadOffAudible } = await import(
  '~/system/migration/migrations/069-narrators-read-off-audible'
)

let fake = resetFakeFirestore()
const migrate = () => narratorsReadOffAudible.migrate({ db: fakeDb() as never })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 69: narrators read off Audible', () => {
  test('a watch looked up by the web search is made due, once; an Audible one is kept', async () => {
    fake.seed('narrator-watches', 'paul--fr', {
      key: 'paul--fr',
      checkedAt: new Date('2026-12-15T23:15:00Z'),
      works: [],
    })
    fake.seed('narrator-watches', 'anne--fr', {
      key: 'anne--fr',
      checkedAt: new Date('2026-12-16T11:15:00Z'),
      works: [{ title: 'Le Déluge', asin: 'B0X' }],
    })

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('narrator-watches', 'paul--fr')?.checkedAt).toEqual(new Date(0))
    expect(fake.data('narrator-watches', 'anne--fr')?.checkedAt).toEqual(
      new Date('2026-12-16T11:15:00Z'),
    )

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
