/** Which entry of a catalogue a correction names: its kind, and its number
 *  when the selector gives one, else its title (an entry off the spine may
 *  carry a number of its own). */
export type VolumeSelector = { kind: string; number?: number; title?: string }

export type CatalogueVolume = {
  kind: string
  number?: number
  title: string
  publishedIn?: number
  covers?: Record<string, string>
}

/** What is wrong with one edition's catalogue, as checked by hand on the web
 *  on 2026-12-13: a volume it lacks, entries it repeats or invented, a title
 *  in the wrong language or garbled, a volume filed as a novella. */
export type CatalogueCorrection = {
  add?: CatalogueVolume[]
  drop?: VolumeSelector[]
  retitle?: { select: VolumeSelector; title: string }[]
  renumber?: { select: VolumeSelector; kind: string; number: number }[]
}

const main = (number: number): VolumeSelector => ({ kind: 'main', number })

/** Keyed by catalogue document id (`series/{id}`). */
export const CATALOGUE_CORRECTIONS: Record<string, CatalogueCorrection> = {
  // Bragelonne split The Wise Man's Fear in two; the second part was missing.
  'chronique-du-tueur-de-roi--patrick-rothfuss~fr': {
    add: [
      {
        kind: 'main',
        number: 3,
        title: 'La Peur du sage - Deuxième partie',
        publishedIn: 2012,
      },
    ],
  },
  // Pygmalion's tomes 12 and 13 close the Tawny Man; 14 opens Le Fou et l'Assassin.
  'assassin-royal--robin-hobb~fr': {
    retitle: [
      { select: main(12), title: "L'Homme noir" },
      { select: main(13), title: 'Adieux et retrouvailles' },
      { select: main(14), title: "Le Fou et l'Assassin" },
    ],
  },
  // A trilogy: 4 and 5 repeat 2 and 3.
  'bleus-blancs-rouges--benjamin-dierstein~fr': { drop: [main(4), main(5)] },
  // Metropolis is volume 14, not a prequel besides it.
  'bernie-gunther--philip-kerr~fr': { drop: [{ kind: 'prequel', title: 'Metropolis' }] },
  // Memory's Legion is the collection already listed as a novella.
  'expanse--james-s-a-corey~fr': { drop: [main(10)] },
  // The prequels and the sequel trilogy were listed twice.
  'epreuve--james-dashner~fr': {
    drop: [
      { kind: 'prequel', title: "L'Ordre de tuer" },
      { kind: 'prequel', title: 'La Braise' },
      { kind: 'spin-off', title: 'Le Rivage des survivants' },
      { kind: 'spin-off', title: 'Le Destin de Newt' },
    ],
    retitle: [
      { select: main(7), title: 'Le Rivage des survivants - Tome 1' },
      { select: main(8), title: 'Le Rivage des survivants - Tome 2' },
      { select: main(9), title: 'Le Rivage des survivants - Tome 3' },
    ],
  },
  'metro--dmitry-glukhovsky~fr': {
    drop: [
      { kind: 'main', title: 'Métro 2033' },
      { kind: 'main', title: 'Metro 2035' },
      { kind: 'spin-off', title: 'Metro 2034' },
    ],
  },
  'silo--hugh-howey~fr': { drop: [{ kind: 'prequel', title: 'Silo Origines' }] },
  'trilogie-de-la-sprawl--william-gibson~fr': { drop: [main(4)] },
  'reseau--marc-eichinger~fr': { drop: [{ kind: 'main', title: 'Le Réseau' }] },
  // Powerful and Fearful are the novellas listed below, not volumes 4 and 5.
  'powerless--lauren-roberts~fr': { drop: [main(4), main(5)] },
  // The first four diaries and the sixth are volumes, not novellas.
  'murderbot-diaries--martha-wells~fr': {
    renumber: [
      { select: { kind: 'novella', title: 'Défaillances systèmes' }, kind: 'main', number: 1 },
      { select: { kind: 'novella', title: 'Schémas artificiels' }, kind: 'main', number: 2 },
      { select: { kind: 'novella', title: 'Cheval de Troie' }, kind: 'main', number: 3 },
      { select: { kind: 'novella', title: 'Stratégie de sortie' }, kind: 'main', number: 4 },
      { select: { kind: 'novella', title: 'Télémétrie fugitive' }, kind: 'main', number: 6 },
    ],
  },
  // The English recordings, titled in French.
  'dungeon-crawler-carl--matt-dinniman--audio~en': {
    retitle: [
      { select: main(2), title: "Carl's Doomsday Scenario" },
      { select: main(3), title: "The Dungeon Anarchist's Cookbook" },
      { select: main(4), title: 'The Gate of the Feral Gods' },
      { select: main(5), title: "The Butcher's Masquerade" },
    ],
  },
  'gaston--franquin~fr': {
    drop: [{ kind: 'main', title: "Gaston à l'несла / Gaffes en giguette" }],
  },
  'one-piece--eiichiro-oda~fr': {
    retitle: [{ select: main(42), title: 'Les pirates contre le CP9' }],
  },
}
