import * as repository from '~/domain/cover-copy/infrastructure/repository'
import type { CoverCopy, CoverCopyId } from '~/domain/cover-copy/types'
import { config } from '~/system/config'
import { createLogger } from '~/system/logger'
import { objectStore } from '~/system/object-store'

const logger = createLogger('cover-copy')

/** How long an instance draws from the same list of lost images. */
const LOST_REREAD_MS = 10 * 60_000

let known: { ids: Promise<ReadonlySet<CoverCopyId>>; readAt: number } | undefined

/** The address the apps reach this server at. */
export const serverUrl = (): string => config().selfUrl ?? config().publicBaseUrl

export namespace CoverCopyQuery {
  export const all = (): Promise<CoverCopy[]> => repository.findAll()

  /** The images to draw from their copy, as the last pass left them. */
  export const lostAtLastPass = (): Promise<ReadonlySet<CoverCopyId>> => repository.findLostIds()

  /** The same, read once every ten minutes by an instance and shared by its
   *  requests. Never throws: a list that cannot be read leaves every image
   *  drawn from its source, as before. */
  export const lost = (now = Date.now()): Promise<ReadonlySet<CoverCopyId>> => {
    if (known && now - known.readAt < LOST_REREAD_MS) return known.ids
    const before = known?.ids
    const ids = repository.findLostIds().catch((error: unknown) => {
      logger.warn('lost covers not read', { error })
      return before ?? new Set<CoverCopyId>()
    })
    known = { ids, readAt: now }
    return ids
  }

  /** Where the server's own address of an image leads: its copy, signed, or its
   *  source again once that one answers. */
  export const imageBehind = async (id: CoverCopyId): Promise<string | 'not-found'> => {
    const [copy, lostIds] = await Promise.all([repository.findById(id), lost()])
    if (!copy) return 'not-found'
    return lostIds.has(id) ? objectStore().downloadUrl(copy.path) : copy.url
  }
}
