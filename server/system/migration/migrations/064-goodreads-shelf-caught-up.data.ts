/** Facts gathered on 2026-12-13 by the nightly data catch-up for the books
 *  a Goodreads import of 2026-12-12 brought in without genre, subgenres or
 *  synopsis, keyed by work as the records hold them: title, authors, edition
 *  language and format. Public bibliographic facts only — no reader, no record
 *  id. Genres and subgenres (in the edition's language) and synopses come from
 *  what is commonly known of each work; the synopsis is written in our own
 *  words, in French, the language of the reader who holds them. A work whose
 *  plot is not known well enough gets its genre and subgenres alone. Read by
 *  migration 64 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'A Court of Wings and Ruin | Sarah J. Maas | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Fae'],
    synopsis: {
      fr: "Feyre revient à la Cour du Printemps en espionne pour la Cour de la Nuit, tandis que le roi d'Hybern prépare l'invasion de Prythian et du monde des humains. Les Cours, rivales de toujours, doivent s'allier pour une guerre qui décidera du sort des deux mondes.",
    },
    synopsisSource: 'knowledge',
  },
  'The Story of the Lost Child | Elena Ferrante | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Family Saga', 'Female Friendship'],
    synopsis: {
      fr: "Dernier volet de la saga napolitaine : Elena, devenue une écrivaine reconnue, revient vivre à Naples, près de Lila. Les deux amies traversent la maturité entre succès, rivalités et deuils, jusqu'à la disparition de la fille de Lila, qui hante leurs dernières années.",
    },
    synopsisSource: 'knowledge',
  },
  'We Should All Be Feminists | Chimamanda Ngozi Adichie | fr | book': {
    genre: 'essay',
    subgenres: ['Féminisme'],
    synopsis: {
      fr: "Tiré d'une conférence TEDx, ce court essai explique ce que signifie être féministe aujourd'hui. À partir de souvenirs vécus au Nigeria et ailleurs, Chimamanda Ngozi Adichie montre comment les rôles de genre enferment femmes et hommes, et plaide pour une autre éducation.",
    },
    synopsisSource: 'knowledge',
  },
  'The Girl With the Dragon Tattoo | Stieg Larsson | en | book': {
    genre: 'crime',
    subgenres: ['Nordic Noir', 'Mystery'],
    synopsis: {
      fr: "Le journaliste Mikael Blomkvist, condamné pour diffamation, est engagé par l'industriel Henrik Vanger pour élucider la disparition de sa petite-nièce Harriet, quarante ans plus tôt. Il fait équipe avec Lisbeth Salander, hackeuse marginale et redoutable, et l'enquête met au jour les secrets violents de la famille Vanger.",
    },
    synopsisSource: 'knowledge',
  },
  'The Japanese Lover | Isabel Allende | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Historical Romance', 'Family Saga'],
    synopsis: {
      fr: "À San Francisco, la jeune Irina, employée d'une maison de retraite, se lie avec Alma Belasco, une vieille dame élégante. Avec le petit-fils d'Alma, elle découvre l'amour secret qui unit Alma depuis l'adolescence à Ichimei, fils du jardinier japonais de la famille, interné pendant la guerre.",
    },
    synopsisSource: 'knowledge',
  },
  'The Genius | Jesse Kellerman | en | book': {
    genre: 'thriller',
    subgenres: ['Psychological Thriller', 'Art World'],
    synopsis: {
      fr: "Ethan Muller, galeriste new-yorkais, découvre des milliers de dessins laissés par Victor Cracke, un locataire disparu d'un immeuble de son père. Alors que l'œuvre fait sensation, un policier à la retraite reconnaît dans certains portraits des enfants assassinés des décennies plus tôt.",
    },
    synopsisSource: 'knowledge',
  },
  'Dans le café de la jeunesse perdue | Patrick Modiano | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Roman Parisien', 'Mémoire'],
    synopsis: {
      fr: "Dans le Paris des années 1960, plusieurs voix évoquent Louki, jeune femme qui fréquentait le café Le Condé. Un étudiant, un détective et son amant tentent de comprendre qui elle était et ce qu'elle fuyait.",
    },
    synopsisSource: 'knowledge',
  },
  'Tell Me Everything | Elizabeth Strout | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Small Town', 'Friendship'],
    synopsis: {
      fr: "À Crosby, dans le Maine, l'avocat Bob Burgess défend un homme soupçonné d'avoir tué sa mère, tandis que l'écrivaine Lucy Barton et Olive Kitteridge se racontent la vie de gens ordinaires. Le roman entremêle ces histoires autour de la solitude et du besoin d'être écouté.",
    },
    synopsisSource: 'knowledge',
  },
  'Shield of Sparrows | Devney Perry | en | book': { genre: 'fantasy', subgenres: ['Romantasy'] },
  'Educated | Tara Westover | en | book': {
    genre: 'biography',
    subgenres: ['Memoir'],
    synopsis: {
      fr: "Tara Westover grandit dans les montagnes de l'Idaho, au sein d'une famille survivaliste qui refuse l'école et la médecine. Sans jamais avoir été scolarisée, elle apprend seule pour entrer à l'université, jusqu'à un doctorat à Cambridge, au prix d'une rupture avec les siens.",
    },
    synopsisSource: 'knowledge',
  },
  'The Dilemmas of Working Women | Fumio Yamamoto | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Short Stories', 'Japanese Literature'],
  },
  'Book Lovers | Emily Henry | en | book': {
    genre: 'romance',
    subgenres: ['Romantic Comedy', 'Enemies To Lovers'],
    synopsis: {
      fr: "Nora Stephens, agente littéraire new-yorkaise redoutable, suit sa sœur pour un mois de vacances dans la petite ville de Sunshine Falls. Elle y croise sans cesse Charlie Lastra, un éditeur ombrageux qu'elle connaît trop bien, et leur rivalité se change en attirance.",
    },
    synopsisSource: 'knowledge',
  },
  'Wild Swans: Three Daughters of China | Jung Chang | fr | book': {
    genre: 'biography',
    subgenres: ['Mémoires', 'Histoire De La Chine'],
    synopsis: {
      fr: "Jung Chang retrace la vie de trois générations de femmes de sa famille : sa grand-mère, concubine d'un seigneur de guerre, sa mère, cadre du Parti communiste, et elle-même, garde rouge puis exilée. À travers elles se dessine l'histoire de la Chine au XXᵉ siècle.",
    },
    synopsisSource: 'knowledge',
  },
  'Throne of Glass | Sarah J. Maas | en | book': {
    genre: 'fantasy',
    subgenres: ['High Fantasy', 'Assassins'],
    synopsis: {
      fr: "Celaena Sardothien, jeune assassin condamnée aux mines de sel d'Endovier, se voit promettre la liberté si elle remporte le tournoi qui désignera le champion du roi d'Adarlan. Mais au château, les concurrents meurent un à un, tués par une force mystérieuse.",
    },
    synopsisSource: 'knowledge',
  },
  'Outline | Rachel Cusk | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Autofiction'],
    synopsis: {
      fr: "Une romancière anglaise passe l'été à Athènes pour animer un atelier d'écriture. Au fil de ses conversations avec un voisin d'avion, des amis et ses élèves, elle écoute les autres raconter leur vie, et son propre portrait se dessine en creux.",
    },
    synopsisSource: 'knowledge',
  },
  'Of Women and Salt | Gabriela Garcia | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Family Saga', 'Immigration'],
    synopsis: {
      fr: "De Cuba au XIXᵉ siècle jusqu'à Miami aujourd'hui, le roman suit plusieurs générations de femmes d'une même famille. Jeanette, en lutte contre la dépendance, cherche à comprendre le passé de sa mère Carmen et tente d'aider la fille d'une voisine arrêtée par les services de l'immigration.",
    },
    synopsisSource: 'knowledge',
  },
  'Heat of the Everflame | Penn Cole | fr | book': { genre: 'fantasy', subgenres: ['Romantasy'] },
  'Summer in the City | Alex Aster | en | book': {
    genre: 'romance',
    subgenres: ['Romantic Comedy'],
  },
  'Un soir de décembre | Delphine de Vigan | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Roman Psychologique'],
    synopsis: {
      fr: "Mathieu, marié, père de deux enfants, vient de publier son premier roman quand il reçoit les lettres d'une femme qu'il a passionnément aimée quinze ans plus tôt. Ces lettres font ressurgir une passion ancienne et ébranlent sa vie bien réglée.",
    },
    synopsisSource: 'knowledge',
  },
  'The Most Fun We Ever Had | Claire Lombardo | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Family Saga'],
    synopsis: {
      fr: "À Chicago, les quatre sœurs Sorenson ont grandi à l'ombre du mariage passionné de leurs parents. Quand réapparaît le fils que l'une d'elles a fait adopter à la naissance, les rivalités et les secrets de la famille remontent sur plusieurs décennies.",
    },
    synopsisSource: 'knowledge',
  },
  'Marina | Carlos Ruiz Zafón | es | book': {
    genre: 'horror',
    subgenres: ['Novela Gótica', 'Juvenil'],
    synopsis: {
      fr: "Barcelone, 1980. Óscar, élève d'un pensionnat, rencontre Marina et son père, un peintre malade, dans une vieille maison de Sarrià. Ensemble, ils suivent une mystérieuse femme en noir et découvrent une sombre histoire de corps artificiels et de résurrection.",
    },
    synopsisSource: 'knowledge',
  },
  'Me Before You | Jojo Moyes | fr | book': {
    genre: 'romance',
    subgenres: ['Romance Contemporaine', 'Drame'],
    synopsis: {
      fr: 'Louisa Clark, jeune femme sans grande ambition, est engagée pour tenir compagnie à Will Traynor, un homme brillant devenu tétraplégique après un accident. Entre eux naît un lien inattendu, alors que Louisa découvre que Will a décidé de mettre fin à ses jours.',
    },
    synopsisSource: 'knowledge',
  },
  "Dans le jardin de l'ogre | Leïla Slimani | fr | book": {
    genre: 'literary-fiction',
    subgenres: ['Roman Psychologique', 'Addiction'],
    synopsis: {
      fr: "Adèle, journaliste parisienne mariée à un chirurgien et mère d'un petit garçon, mène une vie en apparence parfaite. Elle est pourtant dévorée par une addiction au sexe qui la pousse à multiplier les aventures et menace de tout faire s'effondrer.",
    },
    synopsisSource: 'knowledge',
  },
  'The Safekeep | Yael van der Wouden | fr | book': {
    genre: 'historical-fiction',
    subgenres: ['Roman Historique', 'Romance Lesbienne'],
    synopsis: {
      fr: "Aux Pays-Bas, en 1961, Isabel vit seule dans la maison de campagne de sa famille, qu'elle garde jalousement. Son frère y installe sa petite amie Eva, dont la présence l'exaspère puis l'attire, jusqu'à ce qu'un secret hérité de la guerre éclate.",
    },
    synopsisSource: 'knowledge',
  },
  'Fated Throne | Caroline Peckham | fr | book': { genre: 'fantasy', subgenres: ['Romantasy'] },
  'The Vanishing Half | Brit Bennett | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Family Saga', 'Race And Identity'],
    synopsis: {
      fr: "Les jumelles Vignes grandissent dans une petite ville noire de Louisiane où l'on valorise la peau claire, puis s'enfuient à seize ans. Desiree revient plus tard au village avec sa fille, tandis que Stella vit en se faisant passer pour blanche et cache son passé à tous.",
    },
    synopsisSource: 'knowledge',
  },
  'The Unhoneymooners | Christina Lauren | en | book': {
    genre: 'romance',
    subgenres: ['Romantic Comedy', 'Enemies To Lovers'],
    synopsis: {
      fr: "Au mariage de sa sœur jumelle, Olive est l'une des seules à échapper à une intoxication alimentaire, avec Ethan, le frère du marié, qu'elle déteste. Tous deux partent à Hawaï profiter du voyage de noces offert, en se faisant passer pour mariés.",
    },
    synopsisSource: 'knowledge',
  },
  'Cleopatra and Frankenstein | Coco Mellors | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Contemporary Fiction'],
    synopsis: {
      fr: 'À New York, Cleo, jeune peintre britannique, épouse Frank, publicitaire de vingt ans son aîné, quelques mois après leur rencontre. Le roman suit leur mariage et leur entourage, entre fêtes, dépression et addictions.',
    },
    synopsisSource: 'knowledge',
  },
  'Till Summer Do Us Part | Meghan Quinn | fr | book': {
    genre: 'romance',
    subgenres: ['Comédie Romantique'],
  },
  "Quicksilver Bonus Scenes: Kingfisher's POV | Callie Hart | fr | audiobook": {
    genre: 'fantasy',
    subgenres: ['Romantasy'],
  },
  "La Vie d'une autre | Frédérique Deghelt | fr | book": {
    genre: 'literary-fiction',
    subgenres: ['Roman Psychologique'],
    synopsis: {
      fr: "Marie, vingt-cinq ans, se réveille un matin après une nuit d'amour et découvre que douze ans ont passé : elle est mariée, mère de trois enfants, et ne se souvient de rien. Elle doit apprivoiser cette vie inconnue et comprendre la femme qu'elle est devenue.",
    },
    synopsisSource: 'knowledge',
  },
  'Amy and Isabelle | Elizabeth Strout | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Mother-Daughter', 'Small Town'],
    synopsis: {
      fr: "Dans une petite ville ouvrière de Nouvelle-Angleterre, Isabelle élève seule sa fille Amy, seize ans. Quand Amy a une liaison avec son professeur de mathématiques, la relation entre la mère et la fille se tend et fait remonter les secrets d'Isabelle.",
    },
    synopsisSource: 'knowledge',
  },
  'Jane Eyre | Evelyn Attwood | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Graded Reader', 'Gothic Romance'],
    synopsis: {
      fr: 'Une adaptation simplifiée du roman de Charlotte Brontë. Orpheline maltraitée, Jane Eyre devient gouvernante à Thornfield et tombe amoureuse de son maître, Mr Rochester, qui cache un terrible secret dans le grenier de la maison.',
    },
    synopsisSource: 'knowledge',
  },
  'The Last Runaway | Tracy Chevalier | en | book': {
    genre: 'historical-fiction',
    subgenres: ['Underground Railroad', 'Quaker'],
    synopsis: {
      fr: "En 1850, la quakeresse anglaise Honor Bright émigre dans l'Ohio. Elle y découvre une Amérique où un réseau clandestin aide les esclaves en fuite, et doit choisir entre ses principes et la loi.",
    },
    synopsisSource: 'knowledge',
  },
  'The Hating Game | Sally Thorne | fr | book': {
    genre: 'romance',
    subgenres: ['Comédie Romantique', 'Ennemis Aux Amants'],
    synopsis: {
      fr: "Lucy Hutton et Joshua Templeman, assistants des deux codirigeants d'une maison d'édition, se détestent cordialement. Quand une promotion les met en concurrence, leur rivalité tourne au jeu de séduction.",
    },
    synopsisSource: 'knowledge',
  },
  'I Am Not Your Baby Mother | Candice Brathwaite | en | book': {
    genre: 'essay',
    subgenres: ['Memoir', 'Motherhood'],
    synopsis: {
      fr: "Candice Brathwaite raconte sa maternité de femme noire au Royaume-Uni et dénonce le racisme et les stéréotypes qui visent les mères noires, absentes de l'image idéalisée de la maternité.",
    },
    synopsisSource: 'knowledge',
  },
  'The Amber Spyglass | Philip Pullman | en | book': {
    genre: 'fantasy',
    subgenres: ['Young Adult', 'Parallel Worlds'],
    synopsis: {
      fr: "Dernier tome de la trilogie À la croisée des mondes. Will part délivrer Lyra, endormie et retenue par sa mère, tandis que Lord Asriel mène la guerre contre l'Autorité. Les deux enfants descendent jusqu'au monde des morts.",
    },
    synopsisSource: 'knowledge',
  },
  'Mad About the Boy | Helen Fielding | en | book': {
    genre: 'humor',
    subgenres: ['Romantic Comedy'],
    synopsis: {
      fr: "Bridget Jones, désormais veuve et mère de deux enfants, tente à cinquante et un ans de retrouver une vie amoureuse, entre réseaux sociaux, régimes et un amant bien plus jeune qu'elle.",
    },
    synopsisSource: 'knowledge',
  },
  'Little Women | Louisa May Alcott | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Classique', "Roman D'Apprentissage"],
    synopsis: {
      fr: 'Pendant la guerre de Sécession, les quatre sœurs March, Meg, Jo, Beth et Amy, grandissent en Nouvelle-Angleterre avec leur mère tandis que leur père est au front. Entre pauvreté, ambitions et premières amours, elles apprennent à devenir des femmes.',
    },
    synopsisSource: 'knowledge',
  },
  'Universality | Natasha Brown | en | book': { genre: 'literary-fiction', subgenres: ['Satire'] },
  'The Housekeeper and the Professor | Yōko Ogawa | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Japanese Literature'],
    synopsis: {
      fr: 'Une aide-ménagère est engagée chez un ancien professeur de mathématiques dont la mémoire ne dure que quatre-vingts minutes depuis un accident. Chaque jour, il lui fait découvrir la beauté des nombres, et une amitié se noue avec elle et son fils.',
    },
    synopsisSource: 'knowledge',
  },
  'Silver Sparrow | Tayari Jones | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Family Drama'],
    synopsis: {
      fr: "À Atlanta, dans les années 1980, James Witherspoon mène une double vie avec deux épouses et deux filles. Dana, la fille de la famille cachée, connaît l'existence de Chaurisse, qui ignore tout de la sienne, jusqu'à ce que leurs vies se croisent.",
    },
    synopsisSource: 'knowledge',
  },
  'Three Summers | Margarita Liberaki | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Coming Of Age', 'Greek Literature'],
    synopsis: {
      fr: "Dans une maison de campagne près d'Athènes, avant la guerre, trois sœurs, Maria, Infanta et Katerina, vivent trois étés de découvertes amoureuses et de choix de vie.",
    },
    synopsisSource: 'knowledge',
  },
  'White Ivy | Susie Yang | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Roman Psychologique'],
    synopsis: {
      fr: "Ivy Lin, fille d'immigrés chinois élevée près de Boston, rêve d'appartenir au monde des familles blanches et aisées. Adulte, elle retrouve Gideon Speyer, son amour d'enfance, et ment pour conquérir cette vie, jusqu'à ce que son passé la rattrape.",
    },
    synopsisSource: 'knowledge',
  },
  'En finir avec Eddy Bellegueule | Édouard Louis | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Autofiction', "Roman D'Apprentissage"],
    synopsis: {
      fr: "Dans un village ouvrier de Picardie, Eddy grandit dans une famille pauvre où la violence et la virilité font loi. Moqué et battu parce qu'il est efféminé, il raconte son enfance et sa fuite vers une autre vie.",
    },
    synopsisSource: 'knowledge',
  },
  'Almond | Sohn Won-Pyung | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Coming Of Age', 'Korean Literature'],
    synopsis: {
      fr: "Yunjae, adolescent atteint d'alexithymie, ne ressent ni peur ni colère. Après l'agression qui tue sa grand-mère et plonge sa mère dans le coma, il se lie avec Gon, un garçon violent et blessé.",
    },
    synopsisSource: 'knowledge',
  },
  'Wild Card | Elsie Silver | fr | book': {
    genre: 'romance',
    subgenres: ['Romance Contemporaine'],
  },
  'The Mountains Sing | Nguyễn Phan Quế Mai | en | book': {
    genre: 'historical-fiction',
    subgenres: ['Family Saga', 'Vietnam War'],
    synopsis: {
      fr: 'À Hanoï, Trần Diệu Lan raconte à sa petite-fille Hương sa vie à travers la famine, la réforme agraire et les guerres, pendant que Hương attend le retour de ses parents partis au combat.',
    },
    synopsisSource: 'knowledge',
  },
  'Yellowface | R.F. Kuang | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Satire'],
    synopsis: {
      fr: "À la mort de son amie Athena Liu, romancière à succès, June Hayward s'empare de son manuscrit inédit et le publie sous son nom. Le livre triomphe, mais les soupçons qui montent sur les réseaux sociaux menacent de la démasquer.",
    },
    synopsisSource: 'knowledge',
  },
  'This is Gonna End in Tears | Liza Klaussmann | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Contemporary Fiction'],
  },
  'Dominicana | Angie Cruz | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Immigration', 'Coming Of Age'],
    synopsis: {
      fr: 'En 1965, Ana, quinze ans, quitte la République dominicaine pour New York après un mariage arrangé avec Juan, de bien des années son aîné. Enfermée dans un petit appartement, elle cherche à se faire une place et à aider sa famille restée au pays.',
    },
    synopsisSource: 'knowledge',
  },
  'Un fils parfait | Mathieu Menegaux | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Roman Psychologique'],
  },
  'Kim Jiyoung, Born 1982 | Cho Nam-Joo | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Feminism', 'Korean Literature'],
    synopsis: {
      fr: "Kim Jiyoung, trentenaire de Séoul, se met soudain à parler avec la voix d'autres femmes. Le récit de son parcours, de l'enfance à la maternité, révèle les discriminations ordinaires que subissent les femmes en Corée du Sud.",
    },
    synopsisSource: 'knowledge',
  },
  'Below Zero | Ali Hazelwood | en | book': {
    genre: 'romance',
    subgenres: ['Contemporary Romance', 'STEM'],
    synopsis: {
      fr: "Hannah, ingénieure à la NASA, se retrouve blessée et seule dans l'Arctique après une mission qui tourne mal. C'est Ian Floyd, l'ingénieur qui l'attire depuis des années, qui vient la secourir.",
    },
    synopsisSource: 'knowledge',
  },
  'Amma | Saraid de Silva | en | book': { genre: 'literary-fiction', subgenres: ['Family Saga'] },
  'A Court of Mist and Fury | Sarah J. Maas | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Fae'],
    synopsis: {
      fr: "Après avoir sauvé Tamlin et la Cour du Printemps, Feyre, devenue immortelle, reste hantée par les épreuves subies sous la Montagne. Elle doit honorer le marché passé avec Rhysand, seigneur de la Cour de la Nuit, et découvre peu à peu un monde et un pouvoir qu'elle ignorait.",
    },
    synopsisSource: 'knowledge',
  },
  'Salt Slow | Julia Armfield | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Short Stories', 'Magical Realism'],
    synopsis: {
      fr: 'Recueil de nouvelles étranges où le corps, la mer et les métamorphoses occupent le premier plan : des femmes et des jeunes filles y vivent des transformations surnaturelles qui disent leurs désirs et leurs peurs.',
    },
    synopsisSource: 'knowledge',
  },
  'Last Summer in the City | Gianfranco Calligarich | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Italian Literature'],
    synopsis: {
      fr: 'Dans la Rome de la fin des années 1960, Leo Gazzarra, trentenaire désabusé, vit de petits boulots et dérive de bar en bar. Sa rencontre avec Arianna, jeune femme insaisissable, ne parvient pas à le tirer de sa mélancolie.',
    },
    synopsisSource: 'knowledge',
  },
  'Rain of Shadows and Endings | Melissa K. Roehrich | fr | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy'],
  },
  'Fin de partie | Samuel Beckett | fr | book': {
    genre: 'drama',
    subgenres: ["Théâtre De L'Absurde"],
    synopsis: {
      fr: 'Dans une pièce close, Hamm, aveugle et paralysé, tyrannise Clov, son serviteur, tandis que ses parents, Nagg et Nell, vivent dans des poubelles. Tous attendent une fin qui ne vient pas.',
    },
    synopsisSource: 'knowledge',
  },
  'Bel Canto | Ann Patchett | fr | book': {
    genre: 'literary-fiction',
    subgenres: ["Prise D'Otages"],
    synopsis: {
      fr: "Dans un pays d'Amérique du Sud, un commando prend en otage les invités d'une réception donnée en l'honneur d'un industriel japonais, venu écouter la soprano Roxane Coss. Pendant des mois de captivité, otages et ravisseurs se rapprochent autour de la musique.",
    },
    synopsisSource: 'knowledge',
  },
  'Empire of Storms | Sarah J. Maas | en | book': {
    genre: 'fantasy',
    subgenres: ['High Fantasy'],
    synopsis: {
      fr: "Aelin Galathynius, reine de Terrasen, doit rassembler des alliés pour affronter l'armée d'Erawan et ses démons Valg. Tandis que ses compagnons se dispersent, elle cherche les clés du Wyrd et se prépare à des sacrifices décisifs.",
    },
    synopsisSource: 'knowledge',
  },
  "The Flatshare | Beth O'Leary | en | book": {
    genre: 'romance',
    subgenres: ['Romantic Comedy'],
    synopsis: {
      fr: "À court d'argent après une rupture, Tiffy partage un appartement londonien avec Leon, infirmier de nuit : elle l'occupe le soir et le week-end, lui le jour. Ils ne se croisent jamais et communiquent par post-it, jusqu'à tomber amoureux.",
    },
    synopsisSource: 'knowledge',
  },
  'The Night We Met | Abby Jimenez | fr | book': {
    genre: 'romance',
    subgenres: ['Comédie Romantique'],
  },
  'All the Lovers in the Night | Mieko Kawakami | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Japanese Literature'],
    synopsis: {
      fr: 'Fuyuko Irie, correctrice solitaire à Tokyo, vit presque coupée du monde. Encouragée par une collègue, elle commence à sortir, boit pour se donner du courage et se lie avec Mitsutsuka, un professeur de physique.',
    },
    synopsisSource: 'knowledge',
  },
  'The Pisces | Melissa Broder | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Magical Realism'],
    synopsis: {
      fr: 'Lucy, doctorante en pleine crise après une rupture, garde la maison de sa sœur à Venice Beach. Elle y tombe amoureuse de Theo, un nageur qui se révèle être un homme-poisson.',
    },
    synopsisSource: 'knowledge',
  },
  'The Autobiography of Malcolm X | Malcolm X | en | book': {
    genre: 'biography',
    subgenres: ['Autobiography', 'Civil Rights'],
    synopsis: {
      fr: "Écrite avec Alex Haley, l'autobiographie retrace la vie de Malcolm Little, de son enfance marquée par le racisme à la délinquance et à la prison, puis sa conversion à la Nation of Islam et son combat pour les droits des Noirs américains.",
    },
    synopsisSource: 'knowledge',
  },
  'Dating You / Hating You | Christina Lauren | fr | book': {
    genre: 'romance',
    subgenres: ['Comédie Romantique'],
    synopsis: {
      fr: "Carter et Evie, agents artistiques à Hollywood, se plaisent dès leur rencontre. Quand leurs agences fusionnent et qu'ils se disputent le même poste, leur histoire tourne à la guerre ouverte.",
    },
    synopsisSource: 'knowledge',
  },
  'Bellies | Nicola Dinan | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Queer Fiction'],
    synopsis: {
      fr: "Tom, étudiant à Londres, tombe amoureux de Ming, jeune dramaturge. Quand Ming annonce être une femme trans, leur relation et l'idée que chacun se fait de lui-même sont mises à l'épreuve.",
    },
    synopsisSource: 'knowledge',
  },
  'Darkness, Take My Hand | Dennis Lehane | en | book': {
    genre: 'crime',
    subgenres: ['Private Investigator'],
    synopsis: {
      fr: "À Boston, les détectives privés Patrick Kenzie et Angela Gennaro sont chargés de protéger le fils d'une psychiatre menacée. Ils se retrouvent face à un tueur en série lié à leur propre quartier et à leur passé.",
    },
    synopsisSource: 'knowledge',
  },
  'Shadow Princess | Caroline Peckham | fr | book': { genre: 'fantasy', subgenres: ['Romantasy'] },
  'Colorless Tsukuru Tazaki And His Years Of Pilgrimage | Haruki Murakami | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Japanese Literature'],
    synopsis: {
      fr: "Tsukuru Tazaki, ingénieur de trente-six ans, n'a jamais compris pourquoi ses quatre amis de lycée l'ont rejeté du jour au lendemain. Poussé par sa compagne, il part les retrouver pour connaître enfin la vérité.",
    },
    synopsisSource: 'knowledge',
  },
  'Olive Kitteridge | Elizabeth Strout | fr | book': {
    genre: 'literary-fiction',
    subgenres: ['Nouvelles', 'Petite Ville'],
    synopsis: {
      fr: "Treize récits liés se déroulent à Crosby, petite ville du Maine, autour d'Olive Kitteridge, professeure de mathématiques à la retraite, rude et attachante. À travers elle et ses voisins, le livre parle de solitude, de mariage et de vieillissement.",
    },
    synopsisSource: 'knowledge',
  },
  'Women & Power: A Manifesto | Mary Beard | en | book': {
    genre: 'essay',
    subgenres: ['Feminism', 'History'],
    synopsis: {
      fr: "Mary Beard montre comment, depuis l'Antiquité grecque et romaine, la parole et le pouvoir des femmes ont été réduits au silence, et comment ces schémas persistent dans la vie publique d'aujourd'hui.",
    },
    synopsisSource: 'knowledge',
  },
  'Against the Loveless World | Susan Abulhawa | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Exile', 'Palestine'],
    synopsis: {
      fr: "Depuis une cellule d'isolement israélienne, Nahr, Palestinienne née au Koweït, raconte sa vie d'exil, de la guerre du Golfe à la Jordanie puis aux territoires occupés, et son engagement dans la résistance.",
    },
    synopsisSource: 'knowledge',
  },
  'French Braid | Anne Tyler | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Family Saga'],
    synopsis: {
      fr: "Des années 1950 à la pandémie, la famille Garrett, de Baltimore, se disperse lentement après des vacances au bord d'un lac. Anne Tyler suit parents et enfants qui s'éloignent sans tout à fait se perdre.",
    },
    synopsisSource: 'knowledge',
  },
  'Crying in H Mart | Michelle Zauner | en | book': {
    genre: 'biography',
    subgenres: ['Memoir', 'Food'],
    synopsis: {
      fr: "Michelle Zauner, chanteuse de Japanese Breakfast, raconte la maladie et la mort de sa mère coréenne, et comment la cuisine coréenne l'aide à garder le lien avec elle et avec son héritage.",
    },
    synopsisSource: 'knowledge',
  },
  'Normal People | Sally Rooney | en | book': {
    genre: 'literary-fiction',
    subgenres: ['Coming Of Age', 'Contemporary Romance'],
    synopsis: {
      fr: "Dans une petite ville de l'ouest de l'Irlande, Connell et Marianne entament une relation secrète au lycée. D'une année à l'autre, jusqu'à Trinity College à Dublin, ils se séparent et se retrouvent, liés par une attirance que l'écart social complique.",
    },
    synopsisSource: 'knowledge',
  },
}
