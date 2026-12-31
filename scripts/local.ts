#!/usr/bin/env bun
/**
 * The whole of Boukin on this machine, for whoever writes or tries a change: the server of this
 * checkout, its own emptied-at-the-end Firestore and Auth, several accounts, a real library when the
 * host has its copy, and simulated models. Nothing reaches production, nothing is billed. Several run
 * side by side, each on its own ports with its own data (docs/local-server.md).
 *
 *   bun run local                      # until Ctrl-C, two hours at most
 *   bun run local '<command>'          # the command, then stops with its exit code
 *   bun run local --ai slow            # normal, slow, down, garbled, refused
 *   bun run local --rebuild            # the server of this checkout, its data kept
 *   bun run local --hours 8            # longer
 *   bun run local --site               # the permanent site of `main`, on the fixed ports
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { AI_MODES, isAiMode, startAi } from './local/ai'
import { buildServer } from './local/build'
import { keptAt, snapshotKey } from './local/cache'
import {
  emulatorCommands,
  exportTo,
  javaFolder,
  loadAccounts,
  loadDocuments,
  PROJECT_ID,
} from './local/emulators'
import { accountsTable, portsOf, readyFile, SITE, spaceOf, SPACES } from './local/space'

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    ai: { type: 'string', default: 'normal' },
    hours: { type: 'string', default: '2' },
    site: { type: 'boolean', default: false },
    rebuild: { type: 'boolean', default: false },
  },
})
const [command] = positionals
const mode = values.ai
if (!isAiMode(mode)) throw new Error(`--ai: ${AI_MODES.join(', ')}`)
const hours = Number(values.hours)
if (!(hours > 0 && hours <= 24)) throw new Error('--hours: up to 24')

const ROOT = join(import.meta.dir, '..')

const answers = async (url: string) =>
  (
    await fetch(url, {
      headers: { 'apollo-require-preflight': 'true' },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined)
  )?.ok === true
/** Asked rather than `/app-config` alone: the whole server is loaded, and the first reader waits for
 *  nothing. */
const graphql = (port: number) => `http://127.0.0.1:${port}/graphql?query=%7B__typename%7D`

/** The running server of this checkout replaced by a new build of it, in 4 seconds, the last of them
 *  without an answer. A failed build leaves the running one alone. */
const rebuild = async () => {
  const running = spaceOf(ROOT)
  if (running === undefined)
    throw new Error('no local server runs from this checkout: bun run local')
  if (!existsSync(readyFile(running)))
    throw new Error('the local server of this checkout is still starting')
  const folder = join(SPACES, String(running))
  const server = join(folder, 'server')
  await buildServer(ROOT, `${server}.next`)
  rmSync(server, { recursive: true, force: true })
  renameSync(`${server}.next`, server)
  writeFileSync(`${server}.restart`, '')
  process.kill(Number(readFileSync(`${server}.pid`, 'utf8')), 'SIGTERM')
  const since = Date.now()
  // The marker goes when the old server is gone: what answers after that is the new one.
  while (existsSync(`${server}.restart`) || !(await answers(graphql(portsOf(running).server)))) {
    if (Date.now() - since > 30_000)
      throw new Error(`the new server does not answer: see ${folder}/server.log`)
    await Bun.sleep(50)
  }
  console.log('==> LOCAL SERVER REBUILT, its data kept')
}
if (values.rebuild) {
  await rebuild()
  process.exit(0)
}

// What one stack takes, twice over: refused when the machine would start swapping.
const NEEDED_MB = 1_000
const availableMb = () => {
  if (!existsSync('/proc/meminfo')) return Number.POSITIVE_INFINITY
  const [, kb] = readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m) ?? []
  return Number(kb) / 1024
}
if (availableMb() < NEEDED_MB)
  throw new Error(
    `${Math.round(availableMb())} MB free, ${NEEDED_MB} needed: stop another local server first (pgrep -af scripts/local.ts)`,
  )

const isFreeOn = (address: string, port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, address, () => probe.close(() => resolve(true)))
  })
/** On both: macOS gives every address of a port whose loopback alone is held. */
const isFree = async (port: number) =>
  (await isFreeOn('127.0.0.1', port)) && (await isFreeOn('0.0.0.0', port))

const java = javaFolder()

/** The first space whose ports are all free. Its simulator is started at once: the port it takes is
 *  what tells the next `bun run local`, started a second later, that the space is held. */
const takeSpace = async () => {
  for (const space of values.site ? [SITE] : [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const ports = portsOf(space)
    const free = await Promise.all(Object.values(ports).map(isFree))
    if (free.includes(false)) continue
    try {
      return { space, ports, ai: startAi(ports.ai, mode) }
    } catch {
      // Taken in between.
    }
  }
  throw new Error('no free space: every port is held (pgrep -af scripts/local.ts)')
}
const { space, ports, ai } = await takeSpace()

const folder = join(SPACES, String(space))
rmSync(folder, { recursive: true, force: true })
mkdirSync(folder, { recursive: true })
writeFileSync(join(folder, 'pid'), String(process.pid))
writeFileSync(join(folder, 'checkout'), ROOT)
// The task's data directory, as the host and as its containers see it.
const LIBRARIES = [
  process.env.LOCAL_LIBRARY,
  join(homedir(), '.claude/taches-donnees/shiori-e2e-android/owner-library.json.gz'),
  '/srv/appdata/t3/home/.claude/taches-donnees/shiori-e2e-android/owner-library.json.gz',
]
const library = LIBRARIES.find((path) => path && existsSync(path))

const host =
  Object.values(networkInterfaces())
    .flat()
    .find((address) => address?.family === 'IPv4' && address.address.startsWith('192.168.'))
    ?.address ?? '127.0.0.1'

// Nothing else of the shell nor of a `.env` reaches the server, the seed or the emulators: the same
// server for everyone, and never a real key, whatever its name.
const KEPT = ['HOME', 'USER', 'LANG', 'LC_ALL', 'TZ', 'TERM']
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => KEPT.includes(name))),
  PATH: [java, process.env.PATH].filter(Boolean).join(':'),
  TMPDIR: folder,
  GCLOUD_PROJECT: PROJECT_ID,
  GOOGLE_CLOUD_PROJECT: PROJECT_ID,
  FIRESTORE_EMULATOR_HOST: `127.0.0.1:${ports.firestore}`,
  FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${ports.auth}`,
  LOCAL_SPACE: String(space),
  E2E_NITRO_PORT: String(ports.server),
  LOCAL_SERVER_URL: `http://127.0.0.1:${ports.server}`,
  LOCAL_AI_URL: `http://127.0.0.1:${ports.ai}`,
}
const PREMIUM = ['a', 'a+ios', 'b', 'c'].map((reader) => `shiori.e2e.${reader}@gmail.com`)
const serverEnv = {
  PORT: String(ports.server),
  NITRO_GOOGLE_API_KEY: 'simulated',
  NITRO_ANTHROPIC_API_KEY: 'simulated',
  NITRO_AI_SIMULATOR_URL: `http://127.0.0.1:${ports.ai}`,
  NITRO_DEV_USER_ID: library ? 'e2e-c' : 'e2e-b',
  NITRO_PUBLIC_BASE_URL: `http://${host}:${ports.server}`,
  // E2E-D has no subscription: the wall is what it sees.
  NITRO_TEST_USER_EMAILS: [...PREMIUM, 'shiori.e2e.d@gmail.com'].join(','),
  NITRO_PREMIUM_USER_EMAILS: PREMIUM.join(','),
}

const processes = new Set<Bun.Subprocess>()
const end = Promise.withResolvers<number>()
let isStopping = false
/** Each in a group of its own, ended whole by `stop`, and by the system should this script be killed. */
const start = (
  command: string[],
  options: { log?: string; env?: Record<string, string | undefined> } = {},
) => {
  // What is still being prepared when the stack stops starts nothing that nobody would end.
  if (isStopping) throw new Error('stopped')
  const out = options.log ? openSync(join(folder, `${options.log}.log`), 'a') : 'inherit'
  const child = Bun.spawn(
    [...(Bun.which('setpriv') ? ['setpriv', '--pdeathsig', 'TERM'] : []), ...command],
    {
      cwd: ROOT,
      detached: true,
      env: { ...env, ...options.env },
      stdio: ['ignore', out, out],
    },
  )
  if (typeof out === 'number') closeSync(out)
  processes.add(child)
  void child.exited.then(() => processes.delete(child))
  return child
}
const stop = (status: number) => {
  isStopping = true
  end.resolve(status)
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => stop(command ? 143 : 0))
/** What must last as long as the stack: its end is the stack's. */
const lasting = async (name: string, child: Bun.Subprocess) => {
  const status = await child.exited
  if (isStopping) return
  console.error(`error: ${name} ended (exit ${status}): see ${join(folder, `${name}.log`)}`)
  stop(1)
}
const answering = async (name: string, url: string) => {
  const since = Date.now()
  while (!isStopping && !(await answers(url))) {
    if (Date.now() - since > 60_000)
      throw new Error(`${name} does not answer: see ${join(folder, `${name}.log`)}`)
    await Bun.sleep(25)
  }
}
/** One step of the first start of the day. */
const step = async (...script: string[]) => {
  if ((await start(['bun', '--no-env-file', ...script]).exited) !== 0 && !isStopping)
    throw new Error(`${script[0]} failed`)
}

const snapshot = join(
  SPACES,
  'snapshots',
  snapshotKey({ root: ROOT, projectId: PROJECT_ID, library }),
)
const hasSnapshot = existsSync(snapshot)

const startEmulators = async () => {
  const emulators = await emulatorCommands(ports, hasSnapshot ? snapshot : undefined)
  void lasting('firestore', start(emulators.firestore, { log: 'firestore' }))
  void lasting('auth', start(emulators.auth, { log: 'auth' }))
  await Promise.all([
    answering('firestore', `http://127.0.0.1:${ports.firestore}/`).then(() =>
      isStopping ? undefined : loadDocuments(ports),
    ),
    answering('auth', `http://127.0.0.1:${ports.auth}/`).then(() =>
      hasSnapshot && !isStopping ? loadAccounts(ports, snapshot) : undefined,
    ),
  ])
  if (hasSnapshot) return
  console.log('==> First start of the day: writing its data')
  await step('scripts/e2e-seed.ts')
  if (library) await step('scripts/e2e-owner-load.ts', library)
  await step('scripts/local/load.ts')
  if (!isStopping) await keptAt(snapshot, 2, (staging) => exportTo(ports, staging))
}

const startServer = async () => {
  const server = join(folder, 'server')
  const { cached } = await buildServer(ROOT, server)
  if (!cached) console.log('==> Server compiled')
  const serve = async () => {
    do {
      // Put there by `--rebuild`, a new build in place: started again, its data kept.
      rmSync(`${server}.restart`, { force: true })
      const child = start(['bun', '--no-env-file', join(server, 'server/index.mjs')], {
        log: 'server',
        env: serverEnv,
      })
      writeFileSync(`${server}.pid`, String(child.pid))
      await child.exited
    } while (existsSync(`${server}.restart`) && !isStopping)
    if (isStopping) return
    console.error(`error: the server ended: see ${join(folder, 'server.log')}`)
    stop(1)
  }
  const serving = serve()
  await Promise.race([answering('server', `http://127.0.0.1:${ports.server}/app-config`), serving])
  // Refused, but the schema and Firebase are loaded while the emulators still start.
  await fetch(graphql(ports.server), {
    headers: { authorization: 'Bearer none' },
    signal: AbortSignal.timeout(30_000),
  }).catch(() => undefined)
}

const up = async () => {
  await Promise.all([startEmulators(), startServer()])
  await answering('server', graphql(ports.server))
  if (isStopping) return
  writeFileSync(readyFile(space), library ? 'c' : 'b')
  console.log(
    accountsTable({
      host,
      ports,
      serverLog: join(folder, 'server.log'),
      hasLibrary: Boolean(library),
    }),
  )
  // The person's own command has the whole of their shell.
  if (command)
    return stop(await start(['bash', '-c', command], { env: { ...process.env, ...env } }).exited)
  if (!values.site)
    setTimeout(() => {
      console.log(`stopped after ${hours} h (--hours for longer)`)
      stop(0)
    }, hours * 3_600_000)
}
const starting = up().catch((error: unknown) => {
  if (isStopping) return
  console.error(`error: ${error instanceof Error ? error.message : error}`)
  stop(1)
})

const status = await end.promise
rmSync(join(folder, 'checkout'), { force: true })
rmSync(readyFile(space), { force: true })
const signalAll = (signal: 'SIGTERM' | 'SIGKILL') => {
  for (const { pid } of processes)
    try {
      process.kill(-pid, signal)
    } catch {
      // Already gone.
    }
}
signalAll('SIGTERM')
// What was being made is ended by its own code, which leaves nothing half written behind.
await Promise.race([
  Promise.all([starting, ...[...processes].map(({ exited }) => exited)]),
  Bun.sleep(10_000),
])
signalAll('SIGKILL')
await ai.stop(true)
process.exit(status)
