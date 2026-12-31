/**
 * The server compiled for the local stack (scripts/local.ts): the preset, the routes and the plugins
 * of the production build, with the development-only parts kept in (the simulated models, the sign-in
 * of a browser). Nitro prepares it and Bun assembles it, in 4 seconds where Rollup takes 19: Nitro's
 * own transforms are applied file by file, and the packages are left in the checkout's `node_modules`.
 * Kept by content, so an unchanged server is not compiled again. Written here rather than in
 * `nitro.config.ts`, so that no setting of the production build is ever affected.
 */
import { cpSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import type { BunPlugin, OnLoadArgs, OnResolveArgs } from 'bun'
import type { Nitro } from 'nitropack/types'
import { keptAt, serverBuildKey } from './cache'
import { SPACES } from './space'

/** What is used of a Rollup plugin. */
type Transform = (this: object, code: string, id: string) => unknown
type NitroPlugin = {
  name: string
  resolveId?: (id: string, importer?: string) => string | null | undefined
  load?: (id: string) => Promise<{ code: string } | null | undefined>
  transform?: Transform | { handler: Transform }
}

const VIRTUAL = '\0virtual:'

/** Nitro's Rollup plugins, played in Bun's bundler. */
const nitroIn = (plugins: NitroPlugin[], nitro: Nitro) => {
  const { srcDir: sources, rootDir } = nitro.options
  const runtime = join(rootDir, 'node_modules/nitropack/dist/runtime')
  const aliases: [RegExp, string][] = [
    [/^~\//, `${sources}/`],
    [/^#internal\/nitro\/?/, `${runtime}/`],
    [/^nitro(pack)?\/runtime\/?/, `${runtime}/`],
  ]
  const virtuals = plugins.filter(({ name }) => name === 'virtual')
  const replace = plugins.find(({ name }) => name === 'replace')?.transform
  if (!replace || !nitro.unimport)
    throw new Error('Nitro no longer works as scripts/local/build.ts expects')
  const constants = typeof replace === 'function' ? replace : replace.handler
  const transformed = async (code: string, id: string) => {
    // What the server uses without importing it (`defineEventHandler`, `getApollo`).
    const imported = id.startsWith(runtime)
      ? code
      : ((await nitro.unimport?.injectImports(code, id))?.code ?? code)
    const replaced = await constants.call({}, imported, id)
    return typeof replaced === 'string'
      ? replaced
      : ((replaced as { code?: string } | null | undefined)?.code ?? imported)
  }

  return {
    name: 'nitro',
    setup(build) {
      build.onResolve({ filter: /.*/ }, ({ path, importer, namespace, kind }: OnResolveArgs) => {
        if (kind === 'entry-point-build') return { path }
        const isVirtual = namespace === 'virtual'
        for (const { resolveId } of virtuals) {
          const id = resolveId?.(path, isVirtual ? VIRTUAL + importer : importer)
          if (id) return { path: id.slice(VIRTUAL.length), namespace: 'virtual' }
        }
        const [pattern, folder] = aliases.find(([alias]) => alias.test(path)) ?? []
        const wanted = pattern && folder ? path.replace(pattern, folder) : path
        const file = wanted.startsWith('.')
          ? join(isVirtual ? sources : dirname(importer), wanted)
          : wanted
        if (!file.startsWith('/')) return { path: file, external: true }
        const found = Bun.resolveSync(file, sources)
        return {
          path: found,
          external: found.includes('/node_modules/') && !found.startsWith(runtime),
        }
      })
      build.onLoad({ filter: /.*/, namespace: 'virtual' }, async ({ path }: OnLoadArgs) => {
        for (const { load } of virtuals) {
          const loaded = await load?.(VIRTUAL + path)
          if (loaded)
            return { contents: await transformed(loaded.code, `${path}.mjs`), loader: 'ts' }
        }
        throw new Error(`nothing makes ${path}`)
      })
      build.onLoad({ filter: /\.(ts|mjs|js)$/ }, async ({ path }: OnLoadArgs) => ({
        contents: await transformed(await Bun.file(path).text(), path),
        loader: extname(path) === '.ts' ? 'ts' : 'js',
      }))
    },
  } satisfies BunPlugin
}

const compile = async (root: string, target: string) => {
  // Loaded here: half a second an unchanged server does without.
  const { copyPublicAssets, createNitro, prepare, scanHandlers } = await import('nitropack/core')
  const { getRollupConfig } = await import('nitropack/rollup')
  const assets = Bun.spawnSync(['bun', 'run', 'generate:assets'], { cwd: root, stderr: 'inherit' })
  if (!assets.success) throw new Error('the assets of the server were not generated')

  const nitro = await createNitro({
    rootDir: root,
    dev: false,
    preset: 'bun',
    logLevel: 1,
    minify: false,
    sourceMap: false,
    replace: { 'import.meta.dev': 'true' },
    output: { dir: target },
  })
  await prepare(nitro)
  await copyPublicAssets(nitro)
  await scanHandlers(nitro)
  const { input, plugins } = getRollupConfig(nitro)
  const result = await Bun.build({
    entrypoints: [Bun.resolveSync(String(input), root)],
    outdir: join(target, 'server'),
    naming: { entry: 'index.mjs', chunk: 'chunks/[name]-[hash].mjs' },
    target: 'bun',
    format: 'esm',
    splitting: true,
    throw: false,
    // What Nitro's own bundle starts with.
    banner:
      'globalThis._importMeta_ = globalThis._importMeta_ || { url: import.meta.url, env: process.env };',
    plugins: [nitroIn([plugins].flat(3).filter(Boolean) as NitroPlugin[], nitro)],
  })
  await nitro.close()
  if (!result.success)
    throw new Error(`the server does not compile:\n${result.logs.map(String).join('\n')}`)
}

export const buildServer = async (root: string, folder: string): Promise<{ cached: boolean }> => {
  const kept = join(SPACES, 'builds', serverBuildKey(root))
  const cached = await keptAt(kept, 3, (staging) => compile(root, staging))
  rmSync(folder, { recursive: true, force: true })
  cpSync(kept, folder, { recursive: true })
  symlinkSync(join(root, 'node_modules'), join(folder, 'server', 'node_modules'))
  return { cached }
}
