import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

/** The works left waiting in the data catch-up's queue, looked up in one go on
 *  2026-12-31. Public facts only — no reader, no record id. Read by migration
 *  110 alone. Page counts are the ones the BnF gives the edition the record
 *  names by its ISBN or publisher, unless said otherwise. */

/** Keyed by work as the records hold it: title, authors, edition language and
 *  format. */
export const BOOK_FACTS: Record<string, BookFacts> = {
  // bedetheque.com 10307, the 1982 Dargaud album, looked at.
  'Krane le guerrier | J.P. Gourmelen, Lionel Bret | fr | bande-dessinee': {
    coverUrl: 'https://www.bedetheque.com/media/Couvertures/Couv_10307.jpg',
  },
  // BnF cb47177253w (345 p.); futura-sciences.com, critiqueslibres.com 65168.
  "À l'aube de nouveaux horizons | Nathalie A. Cabrol | fr | book": {
    genre: 'science',
    subgenres: ['Astrobiologie', 'Exploration Spatiale'],
    year: 2023,
    pageCount: 345,
    synopsis: {
      fr: "Sommes-nous seuls dans l'Univers ? L'astrobiologiste Nathalie A. Cabrol fait le point sur la recherche de la vie ailleurs, de l'exploration du système solaire à celle des exoplanètes, jusqu'à l'écoute de signaux venus d'autres civilisations.",
    },
    synopsisSource: 'web',
  },
  // vikidia.org (1890 in English). No page count: a Feedbooks ebook has none.
  'Le Signe des quatre | Arthur Conan Doyle | fr | book': {
    genre: 'crime',
    subgenres: ['Détective', 'Mystère'],
    year: 1890,
    synopsis: {
      fr: "Mary Morstan demande à Sherlock Holmes d'éclaircir la disparition de son père. Holmes et Watson remontent la piste d'un trésor que le capitaine Morstan avait découvert avec un autre homme, et que celui-ci a voulu garder pour lui seul.",
    },
    synopsisSource: 'web',
  },
  // BnF cb45328278h (352 p.; medecinesciences.org counts 370);
  // espace-sciences.org.
  'Jamais seul | Marc-André Selosse | fr | book': {
    genre: 'science',
    subgenres: ['Microbiologie', 'Écologie'],
    year: 2017,
    pageCount: 352,
    synopsis: {
      fr: 'Plantes et animaux ne vivent jamais seuls : des microbes les nourrissent, les protègent et guident leur développement. Marc-André Selosse décrit ces symbioses, et montre ce que nos civilisations leur doivent, à commencer par les aliments fermentés.',
    },
    synopsisSource: 'web',
  },
  // BnF cb46889327c (365 p.), goodreads.com 59563045.
  'À la découverte des Étrusques | Marie-Laurence Haack | fr | book': {
    genre: 'history',
    subgenres: ['Antiquité', 'Archéologie'],
    year: 2021,
    pageCount: 365,
    synopsis: {
      fr: 'Les Étrusques ont disparu au Ier siècle av. J.-C., après leur confrontation avec Rome, et restent en grande partie méconnus. Marie-Laurence Haack raconte leur histoire en même temps que celle des savants qui ont cherché à les comprendre, en passant par leurs sites les plus célèbres.',
    },
    synopsisSource: 'web',
  },
  // BnF cb485869528 (Texto, 383 p.) and cb472022166 (first under this title in
  // 2023); side-ecom-prod-export.cdi.ch 9791021065659.
  'Sarah Bernhardt | Hélène Tierchant | fr | book': {
    genre: 'biography',
    subgenres: ['Théâtre', 'Belle Époque'],
    year: 2023,
    pageCount: 383,
    synopsis: {
      fr: "Sarah Bernhardt ne fut pas seulement une immense comédienne. Muse d'écrivains et de peintres, elle s'engagea contre la peine de mort et pour les droits des femmes. Hélène Tierchant s'appuie sur des sources longtemps inaccessibles pour raconter la vie de cette femme étonnamment moderne.",
    },
    synopsisSource: 'web',
  },
  // BnF cb470590119 (350 p.), odilejacob.fr 9782738148216.
  'La Terre et la Vie | Anne Nédélec | fr | book': {
    genre: 'science',
    subgenres: ['Géologie', 'Évolution', 'Climat'],
    year: 2022,
    pageCount: 350,
    synopsis: {
      fr: "Pourquoi la vie est-elle née dans l'océan ? Qu'a changé l'apparition de l'oxygène ? Anne Nédélec raconte quatre milliards d'années pendant lesquelles la Terre et la vie se sont transformées l'une l'autre, et ce que ce passé apprend sur le climat d'aujourd'hui.",
    },
    synopsisSource: 'web',
  },
  // BnF cb475575321 (303 p.; livreshebdo.fr counts 316), lalibre.be.
  'Un autre m’attend ailleurs | Christophe Bigot | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Biographie Romancée', 'Passion Amoureuse'],
    year: 2024,
    pageCount: 303,
    synopsis: {
      fr: "Marguerite Yourcenar, première femme élue à l'Académie française, vit ses dernières années aux côtés de Jerry Wilson, un photographe américain bien plus jeune qu'elle. Christophe Bigot imagine cette passion inégale, qui aveugle l'écrivaine.",
    },
    synopsisSource: 'web',
  },
  // BnF cb475523688 (429 p.), critiqueslibres.com 69185, livreshebdo.fr.
  "Le syndrome de l'Orangerie | Grégoire Bouillier | fr | book": {
    genre: 'literary-fiction',
    subgenres: ['Enquête', 'Peinture', 'Autofiction'],
    year: 2024,
    pageCount: 429,
    synopsis: {
      fr: "Au musée de l'Orangerie, une crise d'angoisse saisit l'auteur devant les Nymphéas de Monet. Devenu le détective Bmore, il cherche ce que cachent ces tableaux : son enquête passe par la botanique et les amours du peintre, et le mène de Giverny au Japon et à Auschwitz-Birkenau.",
    },
    synopsisSource: 'web',
  },
  // BnF cb475664096 (250 p.), laprocure.com 1919504, livreshebdo.fr.
  'Ann d’Angleterre | Julia Deck | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Récit Autobiographique', 'Relation Mère-fille'],
    year: 2024,
    pageCount: 250,
    synopsis: {
      fr: "En avril 2022, la mère de Julia Deck est victime d'un accident cérébral. Le récit alterne entre les mois d'attente à l'hôpital et la vie d'Ann, une Anglaise passionnée de littérature, installée en France, qui gardait un secret sur ses origines.",
    },
    synopsisSource: 'web',
  },
  // BnF cb47130095r (411 p.; a bookshop counts 480), livreshebdo.fr.
  'Voyage aux frontières de la vie | Nathalie A. Cabrol | fr | book': {
    genre: 'biography',
    subgenres: ['Autobiographie', 'Astrobiologie', 'Exploration'],
    year: 2021,
    pageCount: 411,
    synopsis: {
      fr: "Astrobiologiste à la NASA, puis directrice scientifique du centre SETI, Nathalie A. Cabrol raconte son parcours et ses expéditions. Elle cherche sur Terre, dans les milieux les plus extrêmes, les conditions qui permettraient à la vie d'exister ailleurs.",
    },
    synopsisSource: 'web',
  },
  // BnF cb35826614n (Pocket, ISBN 2266069950, 395 p.), laprocure.com 893953.
  'Bill Gates et la saga de Microsoft | Daniel Ichbiah | fr | book': {
    genre: 'biography',
    subgenres: ['Informatique', "Histoire D'entreprise"],
    year: 1995,
    pageCount: 395,
    publisher: 'Pocket',
    synopsis: {
      fr: "À partir d'entretiens avec Bill Gates et ses collaborateurs, Daniel Ichbiah retrace la jeunesse du fondateur de Microsoft, la création de l'entreprise, l'accord décisif conclu avec IBM et la période difficile qui entoura la naissance de Windows.",
    },
    synopsisSource: 'web',
  },
  // BnF cb475001415 (Buchet-Chastel, 202 p.; actualitte.com counts 208),
  // lalibre.be.
  'La Barque de Masao | Antoine Choplin | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Relation Père-fille', 'Japon', 'Art'],
    year: 2024,
    pageCount: 202,
    synopsis: {
      fr: "Ouvrier sur l'île de Naoshima, Masao retrouve sa fille Harumi plus de dix ans après leur dernière rencontre. Devenue architecte, elle travaille au musée de l'île voisine de Teshima. Il lui raconte Kazue, sa mère, ses années de gardien de phare et la barque qu'il a construite de ses mains.",
    },
    synopsisSource: 'web',
  },
  // BnF cb470586707 (443 p.), odilejacob.fr 9782738157683.
  'Une mémoire de mammouth | Yves Coppens | fr | book': {
    genre: 'science',
    subgenres: ['Paléontologie', 'Préhistoire', 'Souvenirs'],
    year: 2022,
    pageCount: 443,
    synopsis: {
      fr: "De son émerveillement d'enfant devant ses premiers fossiles aux astéroïdes qui tournent entre Mars et Jupiter, Yves Coppens raconte sa vie de paléontologue en trente-six histoires. On y croise les premiers habitants de la Terre, les derniers néandertaliens et beaucoup de mammouths.",
    },
    synopsisSource: 'web',
  },
  // BnF cb45830590b (Folio 6698, ISBN 9782072832772, 464 p.);
  // bibliosurf.com (January 2018).
  'Retour à Séfarad | Pierre Assouline | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Quête Identitaire', 'Espagne', 'Judaïsme Séfarade'],
    year: 2018,
    pageCount: 464,
    synopsis: {
      fr: "En 2015, l'Espagne ouvre sa nationalité aux descendants des Juifs expulsés en 1492. Pierre Assouline fait la demande d'un passeport espagnol, et cette démarche devient un voyage à travers le pays, son histoire et la question de l'appartenance.",
    },
    synopsisSource: 'web',
  },
  // BnF cb474155823 (484 p.), leclaireur.fnac.com, universalis.fr.
  'Les Yeux de Mona | Thomas Schlesser | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Roman Initiatique', "Histoire De L'art"],
    year: 2024,
    pageCount: 484,
    synopsis: {
      fr: "Mona, une petite fille d'une dizaine d'années, risque de perdre la vue. Pendant cinquante-deux semaines, son grand-père l'emmène chaque semaine au musée découvrir une œuvre, pour qu'elle garde en elle toute la beauté du monde.",
    },
    synopsisSource: 'web',
  },
  // BnF cb43892707z (278 p.), bnf.fr (Goncourt 2014).
  'Pas pleurer | Lydie Salvayre | fr | book': {
    genre: 'literary-fiction',
    subgenres: ["Guerre D'espagne", 'Mémoire Familiale'],
    year: 2014,
    pageCount: 278,
    synopsis: {
      fr: "Deux voix racontent la guerre d'Espagne : celle de Montse, qui se rappelle l'été 1936 et sa jeunesse, et celle de Bernanos, témoin révolté de la terreur franquiste dans Les Grands Cimetières sous la lune. Le roman a reçu le prix Goncourt 2014.",
    },
    synopsisSource: 'web',
  },
  // BnF cb47115816m and cb474145042 (77 p. in both Gallimard editions),
  // bibliosurf.com.
  'Le Muguet rouge | Christian Bobin | fr | book': {
    genre: 'poetry',
    subgenres: ['Prose Poétique', 'Fragments', 'Deuil'],
    year: 2022,
    pageCount: 77,
    synopsis: {
      fr: "Le narrateur reçoit la visite de son père mort, qui lui montre deux brins de muguet rouge, une fleur qui n'existe pas. Il le suit à travers un Jura de lacs, d'auberges et de prés en pente, dans un texte écrit par fragments.",
    },
    synopsisSource: 'web',
  },
  // BnF cb467201842 (222 p.), critiqueslibres.com 59953, letemps.ch.
  'Vivre avec nos morts | Delphine Horvilleur | fr | book': {
    genre: 'essay',
    subgenres: ['Deuil', 'Judaïsme', 'Spiritualité'],
    year: 2021,
    pageCount: 222,
    synopsis: {
      fr: 'Rabbin, Delphine Horvilleur accompagne des familles en deuil. À partir de ces rencontres, elle réfléchit à la place que gardent les disparus auprès des vivants, et compose un petit traité de consolation.',
    },
    synopsisSource: 'web',
  },
  // BnF cb46747957g (Fleuve, 393 p.; the Pocket has 442), leclaireur.fnac.com.
  "Mademoiselle Coco et l'eau de l'amour | Michelle Marly | fr | book": {
    genre: 'historical-fiction',
    subgenres: ['Biographie Romancée', 'Années Folles', 'Parfum'],
    // The German original, Mademoiselle Coco und der Duft der Liebe (goodreads.com).
    year: 2018,
    pageCount: 393,
    synopsis: {
      fr: "Hiver 1919-1920. Gabrielle Chanel, dite Coco, vient de perdre l'amour de sa vie. Pour surmonter sa douleur, elle reprend un projet né à deux : créer sa propre eau de toilette. Ses recherches la mènent à Ernest Beaux, parfumeur de la cour du tsar, et au N°5.",
    },
    synopsisSource: 'web',
  },
  // BnF cb45683655h (146 p., « des préjugés au racisme, les réponses à vos
  // questions »).
  "On vient vraiment tous d'Afrique ? | Évelyne Heyer, Carole Reynaud-Paligot | fr | book": {
    genre: 'science',
    subgenres: ['Anthropologie', 'Racisme'],
    year: 2019,
    pageCount: 146,
    synopsis: {
      fr: "L'anthropologue généticienne Évelyne Heyer et l'historienne Carole Reynaud-Paligot répondent aux questions que tout le monde se pose sur les origines humaines, les préjugés et le racisme.",
    },
    synopsisSource: 'web',
  },
  // actualitte.com 9782715264182 (essay, biography, 22 August 2024).
  'Avec Pierre de Ronsard | Franck Maubert | fr | book': {
    genre: 'biography',
    subgenres: ['Poésie', 'Renaissance'],
    year: 2024,
  },
  // The Way of Kings, Tor, 31 August 2010 (wikipedia.org).
  'La Voie des rois, volume 1 - Les archives de Roshar | Brandon Sanderson | fr | audiobook': {
    subgenres: ['High Fantasy', 'Fantasy Épique'],
    year: 2010,
  },
  // BnF cb48827428j (235 p.; livreshebdo.fr counts 240).
  'Une pension en Italie | Philippe Besson | fr | book': { pageCount: 235 },
  // BnF cb48720797b (381 p.; livreshebdo.fr counts 384).
  'Le Chat du jardinier | Thomas Schlesser | fr | book': { pageCount: 381 },
  // BnF cb48829210d (475 p.).
  'Quand vient la tempête | Karen Russell | fr | book': { pageCount: 475 },
  // BnF cb47650469k (192 p.).
  'Tout le monde aime Clara | David Foenkinos | fr | book': { pageCount: 192 },
  // leclaireur.fnac.com (romantasy; the original came out on 2 May 2023). No
  // page count, ISBN or publisher: the record does not say which edition it is.
  'Fourth Wing | Rebecca Yarros | fr | book': {
    subgenres: ['Romantasy', 'Dragons', 'Académie'],
    year: 2023,
    synopsis: {
      fr: "Violet Sorrengail se destinait à une vie paisible de scribe. Elle se retrouve à l'Académie de guerre de Basgiath, où l'on forme les cavaliers de dragons et où l'échec se paie de la vie.",
    },
    synopsisSource: 'web',
  },
}
