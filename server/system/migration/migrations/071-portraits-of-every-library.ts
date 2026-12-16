import { createLogger } from '~/system/logger'
import { writeFacesFoundByHand } from '~/system/migration/migrations/070-portraits-found-by-hand'
import {
  AUTHOR_PORTRAITS,
  NARRATOR_PORTRAITS,
} from '~/system/migration/migrations/071-portraits-of-every-library.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-071')

/** Gives the narrators and authors of every library, past the first one, the
 *  faces found for them by hand, the way migration 70 did. */
export const portraitsOfEveryLibrary: Migration = {
  version: MigrationVersion(71),
  name: MigrationName('portraits-of-every-library'),
  migrate: async () => {
    const transformed = await writeFacesFoundByHand(NARRATOR_PORTRAITS, AUTHOR_PORTRAITS)
    logger.info('portraits of every library written', { transformed })
    return { ok: true, transformed }
  },
}
