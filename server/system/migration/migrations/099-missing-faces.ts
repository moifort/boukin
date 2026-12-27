import { createHash } from 'node:crypto'
import { createLogger } from '~/system/logger'
import { writeFacesFoundByHand } from '~/system/migration/migrations/070-portraits-found-by-hand'
import {
  AUTHOR_PORTRAITS,
  NARRATOR_PORTRAITS,
} from '~/system/migration/migrations/099-missing-faces.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'
import { objectStore } from '~/system/object-store'
import { ContentType, ObjectPath } from '~/system/object-store/primitives'
import { USER_AGENT } from '~/utils/fetch'

const logger = createLogger('migration')

/** The Instagram account answers no picture; the same reader's YouTube channel,
 *  under the same handle, does. */
const INFLUENCER = 'culturythm'
const INFLUENCER_PICTURE = `https://unavatar.io/youtube/${INFLUENCER}?fallback=false`
const TIMEOUT_MS = 8_000

/** Gives the authors, narrators and influencers of the libraries the pictures
 *  they lacked. A picture that does not answer leaves its influencer as they
 *  were. Free: no model call, one picture fetched. */
export const missingFaces: Migration = {
  version: MigrationVersion(99),
  name: MigrationName('missing-faces'),
  migrate: async ({ db }) => {
    const faces = await writeFacesFoundByHand(NARRATOR_PORTRAITS, AUTHOR_PORTRAITS)
    const catalogues = await db.collection('influencers').where('key', '==', INFLUENCER).get()
    const bare = catalogues.docs.filter((doc) => !doc.data().avatarPath)
    const picture = bare.length > 0 ? await influencerPicture() : undefined
    if (picture) {
      const path = ObjectPath(
        `influencers/${createHash('sha1').update(INFLUENCER).digest('hex')}-network`,
      )
      await objectStore().write(path, picture.body, ContentType(picture.type))
      for (const doc of bare) await doc.ref.update({ avatarPath: path })
    }
    const transformed = faces + (picture ? bare.length : 0)
    logger.info('missing faces written', { transformed })
    return { ok: true, transformed }
  },
}

const influencerPicture = async () => {
  try {
    const response = await fetch(INFLUENCER_PICTURE, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const type = (response.headers.get('content-type') ?? '').split(';')[0] ?? ''
    if (!response.ok || !type.startsWith('image/')) {
      logger.warn('influencer picture not served', { status: response.status, type })
      return undefined
    }
    return { body: Buffer.from(await response.arrayBuffer()), type }
  } catch (error) {
    logger.warn('influencer picture not served', { error })
    return undefined
  }
}
