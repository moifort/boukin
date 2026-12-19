import { make } from 'ts-brand'
import type { AcclaimedKey as AcclaimedKeyType } from '~/domain/acclaimed/types'
import { documentIdPart } from '~/domain/shared/primitives'

// `shelfKeyOf(BookTitle, AuthorName)`: at most 300 + 2 + 200 characters.
export const AcclaimedKey = (value: unknown) => {
  const v = documentIdPart(502).parse(value)
  return make<AcclaimedKeyType>()(v)
}
