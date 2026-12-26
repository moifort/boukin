/** Facts gathered on 2026-12-26 by the data catch-up pass, keyed by work as
 *  the records hold them: title, authors, edition language and format. Public
 *  bibliographic facts only — no reader, no record id. Genres, subgenres,
 *  original first publication years and original synopses come from cited
 *  public sources read that night. All ten records are Kindle ebooks whose
 *  publishers either vary across editions, are unnamed self-published
 *  imprints, or come from print retailer listings, so no ISBN, page count or
 *  publisher. Read by migration 94 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'Hat Trick | Chelsea Curto | en | book': {
    genre: 'romance',
    subgenres: ['Sports Romance', 'Hockey Romance', 'Friends to Lovers'],
    year: 2025,
    synopsis: {
      en: 'After a car accident costs two-time Stanley Cup champion Riley Mitchell his right leg and upends his hockey career, D.C. Stars athletic trainer Lexi Armstrong is put in charge of his rehabilitation. Working closely through his physical and emotional recovery, their late-night banter and growing trust turn a friends-with-benefits arrangement into a lasting romance.',
      fr: 'Après qu’un accident de voiture coûte sa jambe droite à Riley Mitchell, double vainqueur de la Coupe Stanley, et bouleverse sa carrière de hockeyeur, Lexi Armstrong, préparatrice physique des D.C. Stars, prend en charge sa rééducation. Au fil de sa convalescence physique et morale, leur proximité et leurs échanges nocturnes transforment un pacte d’amis avec avantages en une véritable histoire d’amour.',
    },
    synopsisSource: 'web',
  },
  'Just for the Plot | Meghan Quinn | en | book': {
    genre: 'romance',
    subgenres: ['Romantic Comedy', 'Sports Romance', 'Slow Burn'],
    year: 2026,
    synopsis: {
      en: 'San Francisco baseball star Bennett Brinkman has secretly carried a torch for his older sister’s best friend, Bower, for eight years. When she moves into his apartment building, the two try to keep things platonic by starting a private two-person book club for spicy novels, only for the tension between them to spill past the page.',
      fr: 'Vedette du baseball à San Francisco, Bennett Brinkman nourrit secrètement depuis huit ans des sentiments pour Bower, la meilleure amie de sa sœur aînée. Lorsqu’elle emménage dans son immeuble, ils tentent de rester amis en créant un club de lecture privé à deux autour de romans sulfureux, mais la tension entre eux dépasse vite la fiction.',
    },
    synopsisSource: 'web',
  },
  'Because I Killed Him | Edith Birde | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Dark Academia', 'Enemies to Lovers'],
    year: 2026,
    synopsis: {
      en: 'Stripped of her right to carry weapons after killing an abusive high-citizen in self-defense—a death the elite quietly bury—low-citizen former fencing prodigy Loredana Waldsten is thrust into the cutthroat world of Grandmaster University. Hunted amid a generations-old political feud, she enters a dangerous alliance with Edmund Prew, a high-citizen from the rival family bound by a lost wager to shield her inside his circle.',
      fr: 'Privée du droit de porter les armes après avoir tué un membre de la haute société en légitime défense — un meurtre étouffé par l’élite —, Loredana Waldsten, ancienne prodige de l’escrime issue des basses classes, se retrouve plongée dans l’univers impitoyable de Grandmaster University. Traquée au cœur d’une querelle politique vieille de plusieurs générations, elle scelle une alliance risquée avec Edmund Prew, héritier de la famille rivale contraint par un pari perdu de la protéger dans son cercle.',
    },
    synopsisSource: 'web',
  },
  'Veins of Power | Becky Jane Fox | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Enemies to Lovers', 'Slow Burn'],
    year: 2026,
    synopsis: {
      en: 'Lyra Bloom, a sharp-tongued magic user from the lawless Outerlands struggling to rein in an unstable power inside her, is captured after crossing into the tightly controlled Inner Lands and forced into servitude. As rumors of rebellion grow and exiled dragons strike back, she must decide whether to serve as a weapon for the Citadel or help bring down the regime.',
      fr: 'Lyra Bloom, une mage à la langue bien pendue venue des Terres extérieures sans loi et qui peine à maîtriser un pouvoir instable, est capturée après avoir franchi la frontière des Terres intérieures et réduite en servitude. Alors que la rébellion gronde et que les dragons exilés contre-attaquent, elle doit choisir entre devenir une arme au service de la Citadelle ou précipiter la chute du régime.',
    },
    synopsisSource: 'web',
  },
  'Peculiar Stars | Rebecca Yarros | en | book': {
    subgenres: ['Contemporary Romance', 'Forced Proximity', 'Survival Romance'],
    synopsis: {
      en: 'Callista “Lilly” Moran and Darren Knight meet in college despite the gulf between her scholarship background and his wealthy dynasty, before years under his family’s control end in a maritime disaster. Alternating between her present-day recovery and eighteen months stranded on a remote island, the story follows her fight to survive alongside a small group of castaways and a relative of her fiancé.',
      fr: 'Callista « Lilly » Moran et Darren Knight se rencontrent à l’université malgré le fossé entre ses origines modestes et la riche dynastie de ce dernier, avant que des années sous l’emprise de sa famille ne basculent lors d’un naufrage. Alternant entre sa convalescence actuelle et dix-huit mois d’échouage sur une île isolée, le roman suit sa lutte pour survivre aux côtés de quelques rescapés et d’un proche de son fiancé.',
    },
    synopsisSource: 'web',
  },
  'Still Beating | Jennifer Hartmann | en | book': {
    genre: 'romance',
    subgenres: ['Dark Romance', 'Romantic Thriller', 'Enemies to Lovers'],
    year: 2020,
    synopsis: {
      en: 'Cora has never gotten along with Dean, her sister Mandy’s fiancé, until an assailant abducts them both and locks them into a harrowing captivity. Forced to lean on each other to survive and escape, they emerge into a painful aftermath where shared trauma blurs the boundaries between them.',
      fr: 'Cora ne s’est jamais entendue avec Dean, le fiancé de sa sœur Mandy, jusqu’au jour où un agresseur les enlève tous les deux pour les soumettre à une captivité éprouvante. Contraints de s’appuyer l’un sur l’autre pour survivre et s’échapper, ils doivent affronter un retour marqué par le traumatisme, où leur lien inattendu brouille toutes les limites.',
    },
    synopsisSource: 'web',
  },
  'Vesselless | Cortney L. Winn | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Enemies to Lovers'],
    year: 2024,
    synopsis: {
      en: 'Nizzara, the princess and magical heir to the throne of Zarr who can see spirits, enters a deadly magic-channeling tournament to escape an unwanted betrothal without killing or yielding to addictive spirit energy. To survive, she must form a reluctant alliance with Dagen, the former king murdered by her father ten years earlier and now a half-ghost bound by a dark bargain to claim her soul.',
      fr: 'Nizzara, princesse et héritière du trône de Zarr dotée du don rare de percevoir les esprits, s’inscrit à un tournoi de magie mortel pour échapper à des fiançailles imposées, bien décidée à l’emporter sans tuer ni succomber à l’énergie addictive des esprits. Pour survivre, elle doit s’allier à Dagen, l’ancien roi assassiné par son père dix ans plus tôt et revenu en demi-fantôme lié par un pacte sombre visant son âme.',
    },
    synopsisSource: 'web',
  },
  "Please Don't Go | E. Salvador | en | book": {
    genre: 'romance',
    subgenres: ['Sports Romance', 'Second Chance', 'College Romance'],
    year: 2025,
    synopsis: {
      en: 'Paralyzed by unresolved grief, Josefine Resendiz crosses paths on Christmas Day with Daniel Garcia, a gifted college baseball shortstop who hides private guilt and mourning over his brother’s death behind easy charm. Though both try to move on, repeated encounters pull them into an intense bond before either has truly healed.',
      fr: 'Paralysée par un deuil irrésolu, Josefine Resendiz croise le jour de Noël la route de Daniel Garcia, un brillant joueur universitaire de baseball qui dissimule sous son charme sa culpabilité et sa peine après la mort de son frère. Malgré leurs efforts pour avancer chacun de leur côté, leurs retrouvailles répétées nouent entre eux un attachement intense alors qu’aucun des deux n’est encore guéri.',
    },
    synopsisSource: 'web',
  },
  'Behind the Net | Stephanie Archer | en | book': {
    genre: 'romance',
    subgenres: ['Hockey Romance', 'Grumpy Sunshine', 'Forced Proximity'],
    year: 2023,
    synopsis: {
      en: 'After a toxic ex derails her music plans, Pippa Hartley takes a job as a personal assistant only to discover her demanding employer is Jamie Streicher, the brooding starting goalie for the Vancouver Storm and her former high school crush. When Jamie insists she move in to help care for his newly adopted rescue dog, living under one roof softens his guarded exterior and changes everything between them.',
      fr: 'Après qu’un ex toxique fait dérailler ses projets musicaux, Pippa Hartley accepte un poste d’assistante personnelle et découvre que son employeur exigeant n’est autre que Jamie Streicher, le gardien taciturne des Vancouver Storm et son ancien béguin de lycée. Lorsqu’il la fait emménager chez lui pour s’occuper du chien qu’il vient d’adopter, la cohabitation fissure son armure et bouleverse leur relation.',
    },
    synopsisSource: 'web',
  },
  "Archer's Voice | Mia Sheridan | en | book": {
    genre: 'romance',
    subgenres: ['Contemporary Romance', 'Small Town Romance'],
    year: 2014,
    synopsis: {
      en: 'Bree Prescott moves to the quiet lakeside town of Pelion, Maine, hoping to outrun the trauma of her father’s violent murder. There she meets Archer Hale, an isolated, mute man shunned by the community and scarred by his own past, and through patience and sign language the two build a quiet bond that helps both begin to heal.',
      fr: 'Bree Prescott s’installe dans la paisible petite ville lacustre de Pelion, dans le Maine, pour fuir le traumatisme du meurtre violent de son père. Elle y rencontre Archer Hale, un homme muet et isolé, mis à l’écart par la communauté et marqué par son propre passé ; à force de patience et grâce à la langue des signes, ils tissent un lien silencieux qui les aide tous deux à se reconstruire.',
    },
    synopsisSource: 'web',
  },
}
