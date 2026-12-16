/** The faces found by hand for the narrators and authors of every library
 *  that none was found for before, each checked to be the person who reads or
 *  wrote the books (same name, a voice, stage or writing career that matches):
 *  pen names whose real face is not public stay without one. Keyed by the name
 *  the books give; the source of each is noted above it. */
export const NARRATOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  // Podium performer page
  ['Abigail Reno', 'https://assets.podiumentertainment.com/medium/narrator_headshots/838.jpg'],
  // Wikipedia
  [
    'Alysson Paradis',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Alysson_Paradis_Cabourg_2018.jpg?width=400',
  ],
  // amandaleighcobb.com, their own site
  [
    'Amanda Leigh Cobb',
    'https://static1.squarespace.com/static/5fa1aca76b554b7cc7158dc7/t/6a233c873a3f2306e0d698ab/1780694151646/Recording+HD.png?format=1500w',
  ],
  // rsdoublage.com, dubbing directory
  ['Ana Piévic', 'https://www.rsdoublage.com/comediens/pievic_ana.jpg'],
  // Podium performer page
  ['Andi Eloise', 'https://assets.podiumentertainment.com/medium/narrator_headshots/2133.jpg'],
  // angelpean.com, their own site
  [
    'Angel Pean',
    'https://static.wixstatic.com/media/a90c30_78faef4f70af41c1a6e47d6f49da0016~mv2.jpg/v1/fill/w_400,h_400,al_t,q_85/a90c30_78faef4f70af41c1a6e47d6f49da0016~mv2.jpg',
  ],
  // Podium performer page
  ['Anthony Palmini', 'https://assets.podiumentertainment.com/medium/narrator_headshots/2047.jpg'],
  // Wikipedia
  [
    'Ben Willbond',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Ben_Willbond_at_MCM_Birmingham_2024_01.jpg?width=400',
  ],
  // rsdoublage.com, dubbing directory
  ['Bénédicte Charton', 'https://www.rsdoublage.com/comediens/charton_benedicte.jpg'],
  // billiefulfordbrown.com, their own site
  [
    'Billie Fulford-Brown',
    'https://static.wixstatic.com/media/e14dc5_bc774559baae4aeca5fdcc2ff686c306~mv2.png/v1/fill/w_400,h_400,al_t,q_85/e14dc5_bc774559baae4aeca5fdcc2ff686c306~mv2.png',
  ],
  // Nawak, casting directory
  ['Boris Rehlinger', 'https://api.nawak.me/render/3761/w800'],
  // Podium performer page
  ['Brooke Daniels', 'https://assets.podiumentertainment.com/medium/narrator_headshots/424.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Cathy Min Jung',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000084816_L_Cathy_Min_Jung_jpg-86d3078efac166e57f7bd75f570dc6d9-2022-07-04-15-26-24-577.jpg?source=web',
  ],
  // Podium performer page
  ['Chelsea Stephens', 'https://assets.podiumentertainment.com/medium/narrator_headshots/14.jpg'],
  // christianjgilliland.com, their own site
  ['Christian J. Gilliland', 'https://christianjgilliland.com/wp-content/uploads/2025/11/me.jpg'],
  // christianleatherman.com, their own site
  [
    'Christian Leatherman',
    'https://christianleatherman.com/wp-content/uploads/2023/01/CHRISTIAN-LEATHERMAN-HEADSHOT-FINAL-12-Squoosh-681x1024.jpg',
  ],
  // cindykayvo.com, their own site
  [
    'Cindy Kay',
    'https://images.squarespace-cdn.com/content/v1/6973306cf546b17cad5dc1ed/732047fb-b934-4b84-b76e-3e329529ce32/Cindy-1303.jpg',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Constance Dollé',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000326765_L__KEVIN_MILLET_jpeg-221edd53f954b21f56e1ad86cdcd022d-2022-10-17-18-03-57-697.jpeg?source=web',
  ],
  // Wikipedia
  [
    'Cyril Lignac',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Salon_chocolat_Paris_2017_Cyril_Lignac_2949c.jpg?width=400',
  ],
  // dancalley.com, their own site
  [
    'Dan Calley',
    'https://static.wixstatic.com/media/a1521f_517a5e30a1ed4da086364fa82530d68a~mv2.jpg/v1/fill/w_400,h_400,al_t,q_85/a1521f_517a5e30a1ed4da086364fa82530d68a~mv2.jpg',
  ],
  // Wikipedia
  [
    'Donald Reignoux',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Paris_Manga_13_-_Donald_Reignoux_-_002.jpg?width=400',
  ],
  // Podium performer page
  ['Elena Rey', 'https://assets.podiumentertainment.com/medium/narrator_headshots/1208.jpg'],
  // Goodreads author page
  ['Eliza Clark', 'https://images.gr-assets.com/authors/1622955867p8/20473391.jpg'],
  // Wikipedia
  [
    'Elle Fanning',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Elle_Fanning_by_Gage_Skidmore_2.jpg?width=400',
  ],
  // elloisethomson.com, their own site
  [
    'Elloise Thomson',
    'https://static.wixstatic.com/media/103fc1_5c2d13ee3e894984a91c5df31a5c92fd~mv2.jpg/v1/fill/w_400,h_400,al_t,q_85/103fc1_5c2d13ee3e894984a91c5df31a5c92fd~mv2.jpg',
  ],
  // emilymount.com, their own site
  ['Emily Mount', 'https://voiceactor.net/21324/headshot-Emily.jpg'],
  // emilywoozeller.com, their own site
  [
    'Emily Woo Zeller',
    'https://emilywoozeller.com/wp-content/uploads/2021/01/cropped-headshot2020.jpeg',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Emmanuel Dekoninck',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/IMG_2813.JPG?source=web',
  ],
  // Podium performer page
  ['Esther Wane', 'https://assets.podiumentertainment.com/medium/narrator_headshots/329.jpg'],
  // Nawak, casting directory
  ['François Tavares', 'https://api.nawak.me/render/889430/w800'],
  // Podium performer page
  ['Gabriel Michael', 'https://assets.podiumentertainment.com/medium/narrator_headshots/11.JPG'],
  // Wikipedia
  [
    'Greg Jenner',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Greg_Jenner%2C_February_2026_-_01_%28cropped%29.jpg?width=400',
  ],
  // Podium performer page
  ['Hannah Hedley', 'https://assets.podiumentertainment.com/medium/narrator_headshots/2244.jpg'],
  // Wikipedia
  [
    'Hugh Laurie',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Hugh_Laurie%2C_from_a_bit_of_Fry_%26_Laurie%2C_http---en.wikipedia.org-wiki-Hugh_laurie_%289450843901%29_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Jean-Luc Couchard',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Jean_Luc_Couchard_en_2012.jpg?width=400',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Jeremie Covillault',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000315384_L_260301_21_jpg-f1d809f35da2c085a216fb8847f8bf9e-2020-11-16-17-29-09-539.jpg?source=web',
  ],
  // TMDB
  ['Julian Elfer', 'https://media.themoviedb.org/t/p/w500/zjVlVuC8zdMTe96EMlY2aZvp9aY.jpg'],
  // laurahorowitz.com, their own site
  [
    'Laura Horowitz',
    'https://static.wixstatic.com/media/b08bf7_dcd1b2ad57714bd180d6b8a3003a3e7f~mv2.jpg/v1/fill/w_400,h_400,al_t,q_85/b08bf7_dcd1b2ad57714bd180d6b8a3003a3e7f~mv2.jpg',
  ],
  // Penguin Random House narrator page
  ['Lauren Fortgang', 'https://images3.penguinrandomhouse.com/author/181367'],
  // marisacalin.com, their own site
  ['Marisa Calin', 'https://www.marisacalin.com/wp-content/uploads/2020/10/Home-marisacalin.jpg'],
  // Wikipedia
  [
    'Matthew Macfadyen',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Matthew_Macfadyen_2024_Emmys_01.png?width=400',
  ],
  // megsylvan.com, their own site
  [
    'Meg Sylvan',
    'https://static.wixstatic.com/media/8fa035_90765ce3eca74638a855d57a3f96645d~mv2.jpg/v1/fill/w_400,h_400,al_t,q_85/8fa035_90765ce3eca74638a855d57a3f96645d~mv2.jpg',
  ],
  // meganwicks.com, their own site
  [
    'Megan Wicks',
    'https://images.squarespace-cdn.com/content/v1/57048f8b1bbee0c6ec4423c8/1481590109164-LUYDGUMOQ4B65RLMMM5J/Megan_Wicks_05.jpg',
  ],
  // Wikipedia
  [
    'Michelle Gomez',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Michelle_Gomez.jpg?width=400',
  ],
  // TMDB
  ['Nigel Pilkington', 'https://media.themoviedb.org/t/p/w500/x7RkFby4eQuSpyYKkT3zwPRY6o7.jpg'],
  // Wikipedia
  [
    'Patrick Béthune',
    'https://commons.wikimedia.org/wiki/Special:FilePath/PATRICK_BETHUNE_WIKI.jpg?width=400',
  ],
  // Wikipedia
  [
    'Renaud Rutten',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Renaud_Rutten%2C_2012_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  ['Riz Ahmed', 'https://commons.wikimedia.org/wiki/Special:FilePath/Riz_Ahmed-7658.jpg?width=400'],
  // Wikipedia
  [
    'Romain Lancry',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Romain_Lancry.jpg?width=400',
  ],
  // ryleekuberra.com, their own site
  [
    'Rylee Kuberra',
    'https://images.squarespace-cdn.com/content/v1/639a48b6dc75940f01eafcc5/2152134c-7b46-48a6-9e48-378ea9396320/Rylee_Home-Header.png',
  ],
  // Penguin Random House narrator page
  ['Saskia Maarleveld', 'https://images3.penguinrandomhouse.com/author/2146797'],
  // Podium performer page
  ['Shiromi Arserio', 'https://assets.podiumentertainment.com/medium/narrator_headshots/1849.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Slimane Yefsah',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000335868_L_limane_Yefsah_4_jpg-cc6e6ffe4da3a7cf3c640c7460bfda05-2021-12-17-15-57-08-308.jpg?source=web',
  ],
  // rsdoublage.com, dubbing directory
  ['Sophie Riffont', 'https://www.rsdoublage.com/comediens/riffont_sophie.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Stéphane Mallard',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000225286_L_Mallard-500x500.jpg?source=web',
  ],
  // stephendexter.com, their own site
  [
    'Stephen Dexter',
    'https://images.squarespace-cdn.com/content/v1/5af08df0cc8fed8ffb3c91e8/1686063118424-IHWWQJ9F99H7SQKF7KI9/Stephen_Dexter-6161_r3+copy.jpeg',
  ],
  // Podium performer page
  ['Taylor Harvey', 'https://assets.podiumentertainment.com/medium/narrator_headshots/918.jpg'],
  // Wikipedia
  [
    'Teresa Palmer',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Teresa_Palmer_2012.jpg?width=400',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Thierry Janssen',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000233768_L_thierryjanssenpourcyclade.jpg?source=web',
  ],
  // Podium performer page
  [
    'Tim Gerard Reynolds',
    'https://assets.podiumentertainment.com/medium/narrator_headshots/783.PNG',
  ],
  // Wikipedia
  [
    'Valérie Bonneton',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Val%C3%A9rie_Bonneton_Deauville_2014_2.jpg?width=400',
  ],
  // Podium performer page
  ['Vanessa Moyen', 'https://assets.podiumentertainment.com/medium/narrator_headshots/819.jpg'],
  // wenross.com, their own site
  ['Wen Ross', 'https://wenross.com/assets/images/Wen-headshot.jpg'],
  // Penguin Random House narrator page
  ['Zachary Webber', 'https://images4.penguinrandomhouse.com/author/2133786'],
]

export const AUTHOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  // Goodreads author page
  ['A. B. Poranek', 'https://images.gr-assets.com/authors/1701021018p8/47049416.jpg'],
  // Goodreads author page
  ['Abby Jimenez', 'https://images.gr-assets.com/authors/1651706989p8/18446724.jpg'],
  // Goodreads author page
  ['Adalyn Grace', 'https://images.gr-assets.com/authors/1604969527p8/17671937.jpg'],
  // Goodreads author page
  ['Aisling Rawle', 'https://images.gr-assets.com/authors/1741264363p8/51780718.jpg'],
  // Goodreads author page
  ['Alex Aster', 'https://images.gr-assets.com/authors/1569280233p8/18630009.jpg'],
  // Goodreads author page
  ['Alex Rivers', 'https://images.gr-assets.com/authors/1550788599p8/16663934.jpg'],
  // Wikipedia
  [
    'Ali Hazelwood',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Ali_Hazelwood_2025_Texas_Book_Festival.jpg?width=400',
  ],
  // Wikipedia
  [
    'Alice Walker',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Alice_Walker_2009_%28facecrop%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Alison Espach', 'https://images.gr-assets.com/authors/1754139886p8/4269913.jpg'],
  // Goodreads author page
  ['Amanda Gayle', 'https://images.gr-assets.com/authors/1769394808p8/67604949.jpg'],
  // Goodreads author page
  ['Amandine Peter', 'https://images.gr-assets.com/authors/1546378044p8/17971988.jpg'],
  // Goodreads author page
  ['Ana Huang', 'https://images.gr-assets.com/authors/1679613424p8/5758632.jpg'],
  // Goodreads author page
  ['Andrew C. Robinson', 'https://images.gr-assets.com/authors/1383788813p8/7149157.jpg'],
  // Goodreads author page
  ['Ann Napolitano', 'https://images.gr-assets.com/authors/1677874849p8/347770.jpg'],
  // Goodreads author page
  ['Anna Zaires', 'https://images.gr-assets.com/authors/1379210125p8/6550220.jpg'],
  // Wikipedia
  [
    'Anne Tyler',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Anne_Tyler_%28The_Accidental_Tourist%2C_1985%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Anthony Burgess',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Anthony_Burgess_appearing_on_%22After_Dark%22%2C_21_May_1988.jpg?width=400',
  ],
  // Goodreads author page
  ['Ariel Sullivan', 'https://images.gr-assets.com/authors/1761934796p8/53723839.jpg'],
  // Wikipedia
  [
    'Arthur Conan Doyle',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Arthur_Conan_Doyle_by_Walter_Benington%2C_1914.png?width=400',
  ],
  // Goodreads author page
  ['Arthur Golden', 'https://images.gr-assets.com/authors/1193518006p8/614.jpg'],
  // Goodreads author page
  ['B.K. Borison', 'https://images.gr-assets.com/authors/1675129398p8/21951491.jpg'],
  // Goodreads author page
  ['Becka Mack', 'https://images.gr-assets.com/authors/1638745164p8/21074695.jpg'],
  // Goodreads author page
  ['Beth Brower', 'https://images.gr-assets.com/authors/1452005400p8/14832061.jpg'],
  // Wikipedia
  [
    "Beth O'Leary",
    'https://commons.wikimedia.org/wiki/Special:FilePath/BethOLeary_EIBF2025_i256.jpg?width=400',
  ],
  // Goodreads author page
  ['Bree Grenwich', 'https://images.gr-assets.com/authors/1759087718p8/50921084.jpg'],
  // Goodreads author page
  ['Brenda Rothert', 'https://images.gr-assets.com/authors/1503955819p8/7010859.jpg'],
  // Wikipedia
  [
    'Brian K. Vaughan',
    'https://commons.wikimedia.org/wiki/Special:FilePath/8.1.19BrianKVaughanByLuigiNovi1.jpg?width=400',
  ],
  // Goodreads author page
  ['Briar Boleyn', 'https://images.gr-assets.com/authors/1746028417p8/23051424.jpg'],
  // Goodreads author page
  ['Brittney Arena', 'https://images.gr-assets.com/authors/1722625572p8/50975113.jpg'],
  // Wikipedia
  [
    'Callie Hart',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Callie_Hart_at_MCM_Comic_Con_London%2C_May_2025.jpg?width=400',
  ],
  // Goodreads author page
  ['Carley Fortune', 'https://images.gr-assets.com/authors/1740066418p8/21483807.jpg'],
  // Wikipedia
  [
    "Caroline O'Donoghue",
    'https://commons.wikimedia.org/wiki/Special:FilePath/Caroline_O%27Donoghue_at_National_Book_Festival_2025.jpg?width=400',
  ],
  // Goodreads author page
  ['Caroline Peckham', 'https://images.gr-assets.com/authors/1528321577p8/14342697.jpg'],
  // Goodreads author page
  ['Catherine Cowles', 'https://images.gr-assets.com/authors/1528304634p8/18087133.jpg'],
  // Goodreads author page
  ['Caty Rogan', 'https://images.gr-assets.com/authors/1781202152p8/54894625.jpg'],
  // Goodreads author page
  ['Cavan Scott', 'https://images.gr-assets.com/authors/1654767185p8/87934.jpg'],
  // Goodreads author page
  ['Cecile Pin', 'https://images.gr-assets.com/authors/1679149270p8/21892829.jpg'],
  // Wikipedia
  [
    'Charles Dickens',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Dickens_Gurney_head.jpg?width=400',
  ],
  // Wikipedia
  [
    'Charles Soule',
    'https://commons.wikimedia.org/wiki/Special:FilePath/CharlesSoulebySethKushner.jpg?width=400',
  ],
  // Wikipedia
  [
    'Charlotte Brontë',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Charlotte_Bront%C3%AB_by_Patrick_Branwell_Bront%C3%AB_restored.jpg?width=400',
  ],
  // Goodreads author page
  ['Chelsea Curto', 'https://images.gr-assets.com/authors/1784822902p8/20681411.jpg'],
  // Wikipedia
  [
    'Chimamanda Ngozi Adichie',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Chimamanda_Ngozi_Adichie_%282015%29.png?width=400',
  ],
  // Wikipedia
  [
    'Chloe Michelle Howarth',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Chloe_Michelle_Howarth_%28born_1996%29_at_Irish_Writers%27_Weekend_2024.png?width=400',
  ],
  // Goodreads author page
  ['Cho Nam-joo', 'https://images.gr-assets.com/authors/1608800536p8/18720847.jpg'],
  // Wikipedia
  [
    'Christine Bard',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Christine_Bard_par_Laurence_Prat.jpg?width=400',
  ],
  // Goodreads author page
  ['Claire Daverley', 'https://images.gr-assets.com/authors/1674648215p8/22278494.jpg'],
  // Wikipedia
  [
    'Claire Keegan',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Dublin_Writers_Festival_2007_%28686228986%29_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Clare Leslie Hall', 'https://images.gr-assets.com/authors/1724269033p8/50094267.jpg'],
  // Wikipedia
  [
    'Claudia Gray',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Claudia_Gray_2017.jpg?width=400',
  ],
  // Wikipedia
  [
    'Coco Mellors',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Coco_Mellors_author_portrait.jpg?width=400',
  ],
  // Goodreads author page
  ['Colin Stuart', 'https://images.gr-assets.com/authors/1616097926p8/920247.jpg'],
  // Wikipedia
  [
    'Conan Doyle',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Arthur_Conan_Doyle_by_Walter_Benington%2C_1914.png?width=400',
  ],
  // Wikipedia
  [
    'D H Lawrence',
    'https://commons.wikimedia.org/wiki/Special:FilePath/D_H_Lawrence_passport_photograph.jpg?width=400',
  ],
  // Goodreads author page
  ['Danielle L. Jensen', 'https://images.gr-assets.com/authors/1744668581p8/7091823.jpg'],
  // Wikipedia
  [
    'Daphne Du Maurier',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Young_Daphne_du_Maurier_black_and_white.jpg?width=400',
  ],
  // Wikipedia
  [
    'Darick Robertson',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Darick_Robertson_by_Gage_Skidmore_2.jpg?width=400',
  ],
  // Goodreads author page
  ['Dave Johnson', 'https://images.gr-assets.com/authors/1721068855p8/1687.jpg'],
  // Wikipedia
  ['David Aja', 'https://commons.wikimedia.org/wiki/Special:FilePath/David_Aja.jpg?width=400'],
  // Goodreads author page
  ['David Lloyd', 'https://images.gr-assets.com/authors/1348724646p8/3960.jpg'],
  // Goodreads author page
  ['Deborah Levy', 'https://images.gr-assets.com/authors/1591038543p8/147246.jpg'],
  // Goodreads author page
  ['Deidra Duncan', 'https://images.gr-assets.com/authors/1732203855p8/51712735.jpg'],
  // Goodreads author page
  ['Demi Winters', 'https://images.gr-assets.com/authors/1773718291p8/34950365.jpg'],
  // Goodreads author page
  ['Devney Perry', 'https://images.gr-assets.com/authors/1730927071p8/15854913.jpg'],
  // Goodreads author page
  ['Dima Zales', 'https://images.gr-assets.com/authors/1379384942p8/7210511.jpg'],
  // Wikipedia
  [
    'Dirk Maggs',
    'https://commons.wikimedia.org/wiki/Special:FilePath/REH_-_DIRK_DIRECTS.jpg?width=400',
  ],
  // Wikipedia
  [
    'Dror Mishani',
    'https://commons.wikimedia.org/wiki/Special:FilePath/%D7%93%D7%A8%D7%95%D7%A8_%D7%9E%D7%A9%D7%A2%D7%A0%D7%99.jpg?width=400',
  ],
  // Wikipedia
  [
    'Ed Brubaker',
    'https://commons.wikimedia.org/wiki/Special:FilePath/6.21.10EdBrubakerByLuigiNovi1.jpg?width=400',
  ],
  // Wikipedia
  [
    'Eddie Campbell',
    'https://commons.wikimedia.org/wiki/Special:FilePath/EddieCampbell.png?width=400',
  ],
  // Wikipedia
  [
    'Edgar Allan Poe',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Edgar_Allan_Poe%2C_circa_1849%2C_restored%2C_squared_off.jpg?width=400',
  ],
  // Goodreads author page
  ['Ela Lee', 'https://images.gr-assets.com/authors/1695108561p8/7109765.jpg'],
  // Wikipedia
  [
    'Elif Shafak',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Elif_%C5%9Eafak_at_Ed_Book_Fest_26_01.jpg?width=400',
  ],
  // Goodreads author page
  ['Elise Kova', 'https://images.gr-assets.com/authors/1726519812p8/8306309.jpg'],
  // Goodreads author page
  ['Eliza Clark', 'https://images.gr-assets.com/authors/1622955867p8/20473391.jpg'],
  // Goodreads author page
  ['Elizabeth Breitweiser', 'https://images.gr-assets.com/authors/1530513596p8/7286630.jpg'],
  // Goodreads author page
  ['Elizabeth May', 'https://images.gr-assets.com/authors/1771466272p8/5303332.jpg'],
  // Wikipedia
  [
    'Elizabeth Strout',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Elizabeth_Strout_2015.jpg?width=400',
  ],
  // Goodreads author page
  ['Ella Fields', 'https://images.gr-assets.com/authors/1587164419p8/16851087.jpg'],
  // Wikipedia
  [
    'Elsa Marpeau',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Elsa_Marpeau_%282014%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Elsie Silver', 'https://images.gr-assets.com/authors/1617459113p8/21312387.jpg'],
  // Wikipedia
  [
    'Émile Zola',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Nadar_%28atelier_de%29_-_Emile_Zola%2C_13-556535.jpg?width=400',
  ],
  // Goodreads author page
  ['Emily Henry', 'https://images.gr-assets.com/authors/1573928938p8/13905555.jpg'],
  // Goodreads author page
  ['Emma Brodie', 'https://images.gr-assets.com/authors/1769394136p8/20193538.jpg'],
  // Wikipedia
  [
    'Emma Healey',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Emma_healey_2015_1.jpg?width=400',
  ],
  // Goodreads author page
  ['Erin Connor', 'https://images.gr-assets.com/authors/1757978430p8/32292364.jpg'],
  // Goodreads author page
  ['Erin Hortle', 'https://images.gr-assets.com/authors/1602356568p8/13571971.jpg'],
  // Wikipedia
  [
    'Étienne Klein',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Salon_du_livre_de_Paris_2011_-_Etienne_Klein_-_005.jpg?width=400',
  ],
  // Goodreads author page
  ['Eva Verde', 'https://images.gr-assets.com/authors/1620486771p8/20745848.jpg'],
  // Wikipedia
  [
    'Félix Delep',
    'https://commons.wikimedia.org/wiki/Special:FilePath/FIBD2020DorisonDelep_04.jpg?width=400',
  ],
  // Goodreads author page
  ['Fiona Cummins', 'https://images.gr-assets.com/authors/1479564497p8/14705333.jpg'],
  // Wikipedia
  [
    'Franck Bouysse',
    'https://commons.wikimedia.org/wiki/Special:FilePath/LslaP_Franck_Bouysse_1588565.jpg?width=400',
  ],
  // Goodreads author page
  ['Freida McFadden', 'https://images.gr-assets.com/authors/1755372723p8/7244758.jpg'],
  // Wikipedia
  [
    'Gabriel García Márquez',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Gabriel_Garcia_Marquez.jpg?width=400',
  ],
  // Wikipedia
  [
    'Gabrielle Zevin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Gabrielle_Zevin_2024.jpg?width=400',
  ],
  // Wikipedia
  [
    'Garth Ennis',
    'https://commons.wikimedia.org/wiki/Special:FilePath/6.1.19GarthEnnisByLuigiNovi1.jpg?width=400',
  ],
  // Wikipedia
  [
    'George R. R. Martin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/George_R._R._Martin_%2854743316729%29_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'George Sand',
    'https://commons.wikimedia.org/wiki/Special:FilePath/George_Sand_by_Nadar%2C_1864.jpg?width=400',
  ],
  // Wikipedia
  [
    'Gérard Chaliand',
    'https://commons.wikimedia.org/wiki/Special:FilePath/G%C3%A9rard_Chaliand_202010.jpg?width=400',
  ],
  // Wikipedia
  [
    'Greg Capullo',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Greg_Capullo_by_Gage_Skidmore_2.jpg?width=400',
  ],
  // Wikipedia
  [
    'Greg Jenner',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Greg_Jenner%2C_February_2026_-_01_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Grzegorz Rosiński',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rosinski_Grzegorz.jpg?width=400',
  ],
  // Goodreads author page
  ['H. D. Carlton', 'https://images.gr-assets.com/authors/1630620794p8/18239774.jpg'],
  // Wikipedia
  [
    'Hanya Yanagihara',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Image_Credit-_Wirasathya_Darmaja._Hanya_Yanagihara-_A_Little_Life._Neka_Museum._-_30675717626_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Hazel McBride', 'https://images.gr-assets.com/authors/1716622737p8/18996926.jpg'],
  // Goodreads author page
  ['Heather Morris', 'https://images.gr-assets.com/authors/1531334211p8/17029974.jpg'],
  // Goodreads author page
  ['Helen Scheuerer', 'https://images.gr-assets.com/authors/1492467879p8/9898249.jpg'],
  // Wikipedia
  [
    'Hiromi Kawakami',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Hiromi_Kawakami_DSC01346_LiteratureXchange_Festival_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Ilaria Tuti', 'https://images.gr-assets.com/authors/1547602575p8/7463961.jpg'],
  // Goodreads author page
  ['Ilona Andrews', 'https://images.gr-assets.com/authors/1588103544p8/21748.jpg'],
  // Wikipedia
  [
    'Jack Kerouac',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kerouac_by_Palumbo_2_%28cropped%29.png?width=400',
  ],
  // Wikipedia
  [
    'Jack Thorne',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Jack_Thorne_by_Gage_Skidmore.jpg?width=400',
  ],
  // Goodreads author page
  ['James Islington', 'https://images.gr-assets.com/authors/1472878152p8/8427407.jpg'],
  // Wikipedia
  ['Jamie Smart', 'https://commons.wikimedia.org/wiki/Special:FilePath/Jamie_smart.jpg?width=400'],
  // Goodreads author page
  ['Jasmine Mas', 'https://images.gr-assets.com/authors/1785872671p8/22238473.jpg'],
  // Goodreads author page
  ['Jaysea Lynn', 'https://images.gr-assets.com/authors/1735142648p8/53850471.jpg'],
  // Wikipedia
  [
    'Jean Racine',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Portrait_de_Jean_Racine_d%27apr%C3%A8s_Jean-Baptiste_Santerre.jpg?width=400',
  ],
  // Goodreads author page
  ['Jean-Baptiste Hostache', 'https://images.gr-assets.com/authors/1554207989p8/3336053.jpg'],
  // Wikipedia
  [
    'Jean-Luc Masbou',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Jean-Luc_Masbou_20060917_Festival_Delcourt_01.jpg?width=400',
  ],
  // Goodreads author page
  ['Jen Beagin', 'https://images.gr-assets.com/authors/1563507273p8/13923211.jpg'],
  // Goodreads author page
  ['Jenny Mustard', 'https://images.gr-assets.com/authors/1727888184p8/14224250.jpg'],
  // Goodreads author page
  ['Jessa Hastings', 'https://images.gr-assets.com/authors/1629717897p8/21650647.jpg'],
  // Goodreads author page
  ['Jessica Joyce', 'https://images.gr-assets.com/authors/1667945156p8/22044161.jpg'],
  // Goodreads author page
  ['Jing-Jing Lee', 'https://images.gr-assets.com/authors/1560272872p8/6523299.jpg'],
  // Goodreads author page
  ['Jiyoung Han', 'https://images.gr-assets.com/authors/1758040013p8/28115178.jpg'],
  // Goodreads author page
  ['Jodi McAlister', 'https://images.gr-assets.com/authors/1729056904p8/15906650.jpg'],
  // Wikipedia
  [
    'Joe Haldeman',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Joe_Haldeman_at_World_Fantasy_Awards_2026.jpg?width=400',
  ],
  // Wikipedia
  ['John Byrne', 'https://commons.wikimedia.org/wiki/Special:FilePath/John_Byrne.JPG?width=400'],
  // Wikipedia
  [
    'Juanjo Guarnido',
    'https://commons.wikimedia.org/wiki/Special:FilePath/10.12.12JuanjoGuarnidoByLuigiNovi1.jpg?width=400',
  ],
  // Goodreads author page
  ['Julie Olivia', 'https://images.gr-assets.com/authors/1610059234p8/19629846.jpg'],
  // Goodreads author page
  ['Julie Soto', 'https://images.gr-assets.com/authors/1718658151p8/22573802.jpg'],
  // Goodreads author page
  ['K. L. Speer', 'https://images.gr-assets.com/authors/1777662219p8/47353424.jpg'],
  // Wikipedia
  [
    'Kaliane Bradley',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kaliane_Bradley_20241205.jpg?width=400',
  ],
  // Goodreads author page
  ['Kalie Cassidy', 'https://images.gr-assets.com/authors/1729237589p8/51836689.jpg'],
  // Goodreads author page
  ['Kate Goldbeck', 'https://images.gr-assets.com/authors/1672458143p8/21373992.jpg'],
  // Goodreads author page
  ['Katie Holt', 'https://images.gr-assets.com/authors/1758545608p8/47279643.jpg'],
  // Goodreads author page
  ['Kayla Edwards', 'https://images.gr-assets.com/authors/1666976504p8/21780117.jpg'],
  // Goodreads author page
  ['Keri Lake', 'https://images.gr-assets.com/authors/1569412450p8/5335601.jpg'],
  // Goodreads author page
  ['Kerri Maniscalco', 'https://images.gr-assets.com/authors/1463933725p8/14584166.jpg'],
  // Goodreads author page
  ['Kilian Plunkett', 'https://images.gr-assets.com/authors/1328754324p8/52927.jpg'],
  // Goodreads author page
  ['Kim Eui-kyung', 'https://images.gr-assets.com/authors/1743000142p8/53103561.jpg'],
  // Goodreads author page
  ['Kristen Ciccarelli', 'https://images.gr-assets.com/authors/1796325385p8/15428577.jpg'],
  // Goodreads author page
  ['Kylie Snow', 'https://images.gr-assets.com/authors/1758990011p8/47726494.jpg'],
  // Wikipedia
  [
    'Kyung-Sook Shin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Shin_Kyung_sook.jpg?width=400',
  ],
  // Goodreads author page
  ['L.J. Shen', 'https://images.gr-assets.com/authors/1742307524p8/13531492.jpg'],
  // Wikipedia
  [
    'Laura Dockrill',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Laura_Dockrill_image.jpg?width=400',
  ],
  // Goodreads author page
  ['Laura Thalassa', 'https://images.gr-assets.com/authors/1372456585p8/7152490.jpg'],
  // Goodreads author page
  ['Lauren Okie', 'https://images.gr-assets.com/authors/1736928383p8/54134321.jpg'],
  // Goodreads author page
  ['Lauren Palphreyman', 'https://images.gr-assets.com/authors/1600851917p8/15115589.jpg'],
  // Wikipedia
  [
    'Laurie Gilmore',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Laurie_Gilmore_2025.jpg?width=400',
  ],
  // Wikipedia
  [
    'Leigh Bardugo',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Worldcon_2026_%28LAcon_V%29_-_Leigh_Bardugo_02_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Lian Hearn', 'https://images.gr-assets.com/authors/1222512927p8/43784.jpg'],
  // Wikipedia
  [
    'Lily King',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Lily_King_%2826173579493%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Lincoln Child',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Lincoln_child_1018613.jpg?width=400',
  ],
  // Goodreads author page
  ['Liz Tomforde', 'https://images.gr-assets.com/authors/1630443946p8/21779701.jpg'],
  // Goodreads author page
  ['LJ Claren', 'https://images.gr-assets.com/authors/1782922178p8/56742875.jpg'],
  // Goodreads author page
  ['Louie Stowell', 'https://images.gr-assets.com/authors/1610654364p8/334966.jpg'],
  // Wikipedia
  ['Luc Warnant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Luc_Warnant.png?width=400'],
  // Goodreads author page
  ['Lucy Score', 'https://images.gr-assets.com/authors/1571325113p8/8103667.jpg'],
  // Goodreads author page
  ['Lynn Steger Strong', 'https://images.gr-assets.com/authors/1444436677p8/14036081.jpg'],
  // Wikipedia
  [
    'Madeline Miller',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Madeline_Miller_Festival_del_Classico_2021.png?width=400',
  ],
  // Goodreads author page
  ['Madeline Taylor', 'https://images.gr-assets.com/authors/1738946915p8/54658064.jpg'],
  // Goodreads author page
  ['Maggie Shipstead', 'https://images.gr-assets.com/authors/1605997464p8/5230385.jpg'],
  // Wikipedia
  [
    'Marcel Proust',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Otto_Wegener_Proust_vers_1895_bis.jpg?width=400',
  ],
  // Wikipedia
  [
    'Margaret Mitchell',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Margaret_Mitchell_NYWTS.jpg?width=400',
  ],
  // Wikipedia
  ['Marie Lu', 'https://commons.wikimedia.org/wiki/Special:FilePath/Marie_Lu.JPG?width=400'],
  // Wikipedia
  [
    'Mariko Tamaki',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Mariko_Tamaki_by_Gage_Skidmore.jpg?width=400',
  ],
  // Wikipedia
  [
    'Matt Fraction',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Matt_Fraction_at_San_Diego_Comic_Con_2025.jpg?width=400',
  ],
  // Goodreads author page
  ['Meghan Quinn', 'https://images.gr-assets.com/authors/1778858370p8/7360513.jpg'],
  // Wikipedia
  [
    'Merwan',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Merwan_%28Chabane%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Micky Neilson', 'https://images.gr-assets.com/authors/1389906685p8/2739719.jpg'],
  // Wikipedia
  [
    'Mieko Kawakami',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Mieko_Kawakami.jpg?width=400',
  ],
  // Wikipedia
  [
    'Miguel de Cervantes Saavedra',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Cervantes_J%C3%A1uregui.jpg?width=400',
  ],
  // Wikipedia
  [
    'Mike Mignola',
    'https://commons.wikimedia.org/wiki/Special:FilePath/MikeMignolaJune2011.jpg?width=400',
  ],
  // Wikipedia
  [
    'Mikhail Bakunin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Mikhail_Bakunin_Nader_%283x4_cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Miloš Crnjanski',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Milo%C5%A1_Crnjanski_crop.jpg?width=400',
  ],
  // Wikipedia
  [
    'Min Jin Lee',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Min_Jin_Lee_Headshot.jpg?width=400',
  ],
  // Wikipedia
  [
    'Mitch Gerads',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Mitch_Gerads_GalaxyCon_Oklahoma_City_05232026-5.jpg?width=400',
  ],
  // Goodreads author page
  ['Mizuki Tsujimura', 'https://images.gr-assets.com/authors/1568083066p8/6879139.jpg'],
  // Wikipedia
  [
    'Momo Kapor',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Momo_Kapor_wiki.jpg?width=400',
  ],
  // Wikipedia
  [
    'Monica Ali',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Monica_ali_2023_1.jpg?width=400',
  ],
  // Goodreads author page
  ['Naomi Alderman', 'https://images.gr-assets.com/authors/1272068831p8/118226.jpg'],
  // Wikipedia
  [
    'Nicolo Machiavelli',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Portrait_of_Niccol%C3%B2_Machiavelli_by_Santi_di_Tito.jpg?width=400',
  ],
  // Goodreads author page
  ['Nisha J. Tuli', 'https://images.gr-assets.com/authors/1745850122p8/22316858.jpg'],
  // Goodreads author page
  ['Nussaibah Younis', 'https://images.gr-assets.com/authors/1728400818p8/49969205.jpg'],
  // Goodreads author page
  ['Oliver Wunderlich', 'https://images.gr-assets.com/authors/1797062370p8/74817968.jpg'],
  // Goodreads author page
  ['Olivia Rose Darling', 'https://images.gr-assets.com/authors/1654210594p8/22020919.jpg'],
  // Wikipedia
  [
    'Olivier Bocquet',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Olivier_Bocquet_by_Brice_Cossu.jpg?width=400',
  ],
  // Wikipedia
  [
    'Olivier Truc',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Olivier_Truc.jpg?width=400',
  ],
  // Wikipedia
  [
    'Osamu Tezuka',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Osamu_Tezuka_1951_Scan10008-2.JPG?width=400',
  ],
  // Goodreads author page
  ['Parker Lennox', 'https://images.gr-assets.com/authors/1759003586p8/50921083.jpg'],
  // Wikipedia
  [
    'Patrick Chabal',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Chabal_toespraak.jpg?width=400',
  ],
  // Goodreads author page
  ['Penn Cole', 'https://images.gr-assets.com/authors/1680335959p8/29858694.jpg'],
  // Wikipedia
  [
    'Philippe Delaby',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Delaby_bande_dessin%C3%A9e.JPG?width=400',
  ],
  // Wikipedia
  [
    'Pia Guerra',
    'https://commons.wikimedia.org/wiki/Special:FilePath/PiaGuerra%2C_signing.JPG?width=400',
  ],
  // Wikipedia
  [
    'Pierre Magnan',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Pierre_Magnan.jpg?width=400',
  ],
  // Wikipedia
  [
    'Pierre Makyo',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Pierre_Makyo_20080318_Salon_du_livre_2.jpg?width=400',
  ],
  // Wikipedia
  [
    'Pierre Pevel',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Pierre_Pevel-Imaginales_2010.jpg?width=400',
  ],
  // Wikipedia
  [
    'R.F. Kuang',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rf_kuang_2023_1.jpg?width=400',
  ],
  // Wikipedia
  [
    'Rachel Gillig',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rachel_Gillig_at_Rose_City_Comic_Con.jpg?width=400',
  ],
  // Goodreads author page
  ['Rachel Schneider', 'https://images.gr-assets.com/authors/1715173564p8/49711528.jpg'],
  // Goodreads author page
  ['Ray Fawkes', 'https://images.gr-assets.com/authors/1577634611p8/438367.jpg'],
  // Goodreads author page
  ['Rebecca Robinson', 'https://images.gr-assets.com/authors/1721068600p8/48637486.jpg'],
  // Goodreads author page
  ['Ríoghnach Robinson', 'https://images.gr-assets.com/authors/1787168863p8/21893348.jpg'],
  // Goodreads author page
  ['Robert Littell', 'https://images.gr-assets.com/authors/1343165325p8/101398.jpg'],
  // Goodreads author page
  ['Robert McCammon', 'https://images.gr-assets.com/authors/1722973231p8/5244478.jpg'],
  // Goodreads author page
  ['Robinne Lee', 'https://images.gr-assets.com/authors/1477795270p8/15613183.jpg'],
  // Goodreads author page
  ['Rose Tremain', 'https://images.gr-assets.com/authors/1399568132p8/4183.jpg'],
  // Wikipedia
  [
    'Rufi Thorpe',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rufi_Thorpe_at_LA_Times_Festival_of_Books_2025_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Sally Thorne', 'https://images.gr-assets.com/authors/1526286936p8/18002228.jpg'],
  // Wikipedia
  [
    'Samantha Harvey',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Samantha_Harvey_%284x5_cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Sara Hashem', 'https://images.gr-assets.com/authors/1646863407p8/22288022.jpg'],
  // Goodreads author page
  ['Sarah Adams', 'https://images.gr-assets.com/authors/1636645480p8/19682177.jpg'],
  // Goodreads author page
  ['Sarah Damoff', 'https://images.gr-assets.com/authors/1718304922p8/18630759.jpg'],
  // Goodreads author page
  ['Sasha Peyton Smith', 'https://images.gr-assets.com/authors/1605727938p8/20880640.jpg'],
  // Goodreads author page
  ['Satoshi Yagisawa', 'https://images.gr-assets.com/authors/1654969597p8/7362871.jpg'],
  // Goodreads author page
  ['Sean Phillips', 'https://images.gr-assets.com/authors/1565044514p8/22671.jpg'],
  // Wikipedia
  [
    'Serge Le Tendre',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Serge_Le_Tendre%2C_novembre_2016%2C_Rennes-2.jpg?width=400',
  ],
  // Goodreads author page
  ['Shalini Abeysekara', 'https://images.gr-assets.com/authors/1752525790p8/50844996.jpg'],
  // Goodreads author page
  ['Shannon J. Spann', 'https://images.gr-assets.com/authors/1741082586p8/54339475.jpg'],
  // Goodreads author page
  ['Sheena Dempsey', 'https://images.gr-assets.com/authors/1402414793p8/6459242.jpg'],
  // Goodreads author page
  ['Sheila Masterson', 'https://images.gr-assets.com/authors/1676453359p8/29194107.jpg'],
  // Wikipedia
  [
    'Sigrid Nunez',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Sigrid_Nunez_%2848684839881%29_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Sophia St. Germain', 'https://images.gr-assets.com/authors/1709621289p8/22924669.jpg'],
  // Goodreads author page
  ['Stacey McEwan', 'https://images.gr-assets.com/authors/1634388524p8/21772035.jpg'],
  // Goodreads author page
  ['Stacia Stark', 'https://images.gr-assets.com/authors/1746110041p8/21544755.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Stéphane Mallard',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000225286_L_Mallard-500x500.jpg?source=web',
  ],
  // Goodreads author page
  ['Stephanie Archer', 'https://images.gr-assets.com/authors/1686076383p8/22011002.jpg'],
  // Wikipedia
  [
    'Stephanie Garber',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Stephanie_Garber_at_BookCon_%2826730%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Steve Dillon',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Steve_dillon_2015.jpg?width=400',
  ],
  // Goodreads author page
  ['Susanne Valenti', 'https://images.gr-assets.com/authors/1614468535p8/14333551.jpg'],
  // Goodreads author page
  ['T L Swan', 'https://images.gr-assets.com/authors/1725588602p8/8346771.jpg'],
  // Goodreads author page
  ['Tadashi Agi', 'https://images.gr-assets.com/authors/1408536528p8/2897850.jpg'],
  // Goodreads author page
  ['Takashi Nagasaki', 'https://images.gr-assets.com/authors/1610633594p8/2963278.jpg'],
  // Goodreads author page
  ['Tara M Stringfellow', 'https://images.gr-assets.com/authors/1649030955p8/21650052.jpg'],
  // Goodreads author page
  ['Tarah DeWitt', 'https://images.gr-assets.com/authors/1742250671p8/21229558.jpg'],
  // Wikipedia
  [
    'Terry Goodkind',
    'https://commons.wikimedia.org/wiki/Special:FilePath/TerryGoodkind_TG-studio-2005_%28cropped%29.jpg?width=400',
  ],
  // Goodreads author page
  ['Tetsuya Tsutsui', 'https://images.gr-assets.com/authors/1465834052p8/2786406.jpg'],
  // Goodreads author page
  [
    'Thomas Flichy de La Neuville',
    'https://images.gr-assets.com/authors/1425630961p8/13524714.jpg',
  ],
  // Wikipedia
  [
    'Thomas Hobbes',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Thomas_Hobbes_by_John_Michael_Wright_%28colour%29_%283x4_cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Thomas Mann',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Thomas_Mann_1929.jpg?width=400',
  ],
  // Wikipedia
  [
    'Tia Williams',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Tia_Williams.jpg?width=400',
  ],
  // Wikipedia
  [
    'Tim Lebbon',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Tim_Lebbon_at_MCM_Comic_Con_London_24-26_October_2025_MCM_Comic_Con_London_25_October_2025.jpg?width=400',
  ],
  // Goodreads author page
  ['Tom King', 'https://images.gr-assets.com/authors/1765526914p8/6423138.jpg'],
  // Wikipedia
  [
    'Tracy Chevalier',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Tracy_Chevalier_Unveiling_of_the_Sylvia_Townsend_Warner_Statue%2C_Dorchester_33.jpg?width=400',
  ],
  // Wikipedia
  [
    'Trudi Canavan',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Trudi_Canavan_2013_%28cropped%29.jpg?width=400',
  ],
  // Wikipedia
  [
    'Umberto Eco',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Italiaanse_schrijver_Umberto_Eco%2C_portret.jpg?width=400',
  ],
  // Goodreads author page
  ['VASKO POPA', 'https://images.gr-assets.com/authors/1619211146p8/46171.jpg'],
  // Wikipedia
  [
    'William Vance',
    'https://commons.wikimedia.org/wiki/Special:FilePath/William_Vance_d%C3%A9dicace_Multi_BD_Bruxelles.jpg?width=400',
  ],
]
