import type { Brand } from 'ts-brand'
import type { PortraitUrl } from '~/domain/author/types'
import type { CoverUrl } from '~/domain/book/types'
import type { ObjectPath } from '~/system/object-store/types'

/** The address of an image, hashed: one copy per image, whoever draws it. */
export type CoverCopyId = Brand<string, 'CoverCopyId'>

/** An image the app draws from somebody else's server: a cover, or the face of
 *  an author or a narrator. */
export type SourceUrl = CoverUrl | PortraitUrl

/** The app's own copy of an image it draws by its address alone, at
 *  `cover-copies/{id}`: a spare, drawn only once its source stopped serving it.
 *  Shared, holding no reference to any reader. */
export type CoverCopy = {
  id: CoverCopyId
  /** Where the image comes from, still drawn from there while it answers. */
  url: SourceUrl
  /** The copied bytes, in the private bucket. */
  path: ObjectPath
  copiedAt: Date
  /** The first of the checks its source has failed without a break since.
   *  Absent while it answers. */
  failingSince?: Date
  /** When a pass first found nothing drawing it any more. Absent while
   *  something does. */
  unusedSince?: Date
}

/** What a source says of an image it once served. `unsure` is a source asked
 *  too fast, which says nothing of the image. */
export type SourceAnswer = 'served' | 'failing' | 'unsure'
