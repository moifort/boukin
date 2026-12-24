import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
mock.module('~/system/object-store', () => ({
  objectStore: () => ({ downloadUrl: async () => 'https://fake.store/cover' }),
}))

const { BookCommand } = await import('~/domain/book/command')
const { AuthorName, BookTitle } = await import('~/domain/shared/primitives')
const { schema } = await import('~/domain/shared/graphql/schema')

const userId = 'reader-1' as UserId

beforeEach(() => {
  resetFakeFirestore()
})

const execute = (source: string) => graphql({ schema, source, contextValue: { event: {}, userId } })

describe('libraryExport', () => {
  test('says when there is nothing to export', async () => {
    const result = await execute('{ libraryExport { isEmpty } }')

    expect(result.errors).toBeUndefined()
    expect(result.data).toEqual({ libraryExport: { isEmpty: true } })
  })

  test('answers the file', async () => {
    await BookCommand.add(
      userId,
      { title: BookTitle('Dune'), authors: [AuthorName('Frank Herbert')] },
      new Date('2026-11-01'),
    )

    const result = await execute('{ libraryExport { isEmpty csv(timeZone: "Europe/Paris") } }')

    expect(result.errors).toBeUndefined()
    const { isEmpty, csv } = result.data?.libraryExport as { isEmpty: boolean; csv: string }
    expect(isEmpty).toBe(false)
    expect(csv.split('\r\n')[1]).toStartWith('Dune,Frank Herbert,,,book,')
  })

  test('refuses a time zone nobody lives in', async () => {
    const result = await execute('{ libraryExport { csv(timeZone: "Mars/Olympus") } }')

    expect(result.errors).toBeDefined()
  })
})
