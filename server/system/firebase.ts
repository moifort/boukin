import type { Firestore } from 'firebase-admin/firestore'
import { recordBootStep } from '~/system/boot-marks'
import { meterFirestoreReads } from '~/system/read-meter'
import { meterFirestoreWrites } from '~/system/write-meter'

// Over gRPC, Firestore's own transport. REST was tried from 2026-11-10 (95498f1d):
// it spared a cold instance about 40 ms of CPU on its first read, but every
// answer is then JSON to parse, and a whole library is where that shows. Timed
// against production through the read-only observer, 490 books read whole in
// ~800 ms of wall time and ~1 s of CPU over REST against ~290 ms and ~0.4 s over
// gRPC, and the app opens on several such reads side by side on one vCPU. The
// `readMs` of the "operation served" lines tells whether production agrees.
//
// Loaded on the first request that needs Firebase rather than at module evaluation,
// so the container binds its port before importing firebase-admin and gRPC.
let firestoreInstance: Firestore | undefined
let readyPromise: Promise<Firestore> | undefined

export const ensureFirebase = (): Promise<Firestore> => {
  if (firestoreInstance) return Promise.resolve(firestoreInstance)
  if (!readyPromise) {
    const started = performance.now()
    readyPromise = Promise.all([
      import('firebase-admin/app'),
      import('firebase-admin/firestore'),
    ]).then(([appMod, firestoreMod]) => {
      if (appMod.getApps().length === 0) appMod.initializeApp()
      const instance = firestoreMod.getFirestore()
      // The client exports `AggregateQuery` as a type only; its class is taken from
      // an instance, which `count()` builds without any network call.
      const AggregateQuery = Object.getPrototypeOf(instance.collection('_').count()).constructor
      meterFirestoreReads({
        Firestore: firestoreMod.Firestore,
        Query: firestoreMod.Query,
        AggregateQuery,
        Transaction: firestoreMod.Transaction,
        DocumentReference: firestoreMod.DocumentReference,
      })
      meterFirestoreWrites({ WriteBatch: firestoreMod.WriteBatch })
      firestoreInstance = instance
      recordBootStep('firebaseMs', performance.now() - started)
      return instance
    })
  }
  return readyPromise
}

export const db = (): Firestore => {
  if (!firestoreInstance) {
    throw new Error('Firestore not initialized — ensureFirebase() must run before db()')
  }
  return firestoreInstance
}
