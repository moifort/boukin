#!/usr/bin/env bun
/**
 * Before the first journey (scripts/e2e.sh): every query the apps make without an argument, asked as
 * the seeded reader. A document of the seed that a screen cannot read stops the run here, by its
 * name and in seconds, instead of turning thirty journeys red one after the other.
 */
import { readFileSync } from 'node:fs'
import {
  type FragmentDefinitionNode,
  Kind,
  type OperationDefinitionNode,
  parse,
  print,
  visit,
} from 'graphql'

const [email] = process.argv.slice(2)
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
const queries = definitions.filter(
  (node): node is OperationDefinitionNode =>
    node.kind === Kind.OPERATION_DEFINITION &&
    node.operation === 'query' &&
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

const { idToken } = await post<{ idToken?: string }>(
  `http://${emulator}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=e2e`,
  { email, password: 'e2e-password', returnSecureToken: true },
)
if (!idToken) throw new Error(`${email} cannot sign in on the Auth emulator`)

const refused: string[] = []
for (const query of queries) {
  const name = query.name?.value
  const { errors } = await post<{ errors?: { message: string; path?: (string | number)[] }[] }>(
    server,
    { query: [query, ...fragmentsOf(query)].map(printed).join('\n'), operationName: name },
    { authorization: `Bearer ${idToken}`, 'accept-language': 'fr-FR' },
  )
  for (const { message, path } of errors ?? [])
    refused.push(`${name} ${path?.join('.') ?? ''}: ${message}`)
}
if (refused.length > 0) {
  console.error(`error: the seed breaks what the apps ask for:\n${refused.join('\n')}`)
  process.exit(1)
}
console.log(`${queries.length} queries of the apps answer for ${email}`)
