#!/usr/bin/env bun
/**
 * One GraphQL request to the local server of this checkout (scripts/local.ts), as one of its accounts:
 *
 *   bun run local:ask c 'mutation { scanTitle(title: "Germinal") { title genre } }'
 *   bun run local:ask d 'query($k: AuthorKey!) { authorPage(key: $k) { author { name } } }' '{"k":"…"}'
 */
import { join } from 'node:path'
import { portsOf, SITE, spaceOf } from './space'

const [account, query, variables = '{}'] = process.argv.slice(2)
if (!account || !query)
  throw new Error("usage: bun run local:ask <a|b|c|d> '<query>' ['<variables>']")
// The site of `main` when this checkout runs none.
const ports = portsOf(spaceOf(join(import.meta.dir, '..', '..')) ?? SITE)

const signed = async (how: 'signInWithPassword' | 'signUp') =>
  (await (
    await fetch(
      `http://127.0.0.1:${ports.auth}/identitytoolkit.googleapis.com/v1/accounts:${how}?key=local`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: `shiori.e2e.${account}@gmail.com`,
          password: 'e2e-password',
          returnSecureToken: true,
        }),
      },
    )
  ).json()) as { idToken?: string }

const idToken = (await signed('signInWithPassword')).idToken ?? (await signed('signUp')).idToken
const response = await fetch(`http://127.0.0.1:${ports.server}/graphql`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'accept-language': 'fr-FR',
    authorization: `Bearer ${idToken}`,
  },
  body: JSON.stringify({ query, variables: JSON.parse(variables) }),
})
const answer = (await response.json()) as { errors?: unknown }
console.log(JSON.stringify(answer, null, 2))
process.exit(answer.errors ? 1 : 0)
