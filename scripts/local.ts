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
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { AI_MODES, isAiMode, startAi } from './local/ai'
import { buildServer } from './local/build'
import { snapshotKey } from './local/cache'
import { accountsTable, portsOf, SITE, spaceOf, SPACES } from './local/space'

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

const ROOT = join(import.meta.dir, '..')

/** The running server of this checkout replaced by a new build of it: ~18 s, then a
 *  second without an answer. A failed build leaves the running one alone. */
const rebuild = async () => {
  const running = spaceOf(ROOT)
  if (running === undefined)
    throw new Error('no local server runs from this checkout: bun run local')
  const folder = join(SPACES, String(running))
  const [server, next, old] = ['server', 'next', 'old'].map((name) => join(folder, name))
  if (!server || !next || !old) throw new Error('unreachable')
  rmSync(next, { recursive: true, force: true })
  await buildServer(ROOT, next)
  renameSync(server, old)
  renameSync(next, server)
  writeFileSync(`${server}.restart`, '')
  process.kill(Number(readFileSync(`${server}.pid`, 'utf8')), 'SIGTERM')
  const answers = async () => {
    const answer = await fetch(`http://127.0.0.1:${portsOf(running).server}/app-config`).catch(
      () => undefined,
    )
    return answer?.ok && !existsSync(`${server}.restart`)
  }
  for (let second = 0; !(await answers()); second += 1) {
    if (second === 30) throw new Error(`the new server does not answer: see ${folder}/server.log`)
    await Bun.sleep(1_000)
  }
  rmSync(old, { recursive: true, force: true })
  console.log('==> LOCAL SERVER REBUILT, its data kept')
}
if (values.rebuild) {
  await rebuild()
  process.exit(0)
}

// One stack takes about 850 MB, and the build of its server 1 GB for a minute: refused when the
// machine would start swapping.
const NEEDED_MB = 1_500
const availableMb = () => {
  if (!existsSync('/proc/meminfo')) return Number.POSITIVE_INFINITY
  const [, kb] = readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m) ?? []
  return Number(kb) / 1024
}
if (availableMb() < NEEDED_MB)
  throw new Error(
    `${Math.round(availableMb())} MB free, ${NEEDED_MB} needed: stop another local server first (pgrep -af scripts/local.ts)`,
  )

const isFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, '0.0.0.0', () => probe.close(() => resolve(true)))
  })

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
writeFileSync(join(folder, 'checkout'), ROOT)
const firebaseConfig = join(folder, 'firebase.json')
writeFileSync(
  firebaseConfig,
  JSON.stringify({
    emulators: {
      // Reached by the simulators of the Mac and the phones; Firestore only by the server.
      auth: { port: ports.auth, host: '0.0.0.0' },
      firestore: { port: ports.firestore, websocketPort: ports.websocket },
      hub: { port: ports.hub },
      logging: { port: ports.logging },
      ui: { enabled: false },
    },
  }),
)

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
const serverLog = join(folder, 'server.log')
const ready = join(folder, 'ready')
writeFileSync(ready, accountsTable({ host, ports, serverLog, hasLibrary: library !== undefined }))

const PROJECT_ID = 'demo-shiori'
const snapshotDir = join(
  SPACES,
  'snapshots',
  snapshotKey({ root: ROOT, projectId: PROJECT_ID, library }),
)
const hasSnapshot = existsSync(join(snapshotDir, 'firebase-export-metadata.json'))

const steps = hasSnapshot
  ? [`cat '${ready}'`]
  : [
      ...(library ? [`bun scripts/e2e-owner-load.ts '${library}'`] : []),
      'bun scripts/local/load.ts',
      `bun scripts/local/save-snapshot.ts ${ports.hub} '${snapshotDir}'`,
      `cat '${ready}'`,
    ]
// `bash -c`, the command being the caller's own words.
writeFileSync(
  join(folder, 'run.sh'),
  `set -e\n${steps.join('\n')}\nset +e\n${command ?? 'sleep infinity'}\n`,
)

// Build the server in parallel with starting the Firebase emulators so the two overlap.
const builtServer = join(folder, 'server')
const buildMarker = join(folder, 'build')
console.log(
  `==> Starting local stack for ${ROOT} (build + emulators in parallel${hasSnapshot ? ', cached snapshot' : ''})`,
)
const buildPromise = buildServer(ROOT, builtServer)
  .then(({ cached }) => {
    console.log(`==> Server build ready (${cached ? 'cached' : 'compiled'})`)
    writeFileSync(`${buildMarker}.ok`, '')
  })
  .catch((error: unknown) => {
    writeFileSync(
      `${buildMarker}.err`,
      String(error instanceof Error ? (error.stack ?? error.message) : error),
    )
  })

const stack = Bun.spawn(['bash', 'scripts/e2e.sh'], {
  cwd: ROOT,
  detached: true,
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    TMPDIR: folder,
    E2E_PROJECT_ID: PROJECT_ID,
    E2E_NITRO_PORT: String(ports.server),
    E2E_AUTH_PORT: String(ports.auth),
    E2E_FIRESTORE_PORT: String(ports.firestore),
    E2E_FIREBASE_CONFIG: firebaseConfig,
    E2E_BUILT_SERVER: builtServer,
    E2E_BUILD_MARKER: buildMarker,
    E2E_SKIP_CHECK: '1',
    ...(hasSnapshot ? { E2E_FIREBASE_IMPORT: snapshotDir, E2E_SKIP_SEED: '1' } : {}),
    E2E_AI_SIMULATOR_URL: `http://127.0.0.1:${ports.ai}`,
    E2E_DEV_USER_ID: library ? 'e2e-c' : 'e2e-b',
    E2E_PUBLIC_URL: `http://${host}:${ports.server}`,
    E2E_SERVER_LOG: serverLog,
    E2E_COMMAND: `bash '${join(folder, 'run.sh')}'`,
    LOCAL_SERVER_URL: `http://127.0.0.1:${ports.server}`,
    LOCAL_AI_URL: `http://127.0.0.1:${ports.ai}`,
  },
})

// The whole group: a server left behind would hold its gigabyte and its ports.
const stop = () => {
  try {
    process.kill(-stack.pid, 'SIGTERM')
  } catch {
    // Already gone.
  }
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, stop)
if (!values.site && !command)
  setTimeout(
    () => {
      console.log(`stopped after ${values.hours} h (--hours for longer)`)
      stop()
    },
    Number(values.hours) * 3_600_000,
  ).unref()

const [status] = await Promise.all([stack.exited, buildPromise])
rmSync(join(folder, 'checkout'), { force: true })
await ai.stop(true)
process.exit(command ? status : 0)
