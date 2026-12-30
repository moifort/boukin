import {
  CoverUrl,
  Isbn13,
  PageCount,
  Publisher,
  Subgenre,
  Synopsis,
} from '~/domain/book/primitives'
import type { ScanResult, SeenOnShelf } from '~/domain/scan/types'
import { seriesKeyOf, SeriesName, VolumeNumber } from '~/domain/series/primitives'
import { AuthorName, BookTitle, Year } from '~/domain/shared/primitives'

/** What the local Android/iOS E2E suites expect when scanning `cover.jpg`
 *  (even after iOS re-encodes the JPEG so its hash differs from the raw file). */
export const BEL_AMI_SCAN: ScanResult = {
  recognized: true,
  title: BookTitle('Bel-Ami'),
  authors: [AuthorName('Guy de Maupassant')],
  format: 'book',
  language: 'fr',
  publisher: Publisher('Gallimard'),
  firstPublishedIn: Year(1885),
  synopsis: Synopsis(
    "Georges Duroy, ancien sous-officier sans fortune, s'élève dans la société parisienne " +
      'de la fin du XIXe siècle grâce au journalisme et à ses conquêtes.',
  ),
  genre: 'literary-fiction',
  subgenres: [Subgenre('Réalisme')],
  pageCount: PageCount(384),
  isbn13: Isbn13('9782070409334'),
}

/** What a stubbed scan answers. A complete book on purpose: the review screen
 *  shows every field, so a partial one would leave the end-to-end scenario blind
 *  to half of it. It carries a series so the grouping and the catalogue path are
 *  exercised too.
 *
 *  Only ever reached under `import.meta.dev`, so this module is tree-shaken out
 *  of a production bundle along with the branch that reads it.
 */
export const STUBBED_SCAN: ScanResult = {
  recognized: true,
  title: BookTitle('Le Nom du vent'),
  authors: [AuthorName('Patrick Rothfuss')],
  format: 'book',
  publisher: Publisher('Bragelonne'),
  firstPublishedIn: Year(2007),
  synopsis: Synopsis(
    "Kvothe raconte sa propre légende : l'enfance sur les routes, la misère à Tarbean, " +
      "l'Université et la magie qu'on y apprend. Le récit d'un homme qui fut un héros et " +
      "tient aujourd'hui une auberge sous un faux nom.",
  ),
  genre: 'fantasy',
  subgenres: [Subgenre('Roman initiatique')],
  pageCount: PageCount(662),
  isbn13: Isbn13('9782352943556'),
  coverUrl: CoverUrl('https://covers.openlibrary.org/b/isbn/9782352943556-M.jpg?default=false'),
  series: {
    saga: seriesKeyOf('Chronique du tueur de roi', 'Patrick Rothfuss', 'book'),
    name: SeriesName('Chronique du tueur de roi'),
    volume: VolumeNumber(1),
    kind: 'main',
  },
}

/** What a stubbed shelf photo answers: two books of one saga and a spine the
 *  model could not read, so the checklist shows every kind of row. */
export const STUBBED_SHELF: SeenOnShelf[] = [
  {
    title: BookTitle('Le Nom du vent'),
    authors: [AuthorName('Patrick Rothfuss')],
    seriesName: SeriesName('Chronique du tueur de roi'),
    volume: VolumeNumber(1),
    box: { x: 0.1, y: 0.1, width: 0.08, height: 0.8 },
  },
  {
    title: BookTitle('La Peur du sage'),
    authors: [AuthorName('Patrick Rothfuss')],
    seriesName: SeriesName('Chronique du tueur de roi'),
    volume: VolumeNumber(2),
    box: { x: 0.2, y: 0.12, width: 0.09, height: 0.78 },
  },
  { authors: [], box: { x: 0.32, y: 0.1, width: 0.06, height: 0.8 } },
]
