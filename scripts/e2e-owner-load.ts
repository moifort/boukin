#!/usr/bin/env bun
/**
 * Loads the owner's library (scripts/e2e-owner-snapshot.ts) into the local emulators, as the test
 * reader E2E-C. After the journeys, never before: its catalogues would take the place of the ones
 * the seed wrote for them. Refuses to run without both emulator hosts.
 */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { documentOf, type OwnedDocument, OWNER_COPY } from './e2e-owner'

const [file] = process.argv.slice(2)
if (!file) throw new Error('usage: e2e-owner-load.ts <owner-library.json.gz>')
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)
  throw new Error('refusing to load: this is not the local stack (scripts/e2e.sh)')

if (getApps().length === 0) initializeApp({ projectId: process.env.GCLOUD_PROJECT })
const db = getFirestore()

await getAuth().createUser({
  uid: OWNER_COPY.uid,
  email: OWNER_COPY.email,
  password: 'e2e-password',
  displayName: OWNER_COPY.firstName,
  emailVerified: true,
})

const documents = JSON.parse(gunzipSync(readFileSync(file)).toString()) as OwnedDocument[]
// Not throttled: nobody else writes to an emulator.
const writer = db.bulkWriter({ throttling: false })
for (const { collection, id, fields } of documents)
  void writer.set(db.collection(collection).doc(id), documentOf(fields))
// The indexes the server builds from `releases` once: built again, the new ones in.
for (const index of ['release-keys', 'edition-watches', 'release-summaries', 'chosen-covers'])
  void writer.delete(db.collection(index).doc('current'))
await writer.close()

console.log(`${documents.length} documents loaded as ${OWNER_COPY.firstName}`)
await db.terminate()
process.exit(0)
