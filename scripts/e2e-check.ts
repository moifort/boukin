#!/usr/bin/env bun
/**
 * Before the first journey (scripts/e2e.sh): every query the apps make without an argument, asked as
 * the seeded reader. A document of the seed that a screen cannot read stops the run here, by its
 * name and in seconds, instead of turning thirty journeys red one after the other.
 *
 * With `--pages`, every page of that reader too: each book, each series, each author they hold. What
 * a real library needs (scripts/e2e-owner-load.ts), whose documents are of every age.
 */
import { readFileSync } from 'node:fs'
import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import {
  type FragmentDefinitionNode,
  Kind,
  type OperationDefinitionNode,
  parse,
  print,
  visit,
} from 'graphql'
import { authorKeyOf } from '~/domain/author/primitives'
import type { Book } from '~/domain/book/types'

const [email, option] = process.argv.slice(2)
const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST
if (!email || !emulator) throw new Error('usage: e2e-check.ts <email>, inside scripts/e2e.sh')

const server = `http://127.0.0.1:${process.env.E2E_NITRO_PORT || '3000'}/graphql`

const files = ['ios/Shiori/**/*.graphql', 'android/app/src/main/graphql/**/*.graphql'].flatMap(
  (pattern) => [...new Bun.Glob(pattern).scanSync('.')],
)
const definitions = files.flatMap((file) => [...parse(readFileSync(file, 'utf8')).definitions])
const fragments = new Map(
  definitions
    .filter((node): node is FragmentDefinitionNode => node.kind === Kind.FRAGMENT_DEFINITION)
    .map((node) => [node.name.value, node]),
)
const operations = definitions.filter(
  (node): node is OperationDefinitionNode =>
    node.kind === Kind.OPERATION_DEFINITION && node.operation === 'query',
)
const queries = operations.filter(
  (node) =>
    !node.variableDefinitions?.some(
      ({ type, defaultValue }) => type.kind === Kind.NON_NULL_TYPE && !defaultValue,
    ),
)
if (queries.length === 0) throw new Error('no query found: are the .graphql files still there?')

const fragmentsOf = (
  node: OperationDefinitionNode | FragmentDefinitionNode,
  found = new Set<FragmentDefinitionNode>(),
) => {
  visit(node, {
    FragmentSpread: ({ name }) => {
      const fragment = fragments.get(name.value)
      if (!fragment || found.has(fragment)) return
      found.add(fragment)
      fragmentsOf(fragment, found)
    },
  })
  return found
}

// The clients' own directives (Apollo's) mean nothing to the server.
const printed = (node: OperationDefinitionNode | FragmentDefinitionNode) =>
  print(
    visit(node, {
      Directive: ({ name }) => (['include', 'skip'].includes(name.value) ? undefined : null),
    }),
  )

const post = async <Answer>(url: string, body: unknown, headers: Record<string, string> = {}) =>
  (await (
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
  ).json()) as Answer

const { idToken, localId } = await post<{ idToken?: string; localId: string }>(
  `http://${emulator}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=e2e`,
  { email, password: 'e2e-password', returnSecureToken: true },
)
if (!idToken) throw new Error(`${email} cannot sign in on the Auth emulator`)

/** The pages a reader's library opens, none of which asks a model or a store. */
const pagesOf = async (userId: string) => {
  if (getApps().length === 0) initializeApp({ projectId: process.env.GCLOUD_PROJECT })
  const held = (await getFirestore().collection('books').where('userId', '==', userId).get()).docs
  const books = held.map((book) => book.data() as Pick<Book, 'authors' | 'series'>)
  const series = new Set(books.flatMap((book) => (book.series ? [book.series.id] : [])))
  const authors = new Set(books.flatMap((book) => book.authors.map(authorKeyOf)))
  return [
    ...held.map(({ id }) => ({ name: 'Book', variables: { id } })),
    ...[...series].flatMap((id) => [
      { name: 'SeriesScreen', variables: { id } },
      { name: 'SagaReleases', variables: { seriesId: id } },
      { name: 'BookSagaVolumes', variables: { seriesId: id } },
    ]),
    ...[...authors].map((key) => ({
      name: 'AuthorPage',
      variables: { key, waitForCatalogue: false },
    })),
  ]
}

const refused: string[] = []
const ask = async (query: OperationDefinitionNode, variables: Record<string, unknown> = {}) => {
  const name = query.name?.value
  const { errors } = await post<{ errors?: { message: string; path?: (string | number)[] }[] }>(
    server,
    {
      query: [query, ...fragmentsOf(query)].map(printed).join('\n'),
      operationName: name,
      variables,
    },
    { authorization: `Bearer ${idToken}`, 'accept-language': 'fr-FR' },
  )
  for (const { message, path } of errors ?? [])
    refused.push(
      `${name} ${Object.values(variables).join(' ')} ${path?.join('.') ?? ''}: ${message}`,
    )
}
for (const query of queries) await ask(query)
const pages = option === '--pages' ? await pagesOf(localId) : []
for (let from = 0; from < pages.length; from += 4)
  await Promise.all(
    pages.slice(from, from + 4).map(({ name, variables }) => {
      const page = operations.find((node) => node.name?.value === name)
      if (!page) throw new Error(`no query ${name}: was the page's query renamed?`)
      return ask(page, variables)
    }),
  )
if (refused.length > 0) {
  console.error(`error: the seed breaks what the apps ask for:\n${refused.join('\n')}`)
  process.exit(1)
}
console.log(
  `${queries.length} queries of the apps${pages.length > 0 ? ` and ${pages.length} pages` : ''} answer for ${email}`,
)
process.exit(0)
