#!/usr/bin/env bun
/**
 * The accounts of the local stack beyond the seed's (scripts/local.ts): the real library's reader made
 * a friend of E2E-B, and E2E-D, a reader without a subscription. Refuses to run outside the emulators.
 */
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)
  throw new Error('refusing to load: this is not the local stack (bun run local)')

initializeApp({ projectId: process.env.GCLOUD_PROJECT })
const db = getFirestore()

const D = 'e2e-d'
await getAuth().createUser({
  uid: D,
  email: 'shiori.e2e.d@gmail.com',
  password: 'e2e-password',
  displayName: 'E2E-D',
  emailVerified: true,
})
await db
  .collection('users')
  .doc(D)
  .set({ userId: D, firstName: 'E2E-D', language: 'fr', onboardingCompletedAt: new Date() })

// E2E-D holds what E2E-B holds.
const held = db.batch()
for (const book of (await db.collection('books').where('userId', '==', 'e2e-b').get()).docs) {
  const id = `${book.id}-d`
  held.set(db.collection('books').doc(id), { ...book.data(), id, userId: D })
}
await held.commit()

// Friends of E2E-B: E2E-D always, the real library's reader when it is there.
const befriended = async (reader: string) => {
  const userIds = ['e2e-b', reader].sort()
  const id = userIds.join('--')
  await db.collection('friendships').doc(id).set({ id, userIds, since: new Date() })
}
await befriended(D)
if ((await db.collection('users').doc('e2e-c').get()).exists) await befriended('e2e-c')

await db.terminate()
process.exit(0)
