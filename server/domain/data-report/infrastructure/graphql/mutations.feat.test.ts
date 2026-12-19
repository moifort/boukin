import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { graphql } from 'graphql'
import type { UserId } from '~/domain/shared/types'
import { fakeDb, type FakeFirestore, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { schema } = await import('~/domain/shared/graphql/schema')

const userId = 'reader-1' as UserId

let fake: FakeFirestore

beforeEach(() => {
  fake = resetFakeFirestore()
})

const execute = (source: string) => graphql({ schema, source, contextValue: { event: {}, userId } })

const reports = () => [...fake.snapshot('data-reports').values()]

describe('a reader reporting a wrong book page', () => {
  test('keeps what the page showed, for the nightly catch-up', async () => {
    const result = await execute(`mutation { reportDataError(
      problem: MISSING_SERIES
      place: DISCOVERY
      book: {
        releaseKey: "pleureuse--camilla-lackberg--book--fr"
        title: "La Pleureuse"
        authors: ["Camilla Läckberg"]
        format: BOOK
        language: FR
        publisher: "Actes Sud"
      }
    ) }`)

    expect(result.errors).toBeUndefined()
    expect(result.data?.reportDataError).toBe(true)
    expect(reports()).toHaveLength(1)
    const [report] = reports()
    expect(report).toMatchObject({
      userId,
      problem: 'missing-series',
      place: 'discovery',
      status: 'open',
      book: {
        releaseKey: 'pleureuse--camilla-lackberg--book--fr',
        title: 'La Pleureuse',
        authors: ['Camilla Läckberg'],
        format: 'book',
        language: 'fr',
        publisher: 'Actes Sud',
      },
    })
    expect(report?.reportedAt).toBeInstanceOf(Date)
    expect(report?.book).not.toHaveProperty('seriesName')
  })

  test('refuses another problem that does not say what it is', async () => {
    const bare = await execute(`mutation { reportDataError(
      problem: OTHER, place: LIBRARY, book: { title: "Dune", authors: [] }
    ) }`)
    expect(bare.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
    expect(reports()).toHaveLength(0)

    const said = await execute(`mutation { reportDataError(
      problem: OTHER, note: "Le traducteur est faux", place: LIBRARY,
      book: { title: "Dune", authors: [] }
    ) }`)
    expect(said.errors).toBeUndefined()
    expect(reports()[0]).toMatchObject({ problem: 'other', note: 'Le traducteur est faux' })
  })
})
