import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { sharedScreenshotsSayTheirNetwork } =
  await import('~/system/migration/migrations/101-shared-screenshots-say-their-network')

let fake = resetFakeFirestore()
const migrate = () => sharedScreenshotsSayTheirNetwork.migrate({ db: fakeDb() as never })

const sighted = (key: string, platforms: string[]) =>
  fake.seed('influencer-sightings', `reader~${key}`, { userId: 'reader', key, platforms })
const wish = (id: string, origin: object) =>
  fake.seed('wishes', id, { id, userId: 'reader', origin })
const awaited = (id: string, fields: object) =>
  fake.seed('awaited-editions', id, { id, userId: 'reader', ...fields })

beforeEach(() => {
  fake = resetFakeFirestore()
  sighted('bookrot', ['tiktok'])
  sighted('@lea', ['tiktok', 'instagram'])
  sighted('marc', [])
})

describe('migration 101: shared screenshots say their network', () => {
  test('gives a scan the one network its account was seen on, and runs twice', async () => {
    wish('w', { kind: 'scan', label: 'Bookrot' })
    awaited('a', { origin: 'scan', source: { recommenderName: ' Bookrot ' } })

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })
    expect(fake.data('wishes', 'w')?.origin).toEqual({
      kind: 'scan',
      label: 'Bookrot',
      sharedOn: 'tiktok',
    })
    expect(fake.data('awaited-editions', 'a')?.sharedOn).toBe('tiktok')
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('leaves what does not tell: several networks, none, nobody, another origin', async () => {
    awaited('several', { origin: 'scan', source: { recommenderName: '@lea' } })
    awaited('none', { origin: 'scan', source: { recommenderName: 'Marc' } })
    awaited('nobody', { origin: 'scan', source: {} })
    awaited('discovery', { origin: 'discovery', source: { recommenderName: 'Bookrot' } })
    wish('friend', { kind: 'friend', label: 'Bookrot' })

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
