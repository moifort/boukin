/** Facts gathered on 2026-12-19 by the data catch-up pass, keyed by work as
 *  the records hold them: title, authors, edition language and format. Public
 *  bibliographic facts only — no reader, no record id. Synopses are written in
 *  our own words from cited bookstore and publisher pages read that day.
 *  Edition-specific fields (publisher, page count) are included only where the
 *  exact ISBN edition is established. Read by migration 79 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'Twelve | H. M. Wolfe | en | book': {
    genre: 'romance',
    subgenres: ['Gothic Romance', 'Dark Romance', 'Murder Mystery'],
    year: 2026,
    synopsis: {
      en: 'At a Christmas gathering in the decaying Hollowmere Manor, Cozette Devereux finds herself under the same roof as Jens Valmont, her childhood sweetheart turned bitter rival after sixteen years apart. When a blizzard seals the estate off from the outside world, a mysterious note promises twelve bodies in twelve days, turning their fraught reunion into a fight to survive a locked-room mystery.',
      fr: "Lors d'une réunion de Noël dans le manoir délabré de Hollowmere, Cozette Devereux se retrouve sous le même toit que Jens Valmont, son amour d'enfance devenu son ennemi après seize ans de silence. Quand un blizzard coupe le domaine du monde extérieur, un billet anonyme annonce douze corps en douze jours, transformant leurs retrouvailles en un huis clos mortel.",
    },
    synopsisSource: 'web',
  },
  'Twisted Pawn | L.J. Shen | en | book': {
    synopsis: {
      en: 'Tierney Callaghan has betrayed Achilles Ferrante twice, first by breaking his heart and then by turning him over to federal authorities. Now the ruthless Camorra heir and assassin tracks her down to make an example of her, yet Tierney refuses to yield as buried loyalties and old desires resurface.',
      fr: "Tierney Callaghan a trahi Achilles Ferrante par deux fois, d'abord en lui brisant le cœur puis en le livrant aux autorités fédérales. L'impitoyable héritier et tueur de la Camorra la traque désormais pour en faire un exemple, mais Tierney refuse de céder tandis que resurgissent d'anciennes loyautés et une passion jamais éteinte.",
    },
    synopsisSource: 'web',
  },
  'Sin Bin | Chelsea Curto | en | book': {
    synopsis: {
      en: 'Brody Saunders, the strict head coach of the DC Stars hockey team, intends to stay professional and put behind him an impulsive night with Hannah Everett, the younger sister of one of his players. When Hannah, a burnt-out world-champion figure skater rebuilding her life, agrees to train Brody’s daughter, their forced proximity sparks a forbidden romance under intense media scrutiny.',
      fr: "Brody Saunders, entraîneur rigoureux des DC Stars en NHL, entend rester professionnel et oublier une nuit imprudente passée avec Hannah Everett, la sœur cadette de l'un de ses joueurs. Lorsque cette ancienne championne du monde de patinage artistique accepte d'entraîner la fille de Brody, leur proximité forcée ravive une liaison interdite sous l'œil des médias.",
    },
    synopsisSource: 'web',
  },
  'Fangs | K. L. Speer | en | book': {
    subgenres: ['Romantic Fantasy', 'Post-Apocalyptic', 'Horror'],
  },
  'Bezdusni | Rebeka Ros | sr | book': {
    genre: 'fantasy',
    subgenres: ['Romantična Fantastika', 'Epska Fantastika'],
    year: 2023,
  },
  'Država i sloboda | Mihail Bakunjin | sr | book': {
    genre: 'essay',
    subgenres: ['Anarhizam', 'Politička Filozofija', 'Sociologija'],
  },
  'Ostani sa mnom | Ejmi Doz | sr | book': {
    synopsis: {
      en: 'Struggling with writer’s block while trying to finish the finale of her bestselling romance series, novelist Kate Smith finds unexpected inspiration in the waiting room of a local tire shop. Its charming owner, Miles Hudson, quickly becomes the model for her next literary hero, until their growing attraction blurs the boundary between fiction and real life.',
      fr: "En panne d'inspiration alors qu'elle doit boucler le dernier tome de sa série romantique à succès, l'autrice Kate Smith trouve une muse inattendue dans la salle d'attente d'un garage automobile local. Le séduisant propriétaire, Miles Hudson, devient vite le modèle de son prochain héros de roman, jusqu'à ce que leur rapprochement brouille la frontière entre fiction et réalité.",
    },
    synopsisSource: 'web',
  },
  'Les épreuves de Cydaria | SunriseCV | fr | book': {
    publisher: 'Lorestone',
  },
  "Un palais d'harmonie brisée | Sarah J. Maas | fr | book": {
    publisher: 'Éditions de La Martinière',
  },
  'Nuna | Mo Malø | fr | book': {
    publisher: 'Éditions de La Martinière',
  },
  'Le Fruit de la connaissance | Denis Bajram | fr | bande-dessinee': {
    pageCount: 46,
  },
  "L'Heure du loup | Robert McCammon | fr | book": {
    pageCount: 480,
  },
  'Le mensonge suffit | Christopher Bouix | fr | audiobook': {
    year: 2025,
  },
  'Les Champs de la Lune | Catherine Dufour | fr | audiobook': {
    year: 2024,
  },
  'The Last Page | Katie Holt | en | audiobook': {
    year: 2026,
  },
  'Souls in Ruin | Jacqueline White | en | audiobook': {
    year: 2026,
  },
  'A Forsaken Prophecy | Stacey McEwan | en | book': {
    year: 2026,
  },
  'Beneath | Ariel Sullivan | en | book': {
    year: 2026,
  },
  'Into the Fading Twilight | Catherine Cowles | en | book': {
    year: 2026,
  },
  'Pyramides | BLYND, Romain Benassaya | fr | book': {
    year: 2018,
  },
  'Između krajnosti | Ivan Ivačković | sr | book': {
    year: 2019,
  },
  'Le Torque de Vezerim | Pierre Grimbert | fr | audiobook': {
    year: 2026,
  },
  'Mission Jean-Loup | Tatiana Werner, Maxime Donzel | fr | audiobook': {
    year: 2021,
  },
}
