import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** A space is one local stack among several: its ports, and what its owner is told once it is up. */

/** The permanent site of `main`: the space whose addresses never change. */
export const SITE = 0

export type Ports = ReturnType<typeof portsOf>

/** Away from 3000, 8080 and 9099, which the night's end-to-end suites hold. */
export const portsOf = (space: number) => ({
  server: 3100 + space,
  ai: 3200 + space,
  firestore: 8200 + space,
  auth: 9200 + space,
  websocket: 9300 + space,
})

export const accountsTable = ({
  host,
  ports,
  serverLog,
  hasLibrary,
}: {
  host: string
  ports: Ports
  serverLog: string
  hasLibrary: boolean
}) => `
==> LOCAL SERVER READY   http://${host}:${ports.server}/graphql

Accounts (password: e2e-password)
${hasLibrary ? '  shiori.e2e.c@gmail.com   a real library, Premium, friend of E2E-B\n' : ''}  shiori.e2e.b@gmail.com   a small library, Premium, friend of the others
  shiori.e2e.d@gmail.com   a small library, no subscription
  shiori.e2e.a@gmail.com   nobody yet: signs up on its first visit
In a browser, the page above answers as ${hasLibrary ? 'E2E-C' : 'E2E-B'} without signing in.

Android   adb reverse tcp:3000 tcp:${ports.server} && adb reverse tcp:9099 tcp:${ports.auth}
iOS       -serverURL http://${host}:${ports.server} -uiTestAuthEmulator ${host}:${ports.auth}
AI        simulated; curl -X POST http://127.0.0.1:${ports.ai}/mode/slow   (normal, down, garbled, refused)
Log       ${serverLog}
`

/** Where each running space keeps its build, its log and the checkout it serves. */
export const SPACES = join(homedir(), '.cache', 'boukin-local')

const isAlive = (pid: number) => {
  // 0, what an empty file reads as, would ask about this very process.
  if (!(pid > 0)) return false
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

/** The space a checkout is served by, if one runs: the caller's own, in a command it was given. A stack
 *  killed outright leaves its folder behind: only one whose process still lives counts. */
export const spaceOf = (checkout: string): number | undefined =>
  process.env.LOCAL_SPACE
    ? Number(process.env.LOCAL_SPACE)
    : (existsSync(SPACES) ? readdirSync(SPACES) : []).map(Number).find((space) => {
        const file = join(SPACES, String(space), 'checkout')
        if (!existsSync(file) || readFileSync(file, 'utf8') !== checkout) return false
        const pid = join(SPACES, String(space), 'pid')
        return !existsSync(pid) || isAlive(Number(readFileSync(pid, 'utf8')))
      })

/** Written once the data is in: the server answers seconds before the accounts exist. Holds the account
 *  a browser is signed in as, `c` where the real library is, `b` elsewhere. */
export const readyFile = (space: number) => join(SPACES, String(space), 'ready')
