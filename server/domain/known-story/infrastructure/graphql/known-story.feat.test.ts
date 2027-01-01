import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { schema } = await import('~/domain/shared/graphql/schema')
const { graphql } = await import('graphql')

let fake: FakeFirestore
beforeEach(() => {
  fake = resetFakeFirestore()
})

const ask = (source: string) =>
  graphql({ schema, source, contextValue: { userId: 'reader', event: {} } as never })

describe('tellStoryKnown and forgetKnownStory', () => {
  test('keep the story with what was said of it, and drop it by its key', async () => {
    const told = await ask(`mutation {
      tellStoryKnown(
        story: { title: "Silo", originalTitle: "Wool", authors: ["Hugh Howey"], series: { name: "Silo", volume: 1 } }
        how: WATCHED
        liked: true
      )
    }`)

    expect(told.errors).toBeUndefined()
    expect(told.data?.tellStoryKnown).toBe('silo--hugh-howey')
    expect(fake.data('known-stories', 'reader~silo--hugh-howey')).toMatchObject({
      title: 'Silo',
      originalTitle: 'Wool',
      series: { name: 'Silo', volume: 1 },
      how: 'watched',
      liked: true,
    })

    const forgotten = await ask('mutation { forgetKnownStory(key: "silo--hugh-howey") }')

    expect(forgotten.data?.forgetKnownStory).toBe(true)
    expect(fake.data('known-stories', 'reader~silo--hugh-howey')).toBeNull()
  })

  test('refuse a key Firestore would read as a path', async () => {
    const answer = await ask('mutation { forgetKnownStory(key: "a/b") }')
    expect(answer.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })
})
