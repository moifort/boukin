// What the nightly audit counts and how it dates a record, apart from the script that reads
// Firestore so that a test can hand it made-up documents.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Firestore documents decoded on the fly
export type Doc = Record<string, any>

const RECENT_MS = 2 * 86_400_000

/** The accounts of the end-to-end suites, by id: their grant says so (`source: 'test'`). */
export const testAccountsOf = (grants: readonly Doc[]): Set<string> =>
  new Set(grants.filter((grant) => grant.source === 'test').map((grant) => grant._id as string))

/** The readers' records. The suites run on production: one import of theirs would look like a
 *  hundred broken records. Nobody else is left out, a wider list would hide a reader. */
export const readersOnly = (records: readonly Doc[], testAccounts: ReadonlySet<string>): Doc[] =>
  records.filter((record) => !testAccounts.has(record.userId))

export const row = (b: Doc) => ({
  id: b._id,
  uid: b.userId,
  title: b.title,
  origin: b.origin?.kind ?? 'unknown',
  addedAt: b.addedAt,
  createdAt: b._createdAt,
})

const byOrigin = (books: readonly Doc[]) =>
  books.reduce<Record<string, number>>((counts, b) => {
    const kind = b.origin?.kind ?? 'unknown'
    counts[kind] = (counts[kind] ?? 0) + 1
    return counts
  }, {})

/** By the date Firestore gave the document: an import fills `addedAt` with the export's own. */
const recent = (books: readonly Doc[], now: number) =>
  books.filter((b) => Date.parse(b._createdAt) >= now - RECENT_MS).map(row)

export const finding = (books: readonly Doc[], now = Date.now()) => ({
  count: books.length,
  byOrigin: byOrigin(books),
  last48h: recent(books, now),
  sample: books.slice(0, 15).map(row),
})
