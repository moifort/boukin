import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { schema } = await import('~/domain/shared/graphql/schema')

const reader = 'reader' as UserId
let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = (source: string) =>
  graphql({ schema, source, contextValue: { event: {}, userId: reader } })

const choose = (enabled: boolean) =>
  run(`mutation { setAudibleOnly(enabled: ${enabled}) { audibleOnly } }`)

const onboarded = () =>
  fake.seed('users', reader, {
    userId: reader,
    firstName: 'Bob',
    onboardingCompletedAt: new Date('2026-10-01'),
  })

describe('the choice of Audible alone', () => {
  test('is off until the reader makes it', async () => {
    onboarded()

    expect((await run('{ me { audibleOnly } }')).data).toEqual({ me: { audibleOnly: false } })
  })

  test('is kept on the profile, and leaves nothing behind once taken back', async () => {
    onboarded()

    expect((await choose(true)).data).toEqual({ setAudibleOnly: { audibleOnly: true } })
    expect(fake.data('users', reader)).toMatchObject({ firstName: 'Bob', audibleOnly: true })

    expect((await choose(false)).data).toEqual({ setAudibleOnly: { audibleOnly: false } })
    expect(fake.data('users', reader)).not.toHaveProperty('audibleOnly')
  })

  test('is refused before the onboarding is over', async () => {
    const { errors } = await choose(true)

    expect(errors?.[0]?.extensions.code).toBe('NOT_FOUND')
    expect(fake.snapshot('users').size).toBe(0)
  })
})
