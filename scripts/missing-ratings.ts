// The ratings the nightly data catch-up looks for: every book of production without a public
// rating, asked of the sources its page asks (Goodreads then Amazon, Audible for a recording),
// then of Goodreads by its ISBN, which finds the edition a title written otherwise misses.
// Read-only through the observer, no paid API, no AI. Prints counts only; writes the ratings
// found, keyed as `public-ratings` is, for `writeRatingsFound` (server/system/migration).
// Usage: CLOUDSDK_CONFIG=<observer gcloud config> bun scripts/missing-ratings.ts <found.json> <asked.json>
// asked.json is kept from night to night: a book nobody rates is asked again after 30 days, one
// whose sources were down the next night. (env: PROJECT; LIMIT, books asked a night, default 60)
import { ratingKeyOf, writtenBy } from '~/domain/public-rating/business-rules'
import { searchGoodreads } from '~/domain/public-rating/infrastructure/goodreads-search'
import type { PublicRating, RatedBook } from '~/domain/public-rating/types'
import { PublicRatingUseCase } from '~/domain/public-rating/use-case'
import { slugify } from '~/utils/slug'

const PROJECT = process.env.PROJECT ?? 'shiori-polyforms'
const LIMIT = Number(process.env.LIMIT ?? 60)
const ASKED_AGAIN_MS = 30 * 86_400_000
const AT_ONCE = 3
const [foundPath, askedPath] = process.argv.slice(2)
if (!foundPath || !askedPath) throw new Error('usage: missing-ratings.ts <found.json> <asked.json>')

const token = Bun.spawnSync(['gcloud', 'auth', 'print-access-token']).stdout.toString().trim()
if (!token) throw new Error('observer token unavailable')

type Value = { stringValue?: string; arrayValue?: { values?: Value[] }; mapValue?: unknown }
type Row = { document?: { fields?: Record<string, Value> }; error?: unknown }

const response = await fetch(
  `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
  {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        select: {
          fields: ['title', 'authors', 'language', 'format', 'isbn13', 'publicRating'].map(
            (fieldPath) => ({ fieldPath }),
          ),
        },
        from: [{ collectionId: 'books' }],
      },
    }),
  },
)
if (!response.ok) throw new Error(`books: Firestore answered ${response.status}`)
const rows = (await response.json()) as Row[]
if (rows.some(({ error }) => error)) throw new Error('books: Firestore stopped before the end')

type Missing = { book: RatedBook; isbns: Set<string>; holders: number }
const missing = new Map<string, Missing>()
for (const { document } of rows) {
  const fields = document?.fields
  const title = fields?.title?.stringValue
  if (!fields || !title || fields.publicRating?.mapValue) continue
  const book: RatedBook = {
    title,
    author: fields.authors?.arrayValue?.values?.[0]?.stringValue,
    language: (fields.language?.stringValue ?? 'fr') as RatedBook['language'],
    audio: fields.format?.stringValue === 'audiobook',
  }
  // A title in an alphabet the fold does not read: every such book has the same key.
  if (!slugify(title)) continue
  const key = ratingKeyOf(book)
  const work = missing.get(key) ?? { book, isbns: new Set<string>(), holders: 0 }
  if (fields.isbn13?.stringValue) work.isbns.add(fields.isbn13.stringValue)
  missing.set(key, { ...work, holders: work.holders + 1 })
}

const askedFile = Bun.file(askedPath)
const asked: Record<string, string> = (await askedFile.exists()) ? await askedFile.json() : {}
const now = new Date()
const due = [...missing]
  .filter(([key]) => !asked[key] || now.getTime() - Date.parse(asked[key]) >= ASKED_AGAIN_MS)
  .sort(([, a], [, b]) => b.holders - a.holders)
const tonight = due.slice(0, LIMIT)

// An ISBN names one edition: no title to compare, its author only, to refuse a wrong record.
const byIsbn = async ({
  book,
  isbns,
}: Missing): Promise<PublicRating | 'unreachable' | undefined> => {
  for (const isbn of isbns) {
    const results = await searchGoodreads(isbn)
    if (results === 'unreachable') return results
    const [edition] = writtenBy(results, book.author)
    if (edition) return { stars: edition.stars, count: edition.count, source: 'goodreads' }
  }
  return undefined
}

const found: Record<string, PublicRating> = {}
let unreachable = 0
const queue = [...tonight]
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [key, work] = next
      const lookup = await PublicRatingUseCase.lookedUp(work.book, now)
      const edition = lookup.rating || work.book.audio ? undefined : await byIsbn(work)
      const rating = lookup.rating ?? (edition === 'unreachable' ? undefined : edition)
      if (rating) found[key] = rating
      else if (lookup.unreachable || edition === 'unreachable') unreachable++
      else asked[key] = now.toISOString()
    }
  }),
)

await Bun.write(foundPath, `${JSON.stringify(found, null, 2)}\n`)
await Bun.write(askedPath, `${JSON.stringify(asked, null, 2)}\n`)
console.log(
  JSON.stringify({
    booksWithoutRating: [...missing.values()].reduce((sum, { holders }) => sum + holders, 0),
    works: missing.size,
    askedTonight: tonight.length,
    found: Object.keys(found).length,
    ratedByNobody: tonight.length - Object.keys(found).length - unreachable,
    unreachable,
    leftForLater: due.length - tonight.length,
  }),
)
process.exit(0)
