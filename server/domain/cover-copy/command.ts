import { copyIdOf, copyPathOf } from '~/domain/cover-copy/business-rules'
import * as repository from '~/domain/cover-copy/infrastructure/repository'
import { imageAt, sourceAnswerOf } from '~/domain/cover-copy/infrastructure/source'
import type { CoverCopy, CoverCopyId, SourceUrl } from '~/domain/cover-copy/types'
import { objectStore } from '~/system/object-store'
import { ContentType } from '~/system/object-store/primitives'

export namespace CoverCopyCommand {
  /** Copies an image. The bytes first: a record never names a copy that is not
   *  there, and a pass cut between the two writes them again. */
  export const keep = async (url: SourceUrl, now: Date): Promise<CoverCopy | 'no-image'> => {
    const image = await imageAt(url)
    if (!image) return 'no-image'
    const id = copyIdOf(url)
    const path = copyPathOf(id)
    await objectStore().write(path, image.body, ContentType(image.type))
    return repository.save({ id, url, path, copiedAt: now })
  }

  /** Asks a source whether it still serves its image, and writes only what
   *  changed: a first failure, or an answer after one. */
  export const check = async (copy: CoverCopy, now: Date): Promise<CoverCopy> => {
    const answer = await sourceAnswerOf(copy.url)
    if (answer === 'served' && copy.failingSince)
      return repository.save({ ...copy, failingSince: undefined })
    if (answer === 'failing' && !copy.failingSince)
      return repository.save({ ...copy, failingSince: now })
    return copy
  }

  export const save = (copy: CoverCopy): Promise<CoverCopy> => repository.save(copy)

  export const discard = async (copy: CoverCopy): Promise<void> => {
    await objectStore().remove(copy.path)
    await repository.remove(copy.id)
  }

  export const drawFromCopies = (ids: ReadonlySet<CoverCopyId>, now: Date): Promise<void> =>
    repository.saveLostIds(ids, now)
}
