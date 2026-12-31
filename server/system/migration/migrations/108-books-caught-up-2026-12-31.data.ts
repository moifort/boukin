import type { PublicRating } from '~/domain/public-rating/types'
import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

/** What the data catch-up of 2026-12-31 gathered. Public facts only — no
 *  reader, no record id. Read by migration 108 alone. */

/** Keyed by work as the records hold it: title, authors, edition language and
 *  format. */
export const BOOK_FACTS: Record<string, BookFacts> = {
  // critiqueslibres.com (9782234085725, 272 p.), bibliosurf.com (récit, 2019).
  "Ce nom qu'à Dieu ils donnent | Guillaume de Fonclare | fr | book": {
    genre: 'biography',
    subgenres: ['Récit Autobiographique', 'Quête Spirituelle'],
    year: 2019,
    pageCount: 272,
    synopsis: {
      fr: "Atteint d'une maladie génétique qui le fait souffrir chaque jour, Guillaume de Fonclare part près de deux mois, entre Conques et Saint-Cirq-Lapopie, chercher ce que d'autres appellent Dieu. Peu avant son départ, sa compagne apprend qu'elle a un cancer du sein. Il raconte cette retraite et les questions qu'elle lui pose.",
    },
    synopsisSource: 'web',
  },
  // catalogue.bnf.fr cb473524953 (2023, 187 p.); mollat.com counts 179.
  'Samsara | Patrick Deville | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Roman Historique', 'Inde Coloniale'],
    year: 2023,
    pageCount: 187,
    synopsis: {
      fr: "Patrick Deville suit Pandurang Khankhoje, révolutionnaire cosmopolite, dont la route croise celle de Gandhi. À travers ces deux vies, le roman parcourt l'Inde sous domination coloniale, puis indépendante.",
    },
    synopsisSource: 'web',
  },
  // laprocure.com 1369887 (237 p.), eyrolles.com (18/08/2023); livreshebdo.fr
  // counts 240.
  'Les alchimies | Sarah Chiche | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Enquête', 'Secrets De Famille'],
    year: 2023,
    pageCount: 237,
    synopsis: {
      fr: "Camille Cambon, médecin légiste, cherche le crâne de Goya, dont on découvrit l'absence en exhumant le peintre à Bordeaux en 1828. Sa recherche la mène du siècle des Lumières à une société secrète de médecins, et jusqu'à ses propres origines familiales.",
    },
    synopsisSource: 'web',
  },
  // natureetdecouvertes.com (9782415014162, 272 p., the 2026 edition),
  // odilejacob.fr (first published 6 April 2022).
  'Bien manger pour ne plus déprimer | Guillaume Fond | fr | book': {
    genre: 'self-help',
    subgenres: ['Nutrition', 'Santé Mentale'],
    year: 2022,
    pageCount: 272,
    synopsis: {
      fr: "Guillaume Fond explique ce qui relie l'intestin au cerveau, et le rôle que l'alimentation joue dans des troubles comme la dépression ou l'hyperactivité. Il en tire des conseils pratiques pour protéger son microbiote et se sentir mieux.",
    },
    synopsisSource: 'web',
  },
  // laprocure.com 874026 and momoxbooks.com (9782226476777, 216 p., June 2022);
  // goodreads.com counts 224.
  "L'Engrenage | Sergueï Jirnov | fr | book": {
    genre: 'essay',
    subgenres: ['Géopolitique', 'Guerre En Ukraine'],
    year: 2022,
    pageCount: 216,
    synopsis: {
      fr: "Ancien officier supérieur du KGB, Sergueï Jirnov démonte les mécanismes qui ont mené à la guerre en Ukraine. Il revient sur le contentieux historique entre les deux pays et sur les protocoles de la dissuasion, et se demande si la disparition de Vladimir Poutine permettrait encore d'en sortir.",
    },
    synopsisSource: 'web',
  },
}

/** From Wikimedia Commons. The Wikipedia article of each names a book the
 *  records hold, and each picture was looked at. */
export const AUTHOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  [
    'Fabrice Arfi',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ee/Fabrice_Arfi.jpg/500px-Fabrice_Arfi.jpg',
  ],
  [
    'Marc-André Selosse',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/Marc-Andr%C3%A9_Selosse.jpg/500px-Marc-Andr%C3%A9_Selosse.jpg',
  ],
  [
    'Marie-Hélène Lafon',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Marie-H%C3%A9l%C3%A8ne_LAFON_-_Festival_international_de_g%C3%A9ographie_2026_par_Micka%C3%ABl_Schauli.jpg/500px-Marie-H%C3%A9l%C3%A8ne_LAFON_-_Festival_international_de_g%C3%A9ographie_2026_par_Micka%C3%ABl_Schauli.jpg',
  ],
  [
    'Gallagher Fenwick',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Gallagher_Fenwick.png/500px-Gallagher_Fenwick.png',
  ],
  [
    'Laure Murat',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Laure_murat_LSlaP_159687.jpg/500px-Laure_murat_LSlaP_159687.jpg',
  ],
  [
    'Adèle Yon',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/20/Librairie_Mollat_-_Ad%C3%A8le_Yon_-_Mon_vrai_nom_est_%C3%89lisabeth_-_2025.jpg/500px-Librairie_Mollat_-_Ad%C3%A8le_Yon_-_Mon_vrai_nom_est_%C3%89lisabeth_-_2025.jpg',
  ],
  [
    'Claudine Monteil',
    'https://upload.wikimedia.org/wikipedia/commons/9/98/Claudine_Monteil_1.jpg',
  ],
  [
    'Akira Mizubayashi',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Akira_mizubayashi_1007471.jpg/500px-Akira_mizubayashi_1007471.jpg',
  ],
  [
    'Camille de Peretti',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Camille_de_Peretti.jpg/500px-Camille_de_Peretti.jpg',
  ],
  [
    'Woody Allen',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Woody-Allen-2015-07-18-by-Adam-Bielawski.jpg/500px-Woody-Allen-2015-07-18-by-Adam-Bielawski.jpg',
  ],
  [
    'Antoine Choplin',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Antoine_Choplin_%28born_1962%29_in_the_video_%27Antoine_Choplin_-_La_barque_de_Masao%27.png/500px-Antoine_Choplin_%28born_1962%29_in_the_video_%27Antoine_Choplin_-_La_barque_de_Masao%27.png',
  ],
  [
    'Yves Coppens',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fc/Yves_Coppens_detail.jpg/500px-Yves_Coppens_detail.jpg',
  ],
  [
    'Léonor de Récondo',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/L%C3%A9onor_de_R%C3%A9condo_199_photo_par_M%C3%A9lanie_Foucault_2011.jpg/500px-L%C3%A9onor_de_R%C3%A9condo_199_photo_par_M%C3%A9lanie_Foucault_2011.jpg',
  ],
  [
    'David Foenkinos',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/David_Foenkinos_Lslap_1550204.jpg/500px-David_Foenkinos_Lslap_1550204.jpg',
  ],
  [
    'Antoine de Saint-Exupéry',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/Antoine_de_Saint-Euxpery_%281920%29.jpg/500px-Antoine_de_Saint-Euxpery_%281920%29.jpg',
  ],
  [
    'Pierre Assouline',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/Salon_du_livre_de_Paris_2011_-_Pierre_Assouline_-_015.jpg/500px-Salon_du_livre_de_Paris_2011_-_Pierre_Assouline_-_015.jpg',
  ],
  [
    'Pierre Loti',
    'https://upload.wikimedia.org/wikipedia/commons/8/89/Pierre_Loti_en_acad%C3%A9micien.jpg',
  ],
  [
    'Sébastien Lapaque',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/S%C3%A9bastien_Lapaque_-_Salon_du_livre_de_Paris_2015.jpg/500px-S%C3%A9bastien_Lapaque_-_Salon_du_livre_de_Paris_2015.jpg',
  ],
  [
    'Christophe Bigot',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Christophe_Bigot.jpg/500px-Christophe_Bigot.jpg',
  ],
  [
    'Grégoire Bouillier',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/96/Gr%C3%A9goire_Bouillier_%28born_1960%29_in_the_video_%27Gr%C3%A9goire_Bouillier_-_Le_syndrome_de_l%27Orangerie%27.png/500px-Gr%C3%A9goire_Bouillier_%28born_1960%29_in_the_video_%27Gr%C3%A9goire_Bouillier_-_Le_syndrome_de_l%27Orangerie%27.png',
  ],
  [
    'Jonathan Coe',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Jonathan_Coe.jpg/500px-Jonathan_Coe.jpg',
  ],
  [
    'Arthur Teboul',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Feu_Chatterton.jpg/500px-Feu_Chatterton.jpg',
  ],
  [
    'Julia Deck',
    'https://upload.wikimedia.org/wikipedia/commons/9/93/Julia_Deck_%28born_1974%29_in_the_video_%27Julia_Deck_-_Ann_d%27Angleterre%27.png',
  ],
  [
    'Daniel Ichbiah',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/1/13/Daniel_Ichbiah.jpg/500px-Daniel_Ichbiah.jpg',
  ],
  [
    'André Manoukian',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/Portrait_de_Andr%C3%A9_Manoukian_-_ZEVENT_2026_par_Micka%C3%ABl_Schauli.jpg/500px-Portrait_de_Andr%C3%A9_Manoukian_-_ZEVENT_2026_par_Micka%C3%ABl_Schauli.jpg',
  ],
  [
    'Maylis de Kerangal',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f9/Maylis_de_Kerangal_%2843498209950%29.png/500px-Maylis_de_Kerangal_%2843498209950%29.png',
  ],
  [
    'Pierre Michon',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b4/Pierre_Michon.jpg/500px-Pierre_Michon.jpg',
  ],
  [
    'Becky Chambers',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Becky_Chambers.jpg/500px-Becky_Chambers.jpg',
  ],
  [
    'Lydie Salvayre',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/Lydie_Salvayre-IMG_0253-square.jpeg/500px-Lydie_Salvayre-IMG_0253-square.jpeg',
  ],
  [
    'Karen Russell',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/KarenRussell.JPG/500px-KarenRussell.JPG',
  ],
  [
    'Kathleen Vereecken',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Kathleen_Vereecken.jpg/500px-Kathleen_Vereecken.jpg',
  ],
]

/** Found by `scripts/missing-ratings.ts`, keyed as `public-ratings` is. */
export const RATINGS: Record<string, PublicRating> = {
  '1984--george-orwell--en': {
    stars: 4.2,
    count: 5882669,
    source: 'goodreads',
  },
  'two-towers--j-r-r-tolkien--en': {
    stars: 4.5,
    count: 1203895,
    source: 'goodreads',
  },
  'dune--frank-herbert--en': {
    stars: 4.3,
    count: 1749335,
    source: 'goodreads',
  },
  'great-gatsby--f-scott-fitzgerald--en': {
    stars: 3.9,
    count: 6227575,
    source: 'goodreads',
  },
  'fahrenheit-451--ray-bradbury--en': {
    stars: 4,
    count: 3053624,
    source: 'goodreads',
  },
  'fellowship-of-the-ring--j-r-r-tolkien--en': {
    stars: 4.4,
    count: 3270315,
    source: 'goodreads',
  },
  'hobbit--j-r-r-tolkien--en': {
    stars: 4.3,
    count: 4701522,
    source: 'goodreads',
  },
  'pride-and-prejudice--jane-austen--en': {
    stars: 4.3,
    count: 5092514,
    source: 'goodreads',
  },
  'sapiens-a-brief-history-of-humankind--yuval-noah-harari--en': {
    stars: 4.3,
    count: 1353435,
    source: 'goodreads',
  },
  'project-hail-mary--andy-weir--en': {
    stars: 4.5,
    count: 1995444,
    source: 'goodreads',
  },
  'martian--andy-weir--en': {
    stars: 4.4,
    count: 1409781,
    source: 'goodreads',
  },
  'petit-prince--antoine-de-saint-exupery--fr': {
    stars: 4.3,
    count: 2659967,
    source: 'goodreads',
  },
  'harry-potter-and-the-chamber-of-secrets--j-k-rowling--en': {
    stars: 4.4,
    count: 4745880,
    source: 'goodreads',
  },
  'etranger--albert-camus--fr': {
    stars: 4,
    count: 1580879,
    source: 'goodreads',
  },
  'harry-potter-and-the-sorcerer-s-stone--j-k-rowling--en': {
    stars: 4.5,
    count: 11995592,
    source: 'goodreads',
  },
}
