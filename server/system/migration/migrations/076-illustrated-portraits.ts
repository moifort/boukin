import { chunk } from 'lodash-es'
import { randomHero } from '~/domain/user/business-rules'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

/** One draw per completed account. Keep the previous choice private, including
 *  the path to any photo, so the change does not destroy a reader's upload.
 *  The marker survives later avatar changes and partial batch retries. */
export const illustratedPortraits: Migration = {
  version: MigrationVersion(76),
  name: MigrationName('illustrated-portraits'),
  migrate: async ({ db }) => {
    const users = await db.collection('users').get()
    const profiles = users.docs.filter((doc) => {
      const { userId, portraitAssigned } = doc.data()
      return typeof userId === 'string' && userId.length > 0 && !portraitAssigned
    })

    // Stay below Firestore's 500-write limit. A concurrent profile edit
    // invalidates its batch rather than overwriting a more recent choice.
    await chunk(profiles, 400).reduce(async (previous, group) => {
      await previous
      const batch = group.reduce(
        (writes, doc) =>
          writes.update(
            doc.ref,
            {
              avatar: { kind: 'hero', hero: randomHero() },
              avatarBeforePortraits: doc.data().avatar ?? null,
              portraitAssigned: true,
            },
            { lastUpdateTime: doc.updateTime },
          ),
        db.batch(),
      )
      await batch.commit()
    }, Promise.resolve())
    return { ok: true, transformed: profiles.length }
  },
}
