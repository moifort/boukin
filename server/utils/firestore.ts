import type {
  CollectionReference,
  DocumentData,
  DocumentReference,
  FirestoreDataConverter,
  QueryDocumentSnapshot,
  Transaction,
  WriteBatch,
} from 'firebase-admin/firestore'
import { chunk } from 'lodash-es'
import { db } from '~/system/firebase'
import {
  evictFromRequestCache,
  memoizedManyPerRequest,
  memoizedPerRequest,
} from '~/system/request-cache'
import { isPresent } from '~/utils/input'

// Generic Firestore converter that preserves type information when reading
// documents and recursively turns Timestamp instances back into JS Date.
// Pattern from https://github.com/moifort/price-it back/src/utils/firestore.ts
export const genericDataConverter = <T extends DocumentData>(): FirestoreDataConverter<T> => ({
  toFirestore: (data: T) => data,
  fromFirestore: (snapshot: QueryDocumentSnapshot) => toDate(snapshot.data()) as T,
})

const toDate = (value: unknown): unknown => {
  if (!value || typeof value !== 'object') return value
  const obj = value as Record<string, unknown>
  for (const key of Object.keys(obj)) {
    const v = obj[key] as { toDate?: () => Date } | unknown
    if (v && typeof v === 'object' && typeof (v as { toDate?: unknown }).toDate === 'function') {
      obj[key] = (v as { toDate: () => Date }).toDate()
    } else if (v && typeof v === 'object') {
      obj[key] = flattenedTimestampOf(v) ?? toDate(v)
    }
  }
  return obj
}

// A Timestamp once copied key by key into a map of `_seconds` and
// `_nanoseconds` (what `withoutAbsentFields` made of one until 2026-12-07) is
// read as the date it was: a document so written no longer fails whoever asks
// its date for `getTime`.
const flattenedTimestampOf = (value: object): Date | undefined => {
  const { _seconds, _nanoseconds } = value as { _seconds?: unknown; _nanoseconds?: unknown }
  if (typeof _seconds !== 'number' || typeof _nanoseconds !== 'number') return undefined
  if (Object.keys(value).length !== 2) return undefined
  return new Date(_seconds * 1000 + Math.round(_nanoseconds / 1_000_000))
}

// Firestore rejects `undefined` field values outright. An absent domain field is
// meant to disappear from the document, which is exactly what dropping the key
// does on a full `set`.
//
// Recursive, because the shallow version was not enough: a series catalogue is
// an array of volumes, and a volume with no number (a novella) or no year (one
// not out yet) carries `undefined` INSIDE the array. Firestore then rejects the
// whole document, so one unnumbered volume silently cost an entire saga its
// catalogue.
export const withoutAbsentFields = <T extends DocumentData>(data: T): T => pruneUndefined(data) as T

const pruneUndefined = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(pruneUndefined)
  // Dates and other class instances are values, not maps: recursing into them
  // would flatten a Timestamp into a plain object. Only a plain object is a
  // map: on 2026-12-07 migration 50 saved awaited editions read without the
  // converter, their Timestamps went in as `{ _seconds, _nanoseconds }`, and
  // every list of them failed on `awaitedAt.getTime`.
  if (value === null || typeof value !== 'object' || !isPlainObject(value)) return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .map(([key, entry]) => [key, pruneUndefined(entry)]),
  )
}

const isPlainObject = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// Firestore batches accept at most 500 operations.
const BATCH_LIMIT = 400

// Persist many records with bounded write concurrency — individual sets, not a
// batch (the row count on an import/restore can exceed the 500-op batch cap).
export const bulkSave = async <T>(rows: T[], save: (row: T) => Promise<unknown>): Promise<void> => {
  for (const slice of chunk(rows, 50)) await Promise.all(slice.map((row) => save(row)))
}

export const deleteInBatches = async (refs: DocumentReference[]): Promise<void> => {
  for (const slice of chunk(refs, BATCH_LIMIT)) {
    const batch = db().batch()
    for (const ref of slice) batch.delete(ref)
    await batch.commit()
  }
}

/** Many documents written whole, a few hundred to a batch: one batch accepts
 *  500 writes at most, and a pass over every reader easily runs past them.
 *  Each batch lands whole or not at all; the batches one after another. */
export const setInBatches = async <T extends DocumentData>(
  writes: readonly { ref: DocumentReference<T>; data: T }[],
): Promise<void> => {
  for (const slice of chunk(writes, BATCH_LIMIT)) {
    const batch = db().batch()
    for (const { ref, data } of slice) batch.set(ref, withoutAbsentFields(data))
    await batch.commit()
  }
}

/** Every document of `collection` naming the reader in `userId`, and the
 *  documents in `also`, deleted in batches: what an account deletion takes. */
export const deleteAllOwnedBy = async <T extends DocumentData>(
  collection: CollectionReference<T>,
  userId: string,
  also: readonly DocumentReference[] = [],
): Promise<void> => {
  const snapshot = await collection.where('userId', '==', userId).get()
  await deleteInBatches([...also, ...snapshot.docs.map((doc) => doc.ref)])
}

// The separator of a document id made of several parts — a reader and what
// they hold, an image and its language. No part can carry it: user ids, ASINs,
// image hashes and months are alphanumeric, and a slug folds every character
// but a-z, 0-9 and `-`. Only `/` is forbidden in a Firestore id.
const ID_SEPARATOR = '~'

/** The id of a document identified by several parts, in a fixed order. */
export const compositeId = (...parts: readonly string[]): string => parts.join(ID_SEPARATOR)

/** The documents under `ids`, in the order asked, undefined where none is
 *  stored: one round trip, and none for no id. */
export const readDocuments = async <T extends DocumentData>(
  collection: CollectionReference<T>,
  ids: readonly string[],
): Promise<(T | undefined)[]> => {
  if (ids.length === 0) return []
  const snapshots = await db().getAll(...ids.map((id) => collection.doc(id)))
  // Typed loosely by getAll, though each ref carries the converter.
  return snapshots.map((snapshot) => snapshot.data() as T | undefined)
}

/** The documents stored under `ids`, each asked once, in the order asked,
 *  those that do not exist left out. */
export const findDocuments = async <T extends DocumentData>(
  collection: CollectionReference<T>,
  ids: readonly string[],
): Promise<T[]> => (await readDocuments(collection, [...new Set(ids)])).filter(isPresent)

/** `findDocuments`, each document memoized for the request under
 *  `cacheKeyOf(id)` from the moment it is asked: a document read here, or by
 *  a lookup of one under the same key, is not read again in the request.
 *
 *  What the rows of a list ask one by one, in the same turn, leaves in one
 *  round trip: seventy releases asked by seventy resolvers were seventy calls
 *  to Firestore, for the same documents. */
export const findDocumentsPerRequest = async <T extends DocumentData>(
  collection: CollectionReference<T>,
  ids: readonly string[],
  cacheKeyOf: (id: string) => string,
  filterMissing?: (ids: readonly string[]) => Promise<readonly string[]>,
): Promise<T[]> =>
  (
    await memoizedManyPerRequest(ids, cacheKeyOf, (missing) =>
      readTogether(collection, missing, cacheKeyOf, filterMissing),
    )
  ).filter(isPresent)

type Gathering = {
  ids: Set<string>
  filter?: (ids: readonly string[]) => Promise<readonly string[]>
  read: Promise<Map<string, unknown>>
}

/** `readDocuments`, joined with what the same request asks of the same
 *  documents' collection before the current turn ends. */
const readTogether = async <T extends DocumentData>(
  collection: CollectionReference<T>,
  ids: readonly string[],
  cacheKeyOf: (id: string) => string,
  filterMissing?: (ids: readonly string[]) => Promise<readonly string[]>,
): Promise<(T | undefined)[]> => {
  if (ids.length === 0) return []
  // One holder a request, and a holder of its own for each call outside one.
  const holder = memoizedPerRequest<{ gathering?: Gathering }>(
    `gathering:${cacheKeyOf('')}`,
    () => ({}),
  )
  if (!holder.gathering) {
    const asked = new Set<string>()
    const gathering: Gathering = {
      ids: asked,
      filter: filterMissing,
      read: endOfTurn().then(async () => {
        delete holder.gathering
        const wanted = [...asked]
        const toRead = gathering.filter ? await gathering.filter(wanted) : wanted
        const documents = await readDocuments(collection, toRead)
        return new Map(toRead.map((id, index) => [id, documents[index]]))
      }),
    }
    holder.gathering = gathering
  } else if (!filterMissing) {
    // Any caller expecting direct reads disables sparse filtering for the batch.
    holder.gathering.filter = undefined
  }
  const { ids: asked, read } = holder.gathering
  for (const id of ids) asked.add(id)
  const documents = await read
  return ids.map((id) => documents.get(id) as T | undefined)
}

/** Once every promise already settled has run what waited on it. */
const endOfTurn = () =>
  new Promise<void>((resolve) => {
    void Promise.resolve().then(() => process.nextTick(resolve))
  })

type RecordedBatchOp =
  | { kind: 'set'; args: unknown[] }
  | { kind: 'update'; args: unknown[] }
  | { kind: 'delete'; args: unknown[] }

export type BatchCommitGuard = {
  /** Read and verify preconditions inside the commit transaction. Runs before
   *  any recorded batch write is applied. */
  verify: (tx: Transaction) => Promise<boolean>
  /** Called once the transaction has committed, with the result of `verify`. */
  afterCommit: (verified: boolean) => void
}

const batchGuards = new WeakMap<WriteBatch, BatchCommitGuard[]>()

/** Attach a transactional verification guard to a `WriteBatch` created by
 *  `atomically`. Returns `false` when `batch` was not created by `atomically`. */
export const enlistBatchCommitGuard = (batch: WriteBatch, guard: BatchCommitGuard): boolean => {
  const guards = batchGuards.get(batch)
  if (!guards) return false
  guards.push(guard)
  return true
}

// Runs `enlist` against a fresh WriteBatch and commits it once: either every
// enlisted write lands or none does. Reads inside `enlist` see pre-batch state —
// batched writes are invisible until commit. When a caller attached a
// transactional commit guard (e.g. verifying `libraryVersion` to keep a warm
// library cache in place), the recorded writes commit inside one Firestore
// transaction instead of a blind batch; otherwise a plain WriteBatch commits
// with zero extra reads.
export const atomically = async <T>(enlist: (batch: WriteBatch) => Promise<T>): Promise<T> => {
  const ops: RecordedBatchOp[] = []
  const guards: BatchCommitGuard[] = []
  const proxy = {
    set: (...args: unknown[]) => {
      ops.push({ kind: 'set', args })
      return proxy
    },
    update: (...args: unknown[]) => {
      ops.push({ kind: 'update', args })
      return proxy
    },
    delete: (...args: unknown[]) => {
      ops.push({ kind: 'delete', args })
      return proxy
    },
  } as unknown as WriteBatch
  batchGuards.set(proxy, guards)

  const result = await enlist(proxy)
  if (guards.length === 0) {
    const batch = db().batch()
    for (const op of ops) {
      if (op.kind === 'set') (batch.set as (...args: unknown[]) => unknown)(...op.args)
      else if (op.kind === 'update') (batch.update as (...args: unknown[]) => unknown)(...op.args)
      else (batch.delete as (...args: unknown[]) => unknown)(...op.args)
    }
    await batch.commit()
    return result
  }

  const verified = await transactionally(async (tx) => {
    const outcomes = await Promise.all(guards.map((guard) => guard.verify(tx)))
    for (const op of ops) {
      if (op.kind === 'set') (tx.set as (...args: unknown[]) => unknown)(...op.args)
      else if (op.kind === 'update') (tx.update as (...args: unknown[]) => unknown)(...op.args)
      else (tx.delete as (...args: unknown[]) => unknown)(...op.args)
    }
    return outcomes
  })
  for (let i = 0; i < guards.length; i += 1) {
    guards[i]?.afterCommit(verified[i] === true)
  }
  return result
}

// Read-then-write in one go, with the read protected against a concurrent writer.
// A batch cannot do this: its reads see pre-batch state, so two callers
// incrementing the same counter would both read the same value and one increment
// would be lost. Firestore retries the body on contention, so it must stay pure
// beyond its own reads and writes.
export const transactionally = <T>(run: (tx: Transaction) => Promise<T>): Promise<T> =>
  db().runTransaction(run)

/** A global document keyed by a domain key — an author, a narrator — memoized
 *  per request, batched on multi-key reads, and revised in a read-modify-write
 *  transaction that evicts the memo. */
export const oneDocumentByKey = <Key extends string, T extends DocumentData>({
  collection,
  cacheKeyOf,
}: {
  collection: () => CollectionReference<T>
  cacheKeyOf: (key: string) => string
}) => ({
  findByKey: (key: Key): Promise<T | undefined> =>
    memoizedPerRequest(cacheKeyOf(key), async () => (await collection().doc(key).get()).data()),

  findManyByKeys: (keys: readonly Key[]): Promise<T[]> =>
    findDocumentsPerRequest(collection(), keys, cacheKeyOf),

  revise: async (
    key: Key,
    revise: (current: T | undefined) => T | undefined,
  ): Promise<T | undefined> => {
    const result = await transactionally(async (tx) => {
      const ref = collection().doc(key)
      const current = (await tx.get(ref)).data()
      const revised = revise(current)
      if (!revised) return current
      tx.set(ref, withoutAbsentFields(revised))
      return revised
    })
    evictFromRequestCache(cacheKeyOf(key))
    return result
  },
})
