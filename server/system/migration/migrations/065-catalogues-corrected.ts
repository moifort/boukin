import { createLogger } from '~/system/logger'
import {
  CATALOGUE_CORRECTIONS,
  type CatalogueCorrection,
  type CatalogueVolume,
  type VolumeSelector,
} from '~/system/migration/migrations/065-catalogues-corrected.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-065')

type RawVolume = CatalogueVolume & Record<string, unknown>

const selects = (selector: VolumeSelector, volume: RawVolume) =>
  volume.kind === selector.kind &&
  (selector.number !== undefined
    ? volume.number === selector.number
    : volume.title === selector.title &&
      // On the spine, a title names the unnumbered repeat, never volume 1.
      (selector.kind !== 'main' || volume.number === undefined))

/** `volume` set in among `volumes`: a numbered one after the last lower
 *  number, anything else at the end. The other entries keep their order. */
const placed = (volumes: RawVolume[], volume: RawVolume): RawVolume[] => {
  if (typeof volume.number !== 'number') return [...volumes, volume]
  const before = volumes.findLastIndex(
    (entry) =>
      entry.kind === 'main' &&
      typeof entry.number === 'number' &&
      entry.number < Number(volume.number),
  )
  return [...volumes.slice(0, before + 1), volume, ...volumes.slice(before + 1)]
}

/** A catalogue's volumes with one correction applied. A numbered volume a
 *  reader filed a book at is never dropped; a volume already there is never
 *  added twice, so a second run changes nothing. */
export const corrected = (
  volumes: readonly RawVolume[],
  correction: CatalogueCorrection,
  filed: ReadonlySet<number>,
): RawVolume[] => {
  let next = volumes.filter(
    (volume) =>
      !(correction.drop ?? []).some(
        (selector) =>
          selects(selector, volume) &&
          !(typeof volume.number === 'number' && filed.has(volume.number)),
      ),
  )
  next = next.map((volume) => {
    const retitle = (correction.retitle ?? []).find(({ select }) => selects(select, volume))
    const renumber = (correction.renumber ?? []).find(({ select }) => selects(select, volume))
    if (!retitle && !renumber) return volume
    return {
      ...volume,
      ...(retitle ? { title: retitle.title } : {}),
      ...(renumber ? { kind: renumber.kind, number: renumber.number } : {}),
    }
  })
  for (const volume of correction.add ?? [])
    if (!next.some((entry) => selects(volume, entry))) next = placed(next, { ...volume })
  return next
}

const sameVolumes = (left: readonly RawVolume[], right: readonly RawVolume[]) =>
  JSON.stringify(left) === JSON.stringify(right)

/** The catalogue errors found by hand on 2026-12-13, every catalogue checked
 *  against the web in the session rather than by a model call: a missing
 *  volume (the second part of La Peur du sage), repeated or invented entries,
 *  titles garbled or in the wrong language, volumes filed as novellas. Only
 *  the catalogues the data module names are touched, and only the entries it
 *  names. Nothing billed. */
export const cataloguesCorrected: Migration = {
  version: MigrationVersion(65),
  name: MigrationName('catalogues-corrected'),
  migrate: async ({ db }) => {
    const books = await db.collection('books').get()
    const filed = new Map<string, Set<number>>()
    for (const doc of books.docs) {
      const { series, language } = doc.data()
      if (typeof series?.id !== 'string' || typeof series.volume !== 'number') continue
      const key = `${series.id}~${typeof language === 'string' ? language : 'fr'}`
      filed.set(key, (filed.get(key) ?? new Set()).add(series.volume))
    }
    let transformed = 0
    for (const [id, correction] of Object.entries(CATALOGUE_CORRECTIONS)) {
      const ref = db.collection('series').doc(id)
      const doc = await ref.get()
      const volumes = doc.data()?.volumes
      if (!doc.exists || !Array.isArray(volumes)) continue
      const next = corrected(volumes as RawVolume[], correction, filed.get(id) ?? new Set())
      if (sameVolumes(volumes as RawVolume[], next)) continue
      await ref.update({ volumes: next })
      transformed += 1
      logger.info('catalogue corrected', {
        seriesId: id,
        before: volumes.length,
        after: next.length,
      })
    }
    return { ok: true, transformed }
  },
}
