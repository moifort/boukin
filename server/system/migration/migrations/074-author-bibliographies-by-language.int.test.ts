import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { authorBibliographiesByLanguage } = await import(
  '~/system/migration/migrations/074-author-bibliographies-by-language'
)

let fake = resetFakeFirestore()
const migrate = () => authorBibliographiesByLanguage.migrate({ db: fakeDb() as never })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 74: author bibliographies by language', () => {
  test('drops the single bibliography, keeping the face, the facts and the corrections', async () => {
    fake.seed('authors', 'stuart-turton', {
      key: 'stuart-turton',
      name: 'Stuart Turton',
      biography: 'Romancier britannique.',
      portraitUrl: 'https://upload.wikimedia.org/turton.jpg',
      corrected: ['portraitUrl'],
      series: [],
      books: [{ title: 'Le Dernier Meurtre de la fin du monde', publishedIn: 2024 }],
      cataloguedAt: new Date('2026-09-30'),
    })
    fake.seed('authors', 'li-bardugo', {
      key: 'li-bardugo',
      name: 'Leigh Bardugo',
      portraitUrl: 'https://upload.wikimedia.org/bardugo.jpg',
      corrected: ['portraitUrl'],
      cataloguedAt: new Date('2026-12-16'),
    })

    const result = await migrate()
    const again = await migrate()

    expect(result).toEqual({ ok: true, transformed: 1 })
    expect(again).toEqual({ ok: true, transformed: 0 })
    const turton = fake.data('authors', 'stuart-turton') as Record<string, unknown>
    expect('books' in turton || 'series' in turton).toBe(false)
    expect(turton).toMatchObject({
      name: 'Stuart Turton',
      biography: 'Romancier britannique.',
      portraitUrl: 'https://upload.wikimedia.org/turton.jpg',
      corrected: ['portraitUrl'],
    })
    expect(fake.data('authors', 'li-bardugo')).toMatchObject({ name: 'Leigh Bardugo' })
  })
})
