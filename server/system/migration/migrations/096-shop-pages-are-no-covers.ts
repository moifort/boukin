import { FieldValue } from 'firebase-admin/firestore'
import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-096')

/** Amazon's shop in any country, which serves pages: its images are on
 *  `m.media-amazon.com`. A bucket named `amazon` on another host is not it. */
const SHOP_HOST = /^(www\.|m\.|smile\.)?amazon\.([a-z]{2,3}|com?\.[a-z]{2})$/

const isShopPage = (address: unknown): boolean =>
  typeof address === 'string' && SHOP_HOST.test(URL.parse(address)?.hostname ?? '')

/** Drops the published covers that are the address of a shop's page. The edit
 *  form once stored what a reader typed without asking whether it served an
 *  image: such a cover never draws, is offered in the cover picker as an empty
 *  frame, and is refused every night by the pass that copies the images. One
 *  book holds one when this is written; the cover its reader picked since stays
 *  in place. Each touched reader's dashboard is marked stale. */
export const shopPagesAreNoCovers: Migration = {
  version: MigrationVersion(96),
  name: MigrationName('shop-pages-are-no-covers'),
  migrate: async ({ db }) => {
    const { docs } = await db.collection('books').select('userId', 'publishedCoverUrl').get()
    const pages = docs.filter((doc) => isShopPage(doc.data().publishedCoverUrl))
    const batch = db.batch()
    for (const { ref } of pages) {
      batch.update(ref, { publishedCoverUrl: FieldValue.delete() })
      logger.info('shop page dropped as a cover', { bookId: ref.id })
    }
    if (pages.length > 0) await batch.commit()
    const touched = new Set(pages.map((doc) => doc.data().userId as UserId | undefined))
    for (const userId of touched) if (userId) await AnalyticsCommand.markStale(userId)
    return { ok: true, transformed: pages.length }
  },
}
