import { describe, expect, test } from 'bun:test'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AUTHOR_SCHEMA } from '~/domain/author/schemas'
import { EDITION_SCHEMA } from '~/domain/awaited-edition/schemas'
import { AUTHOR_RELEASES_SCHEMA, RELEASES_SCHEMA } from '~/domain/discovery/schemas'
import { INFLUENCER_SCHEMA } from '~/domain/influencer/schemas'
import { NARRATOR_SCHEMA, RECORDINGS_SCHEMA } from '~/domain/narrator/schemas'
import {
  CANDIDATES_SCHEMA,
  CATALOGUE_SCHEMA,
  EDITIONS_SCHEMA,
  ENRICHMENT_SCHEMA,
  SHELF_SCHEMA,
  VISION_SCHEMA,
} from '~/domain/scan/schemas'
import { suggestionsOf } from '~/domain/suggestion/parsing'
import { answerShape } from '~/system/gemini/json-answer'
import { answerTo, askedIn, type Schema, schemaIn } from './ai-answers'
import { buildServer } from './build'
import { keptAt, localDay, pruneOldEntries, serverBuildKey, snapshotKey } from './cache'
import { javaVersionIn } from './emulators'
import { portsOf } from './space'

const today = new Date('2027-01-01T12:00:00Z')

const SCHEMAS = {
  AUTHOR_SCHEMA,
  EDITION_SCHEMA,
  AUTHOR_RELEASES_SCHEMA,
  RELEASES_SCHEMA,
  INFLUENCER_SCHEMA,
  NARRATOR_SCHEMA,
  RECORDINGS_SCHEMA,
  CANDIDATES_SCHEMA,
  CATALOGUE_SCHEMA,
  EDITIONS_SCHEMA,
  ENRICHMENT_SCHEMA,
  SHELF_SCHEMA,
  VISION_SCHEMA,
}

/** Where a value is not of the shape asked for. */
const misfits = (value: unknown, schema: Schema, at = ''): string[] => {
  if (value === null) return schema.nullable ? [] : [`${at}: null`]
  if (schema.type === 'object')
    return Object.entries(schema.properties ?? {}).flatMap(([key, property]) =>
      misfits((value as Record<string, unknown>)[key], property, `${at}.${key}`),
    )
  if (schema.type === 'array')
    return Array.isArray(value)
      ? value.flatMap((item, index) => misfits(item, schema.items ?? {}, `${at}[${index}]`))
      : [`${at}: not a list`]
  if (schema.enum) return schema.enum.includes(value as string) ? [] : [`${at}: ${value}`]
  const expected = { integer: 'number', number: 'number', boolean: 'boolean', string: 'string' }
  const type = expected[schema.type as keyof typeof expected]
  return typeof value === type ? [] : [`${at}: ${typeof value}`]
}

const inFolder = async (play: (dir: string) => Promise<void> | void) => {
  const dir = mkdtempSync(join(tmpdir(), 'local-test-'))
  try {
    await play(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('the simulated models', () => {
  test.each(Object.entries(SCHEMAS))('%s is answered in its shape', (_, schema) => {
    expect(
      misfits(answerTo('Livre : « Germinal »', schema as Schema, today), schema as Schema),
    ).toEqual([])
  })

  test('take a cover for a photo, never for a screenshot of a network', () => {
    expect(answerTo('Photo.', VISION_SCHEMA as Schema, today)).toMatchObject({ postedOn: null })
  })

  test('answer about the book the prompt names', () => {
    const prompt = 'Recherche.\n\nLivre : « Une sombre histoire » de Ada Vance, Léo Roc\n'
    expect(askedIn(prompt)).toMatchObject({ title: 'Une sombre histoire', author: 'Ada Vance' })
    expect(answerTo(prompt, ENRICHMENT_SCHEMA as Schema, today)).toMatchObject({
      title: 'Une sombre histoire',
      authors: ['Ada Vance'],
    })
  })

  test('give a known title its author, and a list of different books', () => {
    const answer = answerTo(
      'Un lecteur a saisi de mémoire ce texte pour retrouver un livre : « Germinal »',
      CANDIDATES_SCHEMA as Schema,
      today,
    ) as { candidates: { title: string; authors: string[] }[] }
    expect(answer.candidates[0]).toMatchObject({ title: 'Germinal', authors: ['Émile Zola'] })
    expect(new Set(answer.candidates.map(({ title }) => title)).size).toBe(3)
  })

  test('read the shape a web search is given in its prompt', () => {
    const prompt = `Auteur : Ada Vance\n\n${answerShape(AUTHOR_SCHEMA)}`
    expect(schemaIn(prompt)).toEqual(JSON.parse(JSON.stringify(AUTHOR_SCHEMA)))
    const answer = answerTo(prompt, schemaIn(prompt), today) as {
      name: string
      series: { name: string }[]
    }
    expect(answer).toMatchObject({ name: 'Ada Vance' })
    expect(new Set(answer.series.map(({ name }) => name)).size).toBe(3)
  })

  test('answer Découvrir’s discoveries as its parser reads them', () => {
    expect(
      suggestionsOf(JSON.stringify(answerTo('Bibliothèque :', undefined, today))),
    ).toHaveLength(5)
  })
})

describe('the spaces', () => {
  test('share no port, with one another nor with the night’s suites', () => {
    const ports = Array.from({ length: 10 }, (_, space) => Object.values(portsOf(space))).flat()
    expect(new Set([...ports, 3000, 8080, 9099, 4400, 4500]).size).toBe(ports.length + 5)
  })
})

describe('the server compiled by Bun', () => {
  // Nitro's own bundler is not used: an update of Nitro that breaks this is seen here.
  test('starts, and holds what Nitro imports by itself', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'boukin-build-test-'))
    const folder = join(dir, 'server')
    await buildServer(join(import.meta.dir, '../..'), folder)
    const chunks = join(folder, 'server/chunks')
    const route = readdirSync(chunks).find((name) => /^graphql-(?!server)/.test(name)) ?? ''
    expect(readFileSync(join(chunks, route), 'utf8')).toMatch(/import \{[^}]*\bgetApollo\b/)

    const port = 3190 + Math.floor(Math.random() * 9)
    const server = Bun.spawn(['bun', '--no-env-file', join(folder, 'server/index.mjs')], {
      env: { ...process.env, PORT: String(port), NITRO_GOOGLE_API_KEY: 'none' },
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    try {
      const answer = async () =>
        (await fetch(`http://127.0.0.1:${port}/app-config`).catch(() => undefined))?.status
      let status = await answer()
      for (let tries = 0; status === undefined && tries < 200; tries += 1) {
        await Bun.sleep(50)
        status = await answer()
      }
      expect(status).toBe(200)
    } finally {
      server.kill()
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)
})

describe('the local caches', () => {
  test('invalidate the snapshot when the day, project, or library changes', () => {
    const root = join(import.meta.dir, '../..')
    const base = snapshotKey({
      root,
      projectId: 'demo-boukin',
      library: undefined,
      day: '2026-12-30',
    })
    expect(base).toHaveLength(16)
    expect(
      snapshotKey({ root, projectId: 'demo-boukin', library: undefined, day: '2026-12-31' }),
    ).not.toBe(base)
    expect(
      snapshotKey({ root, projectId: 'other-project', library: undefined, day: '2026-12-30' }),
    ).not.toBe(base)
    expect(localDay(new Date(2026, 11, 30))).toBe('2026-12-30')
  })

  test('hash the server build inputs deterministically', () => {
    const root = join(import.meta.dir, '../..')
    const first = serverBuildKey(root)
    expect(first).toHaveLength(16)
    expect(serverBuildKey(root)).toBe(first)
  })

  test('keep what was made whole, and nothing of what failed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'boukin-cache-test-'))
    try {
      const failed = keptAt(join(dir, 'a'), 2, async (staging) => {
        writeFileSync(join(staging, 'half'), '')
        throw new Error('stopped')
      })
      expect(await failed.catch((error: Error) => error.message)).toBe('stopped')
      expect(readdirSync(dir)).toEqual([])
      const write = async (staging: string) => writeFileSync(join(staging, 'f'), 'whole')
      expect(await keptAt(join(dir, 'a'), 2, write)).toBe(false)
      expect(await keptAt(join(dir, 'a'), 2, write)).toBe(true)
      expect(readFileSync(join(dir, 'a/f'), 'utf8')).toBe('whole')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('let two starts make the same thing at once', () =>
    inFolder(async (dir) => {
      const both = Promise.withResolvers<void>()
      let making = 0
      const make = async (staging: string) => {
        making += 1
        if (making === 2) both.resolve()
        await both.promise
        writeFileSync(join(staging, 'f'), 'whole')
      }
      const start = () => keptAt(join(dir, 'a'), 2, make)
      expect(await Promise.all([start(), start()])).toEqual([false, false])
      expect(readdirSync(dir)).toEqual(['a'])
      expect(readFileSync(join(dir, 'a/f'), 'utf8')).toBe('whole')
    }))

  test('leave what another start is making, and drop what a killed one left', () =>
    inFolder((dir) => {
      for (const name of ['a.tmp-now', 'a.tmp-old']) mkdirSync(join(dir, name))
      utimesSync(join(dir, 'a.tmp-old'), 1_000, 1_000)
      pruneOldEntries(dir, 0)
      expect(readdirSync(dir)).toEqual(['a.tmp-now'])
    }))

  test('prune old cache folders while keeping the newest and excluded ones', () => {
    const dir = mkdtempSync(join(tmpdir(), 'boukin-cache-test-'))
    try {
      for (const [name, sec] of [
        ['old', 1_000],
        ['mid', 2_000],
        ['new', 3_000],
        ['pinned', 500],
      ] as const) {
        const sub = join(dir, name)
        mkdirSync(sub)
        writeFileSync(join(sub, 'f'), name)
        utimesSync(sub, sec, sec)
      }
      pruneOldEntries(dir, 2, 'pinned')
      expect(existsSync(join(dir, 'new'))).toBe(true)
      expect(existsSync(join(dir, 'mid'))).toBe(true)
      expect(existsSync(join(dir, 'pinned'))).toBe(true)
      expect(existsSync(join(dir, 'old'))).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('Java', () => {
  test('is told by its major version, as old ones write it too', () => {
    expect(javaVersionIn('openjdk version "21.0.13" 2026-10-20 LTS')).toBe(21)
    expect(javaVersionIn('openjdk version "26" 2026-03-17')).toBe(26)
    expect(javaVersionIn('java version "1.8.0_431"')).toBe(8)
    expect(javaVersionIn('Unable to locate a Java Runtime.')).toBe(0)
  })
})
