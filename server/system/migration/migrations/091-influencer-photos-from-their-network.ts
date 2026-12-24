import { createHash } from 'node:crypto'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'
import { objectStore } from '~/system/object-store'
import { ContentType, ObjectPath } from '~/system/object-store/primitives'
import { USER_AGENT } from '~/utils/fetch'

const NETWORKS = ['tiktok', 'instagram', 'youtube', 'x', 'bluesky']
const MAX_BYTES = 2_000_000
const TIMEOUT_MS = 8_000

/** Every influencer's picture taken again from its own network: the address
 *  the web gave came first until now, and for some accounts it was a
 *  link-in-bio page's card, the handle written on it. unavatar.io serves each
 *  network's photo; the first one an account's networks answer replaces the
 *  stored picture, under a path of its own so no cached copy of the card
 *  outlives it. An account none answers for keeps
 *  what it had. Free: no AI call, one fetch per account and network at most.
 *
 *  Reads the raw documents rather than going through the repositories: a
 *  migration must not depend on a domain type that may change after it. */
export const influencerPhotosFromTheirNetwork: Migration = {
  version: MigrationVersion(91),
  name: MigrationName('influencer-photos-from-their-network'),
  migrate: async ({ db }) => {
    const catalogues = await db.collection('influencers').get()
    let transformed = 0
    for (const doc of catalogues.docs) {
      const { key, accounts } = doc.data() as {
        key: string
        accounts?: { platform: string; handle: string }[]
      }
      const sources = (accounts ?? []).flatMap(({ platform, handle }) => {
        const bare = handle.trim().replace(/^@/u, '')
        if (!NETWORKS.includes(platform) || bare === '' || /\s/u.test(bare)) return []
        return [`https://unavatar.io/${platform}/${encodeURIComponent(bare)}?fallback=false`]
      })
      for (const source of sources) {
        const picture = await fetchedPicture(source)
        if (!picture) continue
        const path = ObjectPath(
          `influencers/${createHash('sha1').update(key).digest('hex')}-network`,
        )
        await objectStore().write(path, picture.body, ContentType(picture.type))
        await doc.ref.update({ avatarPath: path })
        transformed++
        break
      }
    }
    return { ok: true, transformed }
  },
}

const fetchedPicture = async (
  source: string,
): Promise<{ body: Buffer; type: string } | undefined> => {
  try {
    const response = await fetch(source, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'follow',
    })
    const type = (response.headers.get('content-type') ?? '').split(';')[0] ?? ''
    if (!response.ok || !type.startsWith('image/')) return undefined
    const body = Buffer.from(await response.arrayBuffer())
    return body.length === 0 || body.length > MAX_BYTES ? undefined : { body, type }
  } catch {
    return undefined
  }
}
