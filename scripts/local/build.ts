/**
 * The server compiled for the local stack (scripts/local.ts): the production bundle, on Bun, with the
 * development-only parts kept in (the simulated models, the sign-in of a browser). It takes 200 MB
 * where the watching dev server takes 1.6 GB. Written here rather than in `nitro.config.ts`, so that
 * no setting of the production build can ever keep those parts.
 */
import { build, copyPublicAssets, createNitro, prepare } from 'nitropack/core'

export const buildServer = async (root: string, folder: string) => {
  const assets = Bun.spawnSync(['bun', 'run', 'generate:assets'], { cwd: root, stderr: 'inherit' })
  if (!assets.success) throw new Error('the assets of the server were not generated')
  const nitro = await createNitro({
    rootDir: root,
    dev: false,
    preset: 'bun',
    logLevel: 1,
    replace: { 'import.meta.dev': 'true' },
    output: { dir: folder },
  })
  await prepare(nitro)
  await copyPublicAssets(nitro)
  await build(nitro)
  await nitro.close()
}
