import { make } from 'ts-brand'
import type { AwardWorkKey as AwardWorkKeyType } from '~/domain/award/types'
import { documentIdPart } from '~/domain/shared/primitives'

// `shelfKeyOf(BookTitle, AuthorName)`: at most 300 + 2 + 200 characters.
export const AwardWorkKey = (value: unknown) => {
  const v = documentIdPart(502).parse(value)
  return make<AwardWorkKeyType>()(v)
}
