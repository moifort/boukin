import { AuthorCommand } from '~/domain/author/command'
import { authorKeyOf, PortraitUrl } from '~/domain/author/primitives'
import { AuthorQuery } from '~/domain/author/query'
import { NarratorName } from '~/domain/book/primitives'
import { NarratorCommand } from '~/domain/narrator/command'
import { narratorKeyOf } from '~/domain/narrator/primitives'
import { NarratorQuery } from '~/domain/narrator/query'
import { AuthorName } from '~/domain/shared/primitives'
import { createLogger } from '~/system/logger'
import {
  AUTHOR_PORTRAITS,
  NARRATOR_PORTRAITS,
} from '~/system/migration/migrations/070-portraits-found-by-hand.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-070')

type FacesByName = readonly (readonly [name: string, portraitUrl: string])[]

/** Writes each face as a reader's correction of the portrait: no later
 *  catalogue call or Wikipedia lookup writes over it. A face a reader already
 *  set by hand is left alone. An entry nobody opened yet holds the face alone,
 *  and its first opening still asks the model who they are. No model call,
 *  nothing billed: one read and at most one write per name. */
export const writeFacesFoundByHand = async (
  narrators: FacesByName,
  authors: FacesByName,
): Promise<number> => {
  let transformed = 0
  for (const [raw, url] of narrators) {
    const name = NarratorName(raw)
    const key = narratorKeyOf(name)
    const known = await NarratorQuery.byKey(key)
    if (known?.corrected?.includes('portraitUrl')) continue
    await NarratorCommand.correct(known, key, name, { portraitUrl: PortraitUrl(url) })
    transformed += 1
  }
  for (const [raw, url] of authors) {
    const name = AuthorName(raw)
    const key = authorKeyOf(name)
    const known = await AuthorQuery.byKey(key)
    if (known?.corrected?.includes('portraitUrl')) continue
    await AuthorCommand.correct(known, key, name, { portraitUrl: PortraitUrl(url) })
    transformed += 1
  }
  return transformed
}

/** Gives the narrators and authors of a library the faces found for them by
 *  hand. */
export const portraitsFoundByHand: Migration = {
  version: MigrationVersion(70),
  name: MigrationName('portraits-found-by-hand'),
  migrate: async () => {
    const transformed = await writeFacesFoundByHand(NARRATOR_PORTRAITS, AUTHOR_PORTRAITS)
    logger.info('portraits found by hand written', { transformed })
    return { ok: true, transformed }
  },
}
