import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { contributorsLeaveTheAuthors } =
  await import('~/system/migration/migrations/109-contributors-leave-the-authors')

let fake = resetFakeFirestore()
const migrate = () => contributorsLeaveTheAuthors.migrate({ db: fakeDb() as never })

const book = (id: string, authors: unknown, userId = 'reader') =>
  fake.seed('books', id, { id, userId, title: id, authors })

beforeEach(() => {
  fake = resetFakeFirestore()
  fake.seed('users', 'reader', { language: 'fr' })
  fake.seed('users', 'other', { language: 'en' })
})

describe('migration 109: contributors leave the authors', () => {
  test('drops a contributor credited beside the author', async () => {
    book('jobs', ['Walter Isaacson - introduction', 'Steve Jobs'])
    book('crime', ['Fiodor Dostoïevski', 'André Markowicz - traducteur'], 'other')

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })

    expect(fake.data('books', 'jobs')?.authors).toEqual(['Steve Jobs'])
    expect(fake.data('books', 'crime')?.authors).toEqual(['Fiodor Dostoïevski'])
    expect(fake.data('users', 'reader')?.libraryVersion).toBeString()
    expect(fake.data('users', 'other')?.libraryVersion).toBeString()
  })

  test('keeps the only credit without its role', async () => {
    book('alone', ['Danusia Stok - translator'])

    await migrate()

    expect(fake.data('books', 'alone')?.authors).toEqual(['Danusia Stok'])
  })

  test('leaves the authors with no role alone', async () => {
    book('plain', ['Terry Pratchett', 'Neil Gaiman'])
    book('none', undefined)

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })

    expect(fake.data('books', 'plain')?.authors).toEqual(['Terry Pratchett', 'Neil Gaiman'])
    expect(fake.data('users', 'reader')?.libraryVersion).toBeUndefined()
  })

  test('leaves a book whose authors changed since the read as the reader made it', async () => {
    book('jobs', ['Walter Isaacson - introduction', 'Steve Jobs'])
    const db = fakeDb()
    const racing = new Proxy(db, {
      get: (target, key) =>
        key === 'runTransaction'
          ? (work: never) => {
              fake.seed('books', 'jobs', {
                id: 'jobs',
                userId: 'reader',
                title: 'jobs',
                authors: ['Steve Jobs', 'Walter Isaacson - introduction', 'Someone'],
              })
              return target.runTransaction(work)
            }
          : Reflect.get(target, key),
    })

    expect(await contributorsLeaveTheAuthors.migrate({ db: racing as never })).toEqual({
      ok: true,
      transformed: 0,
    })

    expect(fake.data('books', 'jobs')?.authors).toEqual([
      'Steve Jobs',
      'Walter Isaacson - introduction',
      'Someone',
    ])
  })

  test('skips authors that are not a list of names', async () => {
    book('odd', ['Walter Isaacson - introduction', 42])
    book('text', 'Walter Isaacson - introduction')

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('writes nothing on a second run', async () => {
    book('jobs', ['Walter Isaacson - introduction', 'Steve Jobs'])

    await migrate()

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
