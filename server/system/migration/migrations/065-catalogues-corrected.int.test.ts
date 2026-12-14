import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { cataloguesCorrected } = await import(
  '~/system/migration/migrations/065-catalogues-corrected'
)

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => cataloguesCorrected.migrate({ db: fakeDb() })

const rothfuss = 'chronique-du-tueur-de-roi--patrick-rothfuss'
const dierstein = 'bleus-blancs-rouges--benjamin-dierstein'
const wells = 'murderbot-diaries--martha-wells'

describe('catalogues corrected', () => {
  test('adds the missing volume after the last lower number, before what orbits the saga', async () => {
    fake.seed('series', `${rothfuss}~fr`, {
      volumes: [
        { kind: 'main', number: 1, title: 'Le Nom du vent', publishedIn: 2009 },
        { kind: 'main', number: 2, title: 'La Peur du sage - Première partie', publishedIn: 2011 },
        { kind: 'novella', title: 'La Musique du silence', publishedIn: 2014 },
      ],
    })

    expect(await run()).toEqual({ ok: true, transformed: 1 })
    expect(
      ((fake.data('series', `${rothfuss}~fr`)?.volumes ?? []) as { title: string }[]).map(
        ({ title }) => title,
      ),
    ).toEqual([
      'Le Nom du vent',
      'La Peur du sage - Première partie',
      'La Peur du sage - Deuxième partie',
      'La Musique du silence',
    ])
    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })

  test('drops repeated volumes, but never a number a reader filed a book at', async () => {
    const volumes = [1, 2, 3, 4, 5].map((number) => ({ kind: 'main', number, title: `T${number}` }))
    fake.seed('series', `${dierstein}~fr`, { volumes })
    fake.seed('books', 'b1', { series: { id: dierstein, volume: 5 }, language: 'fr' })

    await run()

    expect(
      ((fake.data('series', `${dierstein}~fr`)?.volumes ?? []) as { number: number }[]).map(
        ({ number }) => number,
      ),
    ).toEqual([1, 2, 3, 5])
  })

  test('files the diaries listed as novellas as numbered volumes', async () => {
    fake.seed('series', `${wells}~fr`, {
      volumes: [
        { kind: 'main', number: 5, title: 'Effet de réseau' },
        { kind: 'novella', title: 'Défaillances systèmes' },
      ],
    })

    await run()

    expect(fake.data('series', `${wells}~fr`)?.volumes).toEqual([
      { kind: 'main', number: 5, title: 'Effet de réseau' },
      { kind: 'main', number: 1, title: 'Défaillances systèmes' },
    ])
  })

  test('drops an unnumbered repeat on the spine, never the numbered volume of that title', async () => {
    fake.seed('series', 'metro--dmitry-glukhovsky~fr', {
      volumes: [
        { kind: 'main', number: 1, title: 'Métro 2033' },
        { kind: 'main', title: 'Métro 2033' },
      ],
    })

    await run()

    expect(fake.data('series', 'metro--dmitry-glukhovsky~fr')?.volumes).toEqual([
      { kind: 'main', number: 1, title: 'Métro 2033' },
    ])
  })

  test('leaves a catalogue nobody built alone', async () => {
    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })
})
