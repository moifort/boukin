#!/usr/bin/env bun
/**
 * Copies the library of the app's owner, who agreed to it, into a file the end-to-end runs load on
 * the local stack (scripts/e2e-owner-load.ts): real documents, of every age and shape, and a real
 * size. Read-only, through the observer account; about 5,000 reads, under one cent. No paid API.
 *
 * The file never enters the repository, which is public, nor a report. Out of it stay: the email,
 * the Audible and Kindle connections, the entitlement, the photos, and whatever names somebody else
 * (friendships and recommendations are not read; the names and words of others are replaced).
 *
 * Usage, on pi6: CLOUDSDK_CONFIG=<observer gcloud config> \
 *   bun scripts/e2e-owner-snapshot.ts <the owner's first name> <out.json.gz>
 */
import { chmodSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { type OwnedDocument, ownerSnapshotOf } from './e2e-owner'

const [firstName, out] = process.argv.slice(2)
if (!firstName || !out) throw new Error('usage: e2e-owner-snapshot.ts <first name> <out.json.gz>')

const PROJECT = process.env.PROJECT ?? 'shiori-polyforms'
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`
const token = Bun.spawnSync(['gcloud', 'auth', 'print-access-token']).stdout.toString().trim()
if (!token) throw new Error('observer token unavailable')

type Stored = { name: string; fields?: OwnedDocument['fields'] }

const query = async (collection: string, field?: string, value?: string): Promise<Stored[]> => {
  const response = await fetch(`${FS}:runQuery`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collection }],
        ...(field
          ? {
              where: {
                fieldFilter: {
                  field: { fieldPath: field },
                  op: 'EQUAL',
                  value: { stringValue: value },
                },
              },
            }
          : {}),
      },
    }),
  })
  if (!response.ok) throw new Error(`${collection}: ${response.status} ${await response.text()}`)
  const rows = (await response.json()) as { document?: Stored }[]
  return rows.flatMap(({ document }) => (document ? [document] : []))
}

const idOf = (document: Stored) => decodeURIComponent(document.name.split('/').pop() as string)

const profiles = await query('users', 'firstName', firstName)
const [profile] = profiles
if (!profile || profiles.length > 1)
  throw new Error(`${profiles.length} profiles bear that first name: one is expected`)
const uid = idOf(profile)

// Theirs alone: the documents that name them in `userId`.
const OWNED = [
  'books',
  'wishes',
  'awaited-editions',
  'series-opinions',
  'author-favorites',
  'narrator-favorites',
  'influencer-favorites',
  'suggestion-dismissals',
  'award-dismissals',
  'acclaimed-dismissals',
  'known-stories',
]
// Facts about books, shared by every reader and holding no reference to any (CLAUDE.md).
const SHARED = [
  'series',
  'saga-watches',
  'releases',
  'authors',
  'narrators',
  'public-ratings',
  'award-winners',
  'acclaimed-charts',
]

const documents: OwnedDocument[] = [{ collection: 'users', id: uid, fields: profile.fields ?? {} }]
for (const collection of OWNED)
  for (const document of await query(collection, 'userId', uid))
    documents.push({ collection, id: idOf(document), fields: document.fields ?? {} })
for (const collection of SHARED)
  for (const document of await query(collection))
    documents.push({ collection, id: idOf(document), fields: document.fields ?? {} })

const snapshot = ownerSnapshotOf(uid, documents)
writeFileSync(out, gzipSync(JSON.stringify(snapshot)), { mode: 0o600 })
chmodSync(out, 0o600)

const counts = Map.groupBy(snapshot, ({ collection }) => collection)
console.log([...counts].map(([collection, { length }]) => `${collection} ${length}`).join(', '))
