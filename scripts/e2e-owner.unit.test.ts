import { describe, expect, test } from 'bun:test'
import { documentOf, ownerSnapshotOf, type StoredFields } from './e2e-owner'

const UID = 'AbCdEfGhIjKlMnOpQrStUvWxYz01'
const text = (stringValue: string) => ({ stringValue })
const book = (fields: StoredFields) => ({ collection: 'books', id: 'b1', fields })

describe('the owner’s library, copied for the local stack', () => {
  test('belongs to the test reader, in the fields and in the ids', () => {
    const [wish] = ownerSnapshotOf(UID, [
      { collection: 'wishes', id: `${UID}--dune`, fields: { userId: text(UID) } },
    ])
    expect(wish).toEqual({
      collection: 'wishes',
      id: 'e2e-c--dune',
      fields: { userId: text('e2e-c') },
    })
  })

  test('says nobody else’s name or words', () => {
    const snapshot = ownerSnapshotOf(UID, [
      book({
        recommendation: {
          mapValue: { fields: { recommenderName: text('Camille'), comment: text('Lis-le') } },
        },
        gift: { mapValue: { fields: { giverName: text('Camille'), message: text('Bises') } } },
        origin: { mapValue: { fields: { kind: text('friend'), label: text('Camille') } } },
      }),
    ])
    expect(JSON.stringify(snapshot)).not.toMatch(/Camille|Lis-le|Bises/)
    expect(JSON.stringify(snapshot)).toContain('recommenderName')
  })

  test('tells the reader’s own book from a friend’s', () => {
    const awaited = (ownerId: string) => ({
      collection: 'awaited-editions',
      id: ownerId,
      fields: { source: { mapValue: { fields: { ownerId: text(ownerId) } } } },
    })
    const snapshot = ownerSnapshotOf(UID, [awaited(UID), awaited('friend')])
    expect(snapshot.map(({ fields }) => documentOf(fields))).toEqual([
      { source: { ownerId: 'e2e-c' } },
      { source: { ownerId: 'e2e-b' } },
    ])
  })

  test('holds no photo, and the profile bears the test’s name', () => {
    const [profile, kept] = ownerSnapshotOf(UID, [
      { collection: 'users', id: UID, fields: { firstName: text('Camille') } },
      book({ title: text('Dune'), coverPath: text(`covers/${UID}/1.jpg`) }),
    ])
    expect(profile?.fields.firstName).toEqual(text('E2E-C'))
    expect(kept?.fields).toEqual({ title: text('Dune') })
  })

  test('is refused while an address or another account is in it', () => {
    expect(() => ownerSnapshotOf(UID, [book({ note: text('camille@example.com') })])).toThrow()
    expect(() =>
      ownerSnapshotOf(UID, [book({ seenAt: text('ZyXwVuTsRqPoNmLkJiHgFeDcBa98') })]),
    ).toThrow()
  })

  test('reads each value back in its type', () => {
    expect(
      documentOf({
        addedAt: { timestampValue: '2025-01-01T10:00:00Z' },
        pageCount: { integerValue: '720' },
        rating: { doubleValue: 4.5 },
        hidden: { booleanValue: false },
        media: { arrayValue: {} },
      }),
    ).toEqual({
      addedAt: new Date('2025-01-01T10:00:00Z'),
      pageCount: 720,
      rating: 4.5,
      hidden: false,
      media: [],
    })
  })
})
