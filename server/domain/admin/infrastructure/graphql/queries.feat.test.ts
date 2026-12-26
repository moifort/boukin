import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { schema } = await import('~/domain/shared/graphql/schema')

const userId = 'reader-1' as UserId

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  // A profile the removal migration has not reached yet still carries the flag.
  fake.seed('users', userId, {
    userId,
    firstName: 'Thibaut',
    onboardingCompletedAt: new Date('2026-09-01T00:00:00.000Z'),
    admin: true,
  })
})

const execute = (source: string) => graphql({ schema, source, contextValue: { event: {}, userId } })

// The admin screen is gone, but installed builds still ask for both fields.
describe('the deprecated admin fields', () => {
  test('refuse the metrics to every caller, reading nothing', async () => {
    const before = { docs: fake.docReads, queries: fake.queryReads }

    const result = await execute('query { adminMetrics { totalUsers } }')

    expect(result.data).toBeNull()
    expect(result.errors?.[0]?.extensions?.code).toBe('FORBIDDEN')
    expect(fake.docReads - before.docs).toBe(0)
    expect(fake.queryReads - before.queries).toBe(0)
  })

  test('say no account is an admin, a flagged one included', async () => {
    const result = await execute('query { me { isAdmin } }')

    expect(result.errors).toBeUndefined()
    expect(result.data?.me).toEqual({ isAdmin: false })
  })
})
