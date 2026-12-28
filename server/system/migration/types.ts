import type { Firestore } from 'firebase-admin/firestore'
import type { Brand } from 'ts-brand'

export type MigrationVersion = Brand<number, 'MigrationVersion'>
export type MigrationName = Brand<string, 'MigrationName'>

type MigrationContext = { db: Firestore }

export type Migration = {
  version: MigrationVersion
  name: MigrationName
  migrate: (ctx: MigrationContext) => Promise<MigrationResult>
}

export type MigrationMeta = {
  version: MigrationVersion
  appliedAt: Date
  /** Applied, but the readers' libraries were not dropped yet: they would be served as they
   *  stood before it. A run cut short between the two leaves it to the next one. */
  cachesStale?: true
}
type MigrationResult = { ok: true; transformed: number } | { ok: false; error: string }
