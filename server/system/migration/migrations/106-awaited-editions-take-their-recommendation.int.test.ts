import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { awaitedEditionsTakeTheirRecommendation } =
  await import('~/system/migration/migrations/106-awaited-editions-take-their-recommendation')

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => awaitedEditionsTakeTheirRecommendation.migrate({ db: fakeDb() })
const marie = { recommenderName: 'Marie', comment: 'Lis-le.' }

const awaited = (id: string, ownerId: string, bookId: string | undefined, more: object = {}) =>
  fake.seed('awaited-editions', id, {
    id,
    userId: 'bob',
    source: { ownerId, title: id, ...(bookId ? { bookId } : {}) },
    ...more,
  })

describe('whoever recommended the reader’s copy, on the edition awaited of it', () => {
  test('is taken once, from the reader’s own copy alone', async () => {
    fake.seed('books', 'own', { id: 'own', userId: 'bob', recommendation: marie })
    fake.seed('books', 'plain', { id: 'plain', userId: 'bob' })
    fake.seed('books', 'theirs', { id: 'theirs', userId: 'alice', recommendation: marie })
    awaited('from-own', 'bob', 'own')
    awaited('from-plain', 'bob', 'plain')
    awaited('from-deleted', 'bob', 'gone')
    awaited('from-scan', 'bob', undefined)
    awaited('from-friend', 'alice', 'theirs')
    awaited('recorded', 'bob', 'own', { recommendation: { recommenderName: 'Paul' } })

    expect(await run()).toEqual({ ok: true, transformed: 1 })

    // Découvrir keeps the editions awaited: the reader's is worked out again.
    expect([...fake.snapshot('discovery-library-changes').keys()]).toEqual(['bob'])
    expect(fake.data('awaited-editions', 'from-own')?.recommendation).toEqual(marie)
    expect(fake.data('awaited-editions', 'from-friend')?.recommendation).toBeUndefined()
    expect(fake.data('awaited-editions', 'recorded')?.recommendation).toEqual({
      recommenderName: 'Paul',
    })
    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })
})
