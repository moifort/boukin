import type { Genre } from '~/domain/book/types'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

/** The genre of each book still awaited without one, by watch key. Looked up by
 *  hand: public facts, no reader. */
const GENRES_BY_WATCH_KEY: Record<string, Genre> = {
  'ames-de-feu--annie-france-harrar--audiobook--fr': 'science-fiction',
  'carnaval-de-fer--serge-brussolo--audiobook--fr': 'science-fiction',
  'division-antimemetique-n-existe-pas--qntm--audiobook--fr': 'science-fiction',
  'eriophora--peter-watts--audiobook--fr': 'science-fiction',
  'fire-upon-the-deep--vernor-vinge--audiobook--fr': 'science-fiction',
  'fumeterre-6-2--jean-millemann--audiobook--fr': 'science-fiction',
  'grande-porte--frederik-pohl--audiobook--fr': 'science-fiction',
  'homme-des-jeux--iain-m-banks--audiobook--fr': 'science-fiction',
  'lies-of-locke-lamora--scott-lynch--audiobook--fr': 'fantasy',
  'maison-des-soleils--alastair-reynolds--audiobook--fr': 'science-fiction',
  'moineau-de-dieu--mary-doria-russell--audiobook--fr': 'science-fiction',
  'montagne-dans-la-mer--ray-nayler--audiobook--fr': 'science-fiction',
  'pays-sans-lune--simon-jimenez--audiobook--fr': 'fantasy',
  'seigneur-de-lumiere--roger-zelazny--audiobook--fr': 'science-fiction',
  'snow-crash--neal-stephenson--audiobook--fr': 'science-fiction',
  'spell-or-high-water--scott-meyer--audiobook--fr': 'fantasy',
  'spin--robert-charles-wilson--audiobook--fr': 'science-fiction',
  'trames--iain-m-banks--audiobook--fr': 'science-fiction',
  'uf-du-dragon--robert-l-forward--audiobook--fr': 'science-fiction',
  'windup-girl--paolo-bacigalupi--audiobook--fr': 'science-fiction',
}

/** Gives a genre to the editions awaited before one was kept that nothing else
 *  gives one to: migration 46 read it off the book they were awaited from, and
 *  the description of a release supplies it for most of the others. These
 *  twenty books have neither, so the wishlist's genre pills left them out of
 *  every genre. One awaited since, or given a genre meanwhile, is left as it
 *  is. No paid call. */
export const awaitedEditionsTakeTheirGenre: Migration = {
  version: MigrationVersion(97),
  name: MigrationName('awaited-editions-take-their-genre'),
  migrate: async ({ db }) => {
    const { docs } = await db.collection('awaited-editions').get()
    const batch = db.batch()
    let given = 0
    for (const doc of docs) {
      const { watchKey, source } = doc.data()
      const genre = GENRES_BY_WATCH_KEY[watchKey as string]
      if (!genre || !source || source.genre) continue
      batch.update(doc.ref, { source: { ...source, genre } })
      given++
    }
    if (given > 0) await batch.commit()
    return { ok: true, transformed: given }
  },
}
