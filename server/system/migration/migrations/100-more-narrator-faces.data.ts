type FacesByName = readonly (readonly [name: string, portraitUrl: string])[]

/** The narrators still without a face after migration 99, told apart from their
 *  namesakes by what they play and read. Three keep the emblem or the faceless
 *  picture they show of themselves. */
export const NARRATOR_PORTRAITS: FacesByName = [
  // themoviedb.org
  [
    'Loïc Houdré',
    'https://media.themoviedb.org/t/p/w300_and_h450_face/3ZUAECMLd9aVK3BDKGehNS2fi5g.jpg',
  ],
  // AlloCiné
  ['Tania Torrens', 'https://fr.web.img6.acsta.net/medias/nmedia/18/78/60/01/19469596.jpg'],
  // AlloCiné
  ['Joëlle Sevilla', 'https://fr.web.img6.acsta.net/medias/nmedia/18/96/34/67/20461282.jpg'],
  // AlloCiné
  ['Julien Dutel', 'https://fr.web.img6.acsta.net/medias/nmedia/18/71/73/52/19143908.jpg'],
  // AlloCiné
  ['Pierre Hancisse', 'https://fr.web.img6.acsta.net/pictures/20/03/10/15/18/5555482.jpg'],
  // AlloCiné
  ['Nicolas Carpentier', 'https://fr.web.img6.acsta.net/pictures/21/10/12/17/53/1152933.jpg'],
  // tfwiki.net
  ['Frantz Confiac', 'https://tfwiki.net/mediawiki/images2/e/e5/Frantz_Confiac.jpg'],
  // tfwiki.net
  [
    'Frederik Haùgness',
    'https://tfwiki.net/mediawiki/images2/5/51/Fr%C3%A9d%C3%A9rik_Ha%C3%B9gness.jpg',
  ],
  // Penguin Random House
  ['John Curless', 'https://images1.penguinrandomhouse.com/author/45958'],
  // Penguin Random House
  ['Tristan Morris', 'https://images1.penguinrandomhouse.com/author/178549'],
  // an interview at hastybooklist.com
  [
    'Erin Mallon',
    'https://images.squarespace-cdn.com/content/v1/58c180edff7c50dd0e51a2ad/1579706338910-V89XZ1YY8XWFDTB0XHVG/Erin+Mallon+Narration.jpg',
  ],
  // Audible's own interview
  [
    'Teddy Hamilton',
    'https://images.ctfassets.net/qpn1gztbusu2/5FS6iakISKjho6VxxmWqrb/0d7ca2e4c23fee8f2b83b7a75048fa9b/narrator-hall-of-fame-andrew.png?w=500&h=500&fit=fill&f=right&fm=jpg',
  ],
  // Podium
  [
    'Jacci Prior',
    'https://podiumentertainment.com/_next/image?url=https%3A%2F%2Fassets.podiumentertainment.com%2Fmedium%2Fnarrator_headshots%2F2276.jpg&w=640&q=75',
  ],
  // Wikimedia Commons
  [
    'A.J. Bridel',
    'https://commons.wikimedia.org/wiki/Special:FilePath/AJ_Bridel,_2024.jpg?width=400',
  ],
  // the Toronto Alliance for the Performing Arts
  [
    'Jack Copland',
    'https://i0.wp.com/tapa.ca/wp-content/uploads/2022/03/Dora-Juror-Headshot-Jack-Copland-e1649440147323.jpg?fit=300%2C300&ssl=1',
  ],
  // their voice agency
  ['James Meunier', 'https://www.icantalk.co.uk/wp-content/uploads/2025/08/James-Meunier.jpg'],
  // The Earful Tower, about their stand-up
  [
    'Sarah Donnelly',
    'https://i0.wp.com/theearfultower.com/wp-content/uploads/2023/02/Sarah-Donnelly_Picture_Background.3-scaled-1.jpg?crop=30,5,35,52',
  ],
  // their own site
  [
    'Joe Arden',
    'https://www.therealjoearden.com/uploads/7/1/4/6/7146733/published/joe-make-art.png?1707336000',
  ],
  // the emblem of their own site
  [
    'Sean Masters',
    'https://static.wixstatic.com/media/39b0fe_1ab1e2ca7e9945d5b3e138fcff0db5c8~mv2.png/v1/fill/w_400,h_400,al_t,q_85/a.jpg',
  ],
  // their own site, where they show no face
  ['Connor Crais', 'https://connorcrais.com/wp-content/uploads/2021/12/author_picture2.jpg'],
]

/** The narrator who also signs their recording. */
export const AUTHOR_PORTRAITS: FacesByName = [
  // The Earful Tower, about their stand-up
  [
    'Sarah Donnelly',
    'https://i0.wp.com/theearfultower.com/wp-content/uploads/2023/02/Sarah-Donnelly_Picture_Background.3-scaled-1.jpg?crop=30,5,35,52',
  ],
]
