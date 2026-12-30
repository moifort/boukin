/**
 * The server compiled for the local stack (scripts/local.ts): the Bun bundle, with the
 * development-only parts kept in (the simulated models, the sign-in of a browser). It skips
 * minification, source maps, tree-shaking and node_modules tracing/copying (resolving packages
 * through a symlink to the checkout's own node_modules), cutting a cold build from ~55 s to ~18 s
 * and caching the bundle by content hash (< 0.1 s on a cache hit). Written here rather than in
 * `nitro.config.ts`, so that no setting of the production build is ever affected.
 */
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { build, copyPublicAssets, createNitro, prepare } from 'nitropack/core'
import { pruneOldEntries, serverBuildKey } from './cache'
import { SPACES } from './space'

const linkModules = (root: string, folder: string) => {
  const target = join(folder, 'server', 'node_modules')
  rmSync(target, { recursive: true, force: true })
  symlinkSync(join(root, 'node_modules'), target)
}

export const buildServer = async (root: string, folder: string): Promise<{ cached: boolean }> => {
  const key = serverBuildKey(root)
  const buildsDir = join(SPACES, 'builds')
  const cachedDir = join(buildsDir, key)

  if (existsSync(join(cachedDir, 'server', 'index.mjs'))) {
    rmSync(folder, { recursive: true, force: true })
    cpSync(cachedDir, folder, { recursive: true })
    linkModules(root, folder)
    return { cached: true }
  }

  const assets = Bun.spawnSync(['bun', 'run', 'generate:assets'], { cwd: root, stderr: 'inherit' })
  if (!assets.success) throw new Error('the assets of the server were not generated')

  mkdirSync(buildsDir, { recursive: true })
  const staging = `${cachedDir}.tmp-${process.pid}-${Date.now()}`
  rmSync(staging, { recursive: true, force: true })

  const nitro = await createNitro({
    rootDir: root,
    dev: false,
    preset: 'bun',
    logLevel: 1,
    minify: false,
    sourceMap: false,
    replace: { 'import.meta.dev': 'true' },
    output: { dir: staging },
  })
  // Override nitro.config.ts's prod-only externals/treeshake (defu merges arrays in createNitro).
  nitro.options.externals = {
    ...nitro.options.externals,
    trace: false,
    external: [/.*/],
    inline: [],
  }
  if (nitro.options.rollupConfig) nitro.options.rollupConfig.treeshake = false
  await prepare(nitro)
  await copyPublicAssets(nitro)
  await build(nitro)
  await nitro.close()

  try {
    renameSync(staging, cachedDir)
  } catch {
    // Another space built the same key concurrently.
    rmSync(staging, { recursive: true, force: true })
  }
  pruneOldEntries(buildsDir, 3, key)

  rmSync(folder, { recursive: true, force: true })
  cpSync(cachedDir, folder, { recursive: true })
  linkModules(root, folder)
  return { cached: false }
}
