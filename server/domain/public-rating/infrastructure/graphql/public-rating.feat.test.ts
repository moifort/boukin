import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/identity', () => ({ deleteAuthUser: async () => undefined }))
const { schema } = await import('~/domain/shared/graphql/schema')

const reader = 'reader' as UserId
const ask = (source: string) =>
  graphql({
    schema,
    source,
    contextValue: { event: { node: { req: { headers: {} } } }, userId: reader },
  })

let fake: FakeFirestore

const keep = (rating: Record<string, unknown>) => {
  const key = 'project-hail-mary--andy-weir--en'
  fake.seed('public-ratings', key, { key, lookedUpAt: new Date(), rating })
}

const rated = () =>
  ask(`{ publicRating(title: "Project Hail Mary", author: "Andy Weir", language: EN) {
    stars count source
  } }`)

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('the public rating of a book', () => {
  test.each([
    ['goodreads', 'GOODREADS'],
    ['amazon', 'AMAZON'],
    ['audible', 'AUDIBLE'],
  ])('names its source, %s', async (source, answered) => {
    keep({ stars: 4.5, count: 1_200_000, source })

    const { data, errors } = await rated()

    expect(errors).toBeUndefined()
    expect(data?.publicRating).toEqual({ stars: 4.5, count: 1_200_000, source: answered })
  })

  test('has no source when its record names none', async () => {
    keep({ stars: 4.5, count: 1_200_000 })

    const { data, errors } = await rated()

    expect(errors).toBeUndefined()
    expect(data?.publicRating).toEqual({ stars: 4.5, count: 1_200_000, source: null })
  })
})
