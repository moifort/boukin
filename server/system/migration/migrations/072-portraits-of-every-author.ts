import { createLogger } from '~/system/logger'
import { writeFacesFoundByHand } from '~/system/migration/migrations/070-portraits-found-by-hand'
import { AUTHOR_PORTRAITS } from '~/system/migration/migrations/072-portraits-of-every-author.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-072')

/** Gives the authors still without a face after migration 71 the ones found
 *  for them by hand, the way migration 70 did. */
export const portraitsOfEveryAuthor: Migration = {
  version: MigrationVersion(72),
  name: MigrationName('portraits-of-every-author'),
  migrate: async () => {
    const transformed = await writeFacesFoundByHand([], AUTHOR_PORTRAITS)
    logger.info('portraits of every author written', { transformed })
    return { ok: true, transformed }
  },
}
