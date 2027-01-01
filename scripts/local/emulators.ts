/**
 * The Auth and Firestore emulators of the local stack (scripts/local.ts), started directly rather than
 * through the Firebase CLI, which takes 7 seconds to load before it starts either. The first start on a
 * machine prepares them, once per version: the Auth emulator taken out of firebase-tools and compiled
 * into one file, the Firestore one downloaded.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { OnResolveArgs } from 'bun'
import { keptAt } from './cache'
import { type Ports, SPACES } from './space'

/** The version the night's suites run on (scripts/e2e.sh). */
const FIREBASE_TOOLS = '15.40.0'
export const PROJECT_ID = 'demo-shiori'

const AUTH_ENTRY = `
const { createApp } = require('firebase-tools/lib/emulator/auth/server.js')
const [project, port] = process.argv.slice(2)
createApp(project, 0).then((app) => app.listen(Number(port), '0.0.0.0'))
`

const OLDEST_JAVA = 25

/** The version `java -version` says, `21.0.13` or the `1.8.0` of before. */
export const javaVersionIn = (said: string): number =>
  Number(said.match(/version "(?:1\.)?(\d+)/)?.[1] ?? 0)

/** Where a recent enough Java is. macOS ships a `java` that only prints an error, and `JAVA_HOME` may
 *  name an older one, kept for another tool. */
export const javaFolder = (): string => {
  const inPath = Bun.which('java')
  const folders = [
    ...(process.env.JAVA_HOME ? [join(process.env.JAVA_HOME, 'bin')] : []),
    ...(inPath ? [dirname(inPath)] : []),
    // Where the home server keeps its own, as its containers and as itself.
    '/opt/outils/jre25/bin',
    '/srv/appdata/t3/outils/jre25/bin',
    ...['/opt/homebrew/opt', '/usr/local/opt'].flatMap((brew) =>
      [`openjdk@${OLDEST_JAVA}`, 'openjdk'].map((name) => join(brew, name, 'bin')),
    ),
  ]
  const found = folders.find((folder) => {
    const java = join(folder, 'java')
    if (!existsSync(java)) return false
    const { stderr } = Bun.spawnSync([java, '-version'], { stdio: ['ignore', 'ignore', 'pipe'] })
    return javaVersionIn(stderr.toString()) >= OLDEST_JAVA
  })
  if (!found)
    throw new Error(
      `the Firestore emulator needs Java ${OLDEST_JAVA} or later: brew install openjdk@${OLDEST_JAVA}`,
    )
  return found
}

const run = (command: string[], cwd: string) => {
  const { success, stdout, stderr } = Bun.spawnSync(command, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (!success) throw new Error(`${command.join(' ')}:\n${stderr}`)
  return stdout.toString().trim()
}

const prepareTools = async (staging: string) => {
  writeFileSync(join(staging, 'package.json'), '{}')
  writeFileSync(join(staging, 'entry.cjs'), AUTH_ENTRY)
  // Without its scripts: they build `re2`, an optional native package the emulators do without.
  run(['bun', 'add', '--ignore-scripts', '--exact', `firebase-tools@${FIREBASE_TOOLS}`], staging)
  const built = await Bun.build({
    entrypoints: [join(staging, 'entry.cjs')],
    outdir: staging,
    naming: 'auth.js',
    target: 'bun',
    format: 'cjs',
    bytecode: true,
    throw: false,
    plugins: [
      {
        name: 'without-native-files',
        setup(build) {
          build.onResolve({ filter: /\/re2\.node$/ }, ({ path }: OnResolveArgs) => ({
            path,
            namespace: 'native',
          }))
          build.onLoad({ filter: /.*/, namespace: 'native' }, () => ({
            contents: 'module.exports = {}',
            loader: 'js',
          }))
        },
      },
    ],
  })
  if (!built.success) throw new Error(built.logs.map(String).join('\n'))
  const { downloadPath, opts } = JSON.parse(
    run(
      [
        'bun',
        '-p',
        "JSON.stringify(require('firebase-tools/lib/emulator/downloadableEmulators.js').getDownloadDetails('firestore'))",
      ],
      staging,
    ),
  ) as { downloadPath: string; opts: { remoteUrl: string; expectedChecksumSHA256: string } }
  // The night's suites have it already where they run.
  const downloaded = async () => {
    const response = await fetch(opts.remoteUrl, { signal: AbortSignal.timeout(300_000) })
    if (!response.ok) throw new Error(`${opts.remoteUrl}: ${response.status}`)
    return response.bytes()
  }
  const jar = existsSync(downloadPath) ? await Bun.file(downloadPath).bytes() : await downloaded()
  if (new Bun.SHA256().update(jar).digest('hex') !== opts.expectedChecksumSHA256)
    throw new Error('the Firestore emulator is not the one firebase-tools expects')
  writeFileSync(join(staging, 'firestore.jar'), jar)
  rmSync(join(staging, 'node_modules'), { recursive: true })
}

/** The commands of both emulators, prepared if this machine never ran them. */
export const emulatorCommands = async (ports: Ports, snapshot: string | undefined) => {
  const folder = join(SPACES, 'tools', `firebase-${FIREBASE_TOOLS}-bun-${Bun.version}`)
  await keptAt(folder, 1, (staging) => {
    console.log('==> Preparing the emulators, once on this machine')
    return prepareTools(staging)
  })
  return {
    auth: ['bun', '--no-env-file', join(folder, 'auth.js'), PROJECT_ID, String(ports.auth)],
    firestore: [
      'java',
      // Its classes as a previous run left them in memory: 2 seconds to start instead of 5. The
      // first run writes the archive when it stops, one per space: two that stop together would write over
      // each other.
      '-XX:+AutoCreateSharedArchive',
      `-XX:SharedArchiveFile=${join(folder, `firestore-${ports.firestore}.jsa`)}`,
      '-XX:+UseSerialGC',
      '-XX:TieredStopAtLevel=1',
      '-Duser.language=en',
      '-jar',
      join(folder, 'firestore.jar'),
      ...['--host', '127.0.0.1'],
      ...['--port', String(ports.firestore)],
      ...['--websocket_port', String(ports.websocket)],
      ...['--project_id', PROJECT_ID],
      ...(snapshot
        ? ['--seed_from_export', join(snapshot, 'firestore', 'firestore.overall_export_metadata')]
        : []),
    ],
  }
}

const asOwner = async (url: string, body?: string) => {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body,
    signal: AbortSignal.timeout(120_000),
  })
  if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`)
  return response.text()
}
const accountsAt = ({ auth }: Ports) =>
  `http://127.0.0.1:${auth}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts`

/** Firestore reads the documents of its snapshot at the first request only, for 3 seconds: asked at
 *  once, while the rest still starts. */
export const loadDocuments = (ports: Ports) =>
  asOwner(
    `http://127.0.0.1:${ports.firestore}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users`,
  )

/** The accounts of a snapshot. */
export const loadAccounts = (ports: Ports, snapshot: string) =>
  asOwner(`${accountsAt(ports)}:batchCreate`, readFileSync(join(snapshot, 'accounts.json'), 'utf8'))

/** What both emulators hold, written to `folder`. */
export const exportTo = async (ports: Ports, folder: string) => {
  mkdirSync(folder, { recursive: true })
  await asOwner(
    `http://127.0.0.1:${ports.firestore}/emulator/v1/projects/${PROJECT_ID}:export`,
    JSON.stringify({
      database: `projects/${PROJECT_ID}/databases/(default)`,
      export_directory: folder,
      export_name: 'firestore',
    }),
  )
  writeFileSync(
    join(folder, 'accounts.json'),
    await asOwner(`${accountsAt(ports)}:batchGet?maxResults=-1`),
  )
}
