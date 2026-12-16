/** The faces found by hand for the authors still without one after migration
 *  71, each checked to be the person who wrote the books (same name, a writing
 *  or drawing career that matches): an author known under a transliterated
 *  name takes the face of the original one. Pen names whose real face is not
 *  public stay without one. Keyed by the name the books give; the source of
 *  each is noted above it. */
export const AUTHOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  // Wikipedia
  [
    'Aleksandar Solženjicin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Aleksandr_Solzhenitsyn_1974crop.jpg?width=400',
  ],
  // Wikipedia
  [
    'Andre Aciman',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Andr%C3%A9_Aciman_Call_Me_By_Your_Name_Press_Conference_Berlinale_2017_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'DŽENET VINTERSON',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Installation_of_Chancellor_Professor_Jackie_Kay_MBE_-_University_of_Salford%2C_Peel_Hall_%2817136470459%29_%28cropped_2%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Džudi Blum',
    'https://commons.wikimedia.org/wiki/Special:FilePath/JudyBlume2009%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'F. M. Dostojevski',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Vasily_Perov_-_%D0%9F%D0%BE%D1%80%D1%82%D1%80%D0%B5%D1%82_%D0%A4.%D0%9C.%D0%94%D0%BE%D1%81%D1%82%D0%BE%D0%B5%D0%B2%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_-_Google_Art_Project.jpg?width=400',
  ],
  // Wikipedia
  [
    'Johan Volfgang Gete',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Goethe_%28Stieler_1828%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Li Bardugo',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Worldcon_2026_%28LAcon_V%29_-_Leigh_Bardugo_02_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Mihail Bakunjin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Mikhail_Bakunin_Nader_%283x4_cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Miguel de Cervantes',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Cervantes_J%C3%A1uregui.jpg?width=400',
  ],
  // Wikipedia
  [
    'MILOSZ',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Czeslaw_Milosz_3_ap.tif?width=400',
  ],
  // Wikipedia
  [
    'Oven Kolfer',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Eoin_Colfer_20231207.jpg?width=400',
  ],
  // Wikipedia
  [
    'Publius Ovidius Naso Ovide',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Ovid_by_an_anonymous_sculptor.jpg?width=400',
  ],
  // Wikipedia
  [
    'Rebecca F Kuang',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rf_kuang_2023_1.jpg?width=400',
  ],
  // Wikipedia
  [
    'Rik Džordan',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rick_Riordan_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Sandra Sisneros',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Sandra_Cisneros_by_Gage_Skidmore.jpg?width=400',
  ],
  // Wikipedia
  [
    'Stepen Majer',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Stephenie_Meyer_by_Gage_Skidmore.jpg?width=400',
  ],
  // Wikipedia
  [
    'Tahere Mafi',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Tahereh_Mafi_at_National_Book_Festival_2025.jpg?width=400',
  ],
  // Wikipedia
  ['Х.Хесе', 'https://commons.wikimedia.org/wiki/Special:FilePath/Hermann_Hesse_2.jpg?width=400'],
  // Wikipedia
  [
    'Joe W. Haldeman',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Joe_Haldeman_at_World_Fantasy_Awards_2026.jpg?width=400',
  ],
  // Wikipedia
  [
    'Mary Doria Russel',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Marydoriarussell.JPG?width=400',
  ],
  // Wikipedia
  [
    'Henri L üvenbruck',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Henri_Loevenbruck.jpg?width=400',
  ],
  // Wikipedia
  [
    'Бранко Миљковић',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Branko_Miljkovi%C4%87_photo.jpg?width=400',
  ],
  // Wikipedia
  [
    'Живојин Павловић',
    'https://commons.wikimedia.org/wiki/Special:FilePath/%C5%BDivojin_Pavlovi%C4%87_tabla_na_zgradi.JPG?width=400',
  ],
  // Wikipedia
  [
    'Владика Николај',
    'https://commons.wikimedia.org/wiki/Special:FilePath/%D0%95%D0%BF%D0%B8%D1%81%D0%BA%D0%BE%D0%BF_%D0%9D%D0%B8%D0%BA%D0%BE%D0%BB%D0%B0%D0%B9_%28%D0%92%D0%B5%D0%BB%D0%B8%D0%BC%D0%B8%D1%80%D0%BE%D0%B2%D0%B8%D1%87%29.JPG?width=400',
  ],
  // Wikipedia
  [
    'Nathalie OBADIA',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Obadia-interior-1-LR.jpg?width=400',
  ],
  // Wikipedia
  ['Brüno', 'https://commons.wikimedia.org/wiki/Special:FilePath/BrunoThielleux.jpg?width=400'],
  // Wikipedia
  [
    'Éric Stalner',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Eric_Stalner_Angoul%C3%AAme_2023.jpg?width=400',
  ],
  // Wikipedia
  [
    'Sylvain Vallée',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Portrait_sylvain_Vall%C3%A9e_3-4_NB.jpg?width=400',
  ],
  // Wikipedia
  ['Stéphane Perger', 'https://commons.wikimedia.org/wiki/Special:FilePath/Perger.jpg?width=400'],
  // Wikipedia
  [
    'Vincent Pompetti',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Pompetti2.jpg?width=400',
  ],
  // Wikipedia
  [
    'Ugo Bienvenu',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Ugo_Bienvenu.jpg?width=400',
  ],
  // Wikipedia
  [
    'Alvin Hamilton',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Alwyn_Hamilton_-_Lucca_Comics_%26_Games_2015.JPG?width=400',
  ],
  // Bedetheque, author page
  ['Bruno Gazzotti', 'https://www.bedetheque.com/media/Photos/Photo_306_309e30.jpg'],
  // Bedetheque, author page
  ['Damour', 'https://www.bedetheque.com/media/Photos/Photo_4760.jpg'],
  // Bedetheque, author page
  ['Delf', 'https://www.bedetheque.com/media/Photos/Photo_3741.jpg'],
  // Bedetheque, author page
  ['Eiichiro Oda', 'https://www.bedetheque.com/media/Photos/Photo_5273.jpg'],
  // Bedetheque, author page
  ['Frédéric Lemercier', 'https://www.bedetheque.com/media/Photos/Photo_20078_f4c894.jpg'],
  // Bedetheque, author page
  ['Garon Tsuchiya', 'https://www.bedetheque.com/media/Photos/Photo_10736.jpg'],
  // Bedetheque, author page
  ['Tsuchiya Garon', 'https://www.bedetheque.com/media/Photos/Photo_10736.jpg'],
  // Bedetheque, author page
  ['Gess', 'https://www.bedetheque.com/media/Photos/Photo_66.jpg'],
  // Bedetheque, author page
  ['Javier Pulido', 'https://www.bedetheque.com/media/Photos/Photo_8789.jpg'],
  // Bedetheque, author page
  ['Julien Maffre', 'https://www.bedetheque.com/media/Photos/Photo_16925.jpg'],
  // Bedetheque, author page
  ['Laurent Hopman', 'https://www.bedetheque.com/media/Photos/Photo_63951.jpg'],
  // Bedetheque, author page
  ['Léo Pilipovic', 'https://www.bedetheque.com/media/Photos/Photo_11894.jpg'],
  // Bedetheque, author page
  ['Matt Burns', 'https://www.bedetheque.com/media/Photos/Photo_48074.jpg'],
  // Bedetheque, author page
  ['Michael Chu', 'https://www.bedetheque.com/media/Photos/Photo_48075.jpg'],
  // Bedetheque, author page
  ['Nicolas Pétrimaux', 'https://www.bedetheque.com/media/Photos/Photo_16623.jpg'],
  // Bedetheque, author page
  ['Renaud Roche', 'https://www.bedetheque.com/media/Photos/Photo_40854.jpg'],
  // Bedetheque, author page
  ['Robert Brooks', 'https://www.bedetheque.com/media/Photos/Photo_48072.jpg'],
  // Bedetheque, author page
  ['Robin Recht', 'https://www.bedetheque.com/media/Photos/Photo_3476.jpg'],
  // Bedetheque, author page
  ['Rodguen', 'https://www.bedetheque.com/media/Photos/Photo_28502.jpg'],
  // Bedetheque, author page
  ['Shū Okimoto', 'https://www.bedetheque.com/media/Photos/Photo_15715.jpg'],
  // Bedetheque, author page
  ['Vincent Froissard', 'https://www.bedetheque.com/media/Photos/Photo_1542.jpg'],
  // Bedetheque, author page
  ['Éric Bourgier', 'https://www.bedetheque.com/media/Photos/Photo_7516.jpg'],
  // Goodreads author page (Amy Daws)
  ['Ejmi Doz', 'https://images.gr-assets.com/authors/1708527595p8/8193655.jpg'],
  // Goodreads author page
  ['Francis Dupuis-Déri', 'https://images.gr-assets.com/authors/1693070475p8/4016592.jpg'],
  // Goodreads author page (Sue Lynn Tan)
  ['Su Lin Ten', 'https://images.gr-assets.com/authors/1648775838p8/20121107.jpg'],
  // Goodreads author page (Sue Townsend)
  ['Su Trezven', 'https://images.gr-assets.com/authors/1399722415p8/28707.jpg'],
  // Goodreads author page
  ['Yoko Ogawa', 'https://images.gr-assets.com/authors/1526204227p8/42775.jpg'],
  // Goodreads author page
  ['Zoraida Cordova', 'https://images.gr-assets.com/authors/1644072903p8/4824952.jpg'],
  // Goodreads author page
  ['Åsa Ericsdotter', 'https://images.gr-assets.com/authors/1278185361p8/2992385.jpg'],
  // Wikidata, French psychologist and writer
  [
    'Héloïse Junier',
    'https://commons.wikimedia.org/wiki/Special:FilePath/H%C3%A9lo%C3%AFse%20Junier%20%28born%201987%29%20in%20the%20video%20%27H%C3%A9lo%C3%AFse%20Junier%20%E2%80%93%20Fr%C3%A8res%20et%20s%C5%93urs%20%E2%80%93%20une%20relation%20fascinante%20entre%20complicit%C3%A9%20et%20rivalit%C3%A9%27.png?width=400',
  ],
  // Penguin Random House author page
  ['Isabella Hammad', 'https://images3.penguinrandomhouse.com/author/2315126'],
  // ljandrews.net, her own site
  [
    'LJ Andrews',
    'https://ljandrews.net/wp-content/uploads/2025/01/LJ-Andrews-viking-skald-682x1024.jpeg',
  ],
  // rebeccarossauthor.com, her own site
  [
    'Rebeka Ros',
    'https://images.squarespace-cdn.com/content/v1/6817908ba56a92682a4c1d11/05b5958a-3806-40b2-a330-bbe538245629/about+img.png?format=500w',
  ],
]
