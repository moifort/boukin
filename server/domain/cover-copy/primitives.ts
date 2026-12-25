import { make } from 'ts-brand'
import { z } from 'zod'
import type { CoverCopyId as CoverCopyIdType } from '~/domain/cover-copy/types'

export const CoverCopyId = (value: unknown) => {
  const v = z
    .string()
    .regex(/^[0-9a-f]{32}$/)
    .parse(value)
  return make<CoverCopyIdType>()(v)
}
