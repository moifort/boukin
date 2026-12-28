import { createLogger } from '~/system/logger'
import { writeFacesFoundByHand } from '~/system/migration/migrations/070-portraits-found-by-hand'
import {
  AUTHOR_PORTRAITS,
  NARRATOR_PORTRAITS,
} from '~/system/migration/migrations/100-more-narrator-faces.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration')

/** Gives more narrators the faces migration 99 had not found. Free: no model
 *  call. */
export const moreNarratorFaces: Migration = {
  version: MigrationVersion(100),
  name: MigrationName('more-narrator-faces'),
  migrate: async () => {
    const transformed = await writeFacesFoundByHand(NARRATOR_PORTRAITS, AUTHOR_PORTRAITS)
    logger.info('more narrator faces written', { transformed })
    return { ok: true, transformed }
  },
}
