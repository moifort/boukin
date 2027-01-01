import type { CoverUrl } from '~/domain/book/types'
import type { PublicRating } from '~/domain/public-rating/types'
import { correctedOriginalLanguage } from '~/domain/release/business-rules'
import * as repository from '~/domain/release/infrastructure/repository'
import type {
  KeptDescription,
  Release,
  ReleaseIdentity,
  TranslationLookup,
} from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'

export namespace ReleaseCommand {
  /** What the web says of an edition, its descriptions kept. */
  export const saveWatch = (
    watch: Omit<Release, 'descriptions' | 'chosenCover' | 'translation' | 'publicRating'>,
  ): Promise<void> => repository.saveWatch(watch)

  /** Its page's description in one language of the app. */
  export const keepDescription = (
    identity: ReleaseIdentity,
    language: Language,
    kept: KeptDescription,
    publicRating?: PublicRating,
  ): Promise<Release> => repository.saveDescription(identity, language, kept, publicRating)

  /** What readers make of the book, written onto the release for every list
   *  and page that shows it. */
  export const notePublicRating = (
    identity: ReleaseIdentity,
    publicRating: PublicRating,
  ): Promise<void> => repository.savePublicRating(identity, publicRating)

  /** The shared record of an edition, created bare when nobody kept it yet. */
  export const keep = (identity: ReleaseIdentity): Promise<void> =>
    repository.saveIdentity(identity)

  /** The cover a reader picked for a release, for every reader. */
  export const chooseCover = (key: string, url: CoverUrl, at: Date = new Date()) =>
    repository.saveChosenCover(key, url, at)

  /** What a catalogue lists of its book in the edition's language. */
  /** Keep what the catalogue lists of a release's translation, and the
   *  language its book was written in when the catalogue corrects it. */
  export const keepTranslation = (
    identity: ReleaseIdentity,
    translation: TranslationLookup,
  ): Promise<void> =>
    repository.saveTranslation(
      identity,
      translation,
      correctedOriginalLanguage(identity, translation),
    )
}
