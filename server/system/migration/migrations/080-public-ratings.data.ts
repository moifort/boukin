/** The public ratings collected on 2026-12-19 from a Mac session for every
 *  book of production: Amazon's most rated edition (amazon.com's search, by
 *  title, first author and edition language; null where it rates no such book)
 *  and Audible's catalogue rating of each imported recording, by ASIN. Public
 *  store figures only — no reader, no record id. Read by migration 80 alone. */
import type { PublicRating } from '~/domain/public-rating/types'

export const LOOKED_UP_AT = '2026-12-19T12:00:00.000Z'

/** The key a book is collected under: title, first author and language. */
export const ratedKeyOf = (title: string, author: string | undefined, language: string) =>
  [title, author ?? '', language].join(' | ')

export const AMAZON_RATINGS: Record<string, PublicRating | null> = {
  '100 jours en enfer | Robert Muchamore | fr': {
    stars: 4.6,
    count: 350,
  },
  '1275 âmes | Jim Thompson | fr': {
    stars: 4.1,
    count: 111,
  },
  '1984 | George Orwell | fr': {
    stars: 4.6,
    count: 127205,
  },
  '20th Century Boy | Naoki Urasawa | fr': {
    stars: 4.9,
    count: 1600,
  },
  '20th Century Boys | Naoki Urasawa | fr': {
    stars: 4.9,
    count: 1600,
  },
  '22/11/63 | Stephen King | fr': {
    stars: 4.5,
    count: 2705,
  },
  'A Clockwork Orange | Anthony Burgess | en': {
    stars: 4.4,
    count: 11292,
  },
  'A Court of Silver Flames | Sarah J. Maas | en': {
    stars: 4.8,
    count: 287001,
  },
  'A Court of Thorns and Roses | Sarah J. Maas | en': {
    stars: 4.6,
    count: 361915,
  },
  'A Court This Cruel and Lovely | Stacia Stark | en': {
    stars: 4.5,
    count: 32905,
  },
  'A Crown This Cold and Heavy | Stacia Stark | en': {
    stars: 4.5,
    count: 20555,
  },
  'A Dawn of Onyx | Kate Golden | en': {
    stars: 4.3,
    count: 12945,
  },
  'A Fate Forged in Fire | Hazel McBride | en': {
    stars: 4.2,
    count: 540,
  },
  'A Fate Inked in Blood | Danielle L. Jensen | en': {
    stars: 4.3,
    count: 19712,
  },
  'A Fate so Dark and Delicate | Sophia St. Germain | en': {
    stars: 4,
    count: 8021,
  },
  'A Forsaken Prophecy | Stacey McEwan | en': {
    stars: 4.5,
    count: 3087,
  },
  'A Game of Thrones | George R. R. Martin | en': {
    stars: 4.7,
    count: 83948,
  },
  'A Kingdom This Cursed and Empty | Stacia Stark | en': {
    stars: 4.4,
    count: 25936,
  },
  'A Little Life | Hanya Yanagihara | en': {
    stars: 4.5,
    count: 92518,
  },
  'A Queen This Fierce and Deadly | Stacia Stark | en': {
    stars: 4.5,
    count: 17382,
  },
  'A Tale of Two Cities | Charles Dickens | en': {
    stars: 4.4,
    count: 38031,
  },
  'Absolutely and Forever | Rose Tremain | en': {
    stars: 3.9,
    count: 5378,
  },
  'Across the Nightingale Floor | Lian Hearn | en': {
    stars: 4.5,
    count: 2623,
  },
  'Across the Vanishing Sky | Catherine Cowles | en': {
    stars: 4.5,
    count: 20959,
  },
  'Acte 2 | Nicolas Pétrimaux | fr': null,
  'Africa: The Politics of Suffering and Smiling | Patrick Chabal | fr': {
    stars: 4.4,
    count: 35,
  },
  'Ailefroide : Altitude 3954 | Jean-Marc Rochette | fr': {
    stars: 4.8,
    count: 137,
  },
  'Albin | Martin Harníček | fr': {
    stars: 4.4,
    count: 10,
  },
  'Albucius | Pascal Quignard | fr': {
    stars: 4.3,
    count: 3,
  },
  'ALCHEMISED | SenLinYu | en': {
    stars: 4.7,
    count: 45531,
  },
  'All Systems Red | Martha Wells | en': {
    stars: 4.4,
    count: 70469,
  },
  'All The Lies | S.T. Abby | en': {
    stars: 4.6,
    count: 114719,
  },
  'Alors, tout tombe - Première partie | Juan Díaz Canales | fr': {
    stars: 4.8,
    count: 517,
  },
  'Alors, tout tombe - Seconde partie | Juan Díaz Canales | fr': {
    stars: 4.8,
    count: 517,
  },
  'Amarillo | Juan Díaz Canales | fr': {
    stars: 4.8,
    count: 72,
  },
  'Âme rouge | Juan Díaz Canales | fr': {
    stars: 4.8,
    count: 273,
  },
  'American Darling | Russell Banks | fr': {
    stars: 4.2,
    count: 173,
  },
  'Ami du mystère | Serge Lehman | fr': {
    stars: 4.6,
    count: 5,
  },
  'Amy & Isabelle | Elizabeth Strout | en': {
    stars: 4.1,
    count: 513,
  },
  'An Academic Affair: a rivals to lovers workplace romance heating up the classroom | Jodi McAlister | en':
    {
      stars: 3.9,
      count: 6843,
    },
  'And Now, Back to You | B.K. Borison | en': {
    stars: 4.1,
    count: 10756,
  },
  'Angola | Fabien Nury | fr': {
    stars: 5,
    count: 3,
  },
  'Antarctica | Claire Keegan | en': {
    stars: 4.2,
    count: 1488,
  },
  'Antiféminismes et masculinismes d’hier et d’aujourd’hui | Christine Bard | fr': null,
  'Antinéa | Jean-Pierre Pécau | fr': {
    stars: 3.7,
    count: 13,
  },
  'Arcana Academy | Elise Kova | en': {
    stars: 4.4,
    count: 5046,
  },
  'Arctic-Nation | Juan Díaz Canales | fr': {
    stars: 4.8,
    count: 66,
  },
  'Artemis Faul - Operacija Arktik | Oven Kolfer | sr': null,
  'Artificial Condition | Martha Wells | en': {
    stars: 4.5,
    count: 41833,
  },
  'Au nom du diable | Mike Mignola | fr': {
    stars: 4.7,
    count: 57,
  },
  "Au sud de la frontière, à l'ouest du soleil | Haruki Murakami | fr": {
    stars: 4.2,
    count: 413,
  },
  'August Blue | Deborah Levy | en': {
    stars: 3.8,
    count: 936,
  },
  "Avicenne ou la route d'Ispahan | Gilbert Sinoué | fr": {
    stars: 4.5,
    count: 517,
  },
  'Babel | Denis Bajram | fr': {
    stars: 4.3,
    count: 30823,
  },
  'Bad Bishop | L.J. Shen | en': {
    stars: 4.4,
    count: 48589,
  },
  'Bad Words | Ríoghnach Robinson | en': {
    stars: 4.2,
    count: 3165,
  },
  'Bedside Manner | Stephanie Archer | en': {
    stars: 4.5,
    count: 4121,
  },
  'Beneath | Ariel Sullivan | en': {
    stars: 4.6,
    count: 248691,
  },
  'Berserk | Kentaro Miura | fr': {
    stars: 4.9,
    count: 19616,
  },
  'Between Tides & Thunder | Leena Kazak | en': {
    stars: 4.4,
    count: 29539,
  },
  'Bezdusni | Rebeka Ros | sr': null,
  'Big Swiss | Jen Beagin | en': {
    stars: 3.8,
    count: 10132,
  },
  'Binding 13 | Chloe Walsh | en': {
    stars: 4.6,
    count: 73694,
  },
  'Binding 13 | Chloe Walsh | fr': {
    stars: 4.6,
    count: 73694,
  },
  'Bitka za lavirint | Rik Džordan | sr': null,
  'Blade Runner | Philip K. Dick | fr': {
    stars: 4.4,
    count: 901,
  },
  'Blame! | Tsutomu Nihei | fr': {
    stars: 4.7,
    count: 2695,
  },
  'Bleus, blancs, rouges | Benjamin Dierstein | fr': {
    stars: 4.3,
    count: 535,
  },
  'Blood of Hercules | Jasmine Mas | fr': {
    stars: 4.4,
    count: 50449,
  },
  'Blue Arrow Island | Brenda Rothert | en': {
    stars: 4.2,
    count: 990,
  },
  'Blue Sisters | Coco Mellors | en': {
    stars: 4.1,
    count: 29595,
  },
  'Bonds of Hercules | Jasmine Mas | fr': {
    stars: 4.3,
    count: 27432,
  },
  'Bones | K. L. Speer | en': {
    stars: 4.4,
    count: 23266,
  },
  'Bound and Unbound | Ali Hazelwood | en': {
    stars: 4.2,
    count: 1390,
  },
  'Brilliance of the Moon | Lian Hearn | en': {
    stars: 4.5,
    count: 1264,
  },
  'Broken Country | Clare Leslie Hall | en': {
    stars: 4.5,
    count: 112727,
  },
  'Buddenbrooks | Thomas Mann | ru': {
    stars: 4.4,
    count: 1537,
  },
  'Business Casual | B.K. Borison | en': {
    stars: 4.3,
    count: 5122,
  },
  'Ça | Stephen King | fr': {
    stars: 4.8,
    count: 2223,
  },
  'Caïn et Abel | Denis Bajram | fr': {
    stars: 4,
    count: 16,
  },
  'Call Me By Your Name | Andre Aciman | en': {
    stars: 4.6,
    count: 44166,
  },
  'Capitaine Hornblower | C. S. Forester | fr': {
    stars: 4.5,
    count: 168,
  },
  'Carbone & Silicium | Mathieu Bablet | fr': {
    stars: 4.7,
    count: 487,
  },
  "Carnets d'aventures | Sylvain Tesson | en": {
    stars: 4.6,
    count: 183,
  },
  'Caught Up | Liz Tomforde | en': {
    stars: 4.6,
    count: 133679,
  },
  "Ce qu'il faut de nuit | Laurent Petitmangin | fr": {
    stars: 4.3,
    count: 1014,
  },
  'Celestial Lights | Cecile Pin | en': {
    stars: 4.1,
    count: 242,
  },
  'Century Club | Xavier Dorison | fr': {
    stars: 4.4,
    count: 10,
  },
  'Cérémonies barbares | Elizabeth George | fr': {
    stars: 4.5,
    count: 288,
  },
  'Ces jours qui disparaissent | Timothé Le Boucher | fr': {
    stars: 4.7,
    count: 205,
  },
  'Ceux qui vont mourir te saluent | Fred Vargas | fr': {
    stars: 4.1,
    count: 786,
  },
  'Chasseurs de chimères | Alain Ayroles | fr': {
    stars: 4.6,
    count: 3,
  },
  'Châtiment | Céline Denjean | fr': {
    stars: 4.6,
    count: 792,
  },
  'Children of Strife | Adrian Tchaikovsky | fr': {
    stars: 4.5,
    count: 3897,
  },
  'Chourmo | Jean-Claude Izzo | fr': {
    stars: 4.5,
    count: 272,
  },
  'Chroniques de Jérusalem | Guy Delisle | fr': {
    stars: 4.7,
    count: 238,
  },
  'Chroniques de la haine ordinaire | Pierre Desproges | fr': {
    stars: 4.7,
    count: 108,
  },
  'Chroniques diplomatiques | Abel Lanzac | fr': {
    stars: 4.6,
    count: 140,
  },
  'Circe | Madeline Miller | en': {
    stars: 4.5,
    count: 102061,
  },
  'Circé | Madeline Miller | fr': {
    stars: 4.5,
    count: 102061,
  },
  "Comment tout peut s'effondrer : Petit manuel de collapsologie à l'usage des générations présentes | Pablo Servigne | fr":
    {
      stars: 4.5,
      count: 1307,
    },
  'Confession express | Philippe Tome | fr': null,
  'Conform | Ariel Sullivan | en': {
    stars: 4.4,
    count: 11690,
  },
  'Creativity, Inc. | Ed Catmull | fr': {
    stars: 4.7,
    count: 10719,
  },
  'Crni hrašć | Dušan Bulić | sr': null,
  'Crown Me Dead | Liv Zander | en': {
    stars: 4.3,
    count: 50647,
  },
  'Cryptonomicon | Neal Stephenson | fr': {
    stars: 4.5,
    count: 8441,
  },
  'Cryptonomicon II Le Réseau Kinakuta | Neal Stephenson | fr': null,
  'Cryptonomicon III Golgotha | Neal Stephenson | fr': null,
  'Cursed Fates | Caroline Peckham | en': {
    stars: 4.5,
    count: 91374,
  },
  'Daddy Issues | Kate Goldbeck | en': {
    stars: 4.6,
    count: 7297,
  },
  'Dans la toile du temps | Adrian Tchaikovsky | fr': {
    stars: 4.4,
    count: 613,
  },
  'Dans le berceau du temps | Adrian Tchaikovsky | fr': {
    stars: 4.1,
    count: 57,
  },
  'Dans les profondeurs du temps | Adrian Tchaikovsky | fr': {
    stars: 4.2,
    count: 190,
  },
  'Dark Age | Pierce Brown | en': {
    stars: 4.7,
    count: 32342,
  },
  'Dawn of the North | Demi Winters | en': {
    stars: 4.5,
    count: 6805,
  },
  'Days at the Morisaki Bookshop | Satoshi Yagisawa | en': {
    stars: 4.1,
    count: 14417,
  },
  'De bonnes raisons de mourir | Morgan Audic | fr': {
    stars: 4.4,
    count: 945,
  },
  'De la Lune à la Terre | Alain Ayroles | fr': {
    stars: 4.7,
    count: 48,
  },
  'Dernier combat | Joe Abercrombie | fr': {
    stars: 4.6,
    count: 594,
  },
  'Dernier meurtre au bout du monde | Stuart Turton | fr': {
    stars: 4.6,
    count: 70,
  },
  'DERNIÈRE CHANCE | ANDY WEIR | fr': {
    stars: 4.6,
    count: 1576,
  },
  "Dernière station avant l'autoroute | Hugues Pagan | fr": {
    stars: 3.8,
    count: 24,
  },
  'Des fleurs pour Algernon | Daniel Keyes | fr': {
    stars: 4.6,
    count: 1769,
  },
  'Des souris et des hommes | John Steinbeck | fr': {
    stars: 4.5,
    count: 1332,
  },
  "Dette : 5 000 ans d'histoire | David Graeber | fr": {
    stars: 4.5,
    count: 292,
  },
  "Dictionnaire superflu à l'usage de l'élite et des bien nantis | Pierre Desproges | fr": null,
  'Diplomatie | Henry Kissinger | fr': {
    stars: 4.6,
    count: 91,
  },
  'Diskø | Mo Malø | fr': {
    stars: 4.2,
    count: 919,
  },
  'Don Quichotte | Miguel de Cervantes | fr': {
    stars: 4.1,
    count: 284,
  },
  'Drekkars | Fabrice David | fr': {
    stars: 4.6,
    count: 31,
  },
  'Država i sloboda | Mihail Bakunjin | sr': null,
  'Du côté de chez Swann | Marcel Proust | fr': {
    stars: 4.2,
    count: 1778,
  },
  'Du thé pour les fantômes | Chris Vuklisevic | fr': {
    stars: 4.3,
    count: 258,
  },
  'Duds Hunt | Tetsuya Tsutsui | fr': {
    stars: 4.7,
    count: 53,
  },
  'Dune |  | fr': {
    stars: 4.7,
    count: 104976,
  },
  'Dune | Frank Herbert | fr': {
    stars: 4.7,
    count: 104976,
  },
  'Dungeon Crawler Carl | Matt Dinniman | fr': {
    stars: 4.6,
    count: 136901,
  },
  'Duskbound | Bree Grenwich | en': {
    stars: 4.5,
    count: 14959,
  },
  'Ébène | Ryszard Kapuściński | fr': {
    stars: 4.8,
    count: 139,
  },
  'Échopraxie | Peter Watts | fr': {
    stars: 4.3,
    count: 16,
  },
  'El Santero | Xavier Dorison | fr': {
    stars: 4,
    count: 3,
  },
  'Elle et lui | George Sand | fr': {
    stars: 4,
    count: 144,
  },
  "Elle s'appelait Sarah | Tatiana de Rosnay | fr": {
    stars: 4.6,
    count: 1511,
  },
  'Enchantra | Kaylie Smith | fr': {
    stars: 4.5,
    count: 48149,
  },
  'Enter Ghost | Isabella Hammad | en': {
    stars: 4.2,
    count: 1017,
  },
  'Épisode II | Laurent Hopman | fr': null,
  'Everything Is Obvious: Once You Know the Answer | Duncan J. Watts | fr': {
    stars: 4.1,
    count: 469,
  },
  'Exit Strategy | Martha Wells | en': {
    stars: 4.6,
    count: 33425,
  },
  'Fahrenheit 451 | Ray Bradbury | fr': {
    stars: 4.6,
    count: 62045,
  },
  'Familiar | Li Bardugo | sr': {
    stars: 4.3,
    count: 11541,
  },
  'Fangs | K. L. Speer | en': {
    stars: 4.8,
    count: 5726,
  },
  'Fated Throne | Caroline Peckham | en': {
    stars: 4.5,
    count: 89794,
  },
  'Faust | Johan Volfgang Gete | sr': {
    stars: 4.5,
    count: 635,
  },
  'Fearful | Lauren Roberts | fr': {
    stars: 3.9,
    count: 4185,
  },
  'Fearless | Lauren Roberts | fr': {
    stars: 4.3,
    count: 56765,
  },
  'Fille de cendre | Ilaria Tuti | fr': {
    stars: 4.4,
    count: 65,
  },
  'Flight | Lynn Steger Strong | en': {
    stars: 4.5,
    count: 1211,
  },
  'Fondation | Isaac Asimov | fr': null,
  'Fondation et Empire | Isaac Asimov | fr': {
    stars: 4.7,
    count: 1470,
  },
  'Fondation foudroyée | Isaac Asimov | fr': {
    stars: 4.8,
    count: 533,
  },
  'Fondu au noir | Ed Brubaker | fr': {
    stars: 4.4,
    count: 39,
  },
  'Forget Me Not | Julie Soto | en': {
    stars: 4.3,
    count: 12318,
  },
  'Fourth Wing | Rebecca Yarros | en': {
    stars: 4.8,
    count: 556005,
  },
  'Fourth Wing | Rebecca Yarros | fr': {
    stars: 4.8,
    count: 556005,
  },
  'From Hell | Alan Moore | fr': {
    stars: 4.5,
    count: 1920,
  },
  'Fugitive Telemetry | Martha Wells | en': {
    stars: 4.6,
    count: 30047,
  },
  'Fundamentally | Nussaibah Younis | en': {
    stars: 4.1,
    count: 5305,
  },
  'Fureur chez les saints | Philippe Tome | fr': {
    stars: 4.8,
    count: 27,
  },
  'Gagner la guerre | Jean-Philippe Jaworski | fr': {
    stars: 4.6,
    count: 1615,
  },
  'Gaston | Franquin | fr': {
    stars: 4.8,
    count: 1122,
  },
  'Gatsby le Magnifique | F. Scott Fitzgerald | fr': {
    stars: 4.5,
    count: 1005,
  },
  "GÉOPOLITIQUE DE L'ART CONTEMPORAIN | Nathalie OBADIA | en": {
    stars: 4,
    count: 17,
  },
  'Gild | Raven Kennedy | en': {
    stars: 4,
    count: 102155,
  },
  'Gild | Raven Kennedy | fr': {
    stars: 4,
    count: 102155,
  },
  'Gleam | Raven Kennedy | en': {
    stars: 4.6,
    count: 95542,
  },
  'Gleam | Raven Kennedy | fr': {
    stars: 4.6,
    count: 95542,
  },
  'Glint | Raven Kennedy | en': {
    stars: 4.5,
    count: 95366,
  },
  'Glint | Raven Kennedy | fr': {
    stars: 4.5,
    count: 95366,
  },
  'Glow | Raven Kennedy | en': {
    stars: 4.4,
    count: 73193,
  },
  'Glow | Raven Kennedy | fr': {
    stars: 4.4,
    count: 73194,
  },
  'Glow of the Everflame | Penn Cole | fr': {
    stars: 4.6,
    count: 83805,
  },
  "Glow of the Everflame: The Kindred's Curse Saga, Book Two | Penn Cole | en": {
    stars: 4.6,
    count: 83805,
  },
  'Gogmagog | Jeff Noon | fr': {
    stars: 4.2,
    count: 283,
  },
  'Gold | Raven Kennedy | en': {
    stars: 4.4,
    count: 57774,
  },
  'Gold | Raven Kennedy | fr': {
    stars: 4.4,
    count: 57774,
  },
  'Goldfinch | Raven Kennedy | fr': {
    stars: 4.5,
    count: 52603,
  },
  "Gomorra : Dans l'empire de la camorra | Roberto Saviano | fr": {
    stars: 4.1,
    count: 2654,
  },
  'GONE WITH THE WIND | Margaret Mitchell | en': {
    stars: 4.8,
    count: 31044,
  },
  'Gouverner par le chaos | Lucien Cerise | fr': {
    stars: 4.5,
    count: 194,
  },
  'Grass for His Pillow | Lian Hearn | en': {
    stars: 4.5,
    count: 1601,
  },
  'Great Big Beautiful Life | Emily Henry | en': {
    stars: 4.3,
    count: 89422,
  },
  'Great Circle | Maggie Shipstead | en': {
    stars: 4.4,
    count: 18187,
  },
  'Great Expectations | Charles Dickens | en': {
    stars: 4.4,
    count: 13131,
  },
  'Hamlet, Othello, Macbeth | Shakespeare | fr': null,
  "Harry Potter à l'école des sorciers | J. K. Rowling | fr": {
    stars: 4.8,
    count: 1572,
  },
  "Harry Potter et l'Enfant Maudit - Parties Un et Deux | J.K. Rowling | fr": {
    stars: 4.6,
    count: 5384,
  },
  "Harry Potter et l'Ordre du Phénix | J. K. Rowling | fr": {
    stars: 4.8,
    count: 5133,
  },
  'Harry Potter et la Chambre des secrets | J. K. Rowling | fr': {
    stars: 4.7,
    count: 7997,
  },
  'Harry Potter et la Coupe de feu | J. K. Rowling | fr': {
    stars: 4.8,
    count: 5404,
  },
  'Harry Potter et le Prince de sang-mêlé | J. K. Rowling | fr': {
    stars: 4.8,
    count: 4834,
  },
  "Harry Potter et le prisonnier d'Azkaban | J. K. Rowling | fr": {
    stars: 4.8,
    count: 6689,
  },
  'Harry Potter et les Reliques de la Mort | J. K. Rowling | fr': {
    stars: 4.8,
    count: 5476,
  },
  'Haunting Adeline | H. D. Carlton | en': {
    stars: 4.4,
    count: 185514,
  },
  'Haut et court | Joe Abercrombie | fr': {
    stars: 4.6,
    count: 680,
  },
  'Heart the Lover | Lily King | en': {
    stars: 4.4,
    count: 53986,
  },
  'Heartless Hunter | Kristen Ciccarelli | fr': {
    stars: 4.4,
    count: 73782,
  },
  'Heartless Sky | Caroline Peckham | en': {
    stars: 4.4,
    count: 73340,
  },
  'Heat of the Everflame | Penn Cole | fr': {
    stars: 4.5,
    count: 77221,
  },
  'Heavenly Bodies | Imani Erriu | en': {
    stars: 4.3,
    count: 11142,
  },
  'Heir of Illusion | Madeline Taylor | en': {
    stars: 4.6,
    count: 5814,
  },
  'Hello Baby | Kim Eui-kyung | en': {
    stars: 3.5,
    count: 23,
  },
  'Hello Beautiful | Ann Napolitano | en': {
    stars: 4.4,
    count: 116428,
  },
  'His Dark Materials | Philip Pullman | en': {
    stars: 4.5,
    count: 16843,
  },
  "Histoire de l'architecture et de l'urbanisme modernes | Michel Ragon | fr": {
    stars: 4.5,
    count: 13,
  },
  'Histoire du terrorisme | Gérard Chaliand | fr': {
    stars: 4.6,
    count: 59,
  },
  "Hokusaï aux doigts d'encre | Bruno Smolarz | fr": {
    stars: 4.5,
    count: 2,
  },
  'Honey in the Wound | Jiyoung Han | en': {
    stars: 4.4,
    count: 174,
  },
  'House of Earth and Blood | Sarah J. Maas | en': {
    stars: 4.7,
    count: 191683,
  },
  'House of Flame and Shadow | Sarah J. Maas | en': {
    stars: 4.6,
    count: 168531,
  },
  'House of Sky and Breath | Sarah J. Maas | en': {
    stars: 4.7,
    count: 154382,
  },
  'How to Break My Heart | Kat T. Masen | en': {
    stars: 4.3,
    count: 867,
  },
  'How We Disappeared | Jing-Jing Lee | en': {
    stars: 4.3,
    count: 2773,
  },
  'Hypérion | Dan Simmons | fr': {
    stars: 4.5,
    count: 31586,
  },
  'I Love You, I Love You, I Love You | Laura Dockrill | en': {
    stars: 4.1,
    count: 877,
  },
  'I Went to See My Father | Kyung-Sook Shin | en': {
    stars: 4,
    count: 108,
  },
  'If It Makes You Happy | Julie Olivia | en': {
    stars: 4.3,
    count: 15089,
  },
  'If Not For My Baby | Kate Golden | en': {
    stars: 4.3,
    count: 1250,
  },
  'Igra počinje | Navessa Allen | sr': null,
  'Il était deux fois | Franck Thilliez | fr': {
    stars: 4.4,
    count: 5953,
  },
  'Il était une fois en France | Fabien Nury | fr': {
    stars: 4.6,
    count: 100,
  },
  'Il faut flinguer Ramirez | Nicolas Pétrimaux | fr': {
    stars: 4.8,
    count: 437,
  },
  'Illinois | Éric Stalner | fr': {
    stars: 4.4,
    count: 12,
  },
  'Ils étaient dix | Agatha Christie | fr': {
    stars: 4.7,
    count: 1824,
  },
  'Immortels. Une aventure de LitRPG | SunriseCV | fr': null,
  'Impitoyable Faë | Caroline Peckham | fr': {
    stars: 4.7,
    count: 1266,
  },
  'In tenebris | Maxime Chattam | fr': {
    stars: 4.7,
    count: 720,
  },
  'In the Veins of the Drowning | Kalie Cassidy | en': {
    stars: 4.2,
    count: 11858,
  },
  'In the Wake of the Ruined | Kalie Cassidy | en': {
    stars: 4.2,
    count: 4188,
  },
  "Inch'Allah | Fabien Bedouel | fr": {
    stars: 4.1,
    count: 302,
  },
  'Indiana | George Sand | fr': {
    stars: 4,
    count: 294,
  },
  'Indochine | Jean-Pierre Pécau | fr': {
    stars: 4.3,
    count: 71,
  },
  'Into the Blue | Emma Brodie | en': {
    stars: 4.2,
    count: 16826,
  },
  'Into the Fading Twilight | Catherine Cowles | en': {
    stars: 4.4,
    count: 14695,
  },
  'Iron & Embers | Helen Scheuerer | en': {
    stars: 4.4,
    count: 12522,
  },
  'Iron Flame | Rebecca Yarros | fr': {
    stars: 4.7,
    count: 452930,
  },
  'Između krajnosti | Ivan Ivačković | sr': null,
  "J'ai tout essayé ! | Isabelle Filliozat | fr": {
    stars: 4.6,
    count: 2190,
  },
  'Jaded | Ela Lee | en': {
    stars: 4.2,
    count: 1197,
  },
  'Jane Eyre | Charlotte Brontë | fr': {
    stars: 4.7,
    count: 3931,
  },
  'Jean ou le jour du corbeau | Alex Alice | fr': null,
  'Jean sans Lune | Alain Ayroles | fr': {
    stars: 4.8,
    count: 24,
  },
  'JEDAN DAN IVANA DENISOVIČA | Aleksandar Solženjicin | sr': null,
  'Jeux de guerre | Marc Eichinger | fr': {
    stars: 4.6,
    count: 61,
  },
  'Julius I | Xavier Dorison | fr': {
    stars: 4.2,
    count: 28,
  },
  'Just for the Cameras | Meghan Quinn | en': {
    stars: 4.2,
    count: 32007,
  },
  'Just For The Summer | Abby Jimenez | en': {
    stars: 4.5,
    count: 163720,
  },
  'Katabasis | R.F. Kuang | en': {
    stars: 4.2,
    count: 12789,
  },
  'Kćerka boginje Meseča | Su Lin Ten | sr': null,
  'Keeping 13 | Chloe Walsh | en': {
    stars: 4.6,
    count: 73381,
  },
  'Keeping 13 | Chloe Walsh | fr': {
    stars: 4.6,
    count: 73381,
  },
  'Khalil | Fabien Bedouel | fr': {
    stars: 4.5,
    count: 308,
  },
  'Kim Jiyoung, Born 1982 | Cho Nam-joo | en': {
    stars: 4.3,
    count: 9878,
  },
  'King of Scars | Leigh Bardugo | fr': {
    stars: 4.6,
    count: 18981,
  },
  'Kingdom of Claw | Demi Winters | en': {
    stars: 4.5,
    count: 13251,
  },
  'Kissed by the Gods | Caty Rogan | en': {
    stars: 4.6,
    count: 15695,
  },
  "Komi Can't Communicate | Tomohito Oda | en": {
    stars: 4.8,
    count: 5650,
  },
  'Kradljivac munje | Rik Džordan | sr': null,
  'Kuća u ulici Mazar | Džudi Blum | sr': null,
  'Kuća u ulici Mazar | Sandra Sisneros | sr': null,
  "L' âme du fusil | Elsa Marpeau | fr": {
    stars: 3.7,
    count: 33,
  },
  "L'Adieu aux Rois | Fabrice David | fr": {
    stars: 4.6,
    count: 31,
  },
  "L'affaire Nicolas Le Floch | Jean-François Parot | fr": {
    stars: 4.6,
    count: 493,
  },
  "L'Âme du mal | Maxime Chattam | fr": {
    stars: 4.6,
    count: 1135,
  },
  "L'Appel du large | Fabien Bedouel | fr": {
    stars: 5,
    count: 2,
  },
  "L'Archipel du danger | Alain Ayroles | fr": null,
  "L'Art de la guerre | Sun Tzu | fr": {
    stars: 4.2,
    count: 1962,
  },
  "L'Assassineuse | Sarah J. Maas | fr": {
    stars: 4.6,
    count: 731,
  },
  "L'Assaut final | Tarek | fr": {
    stars: 5,
    count: 2,
  },
  "L'Aube de Fondation | Isaac Asimov | fr": {
    stars: 4.7,
    count: 542,
  },
  "L'autre moitié de soi | Brit Bennett | fr": {
    stars: 4.3,
    count: 327,
  },
  "L'axe du loup | Sylvain Tesson | fr": {
    stars: 4.6,
    count: 577,
  },
  "L'Élégance du hérisson | Muriel Barbery | fr": {
    stars: 4.4,
    count: 1809,
  },
  "L'Empire des tempêtes | Sarah J. Maas | fr": {
    stars: 4.6,
    count: 151,
  },
  "L'Enfer, le silence | Juan Díaz Canales | fr": {
    stars: 4.8,
    count: 286,
  },
  "L'Énigme des Blancs-Manteaux | Jean-François Parot | fr": {
    stars: 4.5,
    count: 832,
  },
  "L'Épidémie | Åsa Ericsdotter | fr": {
    stars: 4.3,
    count: 207,
  },
  "L'Été circulaire | Marion Brunet | fr": {
    stars: 4,
    count: 372,
  },
  "L'étrange défaite | Marc Bloch | fr": {
    stars: 4.5,
    count: 991,
  },
  "L'Évangile selon Pilate | Éric-Emmanuel Schmitt | fr": {
    stars: 4.5,
    count: 1090,
  },
  'L’Éveil | Caroline Peckham | fr': {
    stars: 4.5,
    count: 2035,
  },
  "L'Éveil du Léviathan | James S. A. Corey | fr": {
    stars: 4.6,
    count: 919,
  },
  "L'Exode | Denis Bajram | fr": {
    stars: 5,
    count: 8,
  },
  "L'Héritier | Philippe Francq | fr": {
    stars: 4.3,
    count: 675,
  },
  "L'Héritière du Feu | Sarah J. Maas | fr": {
    stars: 4.7,
    count: 2102,
  },
  "L'Heure du loup | Robert McCammon | fr": {
    stars: 4.3,
    count: 86,
  },
  "L'Homme aux cercles bleus | Fred Vargas | fr": {
    stars: 4.1,
    count: 1925,
  },
  "L'Homme qui n'aimait pas les armes à feu | Wilfrid Lupano | fr": {
    stars: 4.3,
    count: 31,
  },
  "L'Île des âmes | Piergiorgio Pulixi | fr": {
    stars: 4.3,
    count: 656,
  },
  "L'ingénieux hidalgo Don Quichotte de la Manche | Miguel de Cervantes Saavedra | fr": {
    stars: 4.4,
    count: 125,
  },
  "L'Intelligence artificielle ou l'enjeu du siècle | Éric Sadin | fr": {
    stars: 4.4,
    count: 99,
  },
  "L'Octopus et moi | Erin Hortle | fr": {
    stars: 4.1,
    count: 26,
  },
  "L'Ogive du Jugement Dernier | Matt Dinniman | fr": {
    stars: 4.8,
    count: 379,
  },
  "L'oiseau de feu | Leigh Bardugo | fr": {
    stars: 4.3,
    count: 39,
  },
  "L'Ombre du vent | Carlos Ruiz Zafón | fr": {
    stars: 4.6,
    count: 1039,
  },
  "L'ombre portée | Hugues Pagan | fr": {
    stars: 4,
    count: 63,
  },
  "L'Ombre portée | Hugues Pagan | fr": {
    stars: 4,
    count: 63,
  },
  "L'Ombre qui tue | Alain Dodier | fr": {
    stars: 5,
    count: 1,
  },
  "L'Organisation | Tarek | fr": null,
  "L'Origine du mal | Jean-Pierre Pécau | fr": {
    stars: 3.5,
    count: 7,
  },
  "L'unité, 1942-1944 | Charles de Gaulle | fr": {
    stars: 4.7,
    count: 246,
  },
  'La cause des adolescents | Françoise Dolto | fr': {
    stars: 4.5,
    count: 135,
  },
  'La cause des enfants | Françoise Dolto | fr': {
    stars: 4.5,
    count: 144,
  },
  'La Chambre des curiosités | Douglas Preston | fr': {
    stars: 4.4,
    count: 824,
  },
  'LA CHAMBRE DES CURIOSITÉs | Preston & Child | fr': {
    stars: 4.4,
    count: 824,
  },
  "La Chute d'Hypérion | Dan Simmons | fr": {
    stars: 4.6,
    count: 451,
  },
  'La Chute de Babylone | Xavier Dorison | fr': {
    stars: 3.6,
    count: 19,
  },
  'La cité corrompue | Leigh Bardugo | fr': {
    stars: 4.7,
    count: 703,
  },
  'La Cité des permutants | Greg Egan | fr': {
    stars: 4.2,
    count: 40,
  },
  'La Cité des sauvages | Frédéric Maffre | fr': {
    stars: 4.5,
    count: 30,
  },
  'La Colère de Tiamat | James S. A. Corey | fr': {
    stars: 4.7,
    count: 491,
  },
  'La Cour des hiboux | Scott Snyder | fr': {
    stars: 4.7,
    count: 381,
  },
  "La Divine Comédie - L'Enfer | Dante Alighieri | fr": {
    stars: 4,
    count: 416,
  },
  "La fabrication de l'ennemi : ou comment tuer avec sa conscience pour soi | Pierre Conesa | fr": {
    stars: 4.6,
    count: 97,
  },
  'La femme de ménage | Freida McFadden | fr': {
    stars: 4.5,
    count: 44119,
  },
  'La femme de ménage se marie | Freida McFadden | fr': {
    stars: 4,
    count: 14338,
  },
  'La femme de ménage voit tout | Freida McFadden | fr': {
    stars: 4.5,
    count: 22077,
  },
  'La Forêt sombre | Liu Cixin | fr': {
    stars: 4.7,
    count: 2187,
  },
  "La fraternité de l'anneau | J.R.R. Tolkien | fr": {
    stars: 4.7,
    count: 1288,
  },
  'La Genèse | Denis Bajram | fr': {
    stars: 4.3,
    count: 58,
  },
  'La Griffe du chien | Don Winslow | fr': {
    stars: 4.5,
    count: 758,
  },
  'La Guerre | Bastien Vivès | fr': {
    stars: 4.1,
    count: 277,
  },
  'La Guerre de Caliban | James S. A. Corey | fr': {
    stars: 4.6,
    count: 709,
  },
  'La Guerre éternelle | Marvano | fr': {
    stars: 4.4,
    count: 133,
  },
  'La Horde du Contrevent | Alain Damasio | fr': {
    stars: 4.5,
    count: 2633,
  },
  "La lame de l'Assassineuse | Sarah J. Maas | fr": {
    stars: 4.6,
    count: 731,
  },
  'La Loi du plus fort | Wilfrid Lupano | fr': {
    stars: 4.7,
    count: 4,
  },
  'La Loutre et le Fennec | Jean-Pierre Pécau | fr': null,
  'La Main droite de la mort | Mike Mignola | fr': {
    stars: 4.8,
    count: 38,
  },
  'La Main gauche de la nuit | Ursula K. Le Guin | fr': {
    stars: 4.2,
    count: 182,
  },
  'La maison assassin ée | Pierre Magnan | fr': null,
  'La Marque Jaune | Edgar P. Jacobs | fr': {
    stars: 5,
    count: 2,
  },
  'La Mauvaise herbe | Agustín Martínez | fr': {
    stars: 4.3,
    count: 29,
  },
  'La Mort blanche | Frank Herbert | fr': {
    stars: 4.2,
    count: 29,
  },
  "La Mort de l'Oncle Joe | Tarek | fr": null,
  'La mort immortelle | Liu Cixin | fr': {
    stars: 4.6,
    count: 1992,
  },
  'La Mort immortelle | Liu Cixin | fr': {
    stars: 4.6,
    count: 1992,
  },
  'La Nostalgie du sang | Dario Correnti | fr': {
    stars: 4,
    count: 127,
  },
  'La Nuit des hiboux | Scott Snyder | fr': {
    stars: 4.7,
    count: 305,
  },
  'La Nuit des justes | Xavier Dorison | fr': {
    stars: 4.9,
    count: 158,
  },
  'La nuit des temps | René Barjavel | fr': {
    stars: 4.5,
    count: 4416,
  },
  'Là où vont nos pères | Shaun Tan | fr': {
    stars: 4.7,
    count: 170,
  },
  "La Part de l'autre | Éric-Emmanuel Schmitt | fr": {
    stars: 4.4,
    count: 1665,
  },
  "La Patrouille de l'aube | Don Winslow | fr": {
    stars: 4.3,
    count: 195,
  },
  'La pensée sauvage | Claude Lévi-Strauss | fr': {
    stars: 4.4,
    count: 67,
  },
  'La petite Chartreuse | Pierre Péju | fr': {
    stars: 4.3,
    count: 81,
  },
  'La Peur du sage - Première partie | Patrick Rothfuss | fr': {
    stars: 4.6,
    count: 927,
  },
  'La Peur du Sage | Patrick Rothfuss | fr': {
    stars: 4.6,
    count: 927,
  },
  'La Pleurante des rues de Prague | Sylvie Germain | fr': {
    stars: 4.2,
    count: 29,
  },
  "La Porte d'Abaddon | James S. A. Corey | fr": {
    stars: 4.5,
    count: 653,
  },
  "La Pourpre et l'or | Jean Dufaux | fr": {
    stars: 4.4,
    count: 115,
  },
  'La Reine de feu | Anthony Ryan | fr': {
    stars: 4.4,
    count: 713,
  },
  'La Reine des Ombres, deuxième partie | Sarah J. Maas | fr': null,
  'La Reine des Ombres, première partie | Sarah J. Maas | fr': null,
  'La Reine sans Couronne | Sarah J. Maas | fr': {
    stars: 4.7,
    count: 2262,
  },
  'La Route du Diable | Franck Thilliez | fr': {
    stars: 4.1,
    count: 757,
  },
  "La Seule certitude que j'ai, c'est d'être dans le doute | Pierre Desproges | fr": null,
  'La Stratégie Ender | Orson Scott Card | fr': {
    stars: 4.6,
    count: 738,
  },
  'La Terre creuse | Jean-Pierre Pécau | fr': {
    stars: 4.4,
    count: 9,
  },
  'La Terre promise | Denis Bajram | fr': {
    stars: 4.7,
    count: 3942,
  },
  "La Tour de l'aube | Sarah J. Maas | fr": {
    stars: 4.7,
    count: 451,
  },
  'La Trilogie berlinoise | Philip Kerr | fr': {
    stars: 4.2,
    count: 1475,
  },
  'La trilogie Spin | Robert Charles Wilson | fr': {
    stars: 4.4,
    count: 157,
  },
  'La vallée de la peur | Conan Doyle | fr': {
    stars: 4.3,
    count: 418,
  },
  'La Valse des tulipes | Ibon Martín | fr': {
    stars: 4.2,
    count: 132,
  },
  'La Vengeance du comte Skarbek | Yves Sente | fr': {
    stars: 4.6,
    count: 24,
  },
  'La Voix des morts | Orson Scott Card | fr': {
    stars: 4.6,
    count: 157,
  },
  'La Voix du sang | Anthony Ryan | fr': {
    stars: 4.6,
    count: 826,
  },
  'Labyrinthes | Franck Thilliez | fr': {
    stars: 4.3,
    count: 4067,
  },
  "Lady Chatterley's Lover | D H Lawrence | en": {
    stars: 3.9,
    count: 8737,
  },
  'Le 46e État | Xavier Dorison | fr': {
    stars: 4.8,
    count: 13,
  },
  'Le basculement océanique mondial | Olivier Chantriaux | fr': null,
  'Le bug humain | Sébastien Bohler | fr': {
    stars: 4.5,
    count: 1103,
  },
  'Le Carré des indigents | Hugues Pagan | fr': {
    stars: 4,
    count: 217,
  },
  'Le Cercueil enchaîné | Mike Mignola | fr': {
    stars: 4.9,
    count: 45,
  },
  "Le Chant d'Anoroer | Fabrice David | fr": null,
  'Le château solitaire dans le miroir | Mizuki Tsujimura | fr': {
    stars: 4.6,
    count: 2040,
  },
  'Le Chevalier aux épines | Jean-Philippe Jaworski | fr': {
    stars: 4.4,
    count: 290,
  },
  'Le Chuchoteur | Donato Carrisi | fr': {
    stars: 4.3,
    count: 3068,
  },
  'LE CIMETIÈRE DES BATEAUX SANS NOM | ARTURO PÉREZ-REVERTE | fr': {
    stars: 4.3,
    count: 133,
  },
  'Le Code arcane | Dima Zales | fr': {
    stars: 4,
    count: 2023,
  },
  'Le Cœur et le sang | Oscar Martín | fr': null,
  'Le Come-back du siècle | Warren Ellis | fr': {
    stars: 5,
    count: 4,
  },
  'Le Comte de Monte-Cristo | Alexandre Dumas | fr': {
    stars: 4.6,
    count: 6478,
  },
  "Le Conte de l'assassin | Jean-Philippe Jaworski | fr": {
    stars: 4.7,
    count: 235,
  },
  'Le cortège de la mort | Elizabeth George | fr': {
    stars: 4.2,
    count: 297,
  },
  'Le Coup de Prague | Tarek | fr': {
    stars: 4.1,
    count: 26,
  },
  "Le Crime de l'hôtel Saint-Florentin | Jean-François Parot | fr": null,
  "Le Crime de l'Orient-Express | Agatha Christie | fr": {
    stars: 4.4,
    count: 2645,
  },
  "Le Croque-mort, le clochard et l'assassin | Frédéric Maffre | fr": null,
  'Le Débat des dames | Jean-Philippe Jaworski | fr': {
    stars: 4.5,
    count: 218,
  },
  'Le Déluge | Denis Bajram | fr': {
    stars: 4.1,
    count: 213,
  },
  'Le Démon dans ma peau | Jim Thompson | fr': {
    stars: 3.7,
    count: 8,
  },
  'Le Diable dans la boîte | Mike Mignola | fr': {
    stars: 4.7,
    count: 35,
  },
  'Le dragon de glace | Leigh Bardugo | fr': {
    stars: 3.9,
    count: 126,
  },
  'Le Druide noir | Serge Lehman | fr': {
    stars: 4.7,
    count: 7,
  },
  "Le Fantôme de l'Opéra | Gaston Leroux | fr": {
    stars: 4.2,
    count: 1009,
  },
  'Le faucon de Malte | Dashiell Hammett | fr': {
    stars: 4,
    count: 32,
  },
  "Le Fil de l'espoir | Keigo Higashino | fr": {
    stars: 4.6,
    count: 105,
  },
  'Le Fruit de la connaissance | Denis Bajram | fr': {
    stars: 3,
    count: 1,
  },
  'Le Grand Méchant Renard | Benjamin Renner | fr': {
    stars: 4.6,
    count: 1160,
  },
  'Le Groupe W | Philippe Francq | fr': {
    stars: 4.5,
    count: 27,
  },
  'Le Guide du voyageur galactique | Douglas Adams | fr': {
    stars: 4.6,
    count: 366,
  },
  'Le Hobbit | J. R. R. Tolkien | fr': {
    stars: 4.7,
    count: 83234,
  },
  'Le Jour du soleil noir | Jean Van Hamme | fr': {
    stars: 3.4,
    count: 170,
  },
  'Le Jugement | Caroline Peckham | fr': {
    stars: 4.8,
    count: 1348,
  },
  'Le Labyrinthe | James Dashner | fr': {
    stars: 4.7,
    count: 803,
  },
  'Le Loup des steppes | Hermann Hesse | fr': {
    stars: 4.6,
    count: 543,
  },
  "Le Maître d'armes | Alain Ayroles | fr": {
    stars: 4.4,
    count: 86,
  },
  'Le Maître du Haut Château | Philip K. Dick | fr': {
    stars: 4.2,
    count: 1087,
  },
  'Le Maître et Marguerite | Mikhaïl Boulgakov | fr': {
    stars: 4.3,
    count: 1142,
  },
  'Le Manuscrit inachevé | Franck Thilliez | fr': {
    stars: 4.4,
    count: 5171,
  },
  'Le meurtre de la falaise | Elizabeth George | fr': {
    stars: 4.4,
    count: 244,
  },
  'Le moineau de Dieu | Mary Doria Russel | fr': {
    stars: 4.2,
    count: 76,
  },
  'Le Monde sans fin, miracle énergétique et dérive climatique | Jean-Marc Jancovici | fr': {
    stars: 4.8,
    count: 3339,
  },
  'Le Myst ère de la chambre jaune | Gaston Leroux | fr': null,
  "Le Mystère de l'île étrange | Alain Ayroles | fr": null,
  'Le Mystère de la femme-araignée | Wilfrid Lupano | fr': {
    stars: 4.6,
    count: 18,
  },
  'Le Nom du Vent - Seconde partie | Patrick Rothfuss | fr': {
    stars: 4.6,
    count: 1328,
  },
  'Le Nom du vent | Patrick Rothfuss | fr': {
    stars: 4.6,
    count: 1328,
  },
  'Le nouveau | Keigo Higashino | fr': {
    stars: 4.3,
    count: 348,
  },
  "Le paradigme de l'art contemporain | Nathalie Heinich | fr": {
    stars: 4.6,
    count: 47,
  },
  'Le Patriarche | Denis Bajram | fr': {
    stars: 4.6,
    count: 20,
  },
  "Le Pavillon d'or | Yukio Mishima | fr": {
    stars: 4.2,
    count: 382,
  },
  "Le pays qu'habitait Albert Einstein | Étienne Klein | fr": {
    stars: 4.4,
    count: 198,
  },
  'Le photographe | Emmanuel Guibert | fr': {
    stars: 4.6,
    count: 108,
  },
  'Le Photographe | Emmanuel Guibert | fr': {
    stars: 4.6,
    count: 108,
  },
  'Le Prince | Nicolas Machiavel | fr': {
    stars: 4.4,
    count: 2519,
  },
  'Le Prince des marées | Pat Conroy | fr': {
    stars: 4.4,
    count: 1461,
  },
  'Le Problème à trois corps | Liu Cixin | fr': {
    stars: 4.4,
    count: 3119,
  },
  'Le Puits des abîmes | Xavier Dorison | fr': {
    stars: 4.5,
    count: 12,
  },
  'Le Quai de Wigan | George Orwell | fr': {
    stars: 4.4,
    count: 41,
  },
  'Le règne des loups | Leigh Bardugo | fr': {
    stars: 4.7,
    count: 218,
  },
  'Le Réseau pourpre | Carmen Mola | fr': {
    stars: 4.5,
    count: 277,
  },
  'Le retour du roi | J.R.R. Tolkien | fr': {
    stars: 4.7,
    count: 509,
  },
  'Le Rêve | Émile Zola | fr': {
    stars: 4.2,
    count: 271,
  },
  'Le Roi de Kahel | Tierno Monénembo | fr': {
    stars: 4.5,
    count: 58,
  },
  'Le Roi dragon | Jean-Pierre Pécau | fr': {
    stars: 4.7,
    count: 2423,
  },
  'Le Roi maudit et la Couronne sanglante | Carissa Broadbent | fr': {
    stars: 4.5,
    count: 327,
  },
  'Le Rouge et le noir | Stendhal | fr': {
    stars: 4.3,
    count: 2375,
  },
  'Le Rouge et le Noir | Stendhal | fr': {
    stars: 4.3,
    count: 2375,
  },
  'Le royaume de cendres | Sarah J. Maas | fr': {
    stars: 4.9,
    count: 888,
  },
  'Le Salon du Wurtemberg | Pascal Quignard | fr': {
    stars: 4.1,
    count: 11,
  },
  'Le Salut, 1944-1946 | Charles de Gaulle | fr': {
    stars: 4.7,
    count: 258,
  },
  'Le Sang des farines | Jean-François Parot | fr': {
    stars: 4.4,
    count: 398,
  },
  "Le Secret de l'Espadon | Edgar P. Jacobs | fr": {
    stars: 4.8,
    count: 247,
  },
  'Le Secret du janissaire | Alain Ayroles | fr': {
    stars: 4.6,
    count: 63,
  },
  'Le Seigneur de la mer | C. S. Forester | fr': {
    stars: 4.3,
    count: 50,
  },
  'Le Seigneur de la tour - Deuxième partie | Anthony Ryan | fr': {
    stars: 4.6,
    count: 722,
  },
  'Le Seigneur de la tour - Première partie | Anthony Ryan | fr': {
    stars: 4.6,
    count: 722,
  },
  'Le Seigneur de la tour | Anthony Ryan | fr': {
    stars: 4.6,
    count: 722,
  },
  'Le Seigneur de la Tour | Anthony Ryan | fr': {
    stars: 4.6,
    count: 722,
  },
  'Le Serpent et le Descendant de la Nuit | Carissa Broadbent | fr': {
    stars: 4.5,
    count: 665,
  },
  'Le silence | Dennis Lehane | fr': {
    stars: 4.4,
    count: 4236,
  },
  'Le Silence du rossignol | Lian Hearn | fr': {
    stars: 5,
    count: 1,
  },
  'Le Sommeil du jeune enfant | Héloïse Junier | fr': {
    stars: 4.4,
    count: 14,
  },
  'Le Sommet des Dieux | Jirō Taniguchi | fr': {
    stars: 4.7,
    count: 233,
  },
  'Le soulèvement de Persépolis | James S. A. Corey | fr': {
    stars: 4.7,
    count: 546,
  },
  'Le syndrome Copernic | Henri L üvenbruck | fr': {
    stars: 4.2,
    count: 322,
  },
  'Le tabac Tresnieck | Robert Seethaler | fr': null,
  'Le Tailleur de pierre | Camilla Läckberg | fr': {
    stars: 4.3,
    count: 2060,
  },
  'Le Temps du désert | Denis Bajram | fr': {
    stars: 4.6,
    count: 75,
  },
  "Le tombeau d'Hélios | Pierre Magnan | fr": {
    stars: 4.6,
    count: 23,
  },
  'Le tournoi des preux | Jean-Philippe Jaworski | fr': {
    stars: 4.4,
    count: 290,
  },
  'Le Troisième Testament | Alex Alice | fr': {
    stars: 4.7,
    count: 49,
  },
  'Le Ver conquérant | Mike Mignola | fr': {
    stars: 4.7,
    count: 27,
  },
  'Legion | Matt Burns | fr': {
    stars: 4.6,
    count: 72,
  },
  'Legion | Robert Brooks | fr': {
    stars: 4.5,
    count: 1542,
  },
  'Les amants du Spoutnik | Haruki Murakami | fr': {
    stars: 4.3,
    count: 206,
  },
  'Les Androïdes rêvent-ils de moutons électriques ? | Philip K. Dick | fr': {
    stars: 4.4,
    count: 901,
  },
  'Les Araignées | Jean-Pierre Pécau | fr': {
    stars: 4.7,
    count: 29,
  },
  'Les arcanes du chaos | Maxime Chattam | fr': {
    stars: 4.2,
    count: 1253,
  },
  'Les cendres de Babylone | James S. A. Corey | fr': {
    stars: 4.6,
    count: 536,
  },
  'Les chiens de Pasvik | Olivier Truc | fr': {
    stars: 4,
    count: 295,
  },
  "Les Chinois à la conquête de l'Afrique | Jean Jolly | fr": {
    stars: 5,
    count: 1,
  },
  'Les Dépossédés | Ursula K. Le Guin | fr': {
    stars: 4.5,
    count: 101,
  },
  'Les derniers jours des fauves | Jérôme Leroy | fr': {
    stars: 4.3,
    count: 200,
  },
  'Les Deux morts de Charity Quinn | Katerina Autet | fr': {
    stars: 4.5,
    count: 25,
  },
  'Les Deux Tours | J. R. R. Tolkien | fr': {
    stars: 4.8,
    count: 372,
  },
  'Les Dieux noirs | Jean-Pierre Pécau | fr': {
    stars: 3.6,
    count: 9,
  },
  'Les doigts rouges | Keigo Higashino | fr': {
    stars: 4.4,
    count: 361,
  },
  'Les épreuves de Cydaria | SunriseCV | fr': {
    stars: 4.8,
    count: 62,
  },
  'Les escaliers de Chambord | Pascal Quignard | fr': {
    stars: 4.4,
    count: 6,
  },
  'Les feux de Cibola | James S. A. Corey | fr': {
    stars: 4.6,
    count: 599,
  },
  'Les Furtifs | Alain Damasio | fr': {
    stars: 4.2,
    count: 995,
  },
  'Les Gens des collines | Chris Offutt | fr': {
    stars: 4.1,
    count: 137,
  },
  'Les Germes de la destruction | Mike Mignola | fr': {
    stars: 4.6,
    count: 94,
  },
  'Les Gouttes de Dieu | Tadashi Agi | fr': {
    stars: 4.7,
    count: 199,
  },
  'Les Grandes espérances | Charles Dickens | fr': {
    stars: 4.1,
    count: 419,
  },
  'Les Grandes Profondeurs | Serge Lehman | fr': {
    stars: 4.8,
    count: 6,
  },
  'Les Hauts de Hurle-Vent | Emily Brontë | fr': {
    stars: 4.1,
    count: 326,
  },
  'Les Hommes-couleurs | Cloé Korman | fr': {
    stars: 3.9,
    count: 11,
  },
  'Les ignorants | Étienne Davodeau | fr': {
    stars: 4.7,
    count: 266,
  },
  'Les Jeux de Némésis | James S. A. Corey | fr': {
    stars: 4.6,
    count: 545,
  },
  'Les Liaisons dangereuses | Pierre Choderlos de Laclos | fr': {
    stars: 4.4,
    count: 2411,
  },
  "Les Marguerites de l'hiver | Xavier Dorison | fr": {
    stars: 4.8,
    count: 297,
  },
  'Les Métamorphoses | Publius Ovidius Naso Ovide | fr': {
    stars: 4.3,
    count: 158,
  },
  'Les Misérables | Victor Hugo | fr': {
    stars: 4.3,
    count: 11444,
  },
  "Les Neiges de l'exil | Lian Hearn | fr": {
    stars: 5,
    count: 1,
  },
  'Les Piliers de la Terre | Ken Follett | fr': {
    stars: 4.6,
    count: 6986,
  },
  'Les Preuves | Maxime Hervé | fr': {
    stars: 4.1,
    count: 26,
  },
  'Les Princes du Djebel | Fabien Bedouel | fr': null,
  'Les robots | Isaac Asimov | fr': {
    stars: 3.7,
    count: 10,
  },
  'Les secrets de la femme de ménage | Freida McFadden | fr': {
    stars: 4.6,
    count: 27599,
  },
  'Les sept divinités du bonheur | Keigo Higashino | fr': {
    stars: 4.3,
    count: 215,
  },
  'Les Trois Lumières | Jean-Pierre Pécau | fr': null,
  'Les trois mousquetaires | Alexandre Dumas | fr': {
    stars: 4.5,
    count: 1332,
  },
  'Les voisins | Fiona Cummins | fr': {
    stars: 3.9,
    count: 97,
  },
  'Lettres à Satan | Philippe Tome | fr': {
    stars: 4.5,
    count: 14,
  },
  'Lève-toi et meurs | Philippe Tome | fr': {
    stars: 4.8,
    count: 23,
  },
  'Leviathan | Thomas Hobbes | en': {
    stars: 4.4,
    count: 1175,
  },
  'Lieutenant Mandella | Marvano | fr': null,
  'Life in the United Kingdom | Jenny Wales | en': {
    stars: 4.6,
    count: 6974,
  },
  'Light Bringer | Pierce Brown | en': {
    stars: 4.9,
    count: 32208,
  },
  'Lights Out | Navessa Allen | en': {
    stars: 4.4,
    count: 104638,
  },
  'Limonov | Emmanuel Carrère | fr': {
    stars: 4.2,
    count: 3117,
  },
  'Little Deaths | Emma Flint | en': {
    stars: 3.6,
    count: 2398,
  },
  'Lives Like Mine | Eva Verde | en': {
    stars: 4.2,
    count: 176,
  },
  'Loathe To Love You | Ali Hazelwood | en': {
    stars: 4.3,
    count: 4995,
  },
  'Lonely Castle in the Mirror | Mizuki Tsujimura | en': {
    stars: 4.6,
    count: 1885,
  },
  'Lord Hornblower | C. S. Forester | fr': {
    stars: 4.5,
    count: 2878,
  },
  'Lost Souls Meet Under a Full Moon | Mizuki Tsujimura | en': {
    stars: 4.3,
    count: 807,
  },
  'Love and Other Words | Christina Lauren | en': {
    stars: 4.5,
    count: 54349,
  },
  'Love Marriage | Monica Ali | en': {
    stars: 4.2,
    count: 8161,
  },
  'Lovelight Farms | B.K. Borison | en': {
    stars: 4.2,
    count: 18899,
  },
  'Luc ou le souffle du taureau | Xavier Dorison | fr': {
    stars: 4.5,
    count: 25,
  },
  'Luna incognita | Alain Ayroles | fr': {
    stars: 4.5,
    count: 11,
  },
  'Ma révérence | Wilfrid Lupano | fr': {
    stars: 4.5,
    count: 40,
  },
  'Ma vie est une arme | Matt Fraction | fr': {
    stars: 4.6,
    count: 185,
  },
  'Mač leta | Rik Džordan | sr': null,
  'Magnolia Parks | Jessa Hastings | en': {
    stars: 4,
    count: 26277,
  },
  'Maikan | Michel Jean | fr': {
    stars: 4.7,
    count: 50,
  },
  "Maison de la Flamme et de l'Ombre | Sarah J. Maas | fr": {
    stars: 4.7,
    count: 930,
  },
  'Maison de la Terre et du Sang | Sarah J. Maas | fr': {
    stars: 4.7,
    count: 1559,
  },
  'Maison du ciel et du souffle | Sarah J. Maas | fr': {
    stars: 4.7,
    count: 1067,
  },
  'Major Mandella | Marvano | fr': {
    stars: 5,
    count: 2,
  },
  'Maléfices | Maxime Chattam | fr': {
    stars: 4.7,
    count: 558,
  },
  'Manhole | Tetsuya Tsutsui | fr': {
    stars: 4.3,
    count: 48,
  },
  'Mapuche | Caryl Férey | fr': {
    stars: 4.3,
    count: 765,
  },
  'Mate | Ali Hazelwood | en': {
    stars: 4.4,
    count: 37832,
  },
  "Matthieu ou le visage de l'ange | Xavier Dorison | fr": {
    stars: 4.7,
    count: 21,
  },
  'Maus | Art Spiegelman | fr': {
    stars: 4.7,
    count: 5737,
  },
  'Méfiez-vous des anges | Olivier Bal | fr': null,
  'Megan | Xavier Dorison | fr': {
    stars: 4,
    count: 2,
  },
  'Mémoires de guerre | Charles de Gaulle | fr': {
    stars: 4.7,
    count: 315,
  },
  'Mémoires de guerre 1941-1945 | Winston Churchill | fr': null,
  'Memoirs of a Geisha | Arthur Golden | en': {
    stars: 4.6,
    count: 21201,
  },
  'Memphis | Tara M Stringfellow | en': {
    stars: 4.5,
    count: 5938,
  },
  'Mermoz | Joseph Kessel | fr': {
    stars: 4.6,
    count: 383,
  },
  'Miami | Fabien Nury | fr': {
    stars: 4.5,
    count: 65,
  },
  'Milk Teeth | Jessica Andrews | en': {
    stars: 3.8,
    count: 1539,
  },
  'Miracle à la Combe aux Aspics | Ante Tomić | fr': {
    stars: 4.2,
    count: 154,
  },
  'Miss Bengalore | Xavier Dorison | fr': {
    stars: 4.7,
    count: 306,
  },
  'Mistakes Were Made | Lucy Score | en': {
    stars: 4.4,
    count: 29102,
  },
  'Mlad Mesec | Stepen Majer | sr': null,
  'Moj ljeksikon |  | sr': null,
  'Mongrel | Hanako Footman | en': {
    stars: 4.3,
    count: 3170,
  },
  'Monsieur Ibrahim et les fleurs du Coran | Éric-Emmanuel Schmitt | fr': {
    stars: 4.4,
    count: 2671,
  },
  'Monster | Naoki Urasawa | fr': {
    stars: 4.9,
    count: 1892,
  },
  'More čudovišta | Rik Džordan | sr': null,
  'Mort sur le Nil | Agatha Christie | fr': {
    stars: 4.6,
    count: 1544,
  },
  'MORT SUR LE NIL | Agatha Christie | fr': {
    stars: 4.6,
    count: 1544,
  },
  'Môth | Xavier Dorison | fr': {
    stars: 4.6,
    count: 18,
  },
  'Mr Miracle | Tom King | fr': null,
  "N É D'AUCUNE FEMME | Franck Bouysse | fr": null,
  'Nakano Thrift Shop | Hiromi Kawakami | en': {
    stars: 3.9,
    count: 1548,
  },
  'Network Effect | Martha Wells | en': {
    stars: 4.7,
    count: 34788,
  },
  'Neuromancien | William Gibson | fr': {
    stars: 4.5,
    count: 446,
  },
  'New Blood | Ray Fawkes | fr': {
    stars: 4.5,
    count: 164,
  },
  'Noćna škola | K. Dž. Doerti | sr': null,
  'Noćna škola: Završnica | K. Dž. Doerti | sr': null,
  'Northanger Abbey | Jane Austen | en': {
    stars: 4.2,
    count: 14144,
  },
  'Not Another Love Song | Julie Soto | en': {
    stars: 4.3,
    count: 7957,
  },
  'Not in My Book | Katie Holt | en': {
    stars: 4,
    count: 2173,
  },
  'Not Safe For Work | Nisha J. Tuli | en': {
    stars: 3.9,
    count: 2841,
  },
  'Nuna | Mo Malø | fr': {
    stars: 4,
    count: 17,
  },
  'Nuuk | Mo Malø | fr': {
    stars: 4.3,
    count: 833,
  },
  'Okavango | Caryl Férey | fr': {
    stars: 4.5,
    count: 1134,
  },
  'Okay Days | Jenny Mustard | en': {
    stars: 4.1,
    count: 738,
  },
  'Old Boy | Garon Tsuchiya | fr': {
    stars: 4.7,
    count: 207,
  },
  'Old Boy | Tsuchiya Garon | fr': {
    stars: 4.7,
    count: 207,
  },
  'On est fait comme des rats ! | Bill Watterson | fr': null,
  'On the Road | Jack Kerouac | en': {
    stars: 4.2,
    count: 12203,
  },
  'Once Upon a Broken Heart | Stephanie Garber | en': {
    stars: 4.2,
    count: 39379,
  },
  'Once, Again, Always: A Novel – A Captivating Romance of Amnesia and Falling for Your Rival Twice | Amanda Gayle | en':
    {
      stars: 4.2,
      count: 1454,
    },
  'One Golden Summer | Carley Fortune | en': {
    stars: 4.5,
    count: 79694,
  },
  'One Hundred Years of Solitude | Gabriel García Márquez | en': {
    stars: 4.3,
    count: 9807,
  },
  'One Piece | Eiichiro Oda | fr': {
    stars: 4.8,
    count: 7580,
  },
  'Onyx Storm | Rebecca Yarros | fr': {
    stars: 4.6,
    count: 347510,
  },
  'Opération Marmara | Tarek | fr': {
    stars: 5,
    count: 2,
  },
  'Or noir : La grande histoire du pétrole | Matthieu Auzanneau | fr': {
    stars: 4.7,
    count: 325,
  },
  'Orbital | Samantha Harvey | en': {
    stars: 4.1,
    count: 21415,
  },
  'Oscar et la Dame rose | Éric-Emmanuel Schmitt | fr': {
    stars: 4.6,
    count: 3716,
  },
  'Ostani sa mnom | Ejmi Doz | sr': null,
  'Overruled | Lana Ferguson | en': {
    stars: 4.1,
    count: 2273,
  },
  'Overwatch | Andrew C. Robinson | fr': null,
  'Overwatch | Andrew Robinson | fr': {
    stars: 4.8,
    count: 1322,
  },
  'Overwatch | Matt Burns | fr': {
    stars: 4.8,
    count: 1322,
  },
  'Overwatch | Michael Chu | fr': {
    stars: 4.7,
    count: 204,
  },
  'Overwatch | Micky Neilson | fr': {
    stars: 4.8,
    count: 1322,
  },
  'Overwatch | Robert Brooks | fr': {
    stars: 4.8,
    count: 1322,
  },
  'Pachinko | Min Jin Lee | en': {
    stars: 4.5,
    count: 91984,
  },
  'Paint It All Red | S.T. Abby | en': {
    stars: 4.7,
    count: 142994,
  },
  'Pars vite et reviens tard | Fred Vargas | fr': {
    stars: 4.3,
    count: 2211,
  },
  'Paul Morand | Pauline Dreyfus | fr': {
    stars: 4.4,
    count: 76,
  },
  'Pavillon haut | C. S. Forester | fr': {
    stars: 4.5,
    count: 88,
  },
  'Pavillon noir ! | Alain Ayroles | fr': {
    stars: 5,
    count: 4,
  },
  'Persépolis | Marjane Satrapi | fr': {
    stars: 4.6,
    count: 29065,
  },
  'Personne ne meurt à Longyearbyen | Morgan Audic | fr': {
    stars: 4.1,
    count: 426,
  },
  'Persuasion | Jane Austen | en': {
    stars: 4.4,
    count: 12774,
  },
  'Pesme | Miloš Crnjanski | sr': {
    stars: 5,
    count: 2,
  },
  'Peste & Choléra | Patrick Deville | fr': null,
  'Petite Poucette | Michel Serres | fr': {
    stars: 4.3,
    count: 735,
  },
  'Phantasma | Kaylie Smith | en': {
    stars: 4.3,
    count: 67368,
  },
  'Phantasma | Kaylie Smith | fr': {
    stars: 4.3,
    count: 67368,
  },
  'Pinocchio | Winshluss | fr': {
    stars: 4.7,
    count: 8589,
  },
  'Pirates de tous les pays | Marcus Rediker | fr': {
    stars: 4.6,
    count: 45,
  },
  'Platform Decay | Martha Wells | en': {
    stars: 4.5,
    count: 12306,
  },
  'Play Along | Liz Tomforde | en': {
    stars: 4.6,
    count: 121410,
  },
  'Player One | Ernest Cline | fr': {
    stars: 4.6,
    count: 155950,
  },
  'Pluto | Naoki Urasawa | fr': {
    stars: 4.8,
    count: 636,
  },
  'Poison City | Tetsuya Tsutsui | fr': {
    stars: 4.6,
    count: 40,
  },
  'Polina | Bastien Vivès | fr': {
    stars: 4.7,
    count: 215,
  },
  'Pomorandže nisu jedino voće | DŽENET VINTERSON | sr': null,
  'Pomracenje | Stepen Majer | sr': null,
  'Poslednji bog olimpa | Rik Džordan | sr': null,
  "Pourquoi Hitler n'a pas eu la bombe atomique | Nicolas Chevassus-au-Louis | fr": {
    stars: 4.5,
    count: 10,
  },
  'Powerful | Lauren Roberts | fr': {
    stars: 4.3,
    count: 16237,
  },
  'Powerless | Lauren Roberts | fr': {
    stars: 4.4,
    count: 73820,
  },
  'Praskozorje | Stepen Majer | sr': null,
  'Preacher | Garth Ennis | fr': {
    stars: 4.7,
    count: 2936,
  },
  'Préférence système | Ugo Bienvenu | fr': {
    stars: 4.6,
    count: 96,
  },
  'Prélude à Fondation | Isaac Asimov | fr': {
    stars: 4.6,
    count: 608,
  },
  'Premier sang | Joe Abercrombie | fr': {
    stars: 4.4,
    count: 660,
  },
  'Profil perdu | Hugues Pagan | fr': {
    stars: 3.9,
    count: 133,
  },
  'Projet Dernière chance | Andy Weir | fr': {
    stars: 4.6,
    count: 1576,
  },
  'Propaganda | Edward Bernays | fr': {
    stars: 4.6,
    count: 3124,
  },
  'Prophecy | Tetsuya Tsutsui | fr': {
    stars: 4.7,
    count: 53,
  },
  'Prvi put zovem | B. K. Borison | sr': null,
  'Pyramides | BLYND | fr': {
    stars: 4.3,
    count: 820,
  },
  "pz .J'ai tout essayé !Lvz | Isabelle Filliozat | fr": null,
  'Qaanaaq | Mo Malø | fr': {
    stars: 4.3,
    count: 1132,
  },
  "Quai d'Orsay | Abel Lanzac | fr": {
    stars: 4.6,
    count: 140,
  },
  'Quelque part entre les ombres | Juan Díaz Canales | fr': {
    stars: 4.8,
    count: 469,
  },
  'Ravage | René Barjavel | fr': {
    stars: 4.3,
    count: 2638,
  },
  'Raven, le pacte du Qatar | Marc Eichinger | fr': {
    stars: 3.7,
    count: 32,
  },
  'Razgori me | Tahere Mafi | sr': null,
  'Ready or Not | Cara Bastone | en': {
    stars: 4.2,
    count: 7647,
  },
  'Rebecca | Daphne Du Maurier | en': {
    stars: 4.4,
    count: 36007,
  },
  'Rebel Witch | Kristen Ciccarelli | fr': {
    stars: 4.4,
    count: 58002,
  },
  'Reckless | Lauren Roberts | fr': {
    stars: 4.4,
    count: 61813,
  },
  'Red City | Marie Lu | en': {
    stars: 4.6,
    count: 1451,
  },
  'Redeeming 6 | Chloe Walsh | fr': {
    stars: 4.7,
    count: 58035,
  },
  'Reset | Tetsuya Tsutsui | fr': {
    stars: 4.5,
    count: 83,
  },
  'Restless Stars | Caroline Peckham | en': {
    stars: 4.5,
    count: 45434,
  },
  'Revers de fortune | Alain Ayroles | fr': {
    stars: 3.9,
    count: 11,
  },
  'Riding the High | Paisley Hope | en': {
    stars: 4.4,
    count: 5889,
  },
  'Riftborne | Bree Grenwich | en': {
    stars: 4.1,
    count: 18440,
  },
  'ROBE DE MARI É | Pierre Lemaitre | fr': null,
  'Robinson Crusoé | Daniel Defoe | fr': {
    stars: 4.2,
    count: 9834,
  },
  'Rogue Protocol | Martha Wells | en': {
    stars: 4.6,
    count: 34347,
  },
  'Roots of Darkness | Demi Winters | en': {
    stars: 4.4,
    count: 3608,
  },
  "S'enfuir | Guy Delisle | fr": {
    stars: 4.6,
    count: 129,
  },
  'Salt: A World History | Mark Kurlansky | fr': {
    stars: 4.8,
    count: 24383,
  },
  'Savannah | SunriseCV | fr': {
    stars: 4.7,
    count: 7927,
  },
  'Saving 6 | Chloe Walsh | fr': {
    stars: 4.5,
    count: 60603,
  },
  'Savor It | Tarah DeWitt | en': {
    stars: 4.1,
    count: 8243,
  },
  "Say You'll Remember Me | Abby Jimenez | en": {
    stars: 4.3,
    count: 101621,
  },
  'Scarlet Angel | S.T. Abby | en': {
    stars: 4.5,
    count: 120048,
  },
  'Seconde Fondation | Isaac Asimov | fr': null,
  'Septembre 59 | Xavier Dorison | fr': {
    stars: 4.6,
    count: 81,
  },
  'Seth | Xavier Dorison | fr': {
    stars: 3.4,
    count: 4,
  },
  'Seul dans la ville | Warren Ellis | fr': null,
  'Seul le silence | R. J. Ellory | fr': {
    stars: 4.2,
    count: 1296,
  },
  'Seven Days in June | Tia Williams | en': {
    stars: 4.4,
    count: 32638,
  },
  'Shadow and bone | Leigh Bardugo | fr': {
    stars: 4.4,
    count: 48166,
  },
  'Shadow Princess | Caroline Peckham | en': {
    stars: 4.5,
    count: 93435,
  },
  'Shangri-La | Mathieu Bablet | fr': {
    stars: 4.4,
    count: 236,
  },
  'Sherlock Holmes - Résurrection de Sherlock Holmes | Conan Doyle | fr': {
    stars: 4.7,
    count: 1792,
  },
  'Shibumi | Pat Perna | fr': {
    stars: 4.4,
    count: 23,
  },
  'Shibumi | Trevanian | fr': {
    stars: 4.4,
    count: 4605,
  },
  'Sidetracked | S.T. Abby | en': {
    stars: 4.5,
    count: 124236,
  },
  'Silo | Hugh Howey | fr': {
    stars: 4.2,
    count: 651,
  },
  'Silo Générations | Hugh Howey | fr': null,
  'Silo Origines | Hugh Howey | fr': {
    stars: 4.6,
    count: 1595,
  },
  'Silver & Smoke | Helen Scheuerer | en': {
    stars: 4.4,
    count: 7348,
  },
  'Sin Bin | Chelsea Curto | en': {
    stars: 4.2,
    count: 25413,
  },
  'Sisters in Yellow | Mieko Kawakami | en': {
    stars: 4,
    count: 451,
  },
  'Six of crows | Leigh Bardugo | fr': {
    stars: 4.5,
    count: 54087,
  },
  'Slomi mi srce | Ket T. Mejsen | sr': null,
  'So Late in the Day | Claire Keegan | en': {
    stars: 4.1,
    count: 4316,
  },
  'Solaris | Stanislas Lem | fr': {
    stars: 4.1,
    count: 6854,
  },
  'Soldat Mandella | Marvano | fr': null,
  'Soléa | Jean-Claude Izzo | fr': {
    stars: 4.4,
    count: 199,
  },
  'Solo | Oscar Martín | fr': {
    stars: 4.7,
    count: 120,
  },
  'Sorrow and Starlight | Caroline Peckham | en': {
    stars: 4.3,
    count: 63449,
  },
  'Sous les vents de Neptune | Fred Vargas | fr': {
    stars: 4.4,
    count: 1692,
  },
  'Spark of the Everflame | Penn Cole | en': {
    stars: 4.4,
    count: 88371,
  },
  'Spark of the Everflame | Penn Cole | fr': {
    stars: 4.4,
    count: 88371,
  },
  "Spark of the Everflame: The Kindred's Curse Saga, Book One | Penn Cole | en": {
    stars: 4.4,
    count: 88371,
  },
  "Sparte : Histoire politique et sociale jusqu'à la conquête romaine | Edmond Lévy | fr": {
    stars: 4.5,
    count: 60,
  },
  'Sphère | Michael Crichton | fr': {
    stars: 4.2,
    count: 9284,
  },
  'Srce sunčeve ratnice | Su Lin Ten | sr': null,
  'Statism and Anarchy | Mikhail Bakunin | en': {
    stars: 4.6,
    count: 64,
  },
  'Still Into You | Erin Connor | en': {
    stars: 4,
    count: 711,
  },
  'Storm Breaker | Nisha J. Tuli | en': {
    stars: 4.3,
    count: 742,
  },
  'Suite française | Irène Némirovsky | fr': {
    stars: 4.2,
    count: 4271,
  },
  'Summit | Mo Malø | fr': {
    stars: 4.3,
    count: 377,
  },
  'Sumrak | Stepen Majer | sr': null,
  'Sun-Ken Rock | Boichi | fr': {
    stars: 4.4,
    count: 111,
  },
  'Sunburn | Chloe Michelle Howarth | en': {
    stars: 4.3,
    count: 1642,
  },
  'Sunčev ratnik | Alvin Hamilton | sr': null,
  'Superman : Red Son | Mark Millar | fr': {
    stars: 4.8,
    count: 1896,
  },
  'Sur la piste de Madison | Wilfrid Lupano | fr': null,
  "Swann's Way | Marcel Proust | en": {
    stars: 4.3,
    count: 2560,
  },
  'Sweet Tooth | Jeff Lemire | fr': {
    stars: 4.8,
    count: 939,
  },
  'Sweet Tooth: The Return | Jeff Lemire | fr': {
    stars: 4.8,
    count: 939,
  },
  'System Collapse | Martha Wells | en': {
    stars: 4.5,
    count: 23158,
  },
  'Taipei Story | Rebecca F Kuang | en': {
    stars: 3.9,
    count: 1000,
  },
  'Tajni dnevnik Adrijana Mola (13 3/4 god.) | Su Trezven | sr': null,
  'Tajni dnevnik Adrijana Mola | Su Trezven | sr': null,
  'Talking at Night | Claire Daverley | en': {
    stars: 4.2,
    count: 12411,
  },
  'Taming 7 | Chloe Walsh | fr': {
    stars: 4.5,
    count: 50767,
  },
  'Tamo gdje tama miruje | A. B. Poranek | hr': null,
  'Tempête rouge | Tom Clancy | fr': {
    stars: 4.6,
    count: 229,
  },
  'Terms and Conditions | Lauren Asher | en': {
    stars: 4.4,
    count: 64359,
  },
  'Terra | Julien Centaure | fr': {
    stars: 4.4,
    count: 1289,
  },
  'Terre et Fondation | Isaac Asimov | fr': {
    stars: 4.6,
    count: 767,
  },
  'The Adventures of Sherlock Holmes | Arthur Conan Doyle | en': {
    stars: 4.5,
    count: 7101,
  },
  'The American Roommate Experiment | Elena Armas | en': {
    stars: 4.1,
    count: 10063,
  },
  'The Best Worst Thing | Lauren Okie | en': {
    stars: 4.1,
    count: 6190,
  },
  'The Bottom Billion: Why the Poorest Countries Are Failing and What Can Be Done About It | Paul Collier | fr':
    {
      stars: 4.4,
      count: 664,
    },
  'The Bridge Kingdom | Danielle L. Jensen | en': {
    stars: 4.4,
    count: 30745,
  },
  'The Bright Years | Sarah Damoff | en': {
    stars: 4.4,
    count: 31137,
  },
  'The Burgess Boys | Elizabeth Strout | en': {
    stars: 4.1,
    count: 13331,
  },
  "The Butcher's Masquerade | Matt Dinniman | fr": {
    stars: 4.8,
    count: 72205,
  },
  'The Cheat Sheet | Sarah Adams | en': {
    stars: 4.2,
    count: 24875,
  },
  'The Christmas Tree Farm | Laurie Gilmore | en': {
    stars: 4.1,
    count: 38375,
  },
  'The Cinnamon Bun Book Store | Laurie Gilmore | en': {
    stars: 4.1,
    count: 45825,
  },
  'The Color Purple | Alice Walker | en': {
    stars: 4.6,
    count: 29328,
  },
  'The Compound | Aisling Rawle | en': {
    stars: 3.7,
    count: 15734,
  },
  'The Course of Love | Alain de Botton | en': {
    stars: 4.5,
    count: 8461,
  },
  "The Cuckoo's Egg: Tracking a Spy Through the Maze of Computer Espionage | Clifford Stoll | fr": {
    stars: 4.6,
    count: 3327,
  },
  'The Daisy Chain Flower Shop | Laurie Gilmore | en': {
    stars: 4.2,
    count: 20922,
  },
  "The Dungeon Anarchist's Cookbook | Matt Dinniman | fr": {
    stars: 4.6,
    count: 103850,
  },
  'The Endless War | Danielle L. Jensen | en': {
    stars: 4.4,
    count: 6739,
  },
  'The Ever King | LJ Andrews | en': {
    stars: 4.4,
    count: 34934,
  },
  'The Ever Queen | LJ Andrews | en': {
    stars: 4.4,
    count: 20516,
  },
  'The Ex Vows | Jessica Joyce | en': {
    stars: 4.3,
    count: 8462,
  },
  'The Eye of the Bedlam Bride | Matt Dinniman | fr': {
    stars: 4.8,
    count: 74638,
  },
  'The Fake Mate | Lana Ferguson | en': {
    stars: 4,
    count: 10080,
  },
  'The Fine Print | Lauren Asher | en': {
    stars: 4.2,
    count: 80139,
  },
  'The Gate of the Feral Gods | Matt Dinniman | fr': {
    stars: 4.7,
    count: 79518,
  },
  'The Gingerbread Bakery | Laurie Gilmore | en': {
    stars: 4.2,
    count: 31077,
  },
  'The Girl on the Train | Paula Hawkins | en': {
    stars: 4.1,
    count: 496389,
  },
  'The Glassmaker | Tracy Chevalier | en': {
    stars: 4.3,
    count: 18958,
  },
  'The Grapes of Wrath | John Steinbeck | en': {
    stars: 4.6,
    count: 26393,
  },
  "The Handmaid's Tale | Margaret Atwood | en": {
    stars: 4.3,
    count: 181610,
  },
  'The Hating Game | Sally Thorne | en': {
    stars: 4.4,
    count: 50214,
  },
  'The Idea of You | Robinne Lee | en': {
    stars: 4.2,
    count: 44006,
  },
  'The Inadequate Heir | Danielle L. Jensen | en': {
    stars: 4.4,
    count: 9282,
  },
  'The Jasad Heir | Sara Hashem | en': {
    stars: 4.4,
    count: 8011,
  },
  'The Lessons | Naomi Alderman | en': {
    stars: 4,
    count: 725,
  },
  'The Lies of Lena | Kylie Snow | en': {
    stars: 4.4,
    count: 12600,
  },
  'The Love Hypothesis | Ali Hazelwood | en': {
    stars: 4.5,
    count: 88333,
  },
  'The Magic Strings of Frankie Presto | Mitch Albom | en': {
    stars: 4.6,
    count: 11824,
  },
  'The Memory Police | Yoko Ogawa | en': {
    stars: 4,
    count: 10644,
  },
  'The Ministry of Time | Kaliane Bradley | en': {
    stars: 4.1,
    count: 26323,
  },
  'The Name of the Rose | Umberto Eco | en': {
    stars: 4.2,
    count: 6588,
  },
  'The Nanny | Lana Ferguson | en': {
    stars: 3.9,
    count: 11856,
  },
  'The Night Prince | Lauren Palphreyman | en': {
    stars: 4.6,
    count: 76521,
  },
  'The Party | Elizabeth Day | en': {
    stars: 3.9,
    count: 17036,
  },
  'The Poison Daughter | Sheila Masterson | en': {
    stars: 4.6,
    count: 86991,
  },
  'THE PRINCE | Nicolo Machiavelli | en': {
    stars: 4.4,
    count: 8529,
  },
  'The Promise of Happiness | Justin Cartwright | en': {
    stars: 3.9,
    count: 108,
  },
  'The Pumpkin Spice Café | Laurie Gilmore | en': {
    stars: 3.8,
    count: 89336,
  },
  "The Rachel Incident | Caroline O'Donoghue | en": {
    stars: 4.2,
    count: 17544,
  },
  'The Right Move | Liz Tomforde | en': {
    stars: 4.5,
    count: 135280,
  },
  'The Risk | S.T. Abby | en': {
    stars: 4.4,
    count: 136551,
  },
  'The Road of Bones | Demi Winters | en': {
    stars: 4.4,
    count: 17261,
  },
  "The Road Trip | Beth O'Leary | en": {
    stars: 3.9,
    count: 14156,
  },
  'The Serpent and the Wolf | Rebecca Robinson | en': {
    stars: 4.4,
    count: 4382,
  },
  'The Silversmith | LJ Claren | en': {
    stars: 4.3,
    count: 18589,
  },
  'The Soulmate Equation | Christina Lauren | en': {
    stars: 4.4,
    count: 26497,
  },
  'The Spanish Love Deception | Elena Armas | en': {
    stars: 4.2,
    count: 47151,
  },
  'The Stopover | T L Swan | en': {
    stars: 4.4,
    count: 105175,
  },
  'The Strawberry Patch Pancake House | Laurie Gilmore | en': {
    stars: 4.3,
    count: 37728,
  },
  'The Swifts | Beth Lincoln | en': {
    stars: 4.5,
    count: 1319,
  },
  'The Takeover | T L Swan | en': {
    stars: 4.6,
    count: 86949,
  },
  'The Tattooist of Auschwitz | Heather Morris | en': {
    stars: 4.6,
    count: 180149,
  },
  'The Tempest Blade | Danielle L. Jensen | en': {
    stars: 4.6,
    count: 3000,
  },
  'The Thorn Queen | Sasha Peyton Smith | en': {
    stars: 4.1,
    count: 2344,
  },
  "The Time Traveler's Wife | Audrey Niffenegger | en": {
    stars: 4.4,
    count: 12529,
  },
  'The Traitor Queen | Danielle L. Jensen | en': {
    stars: 4.5,
    count: 26373,
  },
  'The True Love Experiment | Christina Lauren | en': {
    stars: 4.4,
    count: 15553,
  },
  'The Twisted Throne | Danielle L. Jensen | en': {
    stars: 4.5,
    count: 3664,
  },
  'The Unselected Journals of Emma M. Lion | Beth Brower | en': {
    stars: 4.2,
    count: 21672,
  },
  'The Vulnerables | Sigrid Nunez | en': {
    stars: 4,
    count: 1168,
  },
  'The Wedding People | Alison Espach | en': {
    stars: 4.3,
    count: 239150,
  },
  'The Will of the Many | James Islington | en': {
    stars: 4.7,
    count: 29991,
  },
  'The Wolf King | Lauren Palphreyman | en': {
    stars: 4.4,
    count: 85804,
  },
  'The Wolf King | Lauren Palphreyman | fr': {
    stars: 4.4,
    count: 85804,
  },
  'The Works of Edgar Allan Poe | Edgar Allan Poe | en': {
    stars: 4.8,
    count: 4160,
  },
  'The Wretched Divine | Adalyn Grace | en': {
    stars: 4.4,
    count: 3515,
  },
  'Théâtre complet | Jean Racine | fr': {
    stars: 4.5,
    count: 124,
  },
  'This Inevitable Ruin | Matt Dinniman | fr': {
    stars: 4.8,
    count: 60626,
  },
  'This Kingdom Will Not Kill Me | Ilona Andrews | en': {
    stars: 4.7,
    count: 14464,
  },
  'This Monster of Mine | Shalini Abeysekara | en': {
    stars: 4.3,
    count: 1271,
  },
  'Thorns & Fire | Helen Scheuerer | en': {
    stars: 4.4,
    count: 8681,
  },
  'Three Days in June | Anne Tyler | en': {
    stars: 4,
    count: 26717,
  },
  'Threshing Day | Rebecca Yarros | fr': {
    stars: 4.5,
    count: 575,
  },
  'Tierra del Fuego | Francisco Coloane | fr': {
    stars: 4.4,
    count: 45,
  },
  'Titanova kletva | Rik Džordan | sr': null,
  'Tomorrow, and Tomorrow, and Tomorrow | Gabrielle Zevin | en': {
    stars: 4.4,
    count: 137936,
  },
  'Torith | SunriseCV | fr': {
    stars: 4.7,
    count: 10017,
  },
  'Total Khéops | Jean-Claude Izzo | fr': {
    stars: 4.4,
    count: 103,
  },
  'Tracer--London Calling | Mariko Tamaki | en': {
    stars: 4.4,
    count: 167,
  },
  'Tracer--London Calling | Mariko Tamaki | fr': {
    stars: 4.4,
    count: 167,
  },
  'Training the Heart | Paisley Hope | en': {
    stars: 4.3,
    count: 6842,
  },
  'Transmetropolitan : La nouvelle racaille | Warren Ellis | fr': {
    stars: 4.6,
    count: 835,
  },
  'Traversée | Julien Centaure | fr': {
    stars: 4.6,
    count: 326,
  },
  "Trois filles d'Ève | Elif Shafak | fr": {
    stars: 4.4,
    count: 313,
  },
  'Truly Madly Deeply | L.J. Shen | en': {
    stars: 4.3,
    count: 36858,
  },
  'Tuez en paix | Philippe Tome | fr': {
    stars: 4.8,
    count: 21,
  },
  'Turncloak | L. K. Steven | en': {
    stars: 4.3,
    count: 283,
  },
  'Twelve | H. M. Wolfe | en': {
    stars: 4.2,
    count: 5509,
  },
  'Twisted Pawn | L.J. Shen | en': {
    stars: 4.4,
    count: 21512,
  },
  'Two Can Play | Ali Hazelwood | en': {
    stars: 4.2,
    count: 8612,
  },
  'Two Lives to Rise | Kristina Moninger | en': {
    stars: 4.5,
    count: 393,
  },
  'Tyler Cross | Fabien Nury | fr': {
    stars: 4.6,
    count: 77,
  },
  'U DOLINI RIJEKE ISSE | MILOSZ | hr': null,
  'U.V. | Serge Joncour | fr': {
    stars: 4,
    count: 27,
  },
  'Ubik | Philip K. Dick | fr': {
    stars: 4.3,
    count: 7244,
  },
  'Ultima Thulé | Jean-Pierre Pécau | fr': {
    stars: 4.7,
    count: 17,
  },
  'Ulysse from Bagdad | Éric-Emmanuel Schmitt | fr': {
    stars: 4.4,
    count: 938,
  },
  'Un ange trépasse | Philippe Tome | fr': {
    stars: 4.4,
    count: 11,
  },
  'Un artiste du monde flottant | Kazuo Ishiguro | fr': {
    stars: 4.1,
    count: 75,
  },
  'Un bon jour pour mourir | Jim Harrison | fr': {
    stars: 4.2,
    count: 96,
  },
  'Un défilé de robots | Isaac Asimov | fr': {
    stars: 4.4,
    count: 6,
  },
  "Un espion d'hier et de demain | Robert Littell | fr": {
    stars: 4,
    count: 29,
  },
  'Un monde sans fin | Ken Follett | fr': {
    stars: 4.5,
    count: 4442,
  },
  "Un palais d'épines et de roses | Sarah J. Maas | fr": {
    stars: 4.6,
    count: 7514,
  },
  "Un palais d'harmonie brisée | Sarah J. Maas | fr": {
    stars: 4.4,
    count: 422,
  },
  'Un palais de cendres et de ruines | Sarah J. Maas | fr': {
    stars: 4.8,
    count: 6426,
  },
  'Un palais de colère et de brume | Sarah J. Maas | fr': {
    stars: 4.8,
    count: 7324,
  },
  "Un palais de flammes d'argent | Sarah J. Maas | fr": {
    stars: 4.8,
    count: 5038,
  },
  'Un palais de glace et de lumière | Sarah J. Maas | fr': {
    stars: 4.4,
    count: 3908,
  },
  'Un simple enquêteur | Dror Mishani | fr': {
    stars: 4,
    count: 162,
  },
  'Un vaisseau de ligne | C. S. Forester | fr': {
    stars: 4.2,
    count: 8,
  },
  'Under the Iron Sky | A.T. Emerald | en': {
    stars: 4.6,
    count: 2309,
  },
  'Until I Die | Deidra Duncan | en': {
    stars: 4.3,
    count: 2215,
  },
  'USS Nebraska | Xavier Dorison | fr': {
    stars: 4.9,
    count: 5,
  },
  'V pour Vendetta | Alan Moore | fr': {
    stars: 4.7,
    count: 113,
  },
  'Vale of Dreams | Alex Rivers | en': {
    stars: 4.5,
    count: 14280,
  },
  'Vallée du silicium | Alain Damasio | fr': {
    stars: 4.3,
    count: 265,
  },
  'Villa des femmes | Charif Majdalani | fr': {
    stars: 4,
    count: 67,
  },
  'Vine of Hearts | Julie Soto | en': {
    stars: 4.8,
    count: 3651,
  },
  'Vision aveugle | Peter Watts | fr': {
    stars: 4,
    count: 126,
  },
  'Vladimir | Julia May Jonas | en': {
    stars: 3.8,
    count: 4688,
  },
  'Vodič za devojčice |  | sr': null,
  'Vows of Blood and Deception | Aria Ashbrook | en': {
    stars: 4.6,
    count: 18415,
  },
  'Wandering Souls | Cecile Pin | en': {
    stars: 4.3,
    count: 2647,
  },
  'Wannsee, 1942 | Tarek | fr': null,
  'Watchmen | Alan Moore | fr': {
    stars: 4.7,
    count: 10800,
  },
  'We Are All Completely Beside Ourselves | Karen Joy Fowler | en': {
    stars: 4,
    count: 31761,
  },
  'We Should All Be Feminists | Chimamanda Ngozi Adichie | en': {
    stars: 4.6,
    count: 27087,
  },
  'When the Moon Hatched | Sarah A. Parker | en': {
    stars: 4.4,
    count: 70991,
  },
  'Whistle in the Dark | Emma Healey | en': {
    stars: 3.3,
    count: 1209,
  },
  'Wild Love | Elsie Silver | en': {
    stars: 4.3,
    count: 124930,
  },
  'Wrath of the Dragons | Olivia Rose Darling | en': {
    stars: 4.3,
    count: 2046,
  },
  'Writers & Lovers | Lily King | en': {
    stars: 4.3,
    count: 28762,
  },
  'Y le dernier homme | Brian K. Vaughan | fr': {
    stars: 4.6,
    count: 65,
  },
  'Yesteryear | Caro Claire Burke | en': {
    stars: 4.1,
    count: 148655,
  },
  'You, With a View | Jessica Joyce | en': {
    stars: 4.4,
    count: 10050,
  },
  'Yours Truly | Abby Jimenez | en': {
    stars: 4.5,
    count: 137611,
  },
  'Zamisli me | Tahere Mafi | sr': null,
  'Zapisi iz podzemlja | F. M. Dostojevski | sr': null,
  'Žitija svetaca | Li Bardugo | sr': null,
  'БЕВЋИР | Ненад Станковић | sr': null,
  'ДИВАН | Владика Николај | sr': null,
  'ЉУБАВ | Живојин Павловић | sr': null,
  'ПЕСМЕ | Бранко Миљковић | sr': null,
  'Песме | Иван В. Лалић | sr': null,
  'СЛОВО О ТРЕЗВЕНОУМЉУ | Архимандрит Емилијан | sr': null,
  'Срећан је ко уме да воли | Х.Хесе | sr': null,
  'ТАЈНА ХРИСТА |  | sr': null,
  'ХРЕСТОМАТИЈА | VASKO POPA | sr': null,
}

export const AUDIBLE_RATINGS: Record<string, PublicRating> = {
  '1526638487': {
    stars: 4.6,
    count: 48,
  },
  '1666121169': {
    stars: 4.3,
    count: 55,
  },
  '1781105413': {
    stars: 4.4,
    count: 2026,
  },
  '2072790921': {
    stars: 4.6,
    count: 463,
  },
  '2072846439': {
    stars: 4.5,
    count: 419,
  },
  '2353291481': {
    stars: 4.4,
    count: 119,
  },
  '2367628793': {
    stars: 4.6,
    count: 2494,
  },
  '2367628807': {
    stars: 4.8,
    count: 1368,
  },
  '2367628815': {
    stars: 4.8,
    count: 1109,
  },
  '2367628823': {
    stars: 4.8,
    count: 888,
  },
  '2367629803': {
    stars: 4.8,
    count: 1042,
  },
  '2367629811': {
    stars: 4.7,
    count: 931,
  },
  '2374342859': {
    stars: 4.8,
    count: 905,
  },
  '2374342891': {
    stars: 4.8,
    count: 1064,
  },
  '2374343022': {
    stars: 4.7,
    count: 1301,
  },
  '2374343189': {
    stars: 4.6,
    count: 286,
  },
  '152663161X': {
    stars: 4.6,
    count: 57,
  },
  '236762805X': {
    stars: 4.6,
    count: 430,
  },
  '236762979X': {
    stars: 4.5,
    count: 1316,
  },
  '8726921456': {
    stars: 4.1,
    count: 203,
  },
  B008Q38ABY: {
    stars: 4.7,
    count: 272,
  },
  B008Q39BNA: {
    stars: 4.4,
    count: 774,
  },
  B008Q39V4O: {
    stars: 4.7,
    count: 1367,
  },
  B008R5WUP8: {
    stars: 4.5,
    count: 17,
  },
  B00D3MO9JK: {
    stars: 4.6,
    count: 1177,
  },
  B00I2W0H9W: {
    stars: 4.7,
    count: 3,
  },
  B00IPK32V6: {
    stars: 4.7,
    count: 61,
  },
  B00NXZ3EXY: {
    stars: 4.6,
    count: 22,
  },
  B00R6RTID0: {
    stars: 3,
    count: 1,
  },
  B00WGPAAJI: {
    stars: 4.6,
    count: 340,
  },
  B00YMWX7J8: {
    stars: 4.6,
    count: 2081,
  },
  B00ZY48L6W: {
    stars: 4.4,
    count: 717,
  },
  B012BTZ9TE: {
    stars: 4.5,
    count: 2,
  },
  B018E4KGS4: {
    stars: 4.7,
    count: 392,
  },
  B019NMZR1C: {
    stars: 5,
    count: 2,
  },
  B01DDT53M4: {
    stars: 4.8,
    count: 1644,
  },
  B01G5MW3CY: {
    stars: 4.7,
    count: 1638,
  },
  B01G5NM2CE: {
    stars: 4.7,
    count: 1042,
  },
  B01KIQWNKA: {
    stars: 4,
    count: 3,
  },
  B01LYHL1JR: {
    stars: 4.6,
    count: 869,
  },
  B01LZFQ6EI: {
    stars: 4.6,
    count: 121,
  },
  B01M2WSG6T: {
    stars: 4.8,
    count: 4576,
  },
  B01MYA3X37: {
    stars: 4.7,
    count: 3559,
  },
  B01N0SWEXQ: {
    stars: 4.9,
    count: 2519,
  },
  B01N763EDN: {
    stars: 4.8,
    count: 2703,
  },
  B01N7P51DX: {
    stars: 4.8,
    count: 2063,
  },
  B01NC09T5M: {
    stars: 4.8,
    count: 1800,
  },
  B06XDSRK4N: {
    stars: 4.8,
    count: 1849,
  },
  B06XWGNPXX: {
    stars: 4.7,
    count: 1333,
  },
  B0711F9W11: {
    stars: 4.9,
    count: 1440,
  },
  B071KBSGBZ: {
    stars: 3.4,
    count: 365,
  },
  B071ZMJXV9: {
    stars: 4.7,
    count: 7581,
  },
  B0723H8H9R: {
    stars: 4.8,
    count: 1220,
  },
  B072JF888S: {
    stars: 4.4,
    count: 469,
  },
  B073H43BG2: {
    stars: 4.9,
    count: 1223,
  },
  B0748G3B1Z: {
    stars: 4.8,
    count: 1110,
  },
  B074NBY2Z3: {
    stars: 5,
    count: 2,
  },
  B0759KSBSR: {
    stars: 5,
    count: 1,
  },
  B075F8Z8YT: {
    stars: 4.9,
    count: 1195,
  },
  B075ZTX494: {
    stars: 4.9,
    count: 1444,
  },
  B076BXMFS8: {
    stars: 4.5,
    count: 1123,
  },
  B0776ZPG5C: {
    stars: 4.7,
    count: 782,
  },
  B077PLB5KD: {
    stars: 4.7,
    count: 493,
  },
  B077Z4KPDW: {
    stars: 4.7,
    count: 565,
  },
  B0798VFC37: {
    stars: 4.4,
    count: 97,
  },
  B07CPYFVMK: {
    stars: 4.6,
    count: 2726,
  },
  B07CVK5KTP: {
    stars: 4.6,
    count: 2022,
  },
  B07D2HB559: {
    stars: 4.2,
    count: 118,
  },
  B07D9KC3SJ: {
    stars: 4.7,
    count: 2195,
  },
  B07DJNWCD7: {
    stars: 4.6,
    count: 1513,
  },
  B07GT4P9GT: {
    stars: 4.6,
    count: 847,
  },
  B07J5M3G8W: {
    stars: 5,
    count: 2,
  },
  B07LBVXT1D: {
    stars: 4.6,
    count: 504,
  },
  B07M6LQDFG: {
    stars: 4.8,
    count: 381,
  },
  B07N8DT2RM: {
    stars: 4.3,
    count: 345,
  },
  B07P6PZBVB: {
    stars: 4.1,
    count: 2199,
  },
  B07PGTW8MN: {
    stars: 4.7,
    count: 1303,
  },
  B07Q44JYLF: {
    stars: 4.6,
    count: 2149,
  },
  B07RMZRD5P: {
    stars: 4.5,
    count: 374,
  },
  B07T1LPFV5: {
    stars: 4.4,
    count: 227,
  },
  B07T2F8Z5V: {
    stars: 4.6,
    count: 251,
  },
  B07VDGGCPL: {
    stars: 4.8,
    count: 238,
  },
  B07VMNPKL3: {
    stars: 4.4,
    count: 856,
  },
  B07Y3FP7L9: {
    stars: 4.3,
    count: 301,
  },
  B07ZPGDQYP: {
    stars: 4.8,
    count: 996,
  },
  B082MLBVJN: {
    stars: 4.5,
    count: 648,
  },
  B083P45TXL: {
    stars: 4.5,
    count: 708,
  },
  B0847RY48Z: {
    stars: 4.5,
    count: 468,
  },
  B084QFTK21: {
    stars: 4.3,
    count: 162,
  },
  B084Z5Z739: {
    stars: 4.6,
    count: 360,
  },
  B085QNBDMR: {
    stars: 4.5,
    count: 1605,
  },
  B085YB1SY3: {
    stars: 4.5,
    count: 91,
  },
  B08644S8BY: {
    stars: 4.6,
    count: 207,
  },
  B088MD4X2G: {
    stars: 4.7,
    count: 376,
  },
  B088X215K2: {
    stars: 4.7,
    count: 1105,
  },
  B08999VHZK: {
    stars: 4.6,
    count: 233,
  },
  B08BZJS3WJ: {
    stars: 4.4,
    count: 815,
  },
  B08DP2FQD2: {
    stars: 4.8,
    count: 190,
  },
  B08F7YGDZB: {
    stars: 4.5,
    count: 340,
  },
  B08F7YKC82: {
    stars: 4.3,
    count: 549,
  },
  B08FBGDHDR: {
    stars: 4.7,
    count: 209,
  },
  B08FRM1KK8: {
    stars: 4.6,
    count: 163,
  },
  B08GP4YB5D: {
    stars: 4.5,
    count: 1565,
  },
  B08HDJB7H6: {
    stars: 4.6,
    count: 114,
  },
  B08KW1F3Y5: {
    stars: 4.4,
    count: 401,
  },
  B08LFTJWCR: {
    stars: 3.8,
    count: 278,
  },
  B08NK6FN7X: {
    stars: 4,
    count: 48,
  },
  B08NK6X3XC: {
    stars: 4.5,
    count: 729,
  },
  B08QRQT9PM: {
    stars: 4.7,
    count: 696,
  },
  B08T21NXQ9: {
    stars: 4.5,
    count: 3343,
  },
  B08T64CYYS: {
    stars: 4.8,
    count: 518,
  },
  B08V83FRW7: {
    stars: 4.9,
    count: 151,
  },
  B08V87F4GS: {
    stars: 5,
    count: 1,
  },
  B08WJ7YXDV: {
    stars: 4.8,
    count: 486,
  },
  B08WLZRJPJ: {
    stars: 4.7,
    count: 279,
  },
  B08XN6BJRY: {
    stars: 4.2,
    count: 508,
  },
  B08YRQ6ND6: {
    stars: 4.8,
    count: 431,
  },
  B08YRQ8SSM: {
    stars: 4.8,
    count: 261,
  },
  B0922Y7XTL: {
    stars: 4.1,
    count: 1630,
  },
  B092W39KY9: {
    stars: 4.7,
    count: 490,
  },
  B092W3HTLM: {
    stars: 4.6,
    count: 115,
  },
  B092W4BQQR: {
    stars: 4.6,
    count: 143,
  },
  B092W6SFWS: {
    stars: 4.5,
    count: 207,
  },
  B092W6XZ18: {
    stars: 4,
    count: 153,
  },
  B0934KXVRP: {
    stars: 5,
    count: 1,
  },
  B0934Y4DMW: {
    stars: 4.9,
    count: 81,
  },
  B094DNP8GC: {
    stars: 4.9,
    count: 438,
  },
  B094JW9VPY: {
    stars: 4.7,
    count: 789,
  },
  B094XF4BJ4: {
    stars: 4.8,
    count: 73,
  },
  B097TSN7T6: {
    stars: 4.8,
    count: 485,
  },
  B09BDHJHG2: {
    stars: 4.6,
    count: 306,
  },
  B09CHC7HRS: {
    stars: 4.7,
    count: 2354,
  },
  B09GDDVRC2: {
    stars: 4.8,
    count: 65,
  },
  B09JGDH3PX: {
    stars: 4.6,
    count: 319,
  },
  B09NMHQZC6: {
    stars: 4.4,
    count: 345,
  },
  B09QCZ1PV6: {
    stars: 4.5,
    count: 453,
  },
  B09QD338TQ: {
    stars: 5,
    count: 1,
  },
  B09SQC7JQ5: {
    stars: 4.6,
    count: 200,
  },
  B09SV4SK87: {
    stars: 4.5,
    count: 139,
  },
  B09SV5BBXS: {
    stars: 4.6,
    count: 130,
  },
  B09T71VBDV: {
    stars: 4.2,
    count: 294,
  },
  B09VT75XNB: {
    stars: 4.5,
    count: 208,
  },
  B09VT9JN9S: {
    stars: 4.7,
    count: 1076,
  },
  B09VY5GXM7: {
    stars: 4.2,
    count: 168,
  },
  B09WNGPYJ4: {
    stars: 4.7,
    count: 187,
  },
  B09X7CN62D: {
    stars: 4.5,
    count: 55,
  },
  B09YMG9S35: {
    stars: 4.6,
    count: 999,
  },
  B09Z7CYTP9: {
    stars: 4.3,
    count: 151,
  },
  B09ZJ8L5XG: {
    stars: 4.9,
    count: 77,
  },
  B0B12KBVCQ: {
    stars: 4.7,
    count: 141,
  },
  B0B2X1ZBB8: {
    stars: 4.6,
    count: 175,
  },
  B0B4F35WHM: {
    stars: 4.7,
    count: 435,
  },
  B0B5RZ8KMD: {
    stars: 4.5,
    count: 386,
  },
  B0B6GQHK84: {
    stars: 4.5,
    count: 372,
  },
  B0B8PCFKYH: {
    stars: 4,
    count: 461,
  },
  B0B993FSTL: {
    stars: 4.2,
    count: 561,
  },
  B0BBW58Q88: {
    stars: 4.6,
    count: 114,
  },
  B0BCKY5XHD: {
    stars: 4.4,
    count: 300,
  },
  B0BG2WZR1M: {
    stars: 4.7,
    count: 173,
  },
  B0BG31N98R: {
    stars: 4.7,
    count: 90,
  },
  B0BHJH6QX6: {
    stars: 4.8,
    count: 344,
  },
  B0BPM98ZL2: {
    stars: 4.7,
    count: 192,
  },
  B0BSVPG9BJ: {
    stars: 4.3,
    count: 197,
  },
  B0BTDD1FLP: {
    stars: 4.8,
    count: 97,
  },
  B0BWFQ62YT: {
    stars: 3.9,
    count: 19,
  },
  B0BXB9V2NK: {
    stars: 4.3,
    count: 259,
  },
  B0C2DFF97M: {
    stars: 4.7,
    count: 310,
  },
  B0C2WKQL4Q: {
    stars: 4.3,
    count: 350,
  },
  B0C4F3DSDD: {
    stars: 4.3,
    count: 81,
  },
  B0C4YZLLB1: {
    stars: 4.5,
    count: 653,
  },
  B0C53MPKPP: {
    stars: 4.7,
    count: 187,
  },
  B0C5Y4R5V6: {
    stars: 4.6,
    count: 7,
  },
  B0C7CS7SQQ: {
    stars: 4.8,
    count: 73,
  },
  B0C7CXCG8F: {
    stars: 4.6,
    count: 142,
  },
  B0C7LFQX6C: {
    stars: 4.9,
    count: 144,
  },
  B0C8BLNWTP: {
    stars: 4.5,
    count: 208,
  },
  B0CDXXXG14: {
    stars: 4.9,
    count: 61,
  },
  B0CJRZPX8F: {
    stars: 4.8,
    count: 9,
  },
  B0CK2SBB7K: {
    stars: 4.5,
    count: 37,
  },
  B0CLVRCMK7: {
    stars: 4.4,
    count: 42,
  },
  B0CN16W5JX: {
    stars: 4.6,
    count: 391,
  },
  B0CNHJ5HBV: {
    stars: 4.4,
    count: 178,
  },
  B0CNSFKN1R: {
    stars: 4.9,
    count: 221,
  },
  B0CP4WP5YW: {
    stars: 4.5,
    count: 652,
  },
  B0CP6T4WXH: {
    stars: 4.7,
    count: 147,
  },
  B0CP9Y34T4: {
    stars: 4.7,
    count: 174,
  },
  B0CPRJLPZS: {
    stars: 4.1,
    count: 232,
  },
  B0CQP8V4HR: {
    stars: 4.4,
    count: 17,
  },
  B0CR4HFRXR: {
    stars: 5,
    count: 9,
  },
  B0CRHQWD52: {
    stars: 4.3,
    count: 55,
  },
  B0CSGBYFLZ: {
    stars: 4.6,
    count: 9,
  },
  B0CT9S2N11: {
    stars: 4.7,
    count: 2101,
  },
  B0CVCMTFWM: {
    stars: 4.7,
    count: 18,
  },
  B0CW66354V: {
    stars: 4.1,
    count: 31,
  },
  B0CZ7P6HLC: {
    stars: 4.4,
    count: 79,
  },
  B0D1GSSZT8: {
    stars: 4.4,
    count: 429,
  },
  B0D1VVYNXD: {
    stars: 4.1,
    count: 85,
  },
  B0D1YQYH21: {
    stars: 4.8,
    count: 10,
  },
  B0D422Z3XL: {
    stars: 4.3,
    count: 163,
  },
  B0D4VZP681: {
    stars: 4.4,
    count: 99,
  },
  B0D5YXMZ52: {
    stars: 4.5,
    count: 4,
  },
  B0D6BWQY9P: {
    stars: 4.1,
    count: 54,
  },
  B0D6CM275G: {
    stars: 4.3,
    count: 108,
  },
  B0D7XL5LMG: {
    stars: 4.6,
    count: 302,
  },
  B0D9YXHNWZ: {
    stars: 4.5,
    count: 137,
  },
  B0DBJC8J41: {
    stars: 5,
    count: 1,
  },
  B0DBQCT5R9: {
    stars: 4.5,
    count: 231,
  },
  B0DCC448X7: {
    stars: 4.6,
    count: 719,
  },
  B0DDV36LXR: {
    stars: 4.5,
    count: 79,
  },
  B0DG356QQ9: {
    stars: 4.5,
    count: 517,
  },
  B0DJCCCMJ2: {
    stars: 4.4,
    count: 85,
  },
  B0DJHG6C5K: {
    stars: 4.1,
    count: 98,
  },
  B0DJTCPTPW: {
    stars: 4.2,
    count: 291,
  },
  B0DK299KWF: {
    stars: 5,
    count: 64,
  },
  B0DKP8LWW2: {
    stars: 4.7,
    count: 316,
  },
  B0DM67WR2V: {
    stars: 4.9,
    count: 1329,
  },
  B0DMQSP3YZ: {
    stars: 4.6,
    count: 857,
  },
  B0DMTKXH9S: {
    stars: 4.4,
    count: 727,
  },
  B0DP3FRMQR: {
    stars: 4.5,
    count: 415,
  },
  B0DPR5DKRT: {
    stars: 4.5,
    count: 95,
  },
  B0DPR95P8Q: {
    stars: 4.5,
    count: 112,
  },
  B0DQQPK63R: {
    stars: 4.7,
    count: 76,
  },
  B0DS2V1LFD: {
    stars: 4.7,
    count: 7,
  },
  B0DT7BLYVX: {
    stars: 4.4,
    count: 2794,
  },
  B0DVZK5VDT: {
    stars: 4.6,
    count: 62,
  },
  B0DVZR9P7H: {
    stars: 4.8,
    count: 1025,
  },
  B0DW94MXZ8: {
    stars: 4.9,
    count: 616,
  },
  B0DW94RXS2: {
    stars: 4.9,
    count: 689,
  },
  B0DW9DTLM2: {
    stars: 4.4,
    count: 96,
  },
  B0DXRS5VX1: {
    stars: 4.7,
    count: 79,
  },
  B0DXV2M1R9: {
    stars: 4.6,
    count: 58,
  },
  B0DYVT4SCG: {
    stars: 3.9,
    count: 42,
  },
  B0DZ6RKMYH: {
    stars: 4.9,
    count: 816,
  },
  B0F1512ZWR: {
    stars: 4.9,
    count: 2195,
  },
  B0F1DHDFPZ: {
    stars: 4.6,
    count: 355,
  },
  B0F1N3DN2Z: {
    stars: 4.9,
    count: 281,
  },
  B0F1N464XV: {
    stars: 4.9,
    count: 364,
  },
  B0F2G2614N: {
    stars: 4.7,
    count: 226,
  },
  B0F3JXTGLN: {
    stars: 4.2,
    count: 88,
  },
  B0F4KY8PT8: {
    stars: 4.3,
    count: 41,
  },
  B0F5X42VYL: {
    stars: 4.8,
    count: 355,
  },
  B0F6VJR1VJ: {
    stars: 4.8,
    count: 349,
  },
  B0F79KYRTV: {
    stars: 4.3,
    count: 266,
  },
  B0F8W7MNZJ: {
    stars: 4.6,
    count: 271,
  },
  B0F94KX4K9: {
    stars: 4.6,
    count: 1313,
  },
  B0F9BDNWRZ: {
    stars: 4.5,
    count: 91,
  },
  B0FBJ62BGM: {
    stars: 4.9,
    count: 10,
  },
  B0FBS7PXZS: {
    stars: 4.6,
    count: 1796,
  },
  B0FBSR9Z3M: {
    stars: 4.3,
    count: 421,
  },
  B0FC6JG7W2: {
    stars: 4.3,
    count: 70,
  },
  B0FC8QT5BD: {
    stars: 4.3,
    count: 110,
  },
  B0FF5335CB: {
    stars: 4.7,
    count: 225,
  },
  B0FFH27JDN: {
    stars: 4.9,
    count: 768,
  },
  B0FFHGJ7DV: {
    stars: 4.5,
    count: 47,
  },
  B0FL4JQ964: {
    stars: 4.1,
    count: 31,
  },
  B0FL7KQ17M: {
    stars: 5,
    count: 42,
  },
  B0FMK67KPQ: {
    stars: 4.5,
    count: 10,
  },
  B0FMK8V3KR: {
    stars: 4.5,
    count: 94,
  },
  B0FMS7PPYM: {
    stars: 4.4,
    count: 44,
  },
  B0FPQVLB65: {
    stars: 4.6,
    count: 40,
  },
  B0FQFLRYHB: {
    stars: 4.2,
    count: 202,
  },
  B0FR481SLT: {
    stars: 4.6,
    count: 145,
  },
  B0FR8DWLQQ: {
    stars: 4.6,
    count: 24,
  },
  B0FR8F2PY4: {
    stars: 4,
    count: 66,
  },
  B0FSS3Z6G1: {
    stars: 4.6,
    count: 206,
  },
  B0FTM3ZH3Z: {
    stars: 4.5,
    count: 206,
  },
  B0FTZ5HFBF: {
    stars: 4.7,
    count: 116,
  },
  B0FV98KY66: {
    stars: 4.5,
    count: 622,
  },
  B0FWCT61RF: {
    stars: 4.9,
    count: 34,
  },
  B0FX9L6XN1: {
    stars: 4.8,
    count: 123,
  },
  B0FXXVV42J: {
    stars: 4.9,
    count: 582,
  },
  B0FY2YK5Q7: {
    stars: 4.5,
    count: 159,
  },
  B0FY6FM997: {
    stars: 4.8,
    count: 132,
  },
  B0G138GG7B: {
    stars: 4,
    count: 20,
  },
  B0G26J9H63: {
    stars: 5,
    count: 5,
  },
  B0G3QNNL3R: {
    stars: 4.9,
    count: 342,
  },
  B0G49SFYWH: {
    stars: 4.2,
    count: 62,
  },
  B0G5PTVLWC: {
    stars: 4.8,
    count: 33,
  },
  B0G6M8MJZX: {
    stars: 4.9,
    count: 55,
  },
  B0G6PB3QWG: {
    stars: 4.8,
    count: 533,
  },
  B0GGT69Y22: {
    stars: 4.9,
    count: 627,
  },
  B0GGV3Y5YR: {
    stars: 4.4,
    count: 109,
  },
  B0GJSVY2NG: {
    stars: 4.5,
    count: 323,
  },
  B0GPR1SJQZ: {
    stars: 4.5,
    count: 133,
  },
  B0GQC6R9MM: {
    stars: 4.8,
    count: 341,
  },
  B0GQCBKY6K: {
    stars: 4.3,
    count: 142,
  },
  B0GR1L19PK: {
    stars: 3.5,
    count: 2,
  },
  B0GXGRG3WH: {
    stars: 4.8,
    count: 208,
  },
  B0GYRR9NB2: {
    stars: 4.9,
    count: 529,
  },
  B0GZNS7VDZ: {
    stars: 4.9,
    count: 423,
  },
  B0H3PNLMNB: {
    stars: 5,
    count: 9,
  },
  B0H417971Y: {
    stars: 4.4,
    count: 29,
  },
  B0H5D8W16Q: {
    stars: 4.7,
    count: 39,
  },
  B0H7JLBQ97: {
    stars: 4.5,
    count: 90,
  },
  B0H8T336DS: {
    stars: 4.7,
    count: 11,
  },
  B0H95C9XJJ: {
    stars: 4.9,
    count: 403,
  },
  B0H95GDVTN: {
    stars: 4.8,
    count: 216,
  },
  B0H99JRD8Q: {
    stars: 4.8,
    count: 44,
  },
  B0HF5B4FVQ: {
    stars: 4.2,
    count: 87,
  },
  B0HH9MDDXJ: {
    stars: 4.3,
    count: 185,
  },
  B0HJ9S39PV: {
    stars: 4.5,
    count: 79,
  },
  B0HJCRQLZL: {
    stars: 4.9,
    count: 10,
  },
}
