import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { namesWithoutEditionMention } =
  await import('~/system/migration/migrations/087-names-without-edition-mention')

let fake = resetFakeFirestore()
const migrate = () => namesWithoutEditionMention.migrate({ db: fakeDb() as never })

const recording = (id: string, title: string, saga?: string, audibleAsin = 'B0H417971Y') =>
  fake.seed('books', id, {
    id,
    userId: 'reader',
    title,
    ...(audibleAsin ? { audibleAsin } : {}),
    ...(saga ? { series: { id: 'key~fr', saga: 'key', name: saga, volume: 1 } } : {}),
  })

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('migration 87: names without their edition mention', () => {
  test('names the saga alone, its key and volume kept', async () => {
    recording('solo', 'Solo Leveling', 'Solo Leveling (French Edition)')

    expect(await migrate()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('books', 'solo')).toMatchObject({
      title: 'Solo Leveling',
      series: { id: 'key~fr', saga: 'key', name: 'Solo Leveling', volume: 1 },
    })
  })

  test('titles the recording alone, in a saga or not', async () => {
    recording('fourth', 'Fourth Wing (French Edition)', 'The Empyrean')
    recording('alone', 'Outsphere (Édition française)')

    await migrate()

    expect(fake.data('books', 'fourth')).toMatchObject({
      title: 'Fourth Wing',
      series: { name: 'The Empyrean' },
    })
    expect(fake.data('books', 'alone')?.title).toBe('Outsphere')
    expect(fake.data('books', 'alone')?.series).toBeUndefined()
  })

  test('leaves a cast that sets the recording apart, and what Audible did not name', async () => {
    recording(
      'cast',
      'The Prisoner of Azkaban (Full-Cast Edition)',
      'Harry Potter (Full-Cast Editions)',
    )
    recording('paper', 'Dune (French Edition)', undefined, '')

    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('titles the volumes of catalogues and watches alone, in every language', async () => {
    const plain = { number: 2, title: 'Fire and Song', titles: { fr: 'Feu et chant' } }
    fake.seed('series', 'iron-prince~fr', {
      name: 'Iron Prince',
      volumes: [
        { number: 1, title: 'Iron Prince', titles: { fr: 'Iron Prince (French Edition)' } },
        plain,
      ],
    })
    fake.seed('saga-watches', 'solo--fr', {
      name: 'Solo Leveling (French Edition)',
      volumes: [{ number: 9, title: 'Mechanicum (French edition)', asin: 'B0H417971Y' }],
    })
    fake.seed('series', 'dune~fr', { name: 'Dune', volumes: [plain] })

    expect(await migrate()).toEqual({ ok: true, transformed: 2 })
    expect(fake.data('series', 'iron-prince~fr')?.volumes).toEqual([
      { number: 1, title: 'Iron Prince', titles: { fr: 'Iron Prince' } },
      plain,
    ])
    expect(fake.data('saga-watches', 'solo--fr')).toEqual({
      name: 'Solo Leveling',
      volumes: [{ number: 9, title: 'Mechanicum', asin: 'B0H417971Y' }],
    })
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })

  test('a second run writes nothing', async () => {
    recording('solo', 'Solo Leveling', 'Solo Leveling (French Edition)')

    await migrate()
    expect(await migrate()).toEqual({ ok: true, transformed: 0 })
  })
})
