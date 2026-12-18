import { createHash } from 'node:crypto'
import type { AvatarHero } from '~/domain/user/types'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

// Key each replacement to the account AND its original draw. This keeps names
// and preferences out of the migration and skips subsequent avatar changes.
const choices: Readonly<Record<string, AvatarHero>> = {
  e665c03b08f092520a2679aaa32d78c33e309676c1d6cae8940b4a083973cdbd: 'katia',
  '6ffd2c19fc31af817ea8ab31356333c7e2e6c41fc1ff8a78f506177af2a929dc': 'carl',
  d15cff4dac4d792e5230ff6026bcd7f9b9fd9babb0d7a71b5a2613c106aea4df: 'esmeralda',
  '26473c96dbf133c544ea7d80cb5b8376fc364c60afd107e81fcf1efe03977d20': 'donut',
  '12b6800f8d626ee2d6e67f4ae91b08ec36c54476c049e4e8a13bc2ee0a867294': 'benvenuto',
}

export function portraitChoicesFor(replacements: Readonly<Record<string, AvatarHero>>): Migration {
  return {
    version: MigrationVersion(77),
    name: MigrationName('portrait-choices'),
    migrate: async ({ db }) => {
      const users = await db.collection('users').get()
      const changes = users.docs.flatMap((doc) => {
        const { avatar, portraitAssigned } = doc.data()
        if (!portraitAssigned || avatar?.kind !== 'hero') return []
        const key = createHash('sha256')
          .update(`illustrated-portraits:${doc.id}:${avatar.hero}`)
          .digest('hex')
        const hero = replacements[key]
        return hero && hero !== avatar.hero ? [{ doc, hero }] : []
      })
      if (changes.length) {
        const batch = db.batch()
        changes.forEach(({ doc, hero }) => {
          batch.update(
            doc.ref,
            { avatar: { kind: 'hero', hero } },
            { lastUpdateTime: doc.updateTime },
          )
        })
        await batch.commit()
      }
      return { ok: true, transformed: changes.length }
    },
  }
}

export const portraitChoices = portraitChoicesFor(choices)
