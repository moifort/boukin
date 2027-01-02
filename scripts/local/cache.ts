import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

const walk = (root: string, dir: string, ignore: (rel: string) => boolean, out: string[]) => {
  if (!existsSync(dir)) return
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const full = join(dir, entry.name)
    const rel = relative(root, full)
    if (ignore(rel)) continue
    if (entry.isDirectory()) walk(root, full, ignore, out)
    else if (entry.isFile()) out.push(rel)
  }
}

const hashFiles = (root: string, rels: string[]) => {
  const hash = createHash('sha256')
  for (const rel of rels) {
    const full = join(root, rel)
    hash.update(rel)
    hash.update('\0')
    if (existsSync(full)) hash.update(readFileSync(full))
    hash.update('\0')
  }
  return hash
}

/** Content hash of every input to the local server build (`scripts/local/build.ts`). */
export const serverBuildKey = (root: string): string => {
  const files: string[] = []
  walk(
    root,
    join(root, 'server'),
    (rel) => rel.endsWith('.test.ts') || rel === 'server/system/changelog-content.ts',
    files,
  )
  walk(root, join(root, 'public'), () => false, files)
  files.push(
    'CHANGELOG.md',
    'CHANGELOG.fr.md',
    'CHANGELOG.de.md',
    'CHANGELOG.es.md',
    'CHANGELOG.it.md',
    'CHANGELOG.pt.md',
    'nitro.config.ts',
    'package.json',
    'bun.lock',
    'scripts/generate-changelog-asset.ts',
    'scripts/local/build.ts',
  )
  return hashFiles(root, files).digest('hex').slice(0, 16)
}

/** Today's local date (`YYYY-MM-DD`): `e2e-seed.ts` writes dates relative to today. */
export const localDay = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

/** Content hash of the emulator snapshot: invalidates each day or when seed/library inputs change. */
export const snapshotKey = ({
  root,
  projectId,
  library,
  day = localDay(),
}: {
  root: string
  projectId: string
  library: string | undefined
  day?: string
}): string => {
  const hash = hashFiles(root, [
    'scripts/e2e-seed.ts',
    'scripts/e2e-owner.ts',
    'scripts/e2e-owner-load.ts',
    'scripts/local/load.ts',
    'scripts/local/emulators.ts',
    'android/e2e/assets/cover.jpg',
  ])
  hash.update(`day:${day}\0project:${projectId}\0`)
  if (library && existsSync(library)) {
    const { size, mtimeMs } = statSync(library)
    hash.update(`library:${library}:${size}:${Math.trunc(mtimeMs)}\0`)
  } else {
    hash.update('library:none\0')
  }
  return hash.digest('hex').slice(0, 16)
}

/** Keep at most `keep` most recently modified entries in `dir`, never removing `exclude`. */
export const pruneOldEntries = (dir: string, keep: number, exclude?: string) => {
  if (!existsSync(dir)) return
  const entries = readdirSync(dir)
    .flatMap((name) => {
      const full = join(dir, name)
      // Another start may drop it meanwhile.
      const mtimeMs = statSync(full, { throwIfNoEntry: false })?.mtimeMs
      return mtimeMs === undefined ? [] : [{ name, full, mtimeMs }]
    })
    // One being made is left alone; one left by a start that was killed goes after an hour.
    .filter(({ name, mtimeMs }) => !name.includes('.tmp-') || Date.now() - mtimeMs > 3_600_000)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
  let kept = 0
  for (const entry of entries) {
    if (!entry.name.includes('.tmp-') && (entry.name === exclude || kept < keep)) {
      kept += 1
      continue
    }
    rmSync(entry.full, { recursive: true, force: true })
  }
}

/** What `make` writes, made once and kept under `folder`: whole or not at all, whoever else makes the
 *  same one meanwhile. Says whether it was already there. */
export const keptAt = async (
  folder: string,
  keep: number,
  make: (staging: string) => Promise<void>,
): Promise<boolean> => {
  if (existsSync(folder)) return true
  const parent = dirname(folder)
  mkdirSync(parent, { recursive: true })
  const staging = mkdtempSync(`${folder}.tmp-`)
  try {
    await make(staging)
    try {
      renameSync(staging, folder)
    } catch (error) {
      // Another start made the same one first: it is as good.
      if (!existsSync(folder)) throw error
    }
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
  pruneOldEntries(parent, keep, basename(folder))
  return false
}
