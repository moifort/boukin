/** The owner's library on the local stack: what is kept of a stored document, and how it is read
 *  back. Pure, so that what must never leave production is tested (e2e-owner.unit.test.ts). */

/** A Firestore value as the REST API writes it: its type is kept, a date stays a date. */
export type StoredValue = {
  stringValue?: string
  integerValue?: string
  doubleValue?: number
  booleanValue?: boolean
  timestampValue?: string
  nullValue?: null
  arrayValue?: { values?: StoredValue[] }
  mapValue?: { fields?: StoredFields }
}
export type StoredFields = { [field: string]: StoredValue }
export type OwnedDocument = { collection: string; id: string; fields: StoredFields }

/** The reader the library becomes on the emulators, an account of the tests. */
export const OWNER_COPY = { uid: 'e2e-c', email: 'shiori.e2e.c@gmail.com', firstName: 'E2E-C' }

// Somebody else's name or words, wherever they are nested: replaced, so the field is still there.
const OTHERS: Record<string, string> = {
  friendName: 'E2E-B',
  recommenderName: 'E2E-B',
  giverName: 'E2E-B',
  comment: 'Un mot de E2E-B',
  message: 'Un mot de E2E-B',
  friendId: 'e2e-b',
}
// The bytes stay in the private bucket: a path to them would draw nothing.
const DROPPED = new Set(['coverPath', 'email', 'fcmToken'])

const cleaned = (fields: StoredFields, uid: string): StoredFields => {
  const kept: StoredFields = {}
  for (const [field, value] of Object.entries(fields)) {
    if (DROPPED.has(field)) continue
    const other = OTHERS[field]
    kept[field] =
      other !== undefined && value.stringValue !== undefined
        ? { stringValue: other }
        : cleanedValue(value, uid)
  }
  // The book an edition is awaited from may be a friend's.
  if (kept.ownerId && kept.ownerId.stringValue !== uid) kept.ownerId = { stringValue: 'e2e-b' }
  // Where a wish came from: the label is a friend's first name when it came from one.
  if (kept.kind?.stringValue === 'friend' && kept.label) kept.label = { stringValue: 'E2E-B' }
  return kept
}

const cleanedValue = (value: StoredValue, uid: string): StoredValue => {
  if (value.mapValue) return { mapValue: { fields: cleaned(value.mapValue.fields ?? {}, uid) } }
  if (value.arrayValue)
    return {
      arrayValue: {
        values: (value.arrayValue.values ?? []).map((item) => cleanedValue(item, uid)),
      },
    }
  return value
}

const EMAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i
// A Firebase uid: 28 letters and digits, of both cases.
const UID = /"(?=[^"]*[a-z])(?=[^"]*[A-Z])[A-Za-z0-9]{28}"/

/** The snapshot of one reader: under the test account's id, nobody else in it. Refused whole when
 *  an address or another account's id is still there. */
export const ownerSnapshotOf = (
  uid: string,
  documents: readonly OwnedDocument[],
): OwnedDocument[] => {
  const kept = documents.map(({ collection, id, fields }) => ({
    collection,
    id,
    fields:
      collection === 'users'
        ? {
            ...cleaned(fields, uid),
            firstName: { stringValue: OWNER_COPY.firstName },
            avatar: {
              mapValue: {
                fields: { kind: { stringValue: 'hero' }, hero: { stringValue: 'ulysses' } },
              },
            },
          }
        : cleaned(fields, uid),
  }))
  const text = JSON.stringify(kept).replaceAll(uid, OWNER_COPY.uid)
  if (EMAIL.test(text)) throw new Error('an email address is left in the snapshot')
  if (UID.test(text)) throw new Error('another account is left in the snapshot')
  return JSON.parse(text) as OwnedDocument[]
}

/** A stored value as the server writes it. */
export const valueOf = (value: StoredValue): unknown => {
  if (value.stringValue !== undefined) return value.stringValue
  if (value.integerValue !== undefined) return Number(value.integerValue)
  if (value.doubleValue !== undefined) return value.doubleValue
  if (value.booleanValue !== undefined) return value.booleanValue
  if (value.timestampValue !== undefined) return new Date(value.timestampValue)
  if (value.arrayValue) return (value.arrayValue.values ?? []).map(valueOf)
  if (value.mapValue) return documentOf(value.mapValue.fields ?? {})
  return null
}

export const documentOf = (fields: StoredFields) =>
  Object.fromEntries(Object.entries(fields).map(([field, value]) => [field, valueOf(value)]))
