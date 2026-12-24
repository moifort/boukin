import type { DocumentData } from 'firebase-admin/firestore'
import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

/** "(French Edition)" at the end of a name, as the Audible import drops it. */
const EDITION_MENTION = /\s*\((?:\p{L}+ Edition|[EÉ]dition \p{L}+)\)\s*$/iu

const bare = (name: unknown) =>
  typeof name === 'string' ? name.replace(EDITION_MENTION, '') || name : name

type RawVolume = { title?: unknown; titles?: Record<string, unknown> }

/** A saga's catalogue or watch, its name and its volumes' titles bare in every
 *  language, or nothing when none carries the mention. */
const bareSaga = ({ name, volumes }: DocumentData) => {
  const named = bare(name)
  const listed: RawVolume[] = Array.isArray(volumes) ? volumes : []
  const titled = listed.map((volume) => ({
    ...volume,
    ...('title' in volume ? { title: bare(volume.title) } : {}),
    ...(volume.titles
      ? {
          titles: Object.fromEntries(
            Object.entries(volume.titles).map(([language, title]) => [language, bare(title)]),
          ),
        }
      : {}),
  }))
  const renamed = titled.some(
    ({ title, titles }, index) =>
      title !== listed[index]?.title ||
      Object.entries(titles ?? {}).some(([key, value]) => value !== listed[index]?.titles?.[key]),
  )
  return {
    ...(named !== name ? { name: named } : {}),
    ...(renamed ? { volumes: titled } : {}),
  }
}

const withoutMention = ({ title, series }: DocumentData) => {
  const titled = bare(title)
  const named = bare(series?.name)
  return {
    ...(titled !== title ? { title: titled } : {}),
    ...(series && named !== series.name ? { series: { ...series, name: named } } : {}),
  }
}

/** Titles and names the sagas of the recordings filed before the Audible import
 *  dropped what publishers append, "Solo Leveling (French Edition)", and those
 *  the release watch wrote in the shared catalogues: the language is a field of
 *  its own. Only the name moves: the saga's key keeps
 *  what it was built from, as opinions, watches and catalogues are filed under
 *  it. A second run writes nothing.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const namesWithoutEditionMention: Migration = {
  version: MigrationVersion(87),
  name: MigrationName('names-without-edition-mention'),
  migrate: async ({ db }) => {
    const touched = new Set<string>()
    let transformed = 0
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data()
      if (!book.audibleAsin) continue
      const data = withoutMention(book)
      if (Object.keys(data).length === 0) continue
      await doc.ref.update(data)
      if (book.userId) touched.add(book.userId)
      transformed++
    }
    for (const collection of ['series', 'saga-watches'])
      for (const doc of (await db.collection(collection).get()).docs) {
        const data = bareSaga(doc.data())
        if (Object.keys(data).length === 0) continue
        await doc.ref.update(data)
        transformed++
      }
    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed }
  },
}
