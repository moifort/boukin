import { make } from 'ts-brand'
import type { KnownStoryKey as KnownStoryKeyType } from '~/domain/known-story/types'
import { documentIdPart } from '~/domain/shared/primitives'

// `BookTitle--AuthorName`, folded: at most 300 + 2 + 200 characters.
export const KnownStoryKey = (value: unknown) => {
  const v = documentIdPart(502).parse(value)
  return make<KnownStoryKeyType>()(v)
}
