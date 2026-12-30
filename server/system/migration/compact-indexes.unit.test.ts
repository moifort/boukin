import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DOMAINS = join(import.meta.dir, '../../domain')
const MIGRATIONS = join(import.meta.dir, 'migrations')

/** The last migration written before the indexes were guarded. */
const LAST_UNGUARDED = 107

/** The compact documents a repository keeps of its own collection. They are
 *  built from it only while they are absent. */
const compactIndexesIn = (repository: string): string[] =>
  [
    ...readFileSync(join(DOMAINS, repository), 'utf8').matchAll(
      /\.collection\('([^']+)'\)\s*\.withConverter\([^\n]*\)\s*\.doc\((?:'current'|language)\)/g,
    ),
  ]
    .flatMap(([, name]) => name ?? [])
    .sort()

const INDEXES = {
  releases: compactIndexesIn('release/infrastructure/repository.ts'),
  authors: compactIndexesIn('author/infrastructure/repository.ts'),
  series: compactIndexesIn('series/infrastructure/repository.ts'),
  narrators: compactIndexesIn('narrator/infrastructure/repository.ts'),
  'cover-copies': compactIndexesIn('cover-copy/infrastructure/repository.ts'),
  'narrator-watches': compactIndexesIn('discovery/infrastructure/repository.ts'),
  'acclaimed-charts': compactIndexesIn('acclaimed/infrastructure/repository.ts'),
}

/** The indexes a migration leaves as they were although it opens the collection
 *  they are built from, rather than going through its domain's command. */
const indexesLeftStaleBy = (source: string): string[] =>
  Object.entries(INDEXES).flatMap(([collection, indexes]) =>
    new RegExp(`collection\\(\\s*['"]${collection}['"]`).test(source)
      ? indexes.filter((index) => !new RegExp(`['"]${index}['"]`).test(source))
      : [],
  )

describe('a migration and the compact indexes of the collection it opens', () => {
  test('knows every index the repositories keep', () => {
    expect(INDEXES).toEqual({
      releases: ['chosen-covers', 'edition-watches', 'release-keys', 'release-summaries'],
      authors: ['author-portraits'],
      series: ['series-index'],
      narrators: ['narrator-portraits'],
      'cover-copies': ['cover-copy-index', 'lost-covers'],
      'narrator-watches': ['narrator-watches-index'],
      'acclaimed-charts': ['acclaimed-charts-index'],
    })
  })

  test('tells the indexes a migration forgets', () => {
    expect(
      indexesLeftStaleBy(`
        await db.collection('releases').doc(key).set(release)
        await db.collection('release-keys').doc('current').delete()
      `),
    ).toEqual(['chosen-covers', 'edition-watches', 'release-summaries'])
    expect(indexesLeftStaleBy(`await db.collection('authors').doc(key).update(face)`)).toEqual([
      'author-portraits',
    ])
    expect(indexesLeftStaleBy(`await db.collection('books').doc(id).update(facts)`)).toEqual([])
  })

  test('no migration leaves one stale: it deletes them once it has written', () => {
    const stale = readdirSync(MIGRATIONS)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .filter((file) => Number.parseInt(file, 10) > LAST_UNGUARDED)
      .map((file) => ({
        file,
        indexes: indexesLeftStaleBy(readFileSync(join(MIGRATIONS, file), 'utf8')),
      }))
      .filter(({ indexes }) => indexes.length > 0)
    expect(stale).toEqual([])
  })
})
